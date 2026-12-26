import { captionedSlides } from '../../shared'
import { expect, waitFor } from 'storybook/test'
import { PRESENTATION_IMPORTS } from '../../render'
import type { StoryObj } from '@storybook/vue3-vite'
import type meta from '../../BasePresentationPlayer.stories'
import { storySource, tabTo, useStorySetup } from '@/stories/helpers'
import BasePresentationPlayer from '../../../ui/BasePresentationPlayer.vue'

const models = { current: 'slide', isCaptionsOn: 'isCaptionsOn' }

const template = `
	<BasePresentationPlayer v-bind="args" v-model:slide="current" v-model:is-captions-on="isCaptionsOn" />
`

const BROKEN_CAPTIONS = 'data:text/plain,not-a-subtitle-file'

const ERROR_TEXT = 'Не удалось загрузить субтитры'

export const CaptionsError: StoryObj<typeof meta> = {
	parameters: {
		docs: {
			description: {
				story: [
					'Субтитры не загрузились (ошибка сети, ответ не 2xx или файл без реплик): на месте плашки субтитров — сообщение',
					'из словаря (`UI_PLAYER.CAPTIONS_ERROR`) с иконкой, голосом — одно объявление в live-регионе плеера.',
					'Ошибка не запоминается: файл запрашивается снова при следующем включении субтитров или при возврате к слайду.',
					'Здесь у первого слайда вместо файла субтитров — текст без реплик.',
					'Проверка: сообщение видно; Tab до «Субтитры», Enter выключает их — сообщения нет; клавиша C — повтор и снова сообщение.',
				].join('\n'),
			},
			source: storySource({ template, imports: [], importsFrom: PRESENTATION_IMPORTS, models }),
		},
	},
	args: {
		slides: captionedSlides().map((slide, index) => (index === 0 ? { ...slide, captions: BROKEN_CAPTIONS } : slide)),
		isCaptionsOn: true,
	},
	render: args => ({
		components: { BasePresentationPlayer },
		setup: useStorySetup(args, { models }),
		template,
	}),
	play: async ({ canvas, canvasElement, userEvent }) => {
		const button = await canvas.findByRole('button', { name: 'Субтитры' })
		const errorBox = () => canvasElement.querySelector('.base-presentation-player__caption-box--error')
		await waitFor(() => expect(errorBox()).toHaveTextContent(ERROR_TEXT))

		await tabTo(button, userEvent)
		await userEvent.keyboard('{Enter}')
		await waitFor(() => expect(button).toHaveAttribute('aria-pressed', 'false'))
		await waitFor(() => expect(errorBox()).toBeNull())

		await userEvent.keyboard('c')
		await waitFor(() => expect(button).toHaveAttribute('aria-pressed', 'true'))
		await waitFor(() => expect(errorBox()).toHaveTextContent(ERROR_TEXT))
	},
}
