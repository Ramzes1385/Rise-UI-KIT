/** Composable: перетаскивание указателем — порог сдвига, «призрак», прокрутка у края, посадка на место, Escape отменяет */
import { useSortableTouch } from './sortableTouch'
import { ghostStyle, settleGhost } from './sortableGhost'
import { useEdgeScroll } from '@composables/interaction/useEdgeScroll'
import { computed, nextTick, onBeforeUnmount, ref, shallowRef, type Ref } from 'vue'
import type { SortableDrag, SortablePoint, SortablePress, SortableWindowHandlers, UseSortableOptions } from './types/useSortable.types'

const DRAG_THRESHOLD = 5

/** Палец дрожит сильнее мыши: сдвиг больше этого до конца удержания — прокрутка страницы */
const TOUCH_THRESHOLD = 10

const eventPoint = (event: PointerEvent): SortablePoint => ({ x: event.clientX, y: event.clientY })

function createPress<TItem, TPlace>(event: PointerEvent, item: TItem, origin: TPlace): SortablePress<TItem, TPlace> {
	return {
		item,
		origin,
		...eventPoint(event),
		element: event.currentTarget as HTMLElement,
		pointerId: event.pointerId,
		isTouch: event.pointerType === 'touch',
		isMoved: false,
	}
}

/** Указатель ушёл от точки нажатия дальше порога — хотя бы раз за всё нажатие */
function trackMove<TItem, TPlace>(press: SortablePress<TItem, TPlace>, point: SortablePoint): boolean {
	const threshold = press.isTouch ? TOUCH_THRESHOLD : DRAG_THRESHOLD
	press.isMoved ||= Math.hypot(point.x - press.x, point.y - press.y) >= threshold
	return press.isMoved
}

function windowListeners(handlers: SortableWindowHandlers) {
	return {
		listen(): void {
			window.addEventListener('pointermove', handlers.move)
			window.addEventListener('pointerup', handlers.up)
			window.addEventListener('keydown', handlers.key)
			window.addEventListener('pointercancel', handlers.cancel)
		},
		unlisten(): void {
			window.removeEventListener('pointermove', handlers.move)
			window.removeEventListener('pointerup', handlers.up)
			window.removeEventListener('keydown', handlers.key)
			window.removeEventListener('pointercancel', handlers.cancel)
		},
	}
}

function createClickGuard() {
	let isSuppressed = false
	return {
		suppress(value: boolean): void {
			isSuppressed = value
		},
		consumeClick(): boolean {
			const wasSuppressed = isSuppressed
			isSuppressed = false
			return wasSuppressed
		},
	}
}

/** Состояние перетаскивания: нажатие, «призрак» под указателем, предварительное место и прокрутка у края */
function usePointerDrag<TItem, TPlace>(options: UseSortableOptions<TItem, TPlace>, isReducedMotion: Readonly<Ref<boolean>>) {
	const drag = shallowRef<SortableDrag<TItem> | null>(null)
	const ghostRef = ref<HTMLElement | null>(null)
	let press: SortablePress<TItem, TPlace> | null = null
	const edgeScroll = useEdgeScroll(() => follow(drag.value as SortableDrag<TItem>))
	const pressedId = (): string => options.itemId((press as SortablePress<TItem, TPlace>).item)
	function follow(point: SortablePoint): void {
		const id = pressedId()
		drag.value = { ...(drag.value as SortableDrag<TItem>), x: point.x, y: point.y }
		if (options.hasEdgeScroll && !edgeScroll.isRunning) edgeScroll.start(() => options.itemElement(id), point)
		edgeScroll.move(point)
		const place = options.dropPlace(point, id)
		if (place !== null && !options.isSamePlace(place, options.locate(id))) options.onPreview(id, place)
	}
	return {
		drag,
		ghostRef,
		follow,
		stopScroll: edgeScroll.stop,
		getPress: () => press,
		setPress(next: SortablePress<TItem, TPlace> | null): void {
			edgeScroll.stop()
			press = next
			drag.value = null
		},
		lift(): void {
			const { item, x, y, element } = press as SortablePress<TItem, TPlace>
			const rect = element.getBoundingClientRect()
			drag.value = { item, x, y, offsetX: x - rect.left, offsetY: y - rect.top, width: rect.width }
			options.onStart(pressedId(), 'pointer')
		},
		settle(id: string, done: () => void): void {
			nextTick(() => {
				const target = {
					element: options.itemElement(id),
					className: options.settlingClass,
					isReducedMotion: isReducedMotion.value,
				}
				settleGhost(ghostRef.value, target, done)
			})
		},
	}
}

