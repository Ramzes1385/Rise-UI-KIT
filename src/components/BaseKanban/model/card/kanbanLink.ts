import type { KanbanCard } from '../../types/BaseKanban.types'

export const hasLink = (card: KanbanCard): boolean => card.to !== undefined || card.href !== undefined

export const isModifiedClick = (event: MouseEvent): boolean => event.ctrlKey || event.metaKey || event.shiftKey || event.altKey
