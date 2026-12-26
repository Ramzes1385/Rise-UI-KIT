/** Composable: прокрутка у края экрана и прокручиваемых предков на время перетаскивания */
import { onBeforeUnmount } from 'vue'
import { edgeScrollStep, frameScale } from './edgeScroll'
import type { EdgeScrollDelta, EdgeScrollPoint, UseEdgeScrollReturn } from './types/useEdgeScroll.types'

/**
 * Пока указатель у края окна или прокручиваемого предка, каждый кадр прокручивает их и сообщает `onScroll`,
 * сколько прокрутилось: место под неподвижным указателем меняется. При размонтировании останавливается.
 *
 * @example
 * ```ts
 * const edgeScroll = useEdgeScroll(() => updatePlace(point))
 * edgeScroll.start(() => card, point)
 * edgeScroll.move(nextPoint)
 * edgeScroll.stop()
 * ```
 */
export function useEdgeScroll(onScroll: (delta: EdgeScrollDelta) => void): UseEdgeScrollReturn {
	let frame = 0
	let lastTime = 0
	let root: () => HTMLElement | null
	let point: EdgeScrollPoint = { x: 0, y: 0 }

	function step(time: number): void {
		const scale = lastTime === 0 ? 1 : frameScale(time - lastTime)
		lastTime = time
		frame = requestAnimationFrame(step)
		const delta = edgeScrollStep(root(), point, scale)
		if (delta.dx !== 0 || delta.dy !== 0) onScroll(delta)
	}

	function stop(): void {
		cancelAnimationFrame(frame)
		frame = 0
		lastTime = 0
	}

	onBeforeUnmount(stop)

	return {
		get isRunning(): boolean {
			return frame !== 0
		},
		start(element: () => HTMLElement | null, start: EdgeScrollPoint): void {
			stop()
			root = element
			point = start
			frame = requestAnimationFrame(step)
		},
		move(next: EdgeScrollPoint): void {
			point = next
		},
		stop,
	}
}
