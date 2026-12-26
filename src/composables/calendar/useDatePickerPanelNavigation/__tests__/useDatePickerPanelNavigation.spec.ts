import { mount } from '@vue/test-utils'
import { defineComponent, h, nextTick, reactive } from 'vue'
import { useDatePickerPanelNavigation } from '../useDatePickerPanelNavigation'

interface PanelState {
	isOpen: boolean
	modelValue?: Date | null
	modelValueEnd?: Date | null
	selectedDates?: Date[]
	monthsCount: number | string
}

type Navigation = ReturnType<typeof useDatePickerPanelNavigation>

function mountNavigation(initial: Partial<PanelState> = {}) {
	const state = reactive<PanelState>({
		isOpen: false,
		modelValue: null,
		modelValueEnd: null,
		selectedDates: [],
		monthsCount: 1,
		...initial,
	})
	let navigation: Navigation | undefined
	const wrapper = mount(
		defineComponent({
			setup() {
				navigation = useDatePickerPanelNavigation({
					isOpen: () => state.isOpen,
					modelValue: () => state.modelValue,
					modelValueEnd: () => state.modelValueEnd,
					selectedDates: () => state.selectedDates,
					monthsCount: () => state.monthsCount,
				})
				return () => h('div')
			},
		}),
	)
	return { state, nav: navigation as Navigation, wrapper }
}

function baseOf(nav: Navigation): [number, number, number] {
	const date = nav.currentBaseDate.value
	return [date.getFullYear(), date.getMonth(), date.getDate()]
}

describe('useDatePickerPanelNavigation', () => {
	beforeEach(() => {
		vi.useFakeTimers()
		vi.setSystemTime(new Date(2025, 4, 15, 12, 0, 0))
	})

	afterEach(() => {
		vi.useRealTimers()
	})

	describe('Базовая дата', () => {
		it('должен начать с первого числа текущего месяца, когда значения нет', () => {
			const { nav } = mountNavigation({ modelValue: undefined, modelValueEnd: undefined, selectedDates: undefined })

			expect(baseOf(nav)).toEqual([2025, 4, 1])
			expect(nav.displayYear.value).toBe('2025')
		})

		it('должен начать с месяца выбранной даты', () => {
			const { nav } = mountNavigation({ modelValue: new Date(2024, 1, 20) })

			expect(baseOf(nav)).toEqual([2024, 1, 1])
		})

		it('должен взять конец диапазона, если начала нет', () => {
			const { nav } = mountNavigation({ modelValueEnd: new Date(2023, 10, 5) })

			expect(baseOf(nav)).toEqual([2023, 10, 1])
		})

		it('должен взять первую из выбранных дат в режиме multiple', () => {
			const { nav } = mountNavigation({ selectedDates: [new Date(2026, 6, 9), new Date(2026, 8, 1)] })

			expect(baseOf(nav)).toEqual([2026, 6, 1])
		})

		it('должен вернуться к выбранной дате при открытии панели', async () => {
			const { state, nav } = mountNavigation({ modelValue: new Date(2025, 2, 10) })
			nav.handleNextRange()
			nav.handleNextRange()
			expect(baseOf(nav)).toEqual([2025, 4, 1])

			state.isOpen = true
			await nextTick()

			expect(baseOf(nav)).toEqual([2025, 2, 1])
		})

		it('должен перейти к новой дате, когда значение меняется при открытой панели', async () => {
			const { state, nav } = mountNavigation({ isOpen: true })

			state.modelValueEnd = new Date(2027, 0, 31)
			await nextTick()
			expect(baseOf(nav)).toEqual([2027, 0, 1])

			state.modelValue = new Date(2026, 11, 3)
			await nextTick()
			expect(baseOf(nav)).toEqual([2026, 11, 1])
		})

		it('должен реагировать на смену выбранных дат при открытой панели', async () => {
			const { state, nav } = mountNavigation({ isOpen: true })

			state.selectedDates = [new Date(2028, 3, 4)]
			await nextTick()

			expect(baseOf(nav)).toEqual([2028, 3, 1])
		})

		it('не должен менять базовую дату при смене значения, пока панель закрыта', async () => {
			const { state, nav } = mountNavigation()

			state.modelValue = new Date(2030, 7, 7)
			await nextTick()

			expect(baseOf(nav)).toEqual([2025, 4, 1])
		})

		it('должен сохранить навигацию при закрытии панели', async () => {
			const { state, nav } = mountNavigation({ isOpen: true })
			nav.handleNextYear()

			state.isOpen = false
			await nextTick()

			expect(baseOf(nav)).toEqual([2026, 4, 1])
		})
	})

	describe('Число месяцев и список месяцев', () => {
		it('должен показать один месяц по умолчанию', () => {
			const { nav } = mountNavigation()

			expect(nav.safeMonthsCount.value).toBe(1)
			expect(nav.monthItems.value).toEqual([{ key: '2025-4', month: 4, year: 2025 }])
		})

		it('должен показать несколько месяцев подряд с переходом через год', () => {
			const { nav } = mountNavigation({ modelValue: new Date(2025, 10, 10), monthsCount: 3 })

			expect(nav.safeMonthsCount.value).toBe(3)
			expect(nav.monthItems.value.map(item => item.key)).toEqual(['2025-10', '2025-11', '2026-0'])
			expect(nav.displayYear.value).toBe('2025 - 2026')
		})

		it('должен свести некорректное число месяцев к одному и округлить дробное', async () => {
			const { state, nav } = mountNavigation({ monthsCount: '2' })
			expect(nav.safeMonthsCount.value).toBe(1)

			state.monthsCount = 0
			await nextTick()
			expect(nav.safeMonthsCount.value).toBe(1)

			state.monthsCount = 2.7
			await nextTick()
			expect(nav.safeMonthsCount.value).toBe(2)
			expect(nav.monthItems.value).toHaveLength(2)
		})
	})

	describe('Переключение', () => {
		it('должен листать диапазон на число показанных месяцев', () => {
			const { nav } = mountNavigation({ modelValue: new Date(2025, 0, 10), monthsCount: 2 })

			nav.handleNextRange()
			expect(baseOf(nav)).toEqual([2025, 2, 1])

			nav.handlePrevRange()
			nav.handlePrevRange()
			expect(baseOf(nav)).toEqual([2024, 10, 1])
			expect(nav.displayYear.value).toBe('2024')
		})

		it('должен листать по годам, сохраняя месяц', () => {
			const { nav } = mountNavigation({ modelValue: new Date(2025, 6, 10) })

			nav.handleNextYear()
			expect(baseOf(nav)).toEqual([2026, 6, 1])

			nav.handlePrevYear()
			nav.handlePrevYear()
			expect(baseOf(nav)).toEqual([2024, 6, 1])
		})

		it('должен выбрать месяц во втором календаре так, чтобы он показал этот месяц', () => {
			const { nav } = mountNavigation({ modelValue: new Date(2025, 0, 10), monthsCount: 2 })

			nav.handleMonthChange(8, 1)

			expect(nav.monthItems.value.map(item => item.month)).toEqual([7, 8])
			expect(baseOf(nav)).toEqual([2025, 7, 1])
		})

		it('должен выбрать год в календаре так, чтобы он показал этот год', () => {
			const { nav } = mountNavigation({ modelValue: new Date(2025, 11, 10), monthsCount: 2 })

			nav.handleYearChange(2030, 1)

			expect(nav.monthItems.value.map(item => item.year)).toEqual([2029, 2030])
			expect(nav.displayYear.value).toBe('2029 - 2030')
		})
	})
})
