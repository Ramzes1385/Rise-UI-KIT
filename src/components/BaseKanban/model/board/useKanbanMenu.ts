import { computed, ref } from 'vue'
import { hasLink } from '../card/kanbanLink'
import { UI_KANBAN } from '@/locales/messages'
import type { BaseContextMenu } from '@components/BaseContextMenu'
import { columnCards, isSamePlace, locateCard } from './kanbanCards'
import type { SortablePoint } from '@composables/interaction/useSortable'
import type { DropdownMenuItem } from '@components/BaseDropdownMenu/types/BaseDropdownMenu.types'
import type { KanbanBoardContext, KanbanCard, KanbanMenuActions, KanbanPlace } from '../../types/BaseKanban.types'

const isMenuKey = (event: KeyboardEvent): boolean => event.key === 'ContextMenu' || (event.key === 'F10' && event.shiftKey)

function moveItem(context: KanbanBoardContext, card: KanbanCard, target: { place: KanbanPlace; label: string }): DropdownMenuItem {
	const from = locateCard(context.cards.value, card.id) as KanbanPlace
	const isAllowed = !context.props.canMove || context.props.canMove({ card, from, to: target.place })
	return {
		label: target.label,
		isDisabled: !isAllowed || isSamePlace(from, target.place),
		onSelect: () => context.moveTo(card.id, target.place),
	}
}

function cardMenu(context: KanbanBoardContext, card: KanbanCard, actions: KanbanMenuActions): DropdownMenuItem[][] {
	const place = locateCard(context.cards.value, card.id) as KanbanPlace
	const size = columnCards(context.cards.value, place.columnId).length
	const others = context.props.columns.filter(column => column.id !== place.columnId)
	const columnsMenu = others.map(column =>
		moveItem(context, card, {
			place: { columnId: column.id, index: columnCards(context.cards.value, column.id).length },
			label: column.title,
		}),
	)
	const isEditable = Boolean(context.props.isEditable)
	const rename = isEditable ? [{ label: UI_KANBAN.RENAME, onSelect: () => actions.startRename(card) }] : []
	const remove = isEditable ? [{ label: UI_KANBAN.DELETE, isDanger: true, onSelect: () => actions.deleteCard(card) }] : []
	const newTab = hasLink(card) ? [{ label: UI_KANBAN.OPEN_NEW_TAB, onSelect: () => actions.openNewTab(card) }] : []
	const groups: DropdownMenuItem[][] = [
		[
			{ label: UI_KANBAN.OPEN, onSelect: () => actions.openCard(card) },
			...newTab,
			...rename,
			{ label: UI_KANBAN.MOVE_TO, isDisabled: others.length === 0, children: columnsMenu },
		],
		[
			moveItem(context, card, { place: { ...place, index: 0 }, label: UI_KANBAN.MOVE_TOP }),
			moveItem(context, card, { place: { ...place, index: size - 1 }, label: UI_KANBAN.MOVE_BOTTOM }),
		],
		context.props.cardActions?.(card) ?? [],
		remove,
	]
	return groups.filter(group => group.length > 0)
}

export function useKanbanMenu(context: KanbanBoardContext, actions: KanbanMenuActions) {
	const menuCardId = ref<string | null>(null)
	const contextMenuRef = ref<InstanceType<typeof BaseContextMenu> | null>(null)
	const menuCard = computed(() => context.cards.value.find(card => card.id === menuCardId.value) ?? null)
	return {
		contextMenuRef,
		openCardMenu(card: KanbanCard, point: SortablePoint): void {
			menuCardId.value = card.id
			contextMenuRef.value?.openAt(point.x, point.y)
		},
		menuItems: computed(() => (menuCard.value ? cardMenu(context, menuCard.value, actions) : [])),
		handleBoardContextMenu(event: MouseEvent): void {
			const element = (event.target as Element).closest<HTMLElement>('[data-card-id]')
			if (element) menuCardId.value = element.dataset.cardId as string
			else event.stopPropagation()
		},
		rememberMenuCard(event: KeyboardEvent, card: KanbanCard): void {
			if (isMenuKey(event)) menuCardId.value = card.id
		},
	}
}
