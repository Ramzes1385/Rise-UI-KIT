import { ref, shallowRef } from 'vue'
import { documentFile } from '../../shared'
import { waitFor, expect } from 'storybook/test'
import type meta from '../../BaseFileUpload.stories'
import type { StoryObj } from '@storybook/vue3-vite'
import { BaseCheckbox } from '@components/BaseCheckbox'
import BaseFileUpload from '../../../ui/BaseFileUpload.vue'
import { storySource, useStorySetup } from '@/stories/helpers'

const template = `
	<div class="story-stack">
		<BaseCheckbox v-model="isLocked" label="Только чтение" />
		<BaseFileUpload v-bind="args" v-model="files" :is-readonly="isLocked" />
	</div>
`

const script = `
const isLocked = ref(false)
const files = shallowRef<File[]>([new File(['Текст договора'], 'Договор.pdf', { type: 'application/pdf' })])
`

export const Controlled: StoryObj<typeof meta> = {
	parameters: {
		docs: {
			description: {
				story: [
					'Список приложения: `v-model` показывает уже сохранённые файлы и отдаёт новый список после выбора и удаления.',
					'`isReadonly` оставляет только список — без зоны выбора и кнопок удаления.',
				].join('\n'),
			},
			source: storySource({
				template,
				imports: ['BaseFileUpload', 'BaseCheckbox'],
				vue: ['ref', 'shallowRef'],
				script,
				omit: ['modelValue', 'isReadonly'],
			}),
		},
	},
	args: { isMultiple: true, label: 'Документы заказа' },
	render: args => ({
		components: { BaseFileUpload, BaseCheckbox },
		setup: useStorySetup(args, {
			setup: () => ({ isLocked: ref(false), files: shallowRef<File[]>([documentFile('Договор.pdf', 1840)]) }),
		}),
		template,
	}),
	play: async ({ canvas, userEvent }) => {
		await expect(canvas.getByText('Договор.pdf')).toBeVisible()
		await userEvent.upload(canvas.getByLabelText('Документы заказа'), documentFile('Акт.pdf', 120))
		await waitFor(() => expect(canvas.getAllByRole('listitem')).toHaveLength(2))

		await userEvent.click(canvas.getByRole('checkbox', { name: 'Только чтение' }))
		await waitFor(() => expect(canvas.queryByRole('button')).not.toBeInTheDocument())
		await expect(canvas.getAllByRole('listitem')).toHaveLength(2)

		await userEvent.click(canvas.getByRole('checkbox', { name: 'Только чтение' }))
		await userEvent.click(canvas.getByRole('button', { name: 'Удалить Договор.pdf' }))
		await waitFor(() => expect(canvas.getAllByRole('listitem')).toHaveLength(1))
	},
}
