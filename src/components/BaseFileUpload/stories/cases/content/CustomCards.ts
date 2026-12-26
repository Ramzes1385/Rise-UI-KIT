import { documentFile } from '../../shared'
import { fn, expect } from 'storybook/test'
import { BaseText } from '@components/BaseText'
import { BaseButton } from '@components/BaseButton'
import type meta from '../../BaseFileUpload.stories'
import type { StoryObj } from '@storybook/vue3-vite'
import BaseFileUpload from '../../../ui/BaseFileUpload.vue'
import { storySource, useStorySetup } from '@/stories/helpers'

const template = `
	<BaseFileUpload v-bind="args">
		<template #control="{ open, isDisabled, errorsId }">
			<BaseButton variant="outline" :is-disabled="isDisabled" :aria-describedby="errorsId" @click="open">Добавить файлы</BaseButton>
		</template>
		<template #item="{ item, index, remove, isDisabled }">
			<BaseText>{{ index + 1 }}. {{ item.name }}</BaseText>
			<BaseButton variant="ghost" :is-disabled="isDisabled" :aria-label="'Убрать ' + item.name" @click="remove">Убрать</BaseButton>
		</template>
	</BaseFileUpload>
`

export const CustomCards: StoryObj<typeof meta> = {
	parameters: {
		docs: {
			description: {
				story: [
					'Свой вид: слот `control` ставит вместо зоны кнопку приложения (`open` открывает выбор, перетаскивать файлы можно над всем',
					'компонентом), слот `item` — содержимое строки: карточка, просмотр, скачивание. Имя полю без `label` даёт `ariaLabel`.',
				].join('\n'),
			},
			source: storySource({ template, imports: ['BaseFileUpload', 'BaseButton', 'BaseText'] }),
		},
	},
	args: { isMultiple: true, label: '', ariaLabel: 'Файлы задачи' },
	render: args => ({
		components: { BaseFileUpload, BaseButton, BaseText },
		setup: useStorySetup(args),
		template,
	}),
	play: async ({ canvas, userEvent }) => {
		const input = canvas.getByLabelText('Файлы задачи')
		const openPicker = fn()
		input.addEventListener('click', openPicker)
		await userEvent.click(canvas.getByRole('button', { name: 'Добавить файлы' }))
		await expect(openPicker).toHaveBeenCalledOnce()

		await userEvent.upload(input, [documentFile('Бриф.pdf', 20), documentFile('Смета.pdf', 20)])
		await expect(await canvas.findByText('2. Смета.pdf')).toBeVisible()
		await userEvent.click(canvas.getByRole('button', { name: 'Убрать Бриф.pdf' }))
		await expect(await canvas.findByText('1. Смета.pdf')).toBeVisible()
	},
}
