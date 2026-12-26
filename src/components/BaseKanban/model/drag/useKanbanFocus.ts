import { computed, nextTick, ref } from 'vue'
import { cardElement } from '../board/kanbanDom'
import { columnCards } from '../board/kanbanCards'
import type { KanbanBoardContext, KanbanCard } from '../../types/BaseKanban.types'

export function useKanbanFocus(context: KanbanBoardContext) {
	const activeId = ref<string | null>(null)
	return {
		focusCard(cardId: string): void {
			activeId.value = cardId
			nextTick(() => cardElement(context.rootRef.value, cardId)?.focus())
		},
		handleCardFocus(card: KanbanCard): void {
			activeId.value = card.id
		},
		activeId: computed(() => {
			const reachable = context.columns.value.flatMap(column => columnCards(context.cards.value, column.id))
			return reachable.find(card => card.id === activeId.value)?.id ?? reachable[0]?.id
		}),
	}
}
