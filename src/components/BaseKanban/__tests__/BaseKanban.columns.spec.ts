import '@testing-library/jest-dom/vitest'
import { config } from '@vue/test-utils'
import BaseKanban from '../ui/BaseKanban.vue'
import { fireEvent, render, screen } from '@testing-library/vue'
import type { KanbanCard, KanbanColumn } from '../types/BaseKanban.types'

config.global.stubs = { ...config.global.stubs, 'transition-group': false }

const COLUMNS: KanbanColumn[] = [
	{ id: 'todo', title: 'План' },
	{ id: 'done', title: 'Готово', count: 40 },
	{ id: 'old', title: 'Архив', count: 5, limit: 4 },
]

const CARDS: KanbanCard[] = [
	{ id: 'a', columnId: 'todo', title: 'Альфа' },
	{ id: 'b', columnId: 'done', title: 'Бета' },
	{ id: 'c', columnId: 'done', title: 'Гамма' },
]

const counts = () => [...document.querySelectorAll('.base-kanban__count')].map(element => element.textContent)

describe('BaseKanban: заголовок и счётчик колонки', () => {
	it('headingLevel делает название заголовком, без него — обычный текст', async () => {
		const { rerender } = render(BaseKanban, { props: { columns: COLUMNS, cards: CARDS } })
		expect(screen.queryByRole('heading')).toBeNull()
		await rerender({ headingLevel: 3 })
		expect(screen.getAllByRole('heading', { level: 3 }).map(element => element.textContent)).toEqual(['План', 'Готово', 'Архив'])
		expect(screen.getByRole('heading', { name: 'Готово' })).toHaveClass('base-kanban__title')
	})

	it('count — число карточек, если загружены не все: счётчик, имя списка, лимит и пустая колонка', () => {
		render(BaseKanban, { props: { columns: COLUMNS, cards: CARDS } })
		expect(counts()).toEqual(['1', '40', '5 / 4'])
		expect(screen.getByRole('list', { name: 'Готово, 40 карточек' })).toBeInTheDocument()
		expect(screen.getByRole('list', { name: 'Архив, 5 карточек, Превышен лимит 4' })).toBeInTheDocument()
		expect(document.querySelector('[data-column-id="old"] .base-kanban__empty')).toHaveTextContent('Ничего не найдено')
	})

	it('пока карточку несут, числа обеих колонок меняются вместе с ней', async () => {
		render(BaseKanban, { props: { columns: COLUMNS, cards: CARDS } })
		await fireEvent.keyDown(screen.getByRole('button', { name: 'Альфа' }), { key: ' ' })
		await fireEvent.keyDown(screen.getByRole('button', { name: 'Альфа' }), { key: 'ArrowRight' })
		expect(counts()).toEqual(['0', '41', '5 / 4'])
		await fireEvent.keyDown(screen.getByRole('button', { name: 'Альфа' }), { key: 'Escape' })
		expect(counts()).toEqual(['1', '40', '5 / 4'])
	})

	it('под фильтром — «показано из всех»', () => {
		render(BaseKanban, { props: { columns: COLUMNS, cards: CARDS, filter: (card: KanbanCard) => card.id !== 'c' } })
		expect(counts()).toEqual(['1', '1 из 40', '5 / 4'])
		expect(screen.getByRole('list', { name: 'Готово, 1 карточка' })).toBeInTheDocument()
	})
})
