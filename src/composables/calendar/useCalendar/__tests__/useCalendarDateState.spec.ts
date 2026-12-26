import { mount } from '@vue/test-utils'
import { defineComponent, h, ref } from 'vue'
import { useCalendarDateState } from '../useCalendarDateState'
import type { CalendarSelectionMode } from '../types/useCalendar.types'
import type { UseCalendarDateStateOptions } from '../types/useCalendarDateState.types'

type DateState = ReturnType<typeof useCalendarDateState>

function mountDateState(overrides: Partial<UseCalendarDateStateOptions> = {}) {
	const mode = ref<CalendarSelectionMode>('single')
	const options: UseCalendarDateStateOptions = {
		internalValue: ref<Date | null>(null),
		internalValueEnd: ref<Date | null>(null),
		internalSelectedDates: ref<Date[]>([]),
		currentMonth: ref(4),
		currentYear: ref(2025),
		selectionMode: () => mode.value,
		disabledDates: () => [],
		disabledWeekdays: () => [],
		minDate: () => null,
		maxDate: () => null,
		disableFrom: () => null,
		disableTo: () => null,
		highlights: () => [],
		weekends: () => null,
		...overrides,
	}
	let state: DateState | undefined
	mount(
		defineComponent({
			setup() {
				state = useCalendarDateState(options)
				return () => h('div')
			},
		}),
	)
	return { state: state as DateState, options, mode }
}

