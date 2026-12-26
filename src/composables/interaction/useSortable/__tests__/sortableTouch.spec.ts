import { nextTick, ref } from 'vue'
import type { Item } from './sortableHarness'
import type { UseSortableOptions, UseSortableReturn } from '../types/useSortable.types'
import { ITEMS, key, mountSortable, pointer, rect, sortableOptions } from './sortableHarness'

const DELAY = 250

const touch = (type: string, at: number[], init: PointerEventInit = {}) =>
	pointer(type, at, { pointerType: 'touch', pointerId: 7, ...init })

const cancelable = (type: string) => new Event(type, { bubbles: true, cancelable: true })

function pressOn(sortable: UseSortableReturn<Item>, item = ITEMS[0], init: PointerEventInit = {}): HTMLElement {
	const element = document.createElement('div')
	element.getBoundingClientRect = () => rect([10, 20, 200, 40])
	element.addEventListener('pointerdown', event => sortable.handlePointerDown(event as PointerEvent, item))
	element.dispatchEvent(touch('pointerdown', [30, 30], init))
	return element
}

function mountTouch(overrides: Partial<UseSortableOptions<Item, number>> = {}) {
	const root = document.createElement('div')
	const options = sortableOptions({ rootRef: ref(root), touchDelay: DELAY, onHold: vi.fn(), ...overrides })
	return { root, options, ...mountSortable(options) }
}

function lifted(overrides: Partial<UseSortableOptions<Item, number>> = {}) {
	const mounted = mountTouch(overrides)
	const element = pressOn(mounted.sortable)
	vi.advanceTimersByTime(DELAY)
	return { ...mounted, element }
}

describe('useSortable: палец', () => {
	beforeEach(() => {
		vi.useFakeTimers()
	})
	afterEach(() => vi.useRealTimers())

	it('поднимает элемент после удержания и ведёт его за пальцем', () => {
		const { options, sortable } = mountTouch({ dropPlace: vi.fn(() => 2) })
		pressOn(sortable)
		vi.advanceTimersByTime(DELAY - 1)
		expect(options.onStart).not.toHaveBeenCalled()
		vi.advanceTimersByTime(1)
		expect(options.onStart).toHaveBeenCalledWith('a', 'pointer')
		expect(sortable.drag.value).toEqual({ item: ITEMS[0], x: 30, y: 30, offsetX: 20, offsetY: 10, width: 200 })

		window.dispatchEvent(touch('pointermove', [30, 80]))
		expect(sortable.drag.value?.y).toBe(80)
		expect(options.onPreview).toHaveBeenCalledWith('a', 2)
		window.dispatchEvent(touch('pointerup', [30, 80]))
		expect(options.onDrop).toHaveBeenCalledWith({ id: 'a', origin: 0 }, expect.any(Function))
		expect(options.onHold).not.toHaveBeenCalled()
		expect(sortable.consumeClick()).toBe(true)
	})

	it('сдвиг до конца удержания — прокрутка страницы, дрожание пальца — нет', () => {
		const scrolled = mountTouch()
		pressOn(scrolled.sortable)
		window.dispatchEvent(touch('pointermove', [30, 42]))
		vi.advanceTimersByTime(DELAY)
		expect(scrolled.options.onStart).not.toHaveBeenCalled()

		const steady = mountTouch()
		pressOn(steady.sortable)
		window.dispatchEvent(touch('pointermove', [33, 34]))
		vi.advanceTimersByTime(DELAY)
		expect(steady.options.onStart).toHaveBeenCalledTimes(1)
	})

	it('короткое касание — обычное нажатие: ничего не поднято, клик не подавлен', () => {
		const { options, sortable } = mountTouch()
		pressOn(sortable)
		window.dispatchEvent(touch('pointerup', [30, 30]))
		vi.advanceTimersByTime(DELAY)
		expect(options.onStart).not.toHaveBeenCalled()
		expect(sortable.consumeClick()).toBe(false)
	})

	it('подержали и отпустили на месте: перенос отменён, приложение узнаёт об удержании', () => {
		const { options } = lifted()
		window.dispatchEvent(touch('pointermove', [32, 31]))
		window.dispatchEvent(touch('pointerup', [32, 31]))
		expect(options.onCancel).toHaveBeenCalledWith('a', expect.any(Function))
		expect(options.onHold).toHaveBeenCalledWith(ITEMS[0], { x: 32, y: 31 })
		expect(options.onDrop).not.toHaveBeenCalled()
	})

	it('без onHold удержание на месте просто отменяет перенос', () => {
		const { options } = lifted({ onHold: undefined })
		window.dispatchEvent(touch('pointerup', [30, 30]))
		expect(options.onCancel).toHaveBeenCalledTimes(1)
	})

	it('второй палец до конца удержания отменяет его, чужие указатели не ведут элемент', () => {
		const pinched = mountTouch()
		pressOn(pinched.sortable)
		pressOn(pinched.sortable, ITEMS[1], { pointerId: 8 })
		vi.advanceTimersByTime(DELAY)
		expect(pinched.options.onStart).not.toHaveBeenCalled()

		const { options, sortable } = lifted()
		window.dispatchEvent(touch('pointermove', [30, 90], { pointerId: 8 }))
		window.dispatchEvent(touch('pointercancel', [30, 90], { pointerId: 8 }))
		window.dispatchEvent(touch('pointerup', [30, 90], { pointerId: 8 }))
		expect(sortable.drag.value?.y).toBe(30)
		expect(options.onCancel).not.toHaveBeenCalled()
		expect(options.onDrop).not.toHaveBeenCalled()
	})

	it('пока элемент в руке, прокрутка, меню браузера и клик после отпускания отменены — и после его ухода из документа', () => {
		const { root, options, sortable } = mountTouch()
		const before = cancelable('touchmove')
		const element = pressOn(sortable)
		element.dispatchEvent(before)
		expect(before.defaultPrevented).toBe(false)

		vi.advanceTimersByTime(DELAY)
		const events = ['touchmove', 'contextmenu', 'touchend'].map(cancelable)
		const onRoot = cancelable('touchmove')
		root.dispatchEvent(onRoot)
		events.forEach(event => element.dispatchEvent(event))
		expect(onRoot.defaultPrevented).toBe(true)
		expect(events.every(event => event.defaultPrevented)).toBe(true)
		expect(options.onCancel).not.toHaveBeenCalled()

		const after = cancelable('touchmove')
		element.dispatchEvent(after)
		root.dispatchEvent(after)
		expect(after.defaultPrevented).toBe(false)
	})

	it('событие, которое нельзя отменить, не отменяет, а touchcancel снимает обработчики', () => {
		const { element } = lifted()
		const passive = new Event('touchmove')
		element.dispatchEvent(passive)
		expect(passive.defaultPrevented).toBe(false)
		element.dispatchEvent(cancelable('touchcancel'))
		const after = cancelable('contextmenu')
		element.dispatchEvent(after)
		expect(after.defaultPrevented).toBe(false)
	})

	it('без touchDelay корень не слушает касания, со сменой корня слушатель переезжает', async () => {
		const plain = document.createElement('div')
		const listenPlain = vi.spyOn(plain, 'addEventListener')
		mountSortable(sortableOptions({ rootRef: ref(plain) }))
		expect(listenPlain).not.toHaveBeenCalled()

		const first = document.createElement('div')
		const next = document.createElement('div')
		const unlisten = vi.spyOn(first, 'removeEventListener')
		const listen = vi.spyOn(next, 'addEventListener')
		const rootRef = ref<HTMLElement | null>(first)
		mountSortable(sortableOptions({ rootRef, touchDelay: DELAY }))
		rootRef.value = next
		await nextTick()
		expect(unlisten).toHaveBeenCalledWith('touchmove', expect.any(Function))
		expect(listen).toHaveBeenCalledWith('touchmove', expect.any(Function), { passive: false })
	})

	it('настоящее касание удерживает корень: указатель не теряется, когда элемент ушёл из документа', () => {
		const { root, sortable } = mountTouch()
		root.setPointerCapture = vi.fn()
		const event = { ...{ button: 0, pointerType: 'touch', pointerId: 7, clientX: 30, clientY: 30, isTrusted: true } }
		sortable.handlePointerDown({ ...event, currentTarget: document.createElement('div') } as unknown as PointerEvent, ITEMS[0])
		vi.advanceTimersByTime(DELAY)
		expect(root.setPointerCapture).toHaveBeenCalledWith(7)
	})

	it('Escape отменяет, клик после отмены подавлен до следующего нажатия', () => {
		const { options, sortable, element } = lifted()
		window.dispatchEvent(key('Escape'))
		expect(options.onCancel).toHaveBeenCalledTimes(1)
		vi.mocked(options.onCancel).mock.calls[0][1]()
		expect(sortable.consumeClick()).toBe(true)
		window.dispatchEvent(key('Escape'))
		expect(options.onCancel).toHaveBeenCalledTimes(1)
		element.dispatchEvent(touch('pointerdown', [30, 30]))
		expect(sortable.consumeClick()).toBe(false)
	})
})

