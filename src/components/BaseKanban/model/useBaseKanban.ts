import { computed, useId } from 'vue'
import { useUi } from '@composables/base/useUi'
import { useKanbanMenu } from './board/useKanbanMenu'
import { cardSummary, toDay } from './card/kanbanCardMeta'
import { useKanbanOpening } from './card/useKanbanOpening'
import { useKanbanEditing } from './edit/useKanbanEditing'
import { useKanbanMotion } from './motion/useKanbanMotion'
import { useKanbanColumns } from './board/useKanbanColumns'
import { useKanbanContext } from './board/useKanbanContext'
import { useKanbanSortable } from './drag/useKanbanSortable'
import { useStandardBaseComponent } from '@composables/base/useBaseComponent'
import type { BaseKanbanEmits, BaseKanbanProps, KanbanCard } from '../types/BaseKanban.types'
import { useInheritedThemeAttrs, useTeleportTarget } from '@composables/app/useTeleportTarget'

function useKanbanCardText(props: BaseKanbanProps, hintId: string) {
	const today = computed(() => toDay(props.today ?? new Date()))
	const isDoneColumn = (columnId: string): boolean => Boolean(props.columns.find(column => column.id === columnId)?.isDone)
	const summaryId = (card: KanbanCard): string => `${hintId}-${card.id.replace(/\s/g, '_')}`
	return {
		today,
		isDoneColumn,
		summaryId,
		cardDescribedBy: (card: KanbanCard): string => `${summaryId(card)} ${hintId}`,
		cardSummary: (card: KanbanCard): string => cardSummary(card, { today: today.value, isDone: isDoneColumn(card.columnId) }),
	}
}

export function useBaseKanban(props: BaseKanbanProps, emit: BaseKanbanEmits) {
	const context = useKanbanContext(props, emit)
	const hintId = `rise-kanban-${useId()}-hint`
	const editing = useKanbanEditing(context)
	const sortable = useKanbanSortable(context, (card, point) => menu.openCardMenu(card, point))
	const opening = useKanbanOpening(context, {
		isGrabbed: card => card.id === sortable.grabbedId.value,
		consumeClick: sortable.consumeClick,
	})
	const menu = useKanbanMenu(context, { ...editing, ...opening })
	return {
		...useStandardBaseComponent('base-kanban', props, ['root', 'column', 'card']),
		ui: useUi(props, 'base-kanban'),
		...useKanbanMotion(context),
		...sortable,
		...editing,
		...useKanbanColumns(context),
		cardRoot: opening.cardRoot,
		contextMenuRef: menu.contextMenuRef,
		menuItems: menu.menuItems,
		handleBoardContextMenu: menu.handleBoardContextMenu,
		handleCardKeydown(event: KeyboardEvent, card: KanbanCard): void {
			menu.rememberMenuCard(event, card)
			if (event.key === 'F2' && !sortable.grabbedId.value) editing.startRename(card)
			sortable.handleCardKeydown(event, card)
		},
		teleportTarget: useTeleportTarget(),
		inheritedTheme: useInheritedThemeAttrs(
			() => context.rootRef.value,
			() => Boolean(sortable.drag.value),
		),
		rootRef: context.rootRef,
		announcement: context.announcement,
		...useKanbanCardText(props, hintId),
		hintId,
	}
}
