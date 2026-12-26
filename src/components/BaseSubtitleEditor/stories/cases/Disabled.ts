import { expect, waitFor } from 'storybook/test'
import type { StoryObj } from '@storybook/vue3-vite'
import type meta from '../BaseSubtitleEditor.stories'

export const Disabled: StoryObj<typeof meta> = {
	parameters: {
		docs: {
			description: {
				story: 'Только просмотр: поля и кнопки изменения отключены, переход к репликам, перемотка по шкале и скачивание работают.',
			},
		},
	},
	args: { isDisabled: true },
	play: async ({ canvas, userEvent, args }) => {
		await expect(canvas.getByRole('textbox', { name: 'Текст реплики 1' })).toBeDisabled()
		await expect(canvas.getByRole('button', { name: 'Перейти к реплике 1' })).toBeEnabled()
		const slider = canvas.getByRole('slider', { name: 'Реплики на шкале времени' })
		slider.focus()
		await userEvent.keyboard('{Home}')
		await waitFor(() => expect(args['onUpdate:currentTime']).toHaveBeenLastCalledWith(0))
		slider.blur()
	},
}
