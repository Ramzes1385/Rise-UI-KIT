import { expect } from 'storybook/test'
import type meta from '../../BaseKanban.stories'
import BaseKanban from '../../../ui/BaseKanban.vue'
import { CARDS, SMALL_COLUMNS } from '../../shared'
import { BaseButton } from '@components/BaseButton'
import type { StoryObj } from '@storybook/vue3-vite'
import { storySource, useStorySetup } from '@/stories/helpers'

const models = { cards: 'cards' }

const template = `
	<BaseKanban v-bind="args" v-model:cards="cards">
		<template #column-footer="{ column, cards: columnCards }">
			<BaseButton v-if="column.count > columnCards.length" variant="ghost">
				Ещё {{ column.count - columnCards.length }}
			</BaseButton>
		</template>
	</BaseKanban>
`

export const ColumnHeader: StoryObj<typeof meta> = {
	parameters: {
		docs: {
			description: {
				story: [
					'`heading-level` делает название колонки заголовком страницы: скринридер переходит по ним. `count` у колонки — сколько в ней',
					'карточек на самом деле, если загружены не все; остальные открывает кнопка в слоте `column-footer`.',
				].join(' '),
			},
			source: storySource({ template, imports: ['BaseKanban', 'BaseButton'], models }),
		},
	},
	args: {
		headingLevel: 3,
		columns: SMALL_COLUMNS.map((column, index) => (index ? { ...column, limit: undefined, count: 40 } : column)),
		cards: CARDS.slice(0, 5),
	},
	render: args => ({
		components: { BaseKanban, BaseButton },
		setup: useStorySetup(args, { models }),
		template,
	}),
	play: async ({ canvas, canvasElement }) => {
		await expect(canvas.getAllByRole('heading', { level: 3 })).toHaveLength(SMALL_COLUMNS.length)
		await expect(canvasElement.querySelectorAll('.base-kanban__count')[1]).toHaveTextContent(/^40$/)
	},
}
