import { computed } from 'vue'
import { formatMessage } from '@/locales/state'
import { formatMediaTime } from '@utils/media/mediaUtils'
import { UI_AUDIO, UI_SUBTITLES } from '@/locales/messages'
import type { SubtitleCue } from '@utils/media/subtitleUtils'
import type { BaseSubtitleEditorEmits, BaseSubtitleEditorProps } from '../types/BaseSubtitleEditor.types'

const FALLBACK_DURATION = 10
const KEY_STEP = 1
const PAGE_SHARE = 0.1

const tenths = (time: number): number => Math.round(time * 10) / 10
const now = (props: BaseSubtitleEditorProps): number => props.currentTime ?? 0

function useTimelineKeys(props: BaseSubtitleEditorProps, emit: BaseSubtitleEditorEmits, length: () => number) {
	const page = (): number => length() * PAGE_SHARE
	const moves: Record<string, (time: number) => number> = {
		ArrowLeft: time => time - KEY_STEP,
		ArrowDown: time => time - KEY_STEP,
		ArrowRight: time => time + KEY_STEP,
		ArrowUp: time => time + KEY_STEP,
		PageDown: time => time - page(),
		PageUp: time => time + page(),
		Home: () => 0,
		End: () => length(),
	}
	return (event: KeyboardEvent): void => {
		const move = moves[event.key]
		if (!move || event.altKey || event.ctrlKey || event.metaKey) return
		event.preventDefault()
		emit('update:currentTime', Math.min(Math.max(move(now(props)), 0), length()))
	}
}

export function useSubtitleTimeline(props: BaseSubtitleEditorProps, emit: BaseSubtitleEditorEmits) {
	const length = computed(() => props.duration ?? Math.max(FALLBACK_DURATION, ...props.cues.map(cue => cue.end)))
	const position = computed(() => Math.min(Math.max(now(props), 0), length.value))
	const share = (time: number): string => `${(Math.min(Math.max(time, 0), length.value) / length.value) * 100}%`
	const activeIndex = computed(() => props.cues.findIndex(cue => now(props) >= cue.start && now(props) < cue.end))
	const timeText = computed(() =>
		formatMessage(UI_AUDIO.TIME, {
			current: formatMediaTime(position.value, length.value),
			duration: formatMediaTime(length.value),
		}),
	)
	return {
		activeIndex,
		timelineMax: computed(() => tenths(length.value)),
		timelineNow: computed(() => tenths(position.value)),
		timelineText: computed(() =>
			activeIndex.value < 0
				? timeText.value
				: `${timeText.value}, ${formatMessage(UI_SUBTITLES.AT_CUE, { n: activeIndex.value + 1 })}`,
		),
		onTimelineKeydown: useTimelineKeys(props, emit, () => length.value),
		playheadStyle: computed(() => ({ left: share(now(props)) })),
		cueStyle: (cue: SubtitleCue) => ({ left: share(cue.start), width: share(Math.max(cue.end - cue.start, 0)) }),
		cueLabel: (cue: SubtitleCue, index: number): string =>
			formatMessage(UI_SUBTITLES.CUE, { n: index + 1, start: formatMediaTime(cue.start), end: formatMediaTime(cue.end) }),
		seekTimeline(event: MouseEvent): void {
			const rect = (event.currentTarget as HTMLElement).getBoundingClientRect()
			if (rect.width > 0) emit('update:currentTime', ((event.clientX - rect.left) / rect.width) * length.value)
		},
		goTo: (index: number): void => emit('update:currentTime', props.cues[index].start),
	}
}
