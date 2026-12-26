import { mount } from '@vue/test-utils'
import { defineComponent, h, ref } from 'vue'
import { useCalendarPopover } from '../useCalendarPopover'
import type { CalendarHighlight } from '@components/BaseCalendar/types/BaseCalendar.types'
import type { UseCalendarPopoverOptions, UseCalendarPopoverReturn } from '../types/useCalendarPopover.types'

const sameDay = (a: Date, b: Date): boolean =>
	a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()

const HIGHLIGHTS: CalendarHighlight[] = [
	{ date: new Date(2025, 4, 10), color: 'red', label: 'Встреча' },
	{ date: new Date(2025, 4, 10), color: 'blue', label: 'Созвон' },
	{ date: new Date(2025, 4, 12), color: 'green', label: 'Отпуск' },
]

function createOptions(overrides: Partial<UseCalendarPopoverOptions> = {}): UseCalendarPopoverOptions {
	return {
		getEvents: date => HIGHLIGHTS.filter(item => sameDay(new Date(item.date), date)),
		isCurrentMonth: date => date.getMonth() === 4,
		isToday: date => sameDay(date, new Date(2025, 4, 15)),
		isSelected: date => sameDay(date, new Date(2025, 4, 10)),
		isInRange: date => date.getDate() > 10 && date.getDate() < 20,
		isWeekend: date => date.getDay() === 0 || date.getDay() === 6,
		isDayDisabled: date => sameDay(date, new Date(2025, 4, 1)),
		isRangeStart: date => date.getDate() === 10,
		isRangeEnd: date => date.getDate() === 20,
		isOutOfRange: date => date.getDate() > 20,
		...overrides,
	}
}

function mountPopover(options: UseCalendarPopoverOptions = createOptions()): UseCalendarPopoverReturn {
	let result: UseCalendarPopoverReturn | undefined
	mount(
		defineComponent({
			setup() {
				result = useCalendarPopover(options)
				return () => h('div')
			},
		}),
	)
	return result as UseCalendarPopoverReturn
}

describe('useCalendarPopover', () => {
	beforeEach(() => {
		vi.useFakeTimers()
		vi.setSystemTime(new Date(2025, 4, 15, 12, 0, 0))
	})

	afterEach(() => {
		vi.useRealTimers()
	})

	describe('Поповер дня', () => {
		it('должен быть закрыт по умолчанию: нет даты, стилей и событий', () => {
			const popover = mountPopover()

			expect(popover.popoverDate.value).toBeNull()
			expect(popover.popoverStyle.value).toEqual({})
			expect(popover.popoverHighlights.value).toEqual([])
		})

		it('должен показать события выбранного дня, когда поповер открыт', () => {
			const popover = mountPopover()

			popover.popoverDate.value = new Date(2025, 4, 10)

			expect(popover.popoverHighlights.value.map(item => item.label)).toEqual(['Встреча', 'Созвон'])
		})

		it('должен вернуть пустой список для дня без событий', () => {
			const popover = mountPopover()

			popover.popoverDate.value = new Date(2025, 4, 11)

			expect(popover.popoverHighlights.value).toEqual([])
		})

		it('должен закрыться и очистить события после closePopover', () => {
			const popover = mountPopover()
			popover.popoverDate.value = new Date(2025, 4, 12)
			popover.popoverStyle.value = { top: '10px', left: '20px' }

			popover.closePopover()

			expect(popover.popoverDate.value).toBeNull()
			expect(popover.popoverHighlights.value).toEqual([])
		})

		it('должен хранить стили позиционирования, заданные компонентом', () => {
			const popover = mountPopover()

			popover.popoverStyle.value = { top: '10px', left: '20px' }

			expect(popover.popoverStyle.value).toEqual({ top: '10px', left: '20px' })
		})

		it('должен пересчитать события при изменении списка событий', () => {
			const events = ref<CalendarHighlight[]>([])
			const popover = mountPopover(createOptions({ getEvents: () => events.value }))
			popover.popoverDate.value = new Date(2025, 4, 3)

			expect(popover.popoverHighlights.value).toEqual([])

			events.value = [{ date: new Date(2025, 4, 3), label: 'Новое' }]

			expect(popover.popoverHighlights.value).toEqual([{ date: new Date(2025, 4, 3), label: 'Новое' }])
		})
	})

	describe('Классы дня', () => {
		it('должен отметить выбранный день начала диапазона текущего месяца', () => {
			const popover = mountPopover()

			expect(popover.dayClasses(new Date(2025, 4, 10), false)).toEqual({
				'base-calendar__day--other': false,
				'base-calendar__day--today': false,
				'base-calendar__day--selected': true,
				'base-calendar__day--range': false,
				'base-calendar__day--weekend': true,
				'base-calendar__day--disabled': false,
				'base-calendar__day--start': true,
				'base-calendar__day--end': false,
				'base-calendar__day--out-of-range': false,
				'base-calendar__day--custom': false,
			})
		})

		it('должен отметить сегодняшний день внутри диапазона', () => {
			const popover = mountPopover()

			const classes = popover.dayClasses(new Date(2025, 4, 15), false)

			expect(classes['base-calendar__day--today']).toBe(true)
			expect(classes['base-calendar__day--range']).toBe(true)
			expect(classes['base-calendar__day--weekend']).toBe(false)
		})

		it('должен отметить конец диапазона и дни за ним', () => {
			const popover = mountPopover()

			expect(popover.dayClasses(new Date(2025, 4, 20), false)['base-calendar__day--end']).toBe(true)
			expect(popover.dayClasses(new Date(2025, 4, 25), false)['base-calendar__day--out-of-range']).toBe(true)
		})

		it('должен отметить отключённый день и день с пользовательским слотом', () => {
			const popover = mountPopover()

			const classes = popover.dayClasses(new Date(2025, 4, 1), true)

			expect(classes['base-calendar__day--disabled']).toBe(true)
			expect(classes['base-calendar__day--custom']).toBe(true)
		})

		it('не должен отмечать выбор и диапазон для дня соседнего месяца', () => {
			const popover = mountPopover(
				createOptions({
					isSelected: () => true,
					isInRange: () => true,
					isRangeStart: () => true,
					isRangeEnd: () => true,
					isOutOfRange: () => true,
				}),
			)

			const classes = popover.dayClasses(new Date(2025, 5, 10), false)

			expect(classes).toMatchObject({
				'base-calendar__day--other': true,
				'base-calendar__day--selected': false,
				'base-calendar__day--range': false,
				'base-calendar__day--start': false,
				'base-calendar__day--end': false,
				'base-calendar__day--out-of-range': false,
			})
		})
	})
})
