import type meta from '../../BaseKanban.stories'
import { expect, waitFor } from 'storybook/test'
import BaseKanban from '../../../ui/BaseKanban.vue'
import type { StoryObj } from '@storybook/vue3-vite'
import { storySource, useStorySetup } from '@/stories/helpers'

const touch = (type: string, x: number, y: number) =>
	new PointerEvent(type, { bubbles: true, clientX: x, clientY: y, button: 0, pointerType: 'touch' })

const models = { cards: 'cards' }

const template = `
	<BaseKanban v-bind="args" v-model:cards="cards" />
`

export const TouchDrag: StoryObj<typeof meta> = {
	parameters: {
		docs: {
			description: {
				story: [
					'Перенос пальцем: подержите карточку четверть секунды, она поднимется — дальше ведите её. До этого палец прокручивает',
					'страницу. У края экрана и доски прокрутка идёт сама. Подержать и отпустить на месте — открыть меню карточки.',
				].join(' '),
			},
			source: storySource({ template, imports: ['BaseKanban'], models }),
		},
	},
	render: args => ({
		components: { BaseKanban },
		setup: useStorySetup(args, { models }),
		template,
	}),
	play: async ({ canvas, canvasElement, args }) => {
		const card = canvas.getByRole('button', { name: 'Экспорт таблицы в CSV' })
		const from = card.getBoundingClientRect()
		const review = (canvasElement.querySelector('[data-column-id="review"]') as HTMLElement).getBoundingClientRect()
		const ghost = () => canvasElement.ownerDocument.querySelector('.base-kanban__ghost')
		card.dispatchEvent(touch('pointerdown', from.left + 20, from.top + 10))
		await expect(ghost()).toBeNull()
		await waitFor(() => expect(ghost()).not.toBeNull())
		window.dispatchEvent(touch('pointermove', review.left + 40, review.top + 60))
		window.dispatchEvent(touch('pointerup', review.left + 40, review.top + 60))
		await waitFor(() => expect(canvas.getByRole('list', { name: /^На проверке/ })).toHaveTextContent('Экспорт таблицы в CSV'))
		await expect(args.onMove).toHaveBeenCalledWith(expect.objectContaining({ to: expect.objectContaining({ columnId: 'review' }) }))
		await waitFor(() => expect(ghost()).toBeNull())
	},
}
