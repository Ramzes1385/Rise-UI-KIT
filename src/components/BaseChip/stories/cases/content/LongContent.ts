import { expect } from 'storybook/test'
import type meta from '../../BaseChip.stories'
import BaseChip from '../../../ui/BaseChip.vue'
import { BaseButton } from '@components/BaseButton'
import type { StoryObj } from '@storybook/vue3-vite'
import { storySource, useStorySetup } from '@/stories/helpers'

const template = `
	<div style="padding-block: 12px; padding-inline: 12px 64px;">
		<BaseChip v-bind="args"><BaseButton variant="outline">Журнал изменений</BaseButton></BaseChip>
	</div>
`

export const LongContent: StoryObj<typeof meta> = {
	parameters: {
		docs: {
			description: { story: 'Текст вместо числа: индикатор растягивается по ширине текста и не переносит его на вторую строку.' },
			source: storySource({ template, imports: ['BaseChip', 'BaseButton'] }),
		},
	},
	args: { content: 'Новое обновление' },
	render: args => ({
		components: { BaseChip, BaseButton },
		setup: useStorySetup(args),
		template,
	}),
	play: async ({ canvas }) => {
		const badge = canvas.getByText('Новое обновление').closest('.base-chip__badge') as HTMLElement
		const { width, height } = badge.getBoundingClientRect()
		await expect(height).toBe(18)
		await expect(width).toBeGreaterThan(height)
	},
}
