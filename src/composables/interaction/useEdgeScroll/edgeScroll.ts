/** Утилиты: прокрутка окна и прокручиваемых предков, когда указатель у их края */
import type { EdgeScrollBounds, EdgeScrollDelta, EdgeScrollPoint } from './types/useEdgeScroll.types'

const EDGE_ZONE = 56

const MAX_SPEED = 24

const FRAME_MS = 1000 / 60

const MAX_FRAME_SCALE = 4

const FRAME_JITTER = 0.1

const SCROLLABLE = /auto|scroll|overlay/

const NO_SCROLL: EdgeScrollDelta = { dx: 0, dy: 0 }

/** Длина кадра в долях кадра 60 Гц: скорость прокрутки одинакова на экранах 60, 120 и 144 Гц */
export function frameScale(elapsedMs: number): number {
	const ratio = Math.max(0, elapsedMs) / FRAME_MS
	return Math.abs(ratio - 1) < FRAME_JITTER ? 1 : Math.min(MAX_FRAME_SCALE, ratio)
}

/** Скорость по одной оси: ноль в середине области, растёт к её краям */
export function edgeSpeed(position: number, min: number, max: number): number {
	const zone = Math.min(EDGE_ZONE, (max - min) / 2)
	if (zone <= 0) return 0
	const toStart = (min + zone - position) / zone
	const toEnd = (position - (max - zone)) / zone
	if (toStart > 0) return -Math.ceil(MAX_SPEED * Math.min(1, toStart))
	return toEnd > 0 ? Math.ceil(MAX_SPEED * Math.min(1, toEnd)) : 0
}

function isScrollable(element: HTMLElement): boolean {
	const style = getComputedStyle(element)
	const isScrollableY = SCROLLABLE.test(style.overflowY) && element.scrollHeight > element.clientHeight
	const isScrollableX = SCROLLABLE.test(style.overflowX) && element.scrollWidth > element.clientWidth
	return isScrollableY || isScrollableX
}

/** Прокручиваемые предки от ближайшего к дальнему: доска прокручивается вбок, страница вокруг неё — вниз */
export function findScrollParents(element: HTMLElement | null): HTMLElement[] {
	const parents: HTMLElement[] = []
	for (let node = element?.parentElement; node && node !== document.body; node = node.parentElement) {
		if (isScrollable(node)) parents.push(node)
	}
	return parents
}

function viewportBounds(): EdgeScrollBounds {
	return { left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight }
}

function visibleBounds(element: HTMLElement): EdgeScrollBounds {
	const rect = element.getBoundingClientRect()
	const view = viewportBounds()
	return {
		left: Math.max(rect.left, view.left),
		top: Math.max(rect.top, view.top),
		right: Math.min(rect.right, view.right),
		bottom: Math.min(rect.bottom, view.bottom),
	}
}

function scaled(speed: number, scale: number): number {
	return speed === 0 ? 0 : Math.sign(speed) * Math.ceil(Math.abs(speed) * scale)
}

function speedIn(point: EdgeScrollPoint, bounds: EdgeScrollBounds, scale: number): EdgeScrollDelta {
	return {
		dx: scaled(edgeSpeed(point.x, bounds.left, bounds.right), scale),
		dy: scaled(edgeSpeed(point.y, bounds.top, bounds.bottom), scale),
	}
}

function isIdle(speed: EdgeScrollDelta): boolean {
	return speed.dx === 0 && speed.dy === 0
}

function scrollElement(element: HTMLElement, speed: EdgeScrollDelta): EdgeScrollDelta {
	if (isIdle(speed)) return NO_SCROLL
	const left = element.scrollLeft
	const top = element.scrollTop
	element.scrollTo({ left: left + speed.dx, top: top + speed.dy, behavior: 'instant' })
	return { dx: element.scrollLeft - left, dy: element.scrollTop - top }
}

function scrollWindow(speed: EdgeScrollDelta): EdgeScrollDelta {
	if (isIdle(speed)) return NO_SCROLL
	const left = window.scrollX
	const top = window.scrollY
	window.scrollBy({ left: speed.dx, top: speed.dy, behavior: 'instant' })
	return { dx: window.scrollX - left, dy: window.scrollY - top }
}

/** Один шаг прокрутки: предки `root` и окно, у края которых стоит точка; возвращает, сколько прокрутилось на деле */
export function edgeScrollStep(root: HTMLElement | null, point: EdgeScrollPoint, scale = 1): EdgeScrollDelta {
	const steps = findScrollParents(root).map(parent => scrollElement(parent, speedIn(point, visibleBounds(parent), scale)))
	steps.push(scrollWindow(speedIn(point, viewportBounds(), scale)))
	return steps.reduce((sum, step) => ({ dx: sum.dx + step.dx, dy: sum.dy + step.dy }), NO_SCROLL)
}