describe('useSortable: прокрутка у края', () => {
	afterEach(() => {
		vi.useRealTimers()
		vi.restoreAllMocks()
	})

	it('пока указатель у края, окно прокручивается, а место под неподвижным указателем пересчитывается', () => {
		vi.useFakeTimers()
		let y = 0
		vi.spyOn(window, 'innerHeight', 'get').mockReturnValue(600)
		vi.spyOn(window, 'scrollY', 'get').mockImplementation(() => y)
		vi.spyOn(window, 'scrollBy').mockImplementation(((init: ScrollToOptions) => {
			y += init.top as number
		}) as typeof window.scrollBy)
		const options = sortableOptions({ hasEdgeScroll: true, dropPlace: vi.fn(() => (y ? 2 : 0)) })
		const { sortable } = mountSortable(options)
		const element = document.createElement('div')
		element.addEventListener('pointerdown', event => sortable.handlePointerDown(event as PointerEvent, ITEMS[0]))
		element.dispatchEvent(pointer('pointerdown', [300, 500]))
		window.dispatchEvent(pointer('pointermove', [300, 598]))
		expect(options.onPreview).not.toHaveBeenCalled()

		vi.advanceTimersToNextFrame()
		expect(y).toBeGreaterThan(0)
		expect(options.onPreview).toHaveBeenCalledWith('a', 2)
		expect(sortable.drag.value?.y).toBe(598)

		window.dispatchEvent(pointer('pointerup', [300, 598]))
		const stopped = y
		vi.advanceTimersToNextFrame()
		expect(y).toBe(stopped)
	})

	it('без hasEdgeScroll не прокручивает', () => {
		vi.useFakeTimers()
		const scrollBy = vi.spyOn(window, 'scrollBy').mockImplementation(() => undefined)
		const { sortable } = mountSortable(sortableOptions())
		const element = document.createElement('div')
		element.addEventListener('pointerdown', event => sortable.handlePointerDown(event as PointerEvent, ITEMS[0]))
		element.dispatchEvent(pointer('pointerdown', [0, 0]))
		window.dispatchEvent(pointer('pointermove', [0, 20]))
		vi.advanceTimersToNextFrame()
		expect(scrollBy).not.toHaveBeenCalled()
	})
})
