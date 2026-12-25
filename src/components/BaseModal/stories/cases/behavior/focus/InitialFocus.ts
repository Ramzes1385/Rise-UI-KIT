import { BaseText } from '@components/BaseText'
import type meta from '../../../BaseModal.stories'
import { BaseButton } from '@components/BaseButton'
import BaseModal from '../../../../ui/BaseModal.vue'
import type { StoryObj } from '@storybook/vue3-vite'
import { screen, waitFor, expect } from 'storybook/test'
import { storySource, useStorySetup } from '@/stories/helpers'

const OWN_ARGS = ['default', 'isOpen', 'title', 'ariaLabelledby', 'initialFocus', 'onUpdate:isOpen']

const state = { isOpen: false }

const template = `
	<BaseButton variant="outline" @click="isOpen = true">Подключить сервис</BaseButton>
	<BaseModal v-bind="args" v-model:is-open="isOpen" title="" aria-labelledby="connect-heading" initial-focus="#connect-heading">
		<BaseText id="connect-heading" tag="h2" tabindex="-1">Подключение сервиса</BaseText>
		<BaseText>Понадобится ключ доступа из настроек сервиса.</BaseText>
		<template #footer>
			<BaseButton @click="isOpen = false">Понятно</BaseButton>
		</template>
	</BaseModal>
`

export const InitialFocus: StoryObj<typeof meta> = {
	parameters: {
		docs: {
			description: {
				story: [
					'Свой заголовок в содержимом: `ariaLabelledby` даёт окну имя, `initialFocus` ставит на заголовок фокус при открытии —',
					'скринридер начинает чтение с него. После смены шага повторить это можно методом `focusInitial()` через ref.',
				].join('\n'),
			},
			source: storySource({ template, imports: ['BaseModal', 'BaseButton', 'BaseText'], state, omit: OWN_ARGS }),
		},
	},
	tags: ['!autodocs'],
	render: args => ({
		components: { BaseModal, BaseButton, BaseText },
		setup: useStorySetup(args, { state, slots: OWN_ARGS }),
		template,
	}),
	play: async ({ canvas, userEvent }) => {
		const trigger = canvas.getByRole('button', { name: 'Подключить сервис' })
		await userEvent.click(trigger)
		await screen.findByRole('dialog', { name: 'Подключение сервиса' })
		await waitFor(() => expect(screen.getByRole('heading', { name: 'Подключение сервиса' })).toHaveFocus())

		await userEvent.keyboard('{Escape}')
		await waitFor(() => expect(trigger).toHaveFocus())
	},
}
