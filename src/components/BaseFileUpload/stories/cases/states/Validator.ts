import { documentFile } from '../../shared'
import { waitFor, expect } from 'storybook/test'
import type meta from '../../BaseFileUpload.stories'
import type { StoryObj } from '@storybook/vue3-vite'
import BaseFileUpload from '../../../ui/BaseFileUpload.vue'
import { storySource, useStorySetup } from '@/stories/helpers'

const template = `<BaseFileUpload v-bind="args" :validator="checkFiles" />`

const script = `
function checkFiles(files: File[]): string | undefined {
	return files.length > 2 ? 'Прикрепите не больше двух файлов' : undefined
}
`

function checkFiles(files: File[]): string | undefined {
	return files.length > 2 ? 'Прикрепите не больше двух файлов' : undefined
}

export const Validator: StoryObj<typeof meta> = {
	parameters: {
		docs: {
			description: {
				story: [
					'Проверка приложения: `validator` получает список, каким он станет, и возвращает текст ошибки. Тогда не добавляется ни один',
					'из выбранных файлов. Проверки `accept`, `maxSize` и `maxCount` при этом не работают — правила целиком у приложения.',
				].join('\n'),
			},
			source: storySource({ template, imports: ['BaseFileUpload'], script, omit: ['validator'] }),
		},
	},
	args: { isMultiple: true, label: 'Скан паспорта' },
	render: args => ({
		components: { BaseFileUpload },
		setup: useStorySetup(args, { data: { checkFiles } }),
		template,
	}),
	play: async ({ canvas, userEvent }) => {
		const input = canvas.getByLabelText('Скан паспорта')
		await userEvent.upload(input, [documentFile('1.pdf', 20), documentFile('2.pdf', 20), documentFile('3.pdf', 20)])
		await waitFor(() => expect(canvas.getByText('Прикрепите не больше двух файлов')).toBeVisible())
		await expect(canvas.queryByText('1.pdf')).not.toBeInTheDocument()

		await userEvent.upload(input, [documentFile('1.pdf', 20), documentFile('2.pdf', 20)])
		await waitFor(() => expect(canvas.queryByText('Прикрепите не больше двух файлов')).not.toBeInTheDocument())
		await expect(canvas.getByText('1.pdf')).toBeInTheDocument()
		await expect(canvas.getByText('2.pdf')).toBeInTheDocument()
	},
}
