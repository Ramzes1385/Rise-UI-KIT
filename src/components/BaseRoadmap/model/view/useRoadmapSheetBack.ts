import { onBeforeUnmount, watch } from 'vue'

const HISTORY_KEY = 'riseRoadmapSheet'

export function useRoadmapSheetBack(isOpen: () => boolean, close: () => void) {
	let isPushed = false

	function detach(): boolean {
		const wasPushed = isPushed
		isPushed = false
		if (wasPushed) window.removeEventListener('popstate', onPopState)
		return wasPushed
	}

	function onPopState(): void {
		detach()
		close()
	}

	function release(): void {
		if (detach()) window.history.back()
	}

	watch(isOpen, value => {
		if (typeof window === 'undefined') return
		if (!value) {
			release()
			return
		}
		window.history.pushState({ ...(window.history.state as object | null), [HISTORY_KEY]: true }, '')
		isPushed = true
		window.addEventListener('popstate', onPopState)
	})
	onBeforeUnmount(detach)
}
