import { safeUrl } from '../playback/timeline'
import { useFlash } from '../progress/usePresentationLock'
import { computed, ref, shallowReactive, watch } from 'vue'
import type { SubtitleCue } from '@utils/media/subtitleUtils'
import { UI_PLAYER } from '@components/BaseMediaPlayer/model/messages'
import { decodeSubtitles, parseSubtitles } from '@utils/media/subtitleUtils'
import type { PresentationCaptionsSource } from '../../types/PresentationModel.types'
import { activeCueText, cueLines } from '@components/BaseMediaPlayer/model/captions/subtitles'
import { MEDIA_CAPTION_PRESETS } from '@components/BaseMediaPlayer/types/content/MediaSubtitles.types'
import type { BasePresentationPlayerEmits, BasePresentationPlayerProps } from '../../types/BasePresentationPlayer.types'

async function fetchCues(src: string, credentials: 'include' | 'same-origin'): Promise<SubtitleCue[]> {
	const response = await fetch(src, { credentials })
	if (!response.ok) throw new Error(`HTTP ${response.status}`)
	const cues = parseSubtitles(decodeSubtitles(await response.arrayBuffer()))
	if (!cues.length) throw new Error('No cues')
	return cues
}

function useCueCache(props: BasePresentationPlayerProps, onError: () => void) {
	const cache = shallowReactive(new Map<string, SubtitleCue[]>())
	const failed = shallowReactive(new Set<string>())
	const requests = new Set<string>()
	return {
		cache,
		failed,
		async load(src: string): Promise<void> {
			if (cache.has(src) || requests.has(src)) return
			failed.delete(src)
			requests.add(src)
			try {
				cache.set(src, await fetchCues(src, props.crossorigin === 'use-credentials' ? 'include' : 'same-origin'))
			} catch {
				failed.add(src)
				onError()
			} finally {
				requests.delete(src)
			}
		},
	}
}

export function usePresentationCaptions(
	props: BasePresentationPlayerProps,
	emit: BasePresentationPlayerEmits,
	source: PresentationCaptionsSource,
) {
	const announcer = useFlash(source.index)
	const cues = useCueCache(props, () => announcer.show(UI_PLAYER.CAPTIONS_ERROR))
	const isOn = ref(props.isCaptionsOn ?? true)
	const src = computed(() => (source.isShared() ? safeUrl(props.captions) : safeUrl(props.slides[source.index()]?.captions)))
	const hasCaptions = computed(() =>
		source.isShared() ? Boolean(safeUrl(props.captions)) : props.slides.some(slide => Boolean(safeUrl(slide.captions))),
	)
	watch(
		() => props.isCaptionsOn,
		value => {
			if (value !== undefined) isOn.value = value
		},
	)
	watch(
		[src, isOn],
		([url, on]) => {
			if (url && on) void cues.load(url)
		},
		{ immediate: true },
	)

	const lines = computed(() => {
		const url = src.value
		if (!url || !isOn.value) return []
		return cueLines(activeCueText(cues.cache.get(url) ?? [], source.time()))
	})
	const error = computed(() => (src.value && isOn.value && cues.failed.has(src.value) ? UI_PLAYER.CAPTIONS_ERROR : ''))
	const boxStyle = { left: `${MEDIA_CAPTION_PRESETS.bottom.x}%`, top: `${MEDIA_CAPTION_PRESETS.bottom.y}%` }

	return {
		hasCaptions,
		isCaptionsOn: computed(() => isOn.value && hasCaptions.value),
		captionView: computed(() => ({ lines: lines.value, error: error.value, boxStyle })),
		captionAnnouncement: announcer.flash,
		toggleCaptions(): void {
			if (!hasCaptions.value) return
			isOn.value = !isOn.value
			emit('update:isCaptionsOn', isOn.value)
		},
	}
}
