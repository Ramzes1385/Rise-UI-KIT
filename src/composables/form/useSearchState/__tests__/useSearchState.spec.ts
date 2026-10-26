import { mount } from '@vue/test-utils'
import { useSearchState } from '../useSearchState'
import { defineComponent, nextTick, ref } from 'vue'
import type { UseSearchStateOptions } from '../types/useSearchState.types'
import type { SearchMode, SearchResult } from '@components/BaseSearch/types/BaseSearch.types'

const RESULTS: SearchResult[] = [
	{ id: 1, title: 'Москва', description: 'Столица' },
	{ id: 2, title: 'Мурманск' },
	{ id: 3, title: 'Казань', description: 'Город на Волге' },
]

interface SetupConfig {
	modelValue?: string
	mode?: SearchMode
	results?: SearchResult[]
	isRemote?: boolean
	isInstant?: boolean
	isAutofocus?: boolean
	hasRemoteOption?: boolean
	hasExternalChange?: boolean
}

function setup(config: SetupConfig = {}) {
	const modelValue = ref(config.modelValue ?? '')
	const mode = ref<SearchMode>(config.mode ?? 'default')
	const results = ref<SearchResult[]>(config.results ?? RESULTS)
	const isInstant = ref(config.isInstant ?? true)
	const emit = { search: vi.fn(), select: vi.fn(), updateModelValue: vi.fn(), clear: vi.fn() }
	const focusActiveInput = vi.fn()
	const closeOverlay = vi.fn()
	const onExternalChange = vi.fn()
	const options: UseSearchStateOptions = {
		modelValue: () => modelValue.value,
		mode: () => mode.value,
		results: () => results.value,
		isInstant: () => isInstant.value,
		debounceMs: () => 300,
		maxResults: () => 2,
		isAutofocus: () => config.isAutofocus ?? false,
		emit,
		focusActiveInput,
		closeOverlay,
	}
	if (config.hasRemoteOption !== false) options.isRemote = () => config.isRemote ?? false
	if (config.hasExternalChange !== false) options.onExternalChange = onExternalChange

	let state!: ReturnType<typeof useSearchState>
	const wrapper = mount(
		defineComponent({
			setup() {
				state = useSearchState(options)
				return () => null
			},
		}),
	)
	return { state, wrapper, modelValue, mode, results, isInstant, emit, focusActiveInput, closeOverlay, onExternalChange }
}

function key(name: string, init: KeyboardEventInit = {}): KeyboardEvent {
	return new KeyboardEvent('keydown', { key: name, cancelable: true, ...init })
}

