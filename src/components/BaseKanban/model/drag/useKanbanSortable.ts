import { useKanbanFocus } from './useKanbanFocus'
import { useKanbanDragColumn } from './useKanbanDragColumn'
import { resolveArrowKey } from '@utils/dom/directionUtils'
import { hasLink, isModifiedClick } from '../card/kanbanLink'
import { cardElement, dropPlace, outsideColumnId } from '../board/kanbanDom'
import { useSortable, type SortablePoint } from '@composables/interaction/useSortable'
import type { KanbanBoardContext, KanbanCard, KanbanPlace } from '../../types/BaseKanban.types'
import { columnCards, focusTarget, isSamePlace, locateCard, moveCard, stepPlace } from '../board/kanbanCards'

const IDLE_KEYS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End', ' ', 'Enter'])

const TOUCH_DELAY = 250

function outsidePlace(context: KanbanBoardContext, point: SortablePoint, cardId: string): KanbanPlace | null {
	const column = context.props.columns.find(item => item.id === outsideColumnId(point))
	if (!column) return null
	const place = locateCard(context.cards.value, cardId)
	return place?.columnId === column.id ? place : { columnId: column.id, index: columnCards(context.cards.value, column.id).length }
}

function kanbanSortable(
	context: KanbanBoardContext,
	actions: { focusItem: (cardId: string) => void; onHold: (card: KanbanCard, point: SortablePoint) => void },
) {
	return useSortable<KanbanCard, KanbanPlace>({
		rootRef: context.rootRef,
		itemId: card => card.id,
		isDisabled: () => Boolean(context.props.isDisabled),
		locate: cardId => locateCard(context.cards.value, cardId),
		isSamePlace,
		stepPlace: (cardId, key) => stepPlace(context.cards.value, context.columns.value, { cardId, key }),
		dropPlace: (point, cardId) =>
			outsidePlace(context, point, cardId) ?? dropPlace(context.rootRef.value as HTMLElement, point, cardId),
		itemElement: cardId => cardElement(context.rootRef.value, cardId),
		onStart: () => {
			context.draft.value = [...context.cards.value]
		},
		onPreview: (cardId, place) => {
			context.draft.value = moveCard(context.cards.value, cardId, place)
		},
		onDrop: (move, done) => context.finish({ cardId: move.id, origin: move.origin }, done),
		onCancel: (cardId, done) => context.cancel(cardId, done),
		onAnnounce: (message, cardId) => context.announce(message, cardId),
		settlingClass: 'base-kanban__ghost--settling',
		touchDelay: TOUCH_DELAY,
		hasEdgeScroll: true,
		...actions,
	})
}

export function useKanbanSortable(context: KanbanBoardContext, onHold: (card: KanbanCard, point: SortablePoint) => void) {
	const focus = useKanbanFocus(context)
	const sortable = kanbanSortable(context, { focusItem: focus.focusCard, onHold })
	useKanbanDragColumn(context, sortable)
	const handleIdle = (event: KeyboardEvent, card: KanbanCard): void => {
		const isAction = event.key === ' ' || event.key === 'Enter'
		const target = isAction
			? null
			: focusTarget(context.cards.value, context.columns.value, { cardId: card.id, key: resolveArrowKey(event) })
		if (event.key === ' ') sortable.grab(card)
		else if (event.key === 'Enter' && !context.props.isDisabled) context.emit('open', card)
		if (target) focus.focusCard(target.id)
	}
	return {
		...sortable,
		activeId: focus.activeId,
		handleCardFocus: focus.handleCardFocus,
		isPlaceholder: (card: KanbanCard): boolean => sortable.drag.value?.item.id === card.id,
		handleCardKeydown(event: KeyboardEvent, card: KanbanCard): void {
			if (event.isComposing || sortable.handleGrabbedKeydown(event) || !IDLE_KEYS.has(event.key)) return
			sortable.consumeClick()
			if (event.key === 'Enter' && hasLink(card)) return
			event.preventDefault()
			handleIdle(event, card)
		},
		guardCardClick(event: MouseEvent): void {
			if (!sortable.consumeClick()) return
			event.preventDefault()
			event.stopPropagation()
		},
		handleCardClick(event: MouseEvent, card: KanbanCard): void {
			if (context.props.isDisabled || (hasLink(card) && isModifiedClick(event))) return
			context.emit('open', card)
		},
	}
}
