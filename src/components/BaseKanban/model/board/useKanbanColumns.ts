import { computed } from 'vue'
import { columnCards } from './kanbanCards'
import { UI_KANBAN, UI_PLURAL } from '@/locales/messages'
import { formatMessage, pluralize } from '@/locales/state'
import type { KanbanBoardContext, KanbanColumn, KanbanColumnView } from '../../types/BaseKanban.types'

function columnSizes(column: KanbanColumn, context: KanbanBoardContext) {
	const { filter } = context.props
	const loaded = columnCards(context.full.value, column.id)
	const hidden = filter ? loaded.filter(card => !filter(card)).length : 0
	const shown = columnCards(context.cards.value, column.id).length
	const moved = shown + hidden - loaded.length
	return { shown, total: (column.count ?? loaded.length) + moved, isFiltered: hidden > 0 }
}

function countText(column: KanbanColumn, sizes: ReturnType<typeof columnSizes>): string {
	if (sizes.isFiltered) return formatMessage(UI_KANBAN.FILTERED, { shown: sizes.shown, total: sizes.total })
	return column.limit === undefined ? String(sizes.total) : `${sizes.total} / ${column.limit}`
}

function columnView(column: KanbanColumn, context: KanbanBoardContext): KanbanColumnView {
	const sizes = columnSizes(column, context)
	const { limit } = column
	const isOverLimit = limit !== undefined && sizes.total > limit
	const limitText = limit === undefined ? '' : formatMessage(isOverLimit ? UI_KANBAN.OVER_LIMIT : UI_KANBAN.LIMIT, { limit })
	const size = pluralize(UI_PLURAL.CARDS, sizes.isFiltered ? sizes.shown : sizes.total)
	return {
		column,
		cards: columnCards(context.cards.value, column.id),
		isOverLimit,
		isCollapsed: context.collapsed.value.includes(column.id),
		label: [column.title, size, limitText].filter(Boolean).join(', '),
		count: countText(column, sizes),
		emptyText: sizes.total ? UI_KANBAN.EMPTY_FILTERED : UI_KANBAN.EMPTY,
	}
}

export function useKanbanColumns(context: KanbanBoardContext) {
	return {
		headingTag: computed(() => (context.props.headingLevel ? `h${context.props.headingLevel}` : 'span')),
		columnsView: computed(() => context.props.columns.map(column => columnView(column, context))),
		collapseLabel: (view: KanbanColumnView): string =>
			formatMessage(view.isCollapsed ? UI_KANBAN.EXPAND : UI_KANBAN.COLLAPSE, { column: view.column.title }),
		toggleColumn(columnId: string): void {
			const ids = context.collapsed.value
			const next = ids.includes(columnId) ? ids.filter(id => id !== columnId) : [...ids, columnId]
			context.collapsed.value = next
			context.emit('update:collapsedColumns', next)
		},
	}
}
