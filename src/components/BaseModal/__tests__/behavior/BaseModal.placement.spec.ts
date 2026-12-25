import '@testing-library/jest-dom/vitest'
import BaseModal from '../../ui/BaseModal.vue'
import userEvent from '@testing-library/user-event'
import { defineComponent, nextTick, ref } from 'vue'
import { render, screen, waitFor } from '@testing-library/vue'
import type { BaseModalExpose, ModalPlacement } from '../../types/BaseModal.types'

const OWN_HEADING = '<h2 id="own-heading" tabindex="-1">Шаг первый</h2><button type="button">Далее</button>'

afterEach(() => {
	document.body.innerHTML = ''
})

function renderHost(modalAttrs: string, content: string) {
	const placement = ref<ModalPlacement>('center')
	const modal = ref<BaseModalExpose | null>(null)
	const Host = defineComponent({
		components: { BaseModal },
		setup() {
			return { placement, modal, isOpen: ref(false) }
		},
		template: `
			<div>
				<button type="button" @click="isOpen = true">Открыть</button>
				<BaseModal ref="modal" v-model:is-open="isOpen" :placement="placement" ${modalAttrs}>${content}</BaseModal>
			</div>
		`,
	})
	return { ...render(Host), placement, modal }
}

describe('BaseModal: место окна', () => {
	it('по умолчанию окно по центру', async () => {
		render(BaseModal, { props: { isOpen: true, title: 'Окно' } })
		const dialog = await screen.findByRole('dialog', { name: 'Окно' })
		expect(dialog.parentElement).toHaveClass('base-modal--placement-center')
	})

	it('смена места открытого окна сохраняет элементы, введённый текст и фокус', async () => {
		const user = userEvent.setup()
		const { placement } = renderHost('title="Задача"', '<input aria-label="Название" />')
		await user.click(screen.getByRole('button', { name: 'Открыть' }))
		const input = await screen.findByRole('textbox', { name: 'Название' })
		const dialog = screen.getByRole('dialog', { name: 'Задача' })
		await user.click(input)
		await user.type(input, 'Черновик')

		for (const side of ['right', 'left', 'center'] as const) {
			placement.value = side
			await nextTick()
			expect(dialog.parentElement).toHaveClass(`base-modal--placement-${side}`)
			expect(screen.getByRole('dialog', { name: 'Задача' })).toBe(dialog)
			expect(screen.getByRole('textbox', { name: 'Название' })).toBe(input)
			expect(input).toHaveValue('Черновик')
			expect(input).toHaveFocus()
		}
	})
})

describe('BaseModal: имя окна', () => {
	it('ariaLabelledby берёт имя из своего заголовка и вытесняет ariaLabel', async () => {
		render(BaseModal, {
			props: { isOpen: true, ariaLabelledby: 'own-heading', ariaLabel: 'Запасное имя' },
			slots: { default: OWN_HEADING },
		})
		const dialog = await screen.findByRole('dialog', { name: 'Шаг первый' })
		expect(dialog).not.toHaveAttribute('aria-label')
	})

	it('title важнее ariaLabelledby', async () => {
		render(BaseModal, { props: { isOpen: true, title: 'Заголовок', ariaLabelledby: 'own-heading' }, slots: { default: OWN_HEADING } })
		expect(await screen.findByRole('dialog', { name: 'Заголовок' })).toBeInTheDocument()
	})
})

describe('BaseModal: первый фокус', () => {
	it('initialFocus переводит фокус на заголовок, закрытие возвращает его на кнопку', async () => {
		const user = userEvent.setup()
		renderHost('aria-labelledby="own-heading" initial-focus="h2"', OWN_HEADING)
		const trigger = screen.getByRole('button', { name: 'Открыть' })
		await user.click(trigger)
		await waitFor(() => expect(screen.getByRole('heading', { name: 'Шаг первый' })).toHaveFocus())

		await user.keyboard('{Escape}')
		await waitFor(() => expect(trigger).toHaveFocus())
	})

	it('без подходящего элемента фокус получает первый фокусируемый', async () => {
		const user = userEvent.setup()
		renderHost('aria-label="Окно" initial-focus="h6"', OWN_HEADING)
		await user.click(screen.getByRole('button', { name: 'Открыть' }))
		await waitFor(() => expect(screen.getByRole('button', { name: 'Далее' })).toHaveFocus())
	})
})

describe('BaseModal: доступ через ref', () => {
	it('contentRef — элемент окна, focusInitial повторяет первый фокус', async () => {
		const user = userEvent.setup()
		const { modal } = renderHost('aria-labelledby="own-heading" initial-focus="h2"', OWN_HEADING)
		expect(modal.value!.contentRef).toBeNull()
		modal.value!.focusInitial()
		expect(document.body).toHaveFocus()

		await user.click(screen.getByRole('button', { name: 'Открыть' }))
		const heading = await screen.findByRole('heading', { name: 'Шаг первый' })
		expect(modal.value!.contentRef).toBe(screen.getByRole('dialog'))

		await user.click(screen.getByRole('button', { name: 'Далее' }))
		expect(heading).not.toHaveFocus()
		modal.value!.focusInitial()
		expect(heading).toHaveFocus()
	})
})
