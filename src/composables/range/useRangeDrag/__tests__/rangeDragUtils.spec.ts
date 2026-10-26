import { keyTarget, nearestIndex, trackRatio } from '../rangeDragUtils'

const rect = { left: 100, right: 300, top: 50, bottom: 150, width: 200, height: 100 } as DOMRect

function touchEvent(clientX: number, clientY: number): TouchEvent {
	const event = new Event('touchmove') as TouchEvent
	Object.defineProperty(event, 'touches', { value: [{ clientX, clientY }] })
	return event
}

describe('rangeDragUtils', () => {
	describe('trackRatio', () => {
		it('у горизонтального трека считает долю слева направо', () => {
			expect(trackRatio(new MouseEvent('mousemove', { clientX: 150, clientY: 0 }), rect, { isVertical: false })).toBe(0.25)
		})

		it('в RTL считает долю справа налево', () => {
			expect(trackRatio(new MouseEvent('mousemove', { clientX: 150 }), rect, { isVertical: false, isRtl: true })).toBe(0.75)
		})

		it('у вертикального трека 0 — внизу, и берёт координаты касания', () => {
			expect(trackRatio(touchEvent(0, 125), rect, { isVertical: true })).toBe(0.25)
		})

		it('ограничивает долю диапазоном 0…1', () => {
			expect(trackRatio(touchEvent(500, 0), rect, { isVertical: false })).toBe(1)
			expect(trackRatio(touchEvent(0, 0), rect, { isVertical: false })).toBe(0)
		})
	})

	describe('nearestIndex', () => {
		it('возвращает ближайшую точку, при равенстве — первую', () => {
			expect(nearestIndex([10, 50, 90], 70)).toBe(1)
			expect(nearestIndex([10, 50, 90], 85)).toBe(2)
		})
	})

	describe('keyTarget', () => {
		const bounds = { min: 0, max: 100, step: 2 }

		it('Home и End ведут к границам, стрелки и PageUp/PageDown — на шаги', () => {
			expect(keyTarget('Home', 40, bounds)).toBe(0)
			expect(keyTarget('End', 40, bounds)).toBe(100)
			expect(keyTarget('ArrowLeft', 40, bounds)).toBe(38)
			expect(keyTarget('PageUp', 40, bounds)).toBe(60)
		})

		it('для другой клавиши возвращает null', () => {
			expect(keyTarget('Enter', 40, bounds)).toBeNull()
		})
	})
})
