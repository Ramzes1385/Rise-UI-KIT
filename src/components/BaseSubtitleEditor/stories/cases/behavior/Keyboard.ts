import { expect, waitFor } from 'storybook/test'
import type { StoryObj } from '@storybook/vue3-vite'
import type meta from '../../BaseSubtitleEditor.stories'
import BaseSubtitleEditor from '../../../ui/BaseSubtitleEditor.vue'
import { storySource, tabTo, useStorySetup } from '@/stories/helpers'

const models = { cues: 'cues', currentTime: 'currentTime' }

const template = `
	<BaseSubtitleEditor v-bind="args" v-model:cues="cues" v-model:current-time="currentTime" />
`

export const Keyboard: StoryObj<typeof meta> = {
	tags: ['!autodocs'],
	parameters: {
		docs: {
			description: {
				story: [
					'Шкала реплик — ползунок (`role="slider"`) в Tab-порядке после кнопок панели: стрелки перематывают на 1 с, PageUp и PageDown —',
					'на 10% длины, Home и End — к началу и концу. Текст значения — «0:04 из 0:12, реплика 2». Ось времени в RTL не зеркалится,',
					'перемотка доступна и в режиме «только просмотр». Остальное — Tab по полям и кнопкам строк.',
				].join('\n'),
			},
			source: storySource({ template, imports: ['BaseSubtitleEditor'], models }),
		},
	},
	render: args => ({
		components: { BaseSubtitleEditor },
		setup: useStorySetup(args, { models }),
		template,
	}),
	play: async ({ canvas, userEvent }) => {
		const slider = canvas.getByRole('slider', { name: 'Реплики на шкале времени' })
		await tabTo(slider, userEvent, 10)
		await expect(getComputedStyle(slider).outlineStyle).toBe('solid')
		await expect(slider).toHaveAttribute('aria-valuetext', '0:04 из 0:12, реплика 2')
		await userEvent.keyboard('{ArrowRight}')
		await waitFor(() => expect(slider).toHaveAttribute('aria-valuetext', '0:05 из 0:12, реплика 2'))
		await userEvent.keyboard('{PageUp}{PageUp}')
		await waitFor(() => expect(slider).toHaveAttribute('aria-valuetext', '0:07 из 0:12, реплика 3'))
		await waitFor(() => expect(canvas.getAllByRole('listitem')[2]).toHaveAttribute('aria-current', 'true'))
		await userEvent.keyboard('{End}')
		await waitFor(() => expect(slider).toHaveAttribute('aria-valuenow', '12'))
		await userEvent.keyboard('{Home}')
		await waitFor(() => expect(slider).toHaveAttribute('aria-valuetext', '0:00 из 0:12, реплика 1'))
		await expect(slider).toHaveFocus()
	},
}
