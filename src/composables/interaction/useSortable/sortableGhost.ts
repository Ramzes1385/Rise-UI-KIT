/** Утилиты: «призрак» под указателем — положение и посадка на новое место элемента */
import type { SortableDrag, SortableGhostTarget } from './types/useSortable.types'

const SETTLE_DURATION = 180

/** Стиль «призрака»: ширина элемента и положение под указателем с учётом точки захвата */
export function ghostStyle<TItem>(drag: SortableDrag<TItem> | null): Record<string, string> {
	if (!drag) return {}
	return { width: `${drag.width}px`, transform: `translate(${drag.x - drag.offsetX}px, ${drag.y - drag.offsetY}px)` }
}

/** Плавная посадка «призрака» на новое место элемента; без анимации и на скрытое место — сразу `done` */
export function settleGhost(ghost: HTMLElement | null, target: SortableGhostTarget, done: () => void): void {
	const rect = target.element?.getBoundingClientRect()
	if (!ghost?.animate || !rect?.width || target.isReducedMotion) return done()
	if (target.className) ghost.classList.add(target.className)
	const animation = ghost.animate([{ transform: `translate(${rect.left}px, ${rect.top}px)` }], {
		duration: SETTLE_DURATION,
		easing: 'ease-out',
		fill: 'forwards',
	})
	animation.onfinish = done
}
