import '@testing-library/jest-dom/vitest'
import { h } from 'vue'
import { nextTick } from 'vue'
import { mount } from '@vue/test-utils'
import { UI_TEXT } from '@/locales/messages'
import BaseSearch from '../ui/BaseSearch.vue'
import { BaseForm } from '@components/BaseForm'
import userEvent from '@testing-library/user-event'
import { fireEvent, render, screen, waitFor } from '@testing-library/vue'

vi.mock('@composables/overlay/useClickOutside', () => ({ useClickOutside: vi.fn() }))
vi.mock('@composables/overlay/useEscapeKey', () => ({ useEscapeKey: vi.fn() }))
vi.mock('@composables/overlay/useScrollLock', () => ({ useScrollLock: () => ({ lock: vi.fn(), unlock: vi.fn() }) }))

describe('BaseSearch integration', () => {
	it('должен эмитить update:modelValue при вводе', async () => {
		const user = userEvent.setup()
		const { emitted } = render(BaseSearch, {
			props: { modelValue: '' },
		})

		const input = screen.getByPlaceholderText('Поиск...')
		await user.type(input, 'test')

		expect(emitted()).toHaveProperty('update:modelValue')
		expect(emitted()['update:modelValue']).toContainEqual(['t'])
		expect(emitted()['update:modelValue']).toContainEqual(['te'])
	})

	it('должен эмитить clear при клике на кнопку очистки', async () => {
		const user = userEvent.setup()
		const { emitted } = render(BaseSearch, {
			props: { modelValue: 'some text', hasClear: true },
		})

		const clearBtn = document.querySelector('.base-search__clear')!
		await user.click(clearBtn)

		expect(emitted()).toHaveProperty('clear')
		expect(emitted()['update:modelValue']).toContainEqual([''])
	})

	describe('поле и доступность', () => {
		it('имя поля — текст плейсхолдера (визуально скрытая подпись), и после ввода запроса', () => {
			render(BaseSearch, { props: { modelValue: 'закат', placeholder: 'Поиск картин' } })

			expect(screen.getByRole('combobox', { name: 'Поиск картин' })).toHaveValue('закат')
		})

		it('кнопка очистки названа «Очистить» и не встаёт в порядок Tab', () => {
			render(BaseSearch, { props: { modelValue: 'закат' } })

			expect(screen.getByRole('button', { name: 'Очистить' })).toHaveAttribute('tabindex', '-1')
		})

		it('без иконки у поля нет отступа под префикс', () => {
			const { container } = render(BaseSearch, { props: { hasIcon: false } })

			expect(container.querySelector('.base-input')).not.toHaveClass('base-input--has-prefix')
		})
	})

	describe('результаты', () => {
		const RESULTS = [
			{ id: 1, title: 'Закат в горах', description: 'Картина о закате' },
			{ id: 2, title: 'Весенний сад' },
		]

		it('выделяет совпадения с запросом в названии и описании без учёта регистра', async () => {
			const user = userEvent.setup()
			render(BaseSearch, { props: { modelValue: 'закат', results: RESULTS } })

			await user.click(screen.getByRole('combobox'))
			const marks = Array.from(document.querySelectorAll('.base-search__result mark')).map(mark => mark.textContent)
			expect(marks).toEqual(['Закат', 'закат'])
			expect(document.querySelector('.base-search__result-title')).toHaveTextContent('Закат в горах')
		})

		it('при загрузке без результатов показывает строку «Загрузка...», с результатами — нет', async () => {
			const user = userEvent.setup()
			const { rerender } = render(BaseSearch, { props: { modelValue: 'закат', results: [], isRemote: true, isLoading: true } })

			await user.click(screen.getByRole('combobox'))
			expect(screen.getByText(UI_TEXT.LOADING)).toBeInTheDocument()

			await rerender({ modelValue: 'закат', results: RESULTS, isRemote: true, isLoading: true })
			expect(screen.queryByText(UI_TEXT.LOADING)).not.toBeInTheDocument()
		})
	})

	it('текст, у которого нижний регистр другой длины, показывается без выделения', async () => {
		const user = userEvent.setup()
		render(BaseSearch, { props: { modelValue: 'стамбул', results: [{ id: 1, title: 'İstanbul' }], isRemote: true } })

		await user.click(screen.getByRole('combobox'))
		expect(document.querySelector('.base-search__result-title')).toHaveTextContent('İstanbul')
		expect(document.querySelector('.base-search__match')).not.toBeInTheDocument()
	})

	describe('combobox и список результатов (APG)', () => {
		const RESULTS = [
			{ id: 1, title: 'Закат в горах' },
			{ id: 2, title: 'Закат над морем' },
		]

		it('поле — combobox со списком: aria-expanded, aria-controls, aria-activedescendant следует за подсветкой', async () => {
			const user = userEvent.setup()
			render(BaseSearch, { props: { modelValue: 'закат', results: RESULTS, placeholder: 'Поиск картин' } })
			const field = screen.getByRole('combobox', { name: 'Поиск картин' })
			expect(field).toHaveAttribute('aria-autocomplete', 'list')
			expect(field).toHaveAttribute('aria-expanded', 'false')

			await user.click(field)
			const listbox = screen.getByRole('listbox', { name: 'Поиск картин' })
			expect(field).toHaveAttribute('aria-expanded', 'true')
			expect(field).toHaveAttribute('aria-controls', listbox.id)
			const options = screen.getAllByRole('option')
			expect(options).toHaveLength(2)
			expect(field).not.toHaveAttribute('aria-activedescendant')

			await user.keyboard('{ArrowDown}')
			expect(field).toHaveAttribute('aria-activedescendant', options[0].id)
			expect(options[0]).toHaveAttribute('aria-selected', 'true')
			expect(options[1]).toHaveAttribute('aria-selected', 'false')
		})

		it('статус для скринридера: число результатов, «Ничего не найдено», пусто при загрузке и без запроса', async () => {
			const { rerender } = render(BaseSearch, { props: { modelValue: 'закат', results: RESULTS } })
			const status = () => document.querySelector('.base-search__live')
			expect(status()).toHaveAttribute('role', 'status')
			expect(status()).toHaveTextContent('Найдено 2 результата')

			await rerender({ modelValue: 'рассвет', results: RESULTS })
			expect(status()).toHaveTextContent(UI_TEXT.NO_RESULTS)

			await rerender({ modelValue: 'закат', results: RESULTS, isLoading: true })
			expect(status()).toBeEmptyDOMElement()

			await rerender({ modelValue: '', results: RESULTS, isLoading: false })
			expect(status()).toBeEmptyDOMElement()
		})

		it('в окне поиска поле окна — combobox, результаты — listbox', async () => {
			const user = userEvent.setup()
			render(BaseSearch, { props: { mode: 'modal', modelValue: '', results: RESULTS, placeholder: 'Поиск по проекту' } })

			await user.click(screen.getByRole('textbox', { name: 'Поиск по проекту' }))
			const field = screen.getByRole('combobox', { name: 'Поиск по проекту' })
			expect(field).toHaveAttribute('aria-expanded', 'false')
			await user.type(field, 'закат')

			const listbox = screen.getByRole('listbox')
			expect(field).toHaveAttribute('aria-expanded', 'true')
			expect(field).toHaveAttribute('aria-controls', listbox.id)
			expect(document.querySelector('.base-search__live')).toHaveTextContent('Найдено 2 результата')
		})
	})

	describe('режим modal', () => {
		it('окно поиска — диалог «Поиск» с кнопкой «Закрыть»; класс подложки из customClass', async () => {
			const user = userEvent.setup()
			render(BaseSearch, {
				props: { mode: 'modal', placeholder: 'Поиск по проекту', customClass: { modalOverlay: 'custom-overlay' } },
			})

			await user.click(screen.getByRole('textbox', { name: 'Поиск по проекту' }))
			const dialog = screen.getByRole('dialog', { name: 'Поиск' })
			expect(dialog.parentElement).toHaveClass('base-search__modal-overlay', 'custom-overlay')

			await user.click(screen.getByRole('button', { name: 'Закрыть' }))
			expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
		})

		it('закрытие возвращает фокус на поле-триггер, окно не открывается снова', async () => {
			const user = userEvent.setup()
			render(BaseSearch, { props: { mode: 'modal', placeholder: 'Поиск по проекту' } })

			const trigger = screen.getByRole('textbox', { name: 'Поиск по проекту' })
			await user.click(trigger)
			expect(screen.getByRole('dialog', { name: 'Поиск' })).toHaveAttribute('aria-modal', 'true')
			await user.click(screen.getByRole('button', { name: 'Закрыть' }))

			await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
			expect(trigger).toHaveFocus()
		})

		it('защита от повторного открытия снимается после возврата фокуса: следующий фокус открывает окно', async () => {
			const user = userEvent.setup()
			render(BaseSearch, { props: { mode: 'modal', placeholder: 'Поиск по проекту' } })
			const trigger = screen.getByRole('textbox', { name: 'Поиск по проекту' })
			await user.click(trigger)
			await user.click(screen.getByRole('button', { name: 'Закрыть' }))
			await waitFor(() => expect(trigger).toHaveFocus())
			expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

			await fireEvent.blur(trigger)
			await fireEvent.focus(trigger)
			expect(await screen.findByRole('dialog')).toBeInTheDocument()
		})

		it('если фокус не вернулся, защита держится дольше одного тика и снимается по таймеру', async () => {
			vi.useFakeTimers()
			const wrapper = mount(BaseSearch, { props: { mode: 'modal', placeholder: 'Поиск по проекту' }, attachTo: document.body })
			const overlay = wrapper.findComponent({ name: 'BaseSearchOverlay' })
			const trigger = wrapper.find('input')
			;(overlay.vm as unknown as { close: () => void }).close()
			await nextTick()
			await nextTick()
			await trigger.trigger('focus')
			expect(document.querySelector('[role="dialog"]')).toBeNull()

			await vi.advanceTimersByTimeAsync(700)
			await trigger.trigger('focus')
			await vi.advanceTimersByTimeAsync(50)
			expect(document.querySelector('[role="dialog"]')).not.toBeNull()
			wrapper.unmount()
			vi.useRealTimers()
		})

		it('клик по сфокусированному полю-триггеру открывает окно повторно', async () => {
			const user = userEvent.setup()
			render(BaseSearch, { props: { mode: 'modal', placeholder: 'Поиск по проекту' } })

			const trigger = screen.getByRole('textbox', { name: 'Поиск по проекту' })
			await user.click(trigger)
			await user.keyboard('{Escape}')
			await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
			await user.click(trigger)

			expect(await screen.findByRole('dialog', { name: 'Поиск' })).toBeInTheDocument()
		})
	})

	describe('режим sidebar', () => {
		it('панель — модальный диалог «Поиск» с кнопкой «Закрыть»', async () => {
			const user = userEvent.setup()
			render(BaseSearch, { props: { mode: 'sidebar', placeholder: 'Поиск по проекту' } })

			await user.click(screen.getByRole('textbox', { name: 'Поиск по проекту' }))
			expect(screen.getByRole('dialog', { name: 'Поиск' })).toHaveAttribute('aria-modal', 'true')

			await user.click(screen.getByRole('button', { name: 'Закрыть' }))
			await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
		})
	})
})

