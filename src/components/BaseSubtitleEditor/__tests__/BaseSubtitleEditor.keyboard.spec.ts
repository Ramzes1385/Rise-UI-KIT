import '@testing-library/jest-dom/vitest'
import { defineComponent, ref } from 'vue'
import userEvent from '@testing-library/user-event'
import BaseSubtitleEditor from '../ui/BaseSubtitleEditor.vue'
import type { SubtitleCue } from '@utils/media/subtitleUtils'
import { fireEvent, render, screen } from '@testing-library/vue'
import { useSubtitleTimeline } from '../model/useSubtitleTimeline'

const CUES: SubtitleCue[] = [
	{ start: 0, end: 3, text: 'Первая' },
	{ start: 3, end: 6.5, text: 'Вторая' },
]

function renderLinked(props: Record<string, unknown> = {}) {
	const time = ref(4)
	const Host = defineComponent({
		components: { BaseSubtitleEditor },
		setup: () => ({ time, cues: CUES, extra: props }),
		template: '<BaseSubtitleEditor v-model:current-time="time" :cues="cues" :duration="20" v-bind="extra" />',
	})
	render(Host)
	return { time, slider: screen.getByRole('slider', { name: 'Реплики на шкале времени' }) }
}

describe('BaseSubtitleEditor: шкала с клавиатуры', () => {
	it('шкала — ползунок в Tab-порядке: имя, границы, значение и текст значения', async () => {
		render(BaseSubtitleEditor, { props: { cues: CUES, currentTime: 4.04, duration: 20 } })
		const slider = screen.getByRole('slider', { name: 'Реплики на шкале времени' })
		expect(slider).toHaveAttribute('tabindex', '0')
		expect(slider).not.toHaveAttribute('aria-hidden')
		expect(slider).toHaveAttribute('aria-valuemin', '0')
		expect(slider).toHaveAttribute('aria-valuemax', '20')
		expect(slider).toHaveAttribute('aria-valuenow', '4')
		expect(slider).toHaveAttribute('aria-valuetext', '0:04 из 0:20, реплика 2')
		expect(slider.querySelector('.base-subtitle-editor__playhead')).toHaveAttribute('aria-hidden', 'true')
		const user = userEvent.setup()
		for (const name of ['Добавить реплику', 'Загрузить .vtt или .srt', 'Скачать .vtt', 'Скачать .srt']) {
			await user.tab()
			expect(screen.getByRole('button', { name })).toHaveFocus()
		}
		await user.tab()
		expect(slider).toHaveFocus()
	})

	it('вне реплик текст значения — только время; позиция за пределами шкалы прижимается к краю', async () => {
		const { rerender } = render(BaseSubtitleEditor, { props: { cues: CUES, currentTime: 12.3, duration: 20 } })
		const slider = screen.getByRole('slider')
		expect(slider).toHaveAttribute('aria-valuetext', '0:12 из 0:20')
		expect(slider).toHaveAttribute('aria-valuenow', '12.3')
		await rerender({ cues: CUES, currentTime: 25, duration: 20 })
		expect(slider).toHaveAttribute('aria-valuenow', '20')
		expect(slider).toHaveAttribute('aria-valuetext', '0:20 из 0:20')
		await rerender({ cues: CUES, currentTime: -3, duration: 20 })
		expect(slider).toHaveAttribute('aria-valuenow', '0')
	})

	it('без duration и позиции: шкала до конца реплик (не короче 10 с), позиция 0', () => {
		render(BaseSubtitleEditor, { props: { cues: [], currentTime: undefined } })
		const slider = screen.getByRole('slider')
		expect(slider).toHaveAttribute('aria-valuemax', '10')
		expect(slider).toHaveAttribute('aria-valuenow', '0')
		expect(slider).toHaveAttribute('aria-valuetext', '0:00 из 0:10')
	})

	it('стрелки — по 1 с, PageUp и PageDown — на 10% длины, Home и End — к краям', async () => {
		const user = userEvent.setup()
		const { time, slider } = renderLinked()
		slider.focus()
		await user.keyboard('{ArrowRight}')
		expect(time.value).toBe(5)
		await user.keyboard('{ArrowUp}')
		expect(time.value).toBe(6)
		await user.keyboard('{ArrowDown}{ArrowLeft}')
		expect(time.value).toBe(4)
		await user.keyboard('{PageUp}')
		expect(time.value).toBe(6)
		await user.keyboard('{PageDown}{PageDown}')
		expect(time.value).toBe(2)
		await user.keyboard('{End}')
		expect(time.value).toBe(20)
		expect(slider).toHaveAttribute('aria-valuetext', '0:20 из 0:20')
		await user.keyboard('{Home}')
		expect(time.value).toBe(0)
		expect(slider).toHaveAttribute('aria-valuetext', '0:00 из 0:20, реплика 1')
	})

	it('значение не выходит за 0 и длину шкалы', async () => {
		const user = userEvent.setup()
		const { time, slider } = renderLinked()
		slider.focus()
		await user.keyboard('{Home}{ArrowLeft}{PageDown}')
		expect(time.value).toBe(0)
		await user.keyboard('{End}{ArrowRight}{PageUp}')
		expect(time.value).toBe(20)
	})

	it('клавиша вне ползунка и сочетания с модификаторами не перематывают и не гасятся', async () => {
		const { slider } = renderLinked()
		const keys = [{ key: 'a' }, { key: 'ArrowRight', altKey: true }, { key: 'Home', ctrlKey: true }, { key: 'End', metaKey: true }]
		for (const init of keys) {
			const event = new KeyboardEvent('keydown', { ...init, bubbles: true, cancelable: true })
			slider.dispatchEvent(event)
			expect(event.defaultPrevented).toBe(false)
		}
		const handled = new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true })
		slider.dispatchEvent(handled)
		expect(handled.defaultPrevented).toBe(true)
	})

	it('без currentTime отсчёт с нуля: событие update:currentTime', async () => {
		const { emitted } = render(BaseSubtitleEditor, { props: { cues: CUES, currentTime: undefined, duration: 20 } })
		await fireEvent.keyDown(screen.getByRole('slider'), { key: 'ArrowRight' })
		expect(emitted('update:currentTime')).toEqual([[1]])
	})

	it('модель шкалы без currentTime в пропсах считает позицию нулём', () => {
		const emit = vi.fn()
		const timeline = useSubtitleTimeline({ cues: CUES, duration: 20 }, emit)
		expect(timeline.timelineNow.value).toBe(0)
		expect(timeline.activeIndex.value).toBe(0)
		expect(timeline.playheadStyle.value).toEqual({ left: '0%' })
		timeline.onTimelineKeydown(new KeyboardEvent('keydown', { key: 'End' }))
		expect(emit).toHaveBeenCalledWith('update:currentTime', 20)
	})

	it('только просмотр: перемотка с клавиатуры остаётся, как и переход к реплике', async () => {
		const user = userEvent.setup()
		const { time, slider } = renderLinked({ isDisabled: true })
		expect(slider).toHaveAttribute('tabindex', '0')
		slider.focus()
		await user.keyboard('{ArrowRight}')
		expect(time.value).toBe(5)
	})

	it('RTL: ось времени не зеркалится — стрелка вправо перематывает вперёд', async () => {
		document.documentElement.setAttribute('dir', 'rtl')
		const user = userEvent.setup()
		const { time, slider } = renderLinked()
		slider.focus()
		await user.keyboard('{ArrowRight}')
		document.documentElement.removeAttribute('dir')
		expect(time.value).toBe(5)
	})
})
