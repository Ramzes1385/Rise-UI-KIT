/** Composable: долгое нажатие пальцем перед перетаскиванием — до него палец прокручивает страницу, после — ведёт элемент */
import { onBeforeUnmount, watch } from 'vue'
import type { SortableTouch, UseSortableTouchOptions } from './types/useSortable.types'

const HELD_EVENTS = ['touchmove', 'contextmenu', 'touchend', 'touchcancel'] as const

const NOT_PASSIVE = { passive: false }

/**
 * Удержание пальцем. Слушатели — и на самом элементе, и на корне: события касания приходят на элемент, с которого
 * началось касание, даже когда перестановка убрала его из документа, а iOS ждёт обработчик `touchmove`, только если
 * он стоял до начала касания.
 */
export function useSortableTouch({ rootRef, isEnabled }: UseSortableTouchOptions): SortableTouch {
	let timer = 0
	let held: HTMLElement | null = null
	let isLifted = false

	/** Элемент в руке: палец не прокручивает страницу, не открывает меню браузера и не даёт клика после отпускания */
	function block(event: Event): void {
		if (!isLifted) return
		if (event.cancelable) event.preventDefault()
		event.stopPropagation()
	}

	function handleHeld(event: Event): void {
		block(event)
		if (event.type === 'touchend' || event.type === 'touchcancel') release()
	}

	function release(): void {
		window.clearTimeout(timer)
		for (const type of HELD_EVENTS) held?.removeEventListener(type, handleHeld)
		held = null
		isLifted = false
	}

	watch(
		rootRef,
		(root, _, onCleanup) => {
			if (!root || !isEnabled) return
			root.addEventListener('touchmove', block, NOT_PASSIVE)
			onCleanup(() => root.removeEventListener('touchmove', block))
		},
		{ immediate: true, flush: 'post' },
	)

	onBeforeUnmount(release)

	return {
		release,
		cancelHold: () => window.clearTimeout(timer),
		hold(element: HTMLElement, delay: number, lift: () => void): void {
			release()
			held = element
			for (const type of HELD_EVENTS) element.addEventListener(type, handleHeld, NOT_PASSIVE)
			timer = window.setTimeout(() => {
				isLifted = true
				lift()
			}, delay)
		},
	}
}