const FORM_LOCKS = [
	['isDisabled', { isDisabled: true }],
	['isLoading', { isLoading: true }],
] as const

describe('BaseSearch в BaseForm', () => {
	it.each(FORM_LOCKS)('форма с %s отключает поле и ставит модификатор disabled', (_, formProps) => {
		const { container } = render({ render: () => h(BaseForm, formProps, () => h(BaseSearch, { placeholder: 'Найти' })) })

		expect(container.querySelector('.base-search')).toHaveClass('base-search--disabled')
		expect(screen.getByRole('combobox')).toHaveAttribute('disabled')
	})

	it.each(FORM_LOCKS)('форма с %s: щелчок по полю режима modal не открывает окно поиска', async (_, formProps) => {
		const { container } = render({
			render: () => h(BaseForm, formProps, () => h(BaseSearch, { mode: 'modal', placeholder: 'Найти' })),
		})

		await fireEvent.click(screen.getByRole('textbox', { name: 'Найти' }))

		expect(container.querySelector('.base-search')).toHaveClass('base-search--disabled')
		expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
	})

	it('в открытой форме поле доступно', () => {
		render({ render: () => h(BaseForm, null, () => h(BaseSearch, { placeholder: 'Найти' })) })

		expect(screen.getByRole('combobox')).not.toHaveAttribute('disabled')
	})
})
