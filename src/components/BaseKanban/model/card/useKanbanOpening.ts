import { hasLink } from './kanbanLink'
import { cardElement } from '../board/kanbanDom'
import { resolveLink, useLinkComponent } from '@composables/interaction/useLink'
import type { KanbanBoardContext, KanbanCard, KanbanCardRoot } from '../../types/BaseKanban.types'

export function useKanbanOpening(
	context: KanbanBoardContext,
	drag: { isGrabbed: (card: KanbanCard) => boolean; consumeClick: () => boolean },
) {
	const linkComponent = useLinkComponent()
	const anchor = (card: KanbanCard) => cardElement(context.rootRef.value, card.id) as HTMLAnchorElement | null
	return {
		cardRoot(card: KanbanCard): KanbanCardRoot {
			if (hasLink(card)) return resolveLink({ to: card.to, href: card.href, isDisabled: context.props.isDisabled }, linkComponent)
			return { is: 'div', attrs: { role: 'button', 'aria-pressed': drag.isGrabbed(card) ? 'true' : undefined } }
		},
		openCard(card: KanbanCard): void {
			drag.consumeClick()
			if (hasLink(card)) anchor(card)?.click()
			else context.emit('open', card)
		},
		openNewTab(card: KanbanCard): void {
			window.open(anchor(card)?.href, '_blank', 'noopener')
		},
	}
}
