import type { KanbanPlace } from '../../types/BaseKanban.types'
import type { SortablePoint } from '@composables/interaction/useSortable'

const DATA_SELECTORS = { cardId: '[data-card-id]', columnId: '[data-column-id]' }

function dataElement(root: HTMLElement | null, key: keyof typeof DATA_SELECTORS, id: string): HTMLElement | null {
	const elements = root ? [...root.querySelectorAll<HTMLElement>(DATA_SELECTORS[key])] : []
	return elements.find(element => element.dataset[key] === id) ?? null
}

export const cardElement = (root: HTMLElement | null, cardId: string): HTMLElement | null => dataElement(root, 'cardId', cardId)

export const columnPart = (root: HTMLElement | null, columnId: string, selector: string): HTMLElement | null =>
	dataElement(root, 'columnId', columnId)?.querySelector<HTMLElement>(selector) ?? null

const distanceY = (rect: DOMRect, y: number): number => Math.max(rect.top - y, y - rect.bottom, 0)

function columnAt(root: HTMLElement, point: SortablePoint): HTMLElement | null {
	const columns = [...root.querySelectorAll<HTMLElement>(DATA_SELECTORS.columnId)]
		.map(element => ({ element, rect: element.getBoundingClientRect() }))
		.filter(({ rect }) => rect.width > 0 && point.x >= rect.left && point.x <= rect.right)
	columns.sort((left, right) => distanceY(left.rect, point.y) - distanceY(right.rect, point.y))
	return columns[0]?.element ?? null
}

export function dropPlace(root: HTMLElement, point: SortablePoint, cardId: string): KanbanPlace | null {
	const column = columnAt(root, point)
	if (!column) return null
	const cards = [...column.querySelectorAll<HTMLElement>('[data-card-id]')].filter(element => element.dataset.cardId !== cardId)
	const index = cards.findIndex(element => {
		const rect = element.getBoundingClientRect()
		return point.y < rect.top + rect.height / 2
	})
	return { columnId: column.dataset.columnId as string, index: index < 0 ? cards.length : index }
}

export const outsideColumnId = (point: SortablePoint): string | undefined =>
	document.elementFromPoint?.(point.x, point.y)?.closest<HTMLElement>('[data-kanban-drop]')?.dataset.kanbanDrop
