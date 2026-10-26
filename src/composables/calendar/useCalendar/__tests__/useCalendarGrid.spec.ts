import { mount } from '@vue/test-utils'
import { useCalendarGrid } from '../useCalendarGrid'
import { defineComponent, h, nextTick, ref } from 'vue'
import type { UseCalendarGridOptions } from '../types/useCalendarGrid.types'
import type { CalendarView, CalendarWeekday } from '../types/useCalendar.types'

type Grid = ReturnType<typeof useCalendarGrid>

function mountGrid(overrides: Partial<UseCalendarGridOptions> = {}) {
	const options: UseCalendarGridOptions = {
		currentMonth: ref(4),
		currentYear: ref(2025),
		currentView: ref<CalendarView>('days'),
		locale: () => 'ru',
		firstDayOfWeek: () => 1 as CalendarWeekday,
		...overrides,
	}
	let grid: Grid | undefined
	mount(
		defineComponent({
			setup() {
				grid = useCalendarGrid(options)
				return () => h('div')
			},
		}),
	)
	return { grid: grid as Grid, options }
}

const dayKey = (date: Date): string => `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`

describe('useCalendarGrid', () => {
	beforeEach(() => {
		vi.useFakeTimers()
		vi.setSystemTime(new Date(2025, 4, 15, 12, 0, 0))
	})

	afterEach(() => {
		vi.useRealTimers()
	})

	describe('Названия', () => {
		it('должен вернуть 12 месяцев и 7 дней недели языка', () => {
			const { grid } = mountGrid({ locale: () => 'en-US' })

			expect(grid.monthNames.value).toHaveLength(12)
			expect(grid.monthNames.value[0]).toBe('January')
			expect(grid.weekdayNames.value).toHaveLength(7)
			expect(grid.weekdayNames.value[0]).toBe('Sun')
		})

		it('должен начать неделю с понедельника при firstDayOfWeek = 1', () => {
			const { grid } = mountGrid({ locale: () => 'en-US' })

			expect(grid.orderedWeekdays.value).toEqual(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'])
		})

		it('должен начать неделю с воскресенья при firstDayOfWeek = 0', () => {
			const { grid } = mountGrid({ locale: () => 'en-US', firstDayOfWeek: () => 0 })

			expect(grid.orderedWeekdays.value[0]).toBe('Sun')
			expect(grid.orderedWeekdays.value[6]).toBe('Sat')
		})

		it('должен сменить названия при смене языка', async () => {
			const locale = ref('en-US')
			const { grid } = mountGrid({ locale: () => locale.value })
			const english = grid.monthNames.value[4]

			locale.value = 'ru'
			await nextTick()

			expect(grid.monthNames.value[4]).not.toBe(english)
			expect(grid.monthNames.value).toHaveLength(12)
		})
	})

	describe('Заголовок', () => {
		it('должен показать месяц и год в виде дней', () => {
			const { grid } = mountGrid({ locale: () => 'en-US' })

			expect(grid.headerTitle.value).toBe('May 2025')
		})

		it('должен показать год, когда showYear = true или не задан явно', () => {
			const { grid } = mountGrid({ locale: () => 'en-US', showYear: () => true })
			const { grid: gridUndefined } = mountGrid({ locale: () => 'en-US', showYear: () => undefined })

			expect(grid.headerTitle.value).toBe('May 2025')
			expect(gridUndefined.headerTitle.value).toBe('May 2025')
		})

		it('должен скрыть год при showYear = false (дейтпикер на несколько месяцев)', () => {
			const { grid } = mountGrid({ locale: () => 'en-US', showYear: () => false })

			expect(grid.headerTitle.value).toBe('May')
		})

		it('должен показать год в виде месяцев и диапазон лет в виде годов', async () => {
			const { grid, options } = mountGrid()

			options.currentView.value = 'months'
			await nextTick()
			expect(grid.headerTitle.value).toBe('2025')

			options.currentView.value = 'years'
			await nextTick()
			expect(grid.headerTitle.value).toBe('2020 – 2031')
		})
	})

	describe('Сетка дней', () => {
		it('должен построить 42 дня с хвостами соседних месяцев от понедельника', () => {
			const { grid } = mountGrid()
			const days = grid.calendarDays.value

			expect(days).toHaveLength(42)
			expect(dayKey(days[0])).toBe('2025-4-28')
			expect(dayKey(days[3])).toBe('2025-5-1')
			expect(dayKey(days[41])).toBe('2025-6-8')
		})

		it('должен перестроить сетку при смене месяца и первого дня недели', async () => {
			const firstDay = ref<CalendarWeekday>(1)
			const { grid, options } = mountGrid({ firstDayOfWeek: () => firstDay.value })

			options.currentMonth.value = 0
			options.currentYear.value = 2026
			firstDay.value = 0
			await nextTick()

			const days = grid.calendarDays.value
			expect(days).toHaveLength(42)
			expect(dayKey(days[0])).toBe('2025-12-28')
			expect(dayKey(days[4])).toBe('2026-1-1')
		})

		it('должен вернуть 12 лет вокруг текущего года', () => {
			const { grid } = mountGrid()

			expect(grid.yearRange.value).toEqual([2020, 2021, 2022, 2023, 2024, 2025, 2026, 2027, 2028, 2029, 2030, 2031])
		})

		it('должен вычислить номер ISO-недели по середине строки', () => {
			const { grid } = mountGrid()

			expect(grid.getRowWeekNumber(0)).toBe(18)
			expect(grid.getRowWeekNumber(7)).toBe(19)
			expect(grid.getRowWeekNumber(35)).toBe(23)
		})

		it('должен не выйти за конец сетки для строки у края', () => {
			const { grid } = mountGrid()

			expect(grid.getRowWeekNumber(40)).toBe(23)
		})
	})
})
