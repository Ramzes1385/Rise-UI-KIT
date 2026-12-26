import '@testing-library/jest-dom/vitest'
import { config } from '@vue/test-utils'
import BaseKanban from '../../ui/BaseKanban.vue'
import { fireEvent, render, screen, waitFor } from '@testing-library/vue'
import type { KanbanCard, KanbanColumn } from '../../types/BaseKanban.types'

config.global.stubs = { ...config.global.stubs, 'transition-group': false }

const COLUMNS: KanbanColumn[] = [
	{ id: 'todo', title: 'План' },
	{ id: 'doing', title: 'В работе' },
	{ id: 'done', title: 'Готово' },
	{ id: 'archive', title: 'Архив' },
]

const CARDS: KanbanCard[] = [
	{ id: 'a', columnId: 'todo', title: 'Альфа' },
	{ id: 'b', columnId: 'done', title: 'Бета' },
	{ id: 'c', columnId: 'archive', title: 'Гамма' },
]

const LAYOUT: Record<string, number[]> = {
	todo: [0, 0, 100, 200],
	doing: [110, 0, 100, 200],
	done: [0, 220, 100, 200],
	archive: [0, 0, 0, 0],
}

const rect = ([left, top, width, height]: number[]) =>
	({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top }) as DOMRect

function mockLayout(): void {
	vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
		if (this.dataset.columnId) return rect(LAYOUT[this.dataset.columnId])
		const column = this.closest<HTMLElement>('[data-column-id]')
		if (!this.dataset.cardId || !column) return rect([0, 0, 0, 0])
		const [left, top, width] = LAYOUT[column.dataset.columnId as string]
		return rect([left, top + 40, width, 40])
	})
}

const touch = (type: string, [x, y]: number[]) =>
	new PointerEvent(type, { bubbles: true, clientX: x, clientY: y, button: 0, pointerType: 'touch', pointerId: 3 })

const card = (name: string) => screen.getByRole('button', { name })

async function hold(name: string, at: number[]): Promise<void> {
	card(name).dispatchEvent(touch('pointerdown', at))
	await waitFor(() => expect(document.querySelector('.base-kanban__ghost')).not.toBeNull())
}

const mountBoard = (props: Record<string, unknown> = {}) => render(BaseKanban, { props: { columns: COLUMNS, cards: CARDS, ...props } })

describe('BaseKanban: палец, ряды колонок и цели вне доски', () => {
	beforeEach(mockLayout)
	afterEach(() => {
		vi.restoreAllMocks()
		document.querySelectorAll('[data-kanban-drop]').forEach(element => element.remove())
		Reflect.deleteProperty(document, 'elementFromPoint')
	})

	it('удержание поднимает карточку, палец переносит её в колонку нижнего ряда', async () => {
		const { container, emitted } = mountBoard({ isWrapped: true })
		expect(container.querySelector('.base-kanban')).toHaveClass('base-kanban--wrapped')

		await hold('Альфа', [20, 50])
		await fireEvent(window, touch('pointermove', [150, 60]))
		expect(screen.getByRole('list', { name: /^В работе/ })).toContainElement(card('Альфа'))
		await fireEvent(window, touch('pointermove', [30, 212]))
		await fireEvent(window, touch('pointerup', [30, 212]))
		await waitFor(() => expect(document.querySelector('.base-kanban__ghost')).toBeNull())
		expect(emitted('move')).toEqual([[{ card: CARDS[0], from: { columnId: 'todo', index: 0 }, to: { columnId: 'done', index: 0 } }]])
		expect(emitted('drag-column')).toEqual([
			['todo', 'pointer'],
			['doing', 'pointer'],
			['done', 'pointer'],
			[null, 'pointer'],
		])
	})

	it('удержание без сдвига открывает меню карточки, «Открыть» в нём срабатывает с первого раза', async () => {
		const { emitted } = mountBoard()

		await hold('Альфа', [20, 50])
		await fireEvent(window, touch('pointerup', [20, 50]))
		await fireEvent.click(await screen.findByRole('menuitem', { name: 'Открыть' }))
		expect(emitted('open')).toEqual([[CARDS[0]]])
		expect(emitted('move')).toBeUndefined()
	})

	it('кнопка вне доски с data-kanban-drop принимает карточку в скрытую колонку — в её конец', async () => {
		const { emitted } = mountBoard()
		const button = document.createElement('button')
		button.dataset.kanbanDrop = 'archive'
		document.body.append(button)
		document.elementFromPoint = vi.fn((_x: number, y: number) => (y < 0 ? button : null))

		await hold('Альфа', [20, 50])
		await fireEvent(window, touch('pointermove', [20, -30]))
		await fireEvent(window, touch('pointermove', [22, -31]))
		await fireEvent(window, touch('pointerup', [22, -31]))
		await waitFor(() => expect(document.querySelector('.base-kanban__ghost')).toBeNull())
		expect(emitted('move')).toEqual([[{ card: CARDS[0], from: { columnId: 'todo', index: 0 }, to: { columnId: 'archive', index: 1 } }]])
		expect(emitted('drag-column')?.at(-2)).toEqual(['archive', 'pointer'])
	})

	it('с клавиатуры drag-column сообщает колонку и источник', async () => {
		const { emitted } = mountBoard()

		await fireEvent.keyDown(card('Альфа'), { key: ' ' })
		await fireEvent.keyDown(card('Альфа'), { key: 'ArrowRight' })
		await fireEvent.keyDown(card('Альфа'), { key: ' ' })
		expect(emitted('drag-column')).toEqual([
			['todo', 'keyboard'],
			['doing', 'keyboard'],
			[null, 'keyboard'],
		])
	})
})
