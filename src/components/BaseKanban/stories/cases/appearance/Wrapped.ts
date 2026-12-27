import { expect } from 'storybook/test'
import type meta from '../../BaseKanban.stories'
import BaseKanban from '../../../ui/BaseKanban.vue'
import type { StoryObj } from '@storybook/vue3-vite'
import { storySource, useStorySetup } from '@/stories/helpers'

const models = { cards: 'cards' }

const template = `
	<div style="max-width: 640px">
		<BaseKanban v-bind="args" v-model:cards="cards" />
	</div>
`

export const Wrapped: StoryObj<typeof meta> = {
	parameters: {
		docs: {
			description: {
				story: [
					'`is-wrapped`: колонки, которым не хватило ширины, переходят в следующий ряд, а не уходят за край. Карточки переносятся и',
					'между рядами. Наименьшая ширина колонки — токен `--rise-kanban-column-min-width`.',
				].join(' '),
			},
			source: storySource({ template, imports: ['BaseKanban'], models }),
		},
	},
	args: { isWrapped: true },
	render: args => ({
		components: { BaseKanban },
		setup: useStorySetup(args, { models }),
		template,
	}),
	play: async ({ canvasElement }) => {
		const [first, , third] = [...canvasElement.querySelectorAll('[data-column-id]')].map(column => column.getBoundingClientRect())
		await expect(third.top).toBeGreaterThanOrEqual(first.bottom)
		await expect(third.left).toBe(first.left)
	},
}