describe('useSearchState', () => {
	beforeEach(() => vi.useFakeTimers())
	afterEach(() => vi.useRealTimers())

	describe('начальное состояние и фокус', () => {
		it('берёт запрос из modelValue, список закрыт', () => {
			const { state } = setup({ modelValue: 'мос' })
			expect(state.query.value).toBe('мос')
			expect(state.isOpen.value).toBe(false)
			expect(state.highlightedIndex.value).toBe(-1)
		})

		it('автофокус в обычном режиме ставит фокус после nextTick', async () => {
			const { focusActiveInput } = setup({ isAutofocus: true })
			expect(focusActiveInput).not.toHaveBeenCalled()
			await nextTick()
			expect(focusActiveInput).toHaveBeenCalledTimes(1)
		})

		it('автофокус не срабатывает в модальном режиме и без isAutofocus', async () => {
			const modal = setup({ isAutofocus: true, mode: 'modal' })
			const plain = setup()
			await nextTick()
			expect(modal.focusActiveInput).not.toHaveBeenCalled()
			expect(plain.focusActiveInput).not.toHaveBeenCalled()
		})

		it('фокус открывает список при непустом запросе, blur закрывает', () => {
			const { state } = setup({ modelValue: 'м' })
			state.handleFocus()
			expect(state.isOpen.value).toBe(true)
			state.handleBlur()
			expect(state.isOpen.value).toBe(false)
		})

		it('запись false в isOpen закрывает список и сбрасывает подсветку', () => {
			const { state } = setup()
			state.handleInput('м')
			state.handleKeydown(key('ArrowDown'))
			expect(state.highlightedIndex.value).toBe(0)
			state.isOpen.value = false
			expect(state.isOpen.value).toBe(false)
			expect(state.highlightedIndex.value).toBe(-1)
		})
	})

	describe('фильтрация результатов', () => {
		it('пустой запрос — пусто', () => {
			const { state } = setup()
			expect(state.visibleResults.value).toEqual([])
		})

		it('ищет по заголовку и описанию без учёта регистра и ограничивает maxResults', () => {
			const { state } = setup()
			state.handleInput('М')
			expect(state.visibleResults.value.map(item => item.id)).toEqual([1, 2])
			state.handleInput('волге')
			expect(state.visibleResults.value.map(item => item.id)).toEqual([3])
			state.handleInput('ничего')
			expect(state.visibleResults.value).toEqual([])
		})

		it('серверные результаты не фильтруются повторно, только обрезаются', () => {
			const { state } = setup({ isRemote: true })
			state.handleInput('xyz')
			expect(state.visibleResults.value.map(item => item.id)).toEqual([1, 2])
		})

		it('без опции isRemote фильтрует на клиенте', () => {
			const { state } = setup({ hasRemoteOption: false })
			state.handleInput('каз')
			expect(state.visibleResults.value.map(item => item.id)).toEqual([3])
		})
	})

	describe('ввод и debounce', () => {
		it('мгновенный режим: сообщает о вводе и ищет после паузы', () => {
			const { state, emit } = setup()
			state.handleInput('мо')
			expect(state.query.value).toBe('мо')
			expect(emit.updateModelValue).toHaveBeenCalledWith('мо')
			expect(state.isOpen.value).toBe(true)
			vi.advanceTimersByTime(299)
			expect(emit.search).not.toHaveBeenCalled()
			vi.advanceTimersByTime(1)
			expect(emit.search).toHaveBeenCalledWith('мо')
		})

		it('новый ввод отменяет прежний отложенный поиск', () => {
			const { state, emit } = setup()
			state.handleInput('м')
			vi.advanceTimersByTime(200)
			state.handleInput('мо')
			vi.advanceTimersByTime(300)
			expect(emit.search).toHaveBeenCalledTimes(1)
			expect(emit.search).toHaveBeenCalledWith('мо')
		})

		it('пустой ввод не запускает поиск', () => {
			const { state, emit } = setup()
			state.handleInput('')
			vi.advanceTimersByTime(300)
			expect(emit.search).not.toHaveBeenCalled()
		})

		it('без мгновенного режима ввод не ищет и не показывает список', () => {
			const { state, emit } = setup({ isInstant: false })
			state.handleInput('мо')
			vi.advanceTimersByTime(300)
			expect(emit.search).not.toHaveBeenCalled()
			expect(state.shouldShowResults.value).toBe(false)
			expect(state.isOpen.value).toBe(false)
		})

		it('ввод сбрасывает подсветку', () => {
			const { state } = setup()
			state.handleInput('м')
			state.handleKeydown(key('ArrowDown'))
			state.handleInput('мо')
			expect(state.highlightedIndex.value).toBe(-1)
		})

		it('размонтирование отменяет отложенный поиск', () => {
			const { state, wrapper, emit } = setup()
			state.handleInput('мо')
			wrapper.unmount()
			vi.advanceTimersByTime(300)
			expect(emit.search).not.toHaveBeenCalled()
		})
	})

	describe('клавиатура', () => {
		it('Enter без подсветки запускает поиск сразу и отменяет отложенный', () => {
			const { state, emit } = setup({ isInstant: false })
			state.handleInput('мо')
			const e = key('Enter')
			state.handleKeydown(e)
			expect(e.defaultPrevented).toBe(true)
			expect(emit.search).toHaveBeenCalledWith('мо')
			expect(state.shouldShowResults.value).toBe(true)
			expect(state.isOpen.value).toBe(true)
		})

		it('Enter в мгновенном режиме отменяет отложенный поиск', () => {
			const { state, emit } = setup()
			state.handleInput('мо')
			state.handleKeydown(key('Enter'))
			vi.advanceTimersByTime(300)
			expect(emit.search).toHaveBeenCalledTimes(1)
		})

		it('стрелки двигают подсветку, Enter выбирает пункт', () => {
			const { state, emit, closeOverlay } = setup()
			state.handleInput('м')
			state.handleKeydown(key('ArrowDown'))
			state.handleKeydown(key('ArrowDown'))
			state.handleKeydown(key('ArrowUp'))
			expect(state.highlightedIndex.value).toBe(0)
			state.handleKeydown(key('Enter'))
			expect(emit.select).toHaveBeenCalledWith(RESULTS[0])
			expect(emit.updateModelValue).toHaveBeenLastCalledWith('Москва')
			expect(state.query.value).toBe('Москва')
			expect(state.isOpen.value).toBe(false)
			expect(closeOverlay).not.toHaveBeenCalled()
		})

		it('клавиши во время IME-ввода игнорируются', () => {
			const { state, emit } = setup()
			state.handleInput('мо')
			state.handleKeydown(key('Enter', { isComposing: true }))
			state.handleKeydown(key('ArrowDown', { isComposing: true }))
			expect(emit.search).not.toHaveBeenCalled()
			expect(state.highlightedIndex.value).toBe(-1)
		})

		it('Escape в модальном режиме закрывает окно', () => {
			const { state, closeOverlay } = setup({ mode: 'modal' })
			state.handleInput('м')
			state.handleKeydown(key('Escape'))
			expect(closeOverlay).toHaveBeenCalledTimes(1)
		})

		it('Escape в обычном режиме окно не закрывает', () => {
			const { state, closeOverlay } = setup()
			state.handleInput('м')
			state.handleKeydown(key('Escape'))
			expect(closeOverlay).not.toHaveBeenCalled()
		})

		it('стрелка при закрытом списке открывает его снова в мгновенном режиме', () => {
			const { state } = setup()
			state.handleInput('м')
			state.handleBlur()
			const e = key('ArrowDown')
			state.handleKeydown(e)
			expect(e.defaultPrevented).toBe(true)
			expect(state.isOpen.value).toBe(true)
			expect(state.highlightedIndex.value).toBe(-1)
		})

		it('стрелка открывает список после поиска по Enter', () => {
			const { state } = setup({ isInstant: false })
			state.handleInput('м')
			state.handleKeydown(key('Enter'))
			state.handleClose()
			const e = key('ArrowUp')
			state.handleKeydown(e)
			expect(e.defaultPrevented).toBe(true)
			expect(state.isOpen.value).toBe(true)
		})

		it('стрелка без запущенного поиска не перехватывается', () => {
			const { state } = setup({ isInstant: false })
			state.handleInput('м')
			const e = key('ArrowDown')
			state.handleKeydown(e)
			expect(e.defaultPrevented).toBe(false)
			expect(state.isOpen.value).toBe(false)
		})

		it('стрелка и Enter при пустом запросе ничего не делают', () => {
			const { state, emit } = setup()
			const arrow = key('ArrowDown')
			const enter = key('Enter')
			state.handleKeydown(arrow)
			state.handleKeydown(enter)
			expect(arrow.defaultPrevented).toBe(false)
			expect(enter.defaultPrevented).toBe(false)
			expect(emit.search).not.toHaveBeenCalled()
			expect(state.isOpen.value).toBe(false)
		})
	})

	describe('выбор, очистка, закрытие', () => {
		it('выбор в боковой панели закрывает её и отменяет отложенный поиск', () => {
			const { state, emit, closeOverlay } = setup({ mode: 'sidebar' })
			state.handleInput('м')
			state.handleSelect(RESULTS[1])
			vi.advanceTimersByTime(300)
			expect(emit.search).not.toHaveBeenCalled()
			expect(emit.select).toHaveBeenCalledWith(RESULTS[1])
			expect(state.query.value).toBe('Мурманск')
			expect(closeOverlay).toHaveBeenCalledTimes(1)
		})

		it('очистка стирает запрос, сообщает об этом и возвращает фокус', () => {
			const { state, emit, focusActiveInput } = setup()
			state.handleInput('мо')
			state.handleClear()
			vi.advanceTimersByTime(300)
			expect(state.query.value).toBe('')
			expect(emit.updateModelValue).toHaveBeenLastCalledWith('')
			expect(emit.clear).toHaveBeenCalledTimes(1)
			expect(emit.search).not.toHaveBeenCalled()
			expect(focusActiveInput).toHaveBeenCalledTimes(1)
		})

		it('закрытие оверлея сбрасывает подсветку', () => {
			const { state } = setup({ mode: 'modal' })
			state.handleInput('м')
			state.handleKeydown(key('ArrowDown'))
			state.handleOverlayClose()
			expect(state.highlightedIndex.value).toBe(-1)
		})
	})

	describe('смена набора результатов', () => {
		it('тот же набор id сохраняет подсветку', async () => {
			const { state, results } = setup()
			state.handleInput('м')
			await nextTick()
			state.handleKeydown(key('ArrowDown'))
			results.value = RESULTS.map(item => ({ ...item, description: `${item.description ?? ''}!` }))
			await nextTick()
			expect(state.highlightedIndex.value).toBe(0)
		})

		it('другой набор id той же длины сбрасывает подсветку', async () => {
			const { state, results } = setup()
			state.handleInput('м')
			await nextTick()
			state.handleKeydown(key('ArrowDown'))
			results.value = [
				{ id: 10, title: 'Минск' },
				{ id: 11, title: 'Мадрид' },
			]
			await nextTick()
			expect(state.highlightedIndex.value).toBe(-1)
		})

		it('набор другой длины сбрасывает подсветку', async () => {
			const { state, results } = setup()
			state.handleInput('м')
			await nextTick()
			state.handleKeydown(key('ArrowDown'))
			results.value = [{ id: 1, title: 'Москва' }]
			await nextTick()
			expect(state.highlightedIndex.value).toBe(-1)
		})
	})

	describe('внешняя смена modelValue', () => {
		it('подставляет новое значение, отменяет поиск и сообщает источнику', async () => {
			const { state, modelValue, emit, onExternalChange } = setup()
			state.handleInput('м')
			state.handleKeydown(key('ArrowDown'))
			modelValue.value = 'Казань'
			await nextTick()
			vi.advanceTimersByTime(300)
			expect(state.query.value).toBe('Казань')
			expect(state.highlightedIndex.value).toBe(-1)
			expect(emit.search).not.toHaveBeenCalled()
			expect(onExternalChange).toHaveBeenCalledTimes(1)
		})

		it('эхо собственного ввода ничего не сбрасывает', async () => {
			const { state, modelValue, emit, onExternalChange } = setup()
			state.handleInput('мо')
			modelValue.value = 'мо'
			await nextTick()
			vi.advanceTimersByTime(300)
			expect(emit.search).toHaveBeenCalledWith('мо')
			expect(onExternalChange).not.toHaveBeenCalled()
		})

		it('работает без onExternalChange', async () => {
			const { state, modelValue } = setup({ hasExternalChange: false })
			modelValue.value = 'Москва'
			await nextTick()
			expect(state.query.value).toBe('Москва')
		})
	})

	it('в модальном режиме список показан без фокуса: стрелка двигает подсветку', () => {
		const { state } = setup({ mode: 'modal' })
		state.handleInput('м')
		state.handleBlur()
		state.handleKeydown(key('ArrowDown'))
		expect(state.highlightedIndex.value).toBe(0)
	})
})