describe('useCalendarDateState', () => {
	beforeEach(() => {
		vi.useFakeTimers()
		vi.setSystemTime(new Date(2025, 4, 15, 12, 0, 0))
	})

	afterEach(() => {
		vi.useRealTimers()
	})

	describe('Сегодня и текущий месяц', () => {
		it('должен считать сегодняшним день по системным часам', () => {
			const { state } = mountDateState()

			expect(state.isToday(new Date(2025, 4, 15, 23, 59))).toBe(true)
			expect(state.isToday(new Date(2025, 4, 16))).toBe(false)
		})

		it('должен брать «сегодня» из опции today', () => {
			const { state } = mountDateState({ today: () => new Date(2024, 0, 1) })

			expect(state.isToday(new Date(2024, 0, 1))).toBe(true)
			expect(state.isToday(new Date(2025, 4, 15))).toBe(false)
		})

		it('должен брать системную дату, когда today возвращает undefined', () => {
			const { state } = mountDateState({ today: () => undefined })

			expect(state.isToday(new Date(2025, 4, 15))).toBe(true)
		})

		it('должен отличать дни показанного месяца от соседних и от того же месяца другого года', () => {
			const { state } = mountDateState()

			expect(state.isCurrentMonth(new Date(2025, 4, 31))).toBe(true)
			expect(state.isCurrentMonth(new Date(2025, 5, 1))).toBe(false)
			expect(state.isCurrentMonth(new Date(2024, 4, 10))).toBe(false)
		})
	})

	describe('Выбор', () => {
		it('не должен отмечать дни, пока ничего не выбрано', () => {
			const { state } = mountDateState()
			const day = new Date(2025, 4, 10)

			expect(state.isSelected(day)).toBe(false)
			expect(state.isInRange(day)).toBe(false)
			expect(state.isRangeStart(day)).toBe(false)
			expect(state.isRangeEnd(day)).toBe(false)
			expect(state.isOutOfRange(day)).toBe(false)
		})

		it('должен отметить выбранный день в одиночном режиме без признаков диапазона', () => {
			const { state, options } = mountDateState()
			options.internalValue.value = new Date(2025, 4, 10, 14, 30)

			expect(state.isSelected(new Date(2025, 4, 10))).toBe(true)
			expect(state.isSelected(new Date(2025, 4, 11))).toBe(false)
			expect(state.isRangeStart(new Date(2025, 4, 10))).toBe(false)
		})

		it('должен отметить дни из списка в режиме multiple', () => {
			const { state, options, mode } = mountDateState()
			mode.value = 'multiple'
			options.internalSelectedDates.value = [new Date(2025, 4, 3), new Date(2025, 4, 7)]

			expect(state.isSelected(new Date(2025, 4, 7))).toBe(true)
			expect(state.isSelected(new Date(2025, 4, 8))).toBe(false)
		})
	})

	describe('Диапазон', () => {
		function mountRange() {
			const mounted = mountDateState()
			mounted.mode.value = 'range'
			mounted.options.internalValue.value = new Date(2025, 4, 10, 9, 0)
			mounted.options.internalValueEnd.value = new Date(2025, 4, 20, 18, 0)
			return mounted
		}

		it('должен отметить начало и конец диапазона', () => {
			const { state } = mountRange()

			expect(state.isRangeStart(new Date(2025, 4, 10))).toBe(true)
			expect(state.isRangeStart(new Date(2025, 4, 20))).toBe(false)
			expect(state.isRangeEnd(new Date(2025, 4, 20))).toBe(true)
			expect(state.isRangeEnd(new Date(2025, 4, 10))).toBe(false)
			expect(state.isSelected(new Date(2025, 4, 20))).toBe(true)
		})

		it('должен считать внутри диапазона только дни между границами', () => {
			const { state } = mountRange()

			expect(state.isInRange(new Date(2025, 4, 15, 23, 0))).toBe(true)
			expect(state.isInRange(new Date(2025, 4, 10))).toBe(false)
			expect(state.isInRange(new Date(2025, 4, 20))).toBe(false)
			expect(state.isInRange(new Date(2025, 4, 25))).toBe(false)
		})

		it('должен отметить дни месяца вне диапазона', () => {
			const { state } = mountRange()

			expect(state.isOutOfRange(new Date(2025, 4, 25))).toBe(true)
			expect(state.isOutOfRange(new Date(2025, 4, 10))).toBe(false)
			expect(state.isOutOfRange(new Date(2025, 4, 15))).toBe(false)
			expect(state.isOutOfRange(new Date(2025, 5, 2))).toBe(false)
		})

		it('не должен отмечать дни вне диапазона, пока выбрано только начало', () => {
			const { state, options } = mountRange()
			options.internalValueEnd.value = null

			expect(state.isOutOfRange(new Date(2025, 4, 25))).toBe(false)
			expect(state.isInRange(new Date(2025, 4, 15))).toBe(false)
			expect(state.isRangeEnd(new Date(2025, 4, 20))).toBe(false)
		})

		it('должен отметить конец как выбранный, когда начала нет', () => {
			const { state, options } = mountRange()
			options.internalValue.value = null

			expect(state.isSelected(new Date(2025, 4, 20))).toBe(true)
			expect(state.isOutOfRange(new Date(2025, 4, 25))).toBe(false)
			expect(state.isInRange(new Date(2025, 4, 15))).toBe(false)
		})

		it('не должен отмечать начало, конец и дни вне диапазона в одиночном режиме', () => {
			const { state, mode } = mountRange()
			mode.value = 'single'

			expect(state.isRangeStart(new Date(2025, 4, 10))).toBe(false)
			expect(state.isRangeEnd(new Date(2025, 4, 20))).toBe(false)
			expect(state.isOutOfRange(new Date(2025, 4, 25))).toBe(false)
		})
	})

	describe('Отметки дней', () => {
		it('должен отключать дни по ограничениям и отмечать выходные и события', () => {
			const { state } = mountDateState({
				disabledDates: () => [new Date(2025, 4, 5)],
				minDate: () => new Date(2025, 4, 2),
				weekends: () => ({ days: [0, 6], holidays: [new Date(2025, 4, 9)] }),
				highlights: () => [
					{ date: new Date(2025, 4, 12), label: 'А' },
					{ date: new Date(2025, 4, 12), label: 'Б' },
				],
			})

			expect(state.isDayDisabled(new Date(2025, 4, 5))).toBe(true)
			expect(state.isDayDisabled(new Date(2025, 4, 1))).toBe(true)
			expect(state.isDayDisabled(new Date(2025, 4, 6))).toBe(false)
			expect(state.isWeekend(new Date(2025, 4, 10))).toBe(true)
			expect(state.isWeekend(new Date(2025, 4, 9))).toBe(true)
			expect(state.isWeekend(new Date(2025, 4, 8))).toBe(false)
			expect(state.getHighlight(new Date(2025, 4, 12))?.label).toBe('А')
			expect(state.getEvents(new Date(2025, 4, 12)).map(item => item.label)).toEqual(['А', 'Б'])
			expect(state.getEvents(new Date(2025, 4, 13))).toEqual([])
		})
	})
})
