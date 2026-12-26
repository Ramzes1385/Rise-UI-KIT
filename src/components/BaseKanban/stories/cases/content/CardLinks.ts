import { expect } from 'storybook/test'
import type meta from '../../BaseKanban.stories'
import BaseKanban from '../../../ui/BaseKanban.vue'
import { CARDS, SMALL_COLUMNS } from '../../shared'
import type { StoryObj } from '@storybook/vue3-vite'
import { storySource, useStorySetup } from '@/stories/helpers'

const models = { cards: 'cards' }

const template = `
	<BaseKanban v-bind="args" v-model:cards="cards" />
`

export const CardLinks: StoryObj<typeof meta> = {
	parameters: {
		docs: {
			description: {
				story: [
					'`to` (маршрут приложения) или `href` у карточки делает её ссылкой: адрес видно и можно скопировать, Ctrl+клик, средняя',
					'кнопка и «Открыть в новой вкладке» в меню карточки открывают её рядом. Перетаскивание и клавиатура — как у обычных карточек.',
				].join(' '),
			},
			source: storySource({ template, imports: ['BaseKanban'], models }),
		},
	},
	args: { columns: SMALL_COLUMNS, cards: CARDS.slice(0, 5).map(card => ({ ...card, href: `#${card.key}` })) },
	render: args => ({
		components: { BaseKanban },
		setup: useStorySetup(args, { models }),
		template,
	}),
	play: async ({ canvas }) => {
		await expect(canvas.getByRole('link', { name: 'Канбан-доска' })).toHaveAttribute('href', '#RISE-097')
	},
}
