import '@testing-library/jest-dom/vitest'
import { config } from '@vue/test-utils'
import { defineComponent, h } from 'vue'
import BaseKanban from '../ui/BaseKanban.vue'
import type { KanbanCard, KanbanColumn } from '../types/BaseKanban.types'
import { fireEvent, render, screen, waitFor } from '@testing-library/vue'

config.global.stubs = { ...config.global.stubs, 'transition-group': false }

const COLUMNS: KanbanColumn[] = [
	{ id: 'todo', title: 'План' },
	{ id: 'done', title: 'Готово' },
]

const CARDS: KanbanCard[] = [
	{ id: 'a', columnId: 'todo', title: 'Альфа', href: '#alpha' },
	{ id: 'b', columnId: 'todo', title: 'Бета', to: { name: 'task', params: { id: 'b' } } },
	{ id: 'c', columnId: 'done', title: 'Гамма' },
]

const navigate = vi.fn()

const RouterLink = defineComponent({
	props: { to: { type: Object, required: true } },
	setup(props, { slots }) {
		const onClick = (event: MouseEvent): void => {
			if (event.defaultPrevented) return
			event.preventDefault()
			navigate(props.to)
		}
		return () => h('a', { href: `/tasks/${props.to.params.id}`, onClick }, slots.default?.())
	},
})

const mountBoard = (props: Record<string, unknown> = {}) =>
	render(BaseKanban, { props: { columns: COLUMNS, cards: CARDS, ...props }, global: { components: { RouterLink } } })

const link = (name: string) => screen.getByRole('link', { name })

const pointer = (type: string, x: number) => new PointerEvent(type, { bubbles: true, clientX: x, clientY: 10, button: 0 })

async function dragAway(element: HTMLElement): Promise<void> {
	element.dispatchEvent(pointer('pointerdown', 10))
	await fireEvent(window, pointer('pointermove', 60))
	await fireEvent(window, pointer('pointerup', 60))
	await waitFor(() => expect(document.querySelector('.base-kanban__ghost')).toBeNull())
}

describe('BaseKanban: карточка-ссылка', () => {
	beforeEach(() => navigate.mockClear())
	afterEach(() => vi.restoreAllMocks())

	it('href и to дают ссылку с адресом, без них карточка — кнопка', () => {
		mountBoard()
		expect(link('Альфа')).toHaveAttribute('href', '#alpha')
		expect(link('Бета')).toHaveAttribute('href', '/tasks/b')
		expect(link('Альфа')).toHaveAttribute('tabindex', '0')
		expect(link('Альфа')).toHaveAccessibleDescription(/Space — взять карточку/)
		expect(screen.getByRole('button', { name: 'Гамма' })).toHaveAttribute('data-card-id', 'c')
	})

	it('клик ведёт по адресу и сообщает open; с Ctrl карточку открывает только браузер', async () => {
		const { emitted } = mountBoard()
		await fireEvent.click(link('Бета'))
		expect(navigate).toHaveBeenCalledWith(CARDS[1].to)
		expect(emitted('open')).toEqual([[CARDS[1]]])
		await fireEvent.click(link('Бета'), { ctrlKey: true })
		expect(emitted('open')).toHaveLength(1)
	})

	it('клик после перетаскивания не переходит, следующий — переходит; браузер не тащит ссылку сам', async () => {
		const { emitted } = mountBoard()
		await dragAway(link('Бета'))
		await fireEvent.click(link('Бета'))
		expect(navigate).not.toHaveBeenCalled()
		expect(emitted('open')).toBeUndefined()
		await fireEvent.click(link('Бета'))
		expect(navigate).toHaveBeenCalledTimes(1)

		const dragStart = new Event('dragstart', { bubbles: true, cancelable: true })
		link('Бета').dispatchEvent(dragStart)
		expect(dragStart.defaultPrevented).toBe(true)
	})

	it('Enter оставляет переход ссылке даже сразу после перетаскивания, пробел берёт карточку без aria-pressed', async () => {
		const { emitted } = mountBoard()
		await dragAway(link('Бета'))
		const enter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })
		link('Бета').dispatchEvent(enter)
		expect(enter.defaultPrevented).toBe(false)
		expect(emitted('open')).toBeUndefined()
		await fireEvent.click(link('Бета'))
		expect(navigate).toHaveBeenCalledTimes(1)

		await fireEvent.keyDown(link('Альфа'), { key: ' ' })
		expect(link('Альфа')).toHaveClass('base-kanban__card--grabbed')
		expect(link('Альфа')).not.toHaveAttribute('aria-pressed')
	})

	it('меню: «Открыть» идёт по ссылке, «Открыть в новой вкладке» — только у ссылок', async () => {
		const open = vi.spyOn(window, 'open').mockReturnValue(null)
		mountBoard()
		await fireEvent.contextMenu(link('Бета'))
		await fireEvent.click(await screen.findByRole('menuitem', { name: 'Открыть' }))
		expect(navigate).toHaveBeenCalledTimes(1)

		await fireEvent.contextMenu(link('Бета'))
		await fireEvent.click(await screen.findByRole('menuitem', { name: 'Открыть в новой вкладке' }))
		expect(open).toHaveBeenCalledWith(expect.stringMatching(/\/tasks\/b$/), '_blank', 'noopener')

		await fireEvent.contextMenu(screen.getByRole('button', { name: 'Гамма' }))
		await waitFor(() => expect(screen.queryByRole('menuitem', { name: 'Открыть в новой вкладке' })).toBeNull())
	})

	it('на доске только для просмотра ссылка без адреса и не открывается', async () => {
		const { emitted } = mountBoard({ isDisabled: true })
		expect(link('Альфа')).not.toHaveAttribute('href')
		expect(link('Альфа')).toHaveAttribute('aria-disabled', 'true')
		await fireEvent.click(link('Альфа'))
		expect(emitted('open')).toBeUndefined()
	})
})