/** Конец нажатия: `stop` забывает его, `finish` сажает «призрак» на место, `cancelDrag` возвращает элемент */
function createDragEnd<TItem, TPlace>(
	options: UseSortableOptions<TItem, TPlace>,
	state: ReturnType<typeof usePointerDrag<TItem, TPlace>>,
	actions: { release: () => void; suppressClick: () => void },
) {
	const stop = (): void => {
		actions.release()
		state.setPress(null)
	}
	const finish = (id: string): (() => void) => {
		state.stopScroll()
		actions.suppressClick()
		return () => {
			actions.release()
			state.settle(id, stop)
		}
	}
	return {
		stop,
		finish,
		cancelDrag(item: TItem): void {
			const id = options.itemId(item)
			options.onCancel(id, finish(id))
		},
	}
}

/** Обработчики окна на время нажатия: сдвиг, отпускание, Escape и отмена браузером */
function usePointerHandlers<TItem, TPlace>(
	options: UseSortableOptions<TItem, TPlace>,
	state: ReturnType<typeof usePointerDrag<TItem, TPlace>>,
	actions: { cancelHold: () => void; suppressClick: () => void },
) {
	const { drag } = state
	const listeners = windowListeners({ move: handleMove, up: handleUp, key: handleKey, cancel: handleCancel })
	const release = (): void => {
		listeners.unlisten()
		actions.cancelHold()
	}
	const { stop, finish, cancelDrag } = createDragEnd(options, state, { release, suppressClick: actions.suppressClick })
	const ownPress = (event: PointerEvent) => {
		const press = state.getPress()
		return press?.pointerId === event.pointerId ? press : null
	}
	function handleMove(event: PointerEvent): void {
		const press = ownPress(event)
		if (!press || !trackMove(press, eventPoint(event))) return
		if (!drag.value && press.isTouch) return stop()
		if (!drag.value) state.lift()
		state.follow(eventPoint(event))
	}
	function handleUp(event: PointerEvent): void {
		const press = ownPress(event)
		if (!press) return
		if (!drag.value) return stop()
		if (press.isMoved) {
			const id = options.itemId(press.item)
			return options.onDrop({ id, origin: press.origin }, finish(id))
		}
		cancelDrag(press.item)
		options.onHold?.(press.item, eventPoint(event))
	}
	function handleCancel(event: PointerEvent): void {
		const press = ownPress(event)
		if (press && drag.value) cancelDrag(press.item)
		else if (press) stop()
	}
	function handleKey(event: KeyboardEvent): void {
		if (event.key !== 'Escape' || !drag.value) return
		event.preventDefault()
		cancelDrag(drag.value.item)
	}
	return { stop, listen: listeners.listen }
}

/** Перетаскивание мышью, пером и — с `touchDelay` — пальцем после удержания */
export function useSortablePointer<TItem, TPlace>(options: UseSortableOptions<TItem, TPlace>, isReducedMotion: Readonly<Ref<boolean>>) {
	const state = usePointerDrag(options, isReducedMotion)
	const { drag, ghostRef } = state
	const clickGuard = createClickGuard()
	const touch = useSortableTouch({ rootRef: options.rootRef, isEnabled: options.touchDelay !== undefined })
	const { stop, listen } = usePointerHandlers(options, state, {
		cancelHold: touch.cancelHold,
		suppressClick: () => clickGuard.suppress(true),
	})
	const canPress = (event: PointerEvent): boolean => {
		const isAllowed = event.pointerType !== 'touch' || options.touchDelay !== undefined
		return isAllowed && event.button === 0 && !options.isDisabled()
	}
	const hold = (event: PointerEvent): void =>
		touch.hold(event.currentTarget as HTMLElement, options.touchDelay as number, () => {
			if (event.isTrusted) options.rootRef.value?.setPointerCapture?.(event.pointerId)
			state.lift()
		})
	onBeforeUnmount(stop)
	return {
		drag,
		ghostRef,
		consumeClick: clickGuard.consumeClick,
		ghostStyle: computed(() => ghostStyle(drag.value)),
		handlePointerDown(event: PointerEvent, item: TItem): void {
			if (drag.value) return
			clickGuard.suppress(false)
			const isTouch = event.pointerType === 'touch'
			// Второй палец до конца удержания — жест масштаба, а не перенос
			if (isTouch && state.getPress()) return stop()
			const origin = canPress(event) ? options.locate(options.itemId(item)) : null
			if (origin === null) return
			state.setPress(createPress(event, item, origin))
			listen()
			if (isTouch) hold(event)
		},
	}
}
