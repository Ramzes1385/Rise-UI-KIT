import type meta from '../../BaseModal.stories'
import BaseModal from '../../../ui/BaseModal.vue'
import { BaseInput } from '@components/BaseInput'
import { BaseButton } from '@components/BaseButton'
import type { StoryObj } from '@storybook/vue3-vite'
import { storySource, useStorySetup } from '@/stories/helpers'
import { screen, waitFor, within, expect } from 'storybook/test'

const OWN_ARGS = ['default', 'isOpen', 'title', 'placement', 'animation', 'onUpdate:isOpen']

const state = { isOpen: false, isDocked: false, name: 'Проверить форму заявки' }

const template = `
	<BaseButton variant="outline" @click="isOpen = true">Открыть задачу</BaseButton>
	<BaseModal
		v-bind="args"
		v-model:is-open="isOpen"
		title="Задача"
		:placement="isDocked ? 'right' : 'center'"
		:animation="isDocked ? 'slide' : 'scale'">
		<BaseInput v-model="name" label="Название" />
		<template #footer>
			<BaseButton variant="outline" @click="isDocked = !isDocked">{{ isDocked ? 'Открыть в окне' : 'Открыть справа' }}</BaseButton>
		</template>
	</BaseModal>
`

export const Placement: StoryObj<typeof meta> = {
	parameters: {
		docs: {
			description: {
				story: [
					'Место окна: `placement` `left` или `right` прижимает окно к краю экрана во всю высоту. Место меняется и у открытого окна:',
					'содержимое не пересоздаётся, поэтому введённый текст и фокус остаются. Въезд от края — `animation="slide"`.',
				].join('\n'),
			},
			source: storySource({ template, imports: ['BaseModal', 'BaseButton', 'BaseInput'], state, omit: OWN_ARGS }),
		},
	},
	tags: ['!autodocs'],
	render: args => ({
		components: { BaseModal, BaseButton, BaseInput },
		setup: useStorySetup(args, { state, slots: OWN_ARGS }),
		template,
	}),
	play: async ({ canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole('button', { name: 'Открыть задачу' }))
		const dialog = await screen.findByRole('dialog', { name: 'Задача' })
		await userEvent.type(within(dialog).getByLabelText('Название'), ' и письмо')
		await userEvent.click(within(dialog).getByRole('button', { name: 'Открыть справа' }))

		await expect(within(dialog).getByRole('button', { name: 'Открыть в окне' })).toHaveFocus()
		await expect(within(dialog).getByLabelText('Название')).toHaveValue('Проверить форму заявки и письмо')
		await waitFor(() => {
			const box = dialog.getBoundingClientRect()
			expect(box.right).toBeCloseTo(document.documentElement.clientWidth, 0)
			expect(box.height).toBeCloseTo(document.documentElement.clientHeight, 0)
		})
	},
}
