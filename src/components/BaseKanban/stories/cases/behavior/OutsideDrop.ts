import type meta from '../../BaseKanban.stories'
import { expect, waitFor } from 'storybook/test'
import BaseKanban from '../../../ui/BaseKanban.vue'
import { CARDS, SMALL_COLUMNS } from '../../shared'
import { BaseButton } from '@components/BaseButton'
import type { StoryObj } from '@storybook/vue3-vite'
import { storySource, useStorySetup } from '@/stories/helpers'

const pointer = (type: string, x: number, y: number) =>
	new PointerEvent(type, { bubbles: true, clientX: x, clientY: y, button: 0, pointerType: 'mouse' })

const models = { cards: 'cards' }

const state = { over: null as string | null }

const template = `
	<div style="display: grid; gap: 12px">
		<div style="display: flex; flex-wrap: wrap; gap: 8px">
			<BaseButton
				v-for="column in args.columns"
				:key="column.id"
				:variant="over === column.id ? 'solid' : 'outline'"
				:data-kanban-drop="column.id">
				{{ column.title }}
			</BaseButton>
		</div>
		<BaseKanban v-bind="args" v-model:cards="cards" @drag-column="over = $event" />
	</div>
`

export const OutsideDrop: StoryObj<typeof meta> = {
	parameters: {
		docs: {
			description: {
				story: [
					'Элемент с `data-kanban-drop="<id колонки>"` в любом месте страницы принимает карточку в эту колонку — в конец.',
					'Например, на телефоне видна одна колонка, а остальные — кнопками над доской. Какая колонка сейчас под карточкой,',
					'сообщает `drag-column`.',
				].join(' '),
			},
			source: storySource({ template, imports: ['BaseKanban', 'BaseButton'], models, state }),
		},
	},
	args: { columns: SMALL_COLUMNS, cards: CARDS.slice(0, 5) },
	render: args => ({
		components: { BaseKanban, BaseButton },
		setup: useStorySetup(args, { models, state }),
		template,
	}),
	play: async ({ canvas, args }) => {
		const [, target] = args.columns
		const card = canvas.getByRole('button', { name: 'Поиск по эмодзи' })
		const button = canvas.getByRole('button', { name: target.title })
		const from = card.getBoundingClientRect()
		const to = button.getBoundingClientRect()
		card.dispatchEvent(pointer('pointerdown', from.left + 20, from.top + 10))
		window.dispatchEvent(pointer('pointermove', to.left + 10, to.top + 10))
		await waitFor(() => expect(button).toHaveClass('base-button--solid'))
		window.dispatchEvent(pointer('pointerup', to.left + 10, to.top + 10))
		await expect(args.onMove).toHaveBeenCalledWith(expect.objectContaining({ to: expect.objectContaining({ columnId: target.id }) }))
		await waitFor(() => expect(button).toHaveClass('base-button--outline'))
	},
}
