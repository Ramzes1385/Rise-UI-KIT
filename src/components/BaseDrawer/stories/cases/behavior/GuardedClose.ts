import { BaseText } from '@components/BaseText'
import type meta from '../../BaseDrawer.stories'
import BaseDrawer from '../../../ui/BaseDrawer.vue'
import { BaseButton } from '@components/BaseButton'
import type { StoryObj } from '@storybook/vue3-vite'
import { BaseCheckbox } from '@components/BaseCheckbox'
import { expect, screen, waitFor } from 'storybook/test'
import { storySource, useStorySetup } from '@/stories/helpers'

const OWN_ARGS = ['isOpen', 'title', 'description', 'onUpdate:isOpen']

const state = { isOpen: false, hasChanges: true, refusals: 0 }

const template = `
	<BaseButton variant="outline" @click="isOpen = true">Открыть черновик</BaseButton>
	<BaseDrawer
		v-bind="args"
		title="Черновик заказа"
		:is-open="isOpen"
		@update:is-open="value => (hasChanges ? (refusals += 1) : (isOpen = value))">
		<BaseCheckbox v-model="hasChanges" label="Есть несохранённые изменения" />
		<BaseText role="status">{{ refusals ? 'Закрытие отменено: сначала сохраните черновик' : '' }}</BaseText>
		<template #footer>
			<BaseButton @click="hasChanges = false; isOpen = false">Сохранить и закрыть</BaseButton>
		</template>
	</BaseDrawer>
`

function swipe(handle: HTMLElement, distance: number): void {
	const rect = handle.getBoundingClientRect()
	const x = rect.left + rect.width / 2
	const y = rect.top + rect.height / 2
	const pointer = (type: string, clientY: number) =>
		new PointerEvent(type, { bubbles: true, button: 0, pointerId: 1, pointerType: 'mouse', clientX: x, clientY })
	handle.dispatchEvent(pointer('pointerdown', y))
	handle.dispatchEvent(pointer('pointermove', y + distance))
	handle.dispatchEvent(pointer('pointerup', y + distance))
}

export const GuardedClose: StoryObj<typeof meta> = {
	name: 'Отказ закрыть',
	parameters: {
		controls: { include: ['direction', 'isDraggable'] },
		docs: {
			description: {
				story: [
					'Управляемый режим: родитель получает `update:isOpen` и может не закрывать панель — например, пока есть',
					'несохранённые изменения. Панель, которую смахнули за край, тогда возвращается на место, подложка и фокус остаются',
					'рабочими. Смахните панель вниз за ручку: закрытие отменится; «Сохранить и закрыть» закрывает панель.',
				].join('\n'),
			},
			source: storySource({
				template,
				imports: ['BaseDrawer', 'BaseButton', 'BaseCheckbox', 'BaseText'],
				state,
				omit: OWN_ARGS,
			}),
		},
	},
	tags: ['!autodocs'],
	render: args => ({
		components: { BaseDrawer, BaseButton, BaseCheckbox, BaseText },
		setup: useStorySetup(args, { state, slots: OWN_ARGS }),
		template,
	}),
	play: async ({ canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole('button', { name: 'Открыть черновик' }))
		const dialog = await screen.findByRole('dialog', { name: 'Черновик заказа' })
		await waitFor(() => expect(dialog).toBeVisible())
		swipe(dialog.querySelector('.base-drawer__handle') as HTMLElement, dialog.offsetHeight)
		await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Закрытие отменено'))
		await waitFor(() => expect(dialog.style.translate).toBe(''))
		await waitFor(() => expect(dialog).toBeVisible())
		await userEvent.click(screen.getByRole('button', { name: 'Сохранить и закрыть' }))
		await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
	},
}
