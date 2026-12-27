import { computed, watch } from 'vue'
import { locateCard } from '../board/kanbanCards'
import type { KanbanBoardContext, KanbanCard } from '../../types/BaseKanban.types'
import type { SortableSource, UseSortableReturn } from '@composables/interaction/useSortable'

export function useKanbanDragColumn(
	context: KanbanBoardContext,
	sortable: Pick<UseSortableReturn<KanbanCard>, 'drag' | 'grabbedId'>,
): void {
	let source: SortableSource = 'pointer'
	const columnId = computed(() => {
		const cardId = sortable.grabbedId.value ?? sortable.drag.value?.item.id
		return cardId === undefined ? null : (locateCard(context.cards.value, cardId)?.columnId ?? null)
	})
	watch(columnId, id => {
		if (id !== null) source = sortable.grabbedId.value === null ? 'pointer' : 'keyboard'
		context.emit('drag-column', id, source)
	})
}
