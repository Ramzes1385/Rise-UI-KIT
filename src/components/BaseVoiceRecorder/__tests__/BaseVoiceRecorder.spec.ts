import '@testing-library/jest-dom/vitest'
import { nextTick } from 'vue'
import { mount } from '@vue/test-utils'
import BaseVoiceRecorder from '../ui/BaseVoiceRecorder.vue'
import { levelOf, pickMimeType } from '../model/voiceCapture'
import { fireEvent, render, screen } from '@testing-library/vue'
import type { BaseVoiceRecorderExpose, VoiceRecording } from '../types/BaseVoiceRecorder.types'
import { deferredStream, installRecorderEnvironment, removeRecorderEnvironment } from './recorder.test-utils'

async function startRecording(props: Record<string, unknown> = {}) {
	const env = installRecorderEnvironment()
	const result = render(BaseVoiceRecorder, { props })
	await fireEvent.click(screen.getByRole('button', { name: 'Записать голосовое сообщение' }))
	await vi.waitFor(() => expect(screen.getByRole('button', { name: 'Остановить запись' })).toBeEnabled())
	return { ...result, env }
}

describe('BaseVoiceRecorder', () => {
	beforeEach(() => {
		vi.useFakeTimers({ shouldAdvanceTime: true, toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] })
	})

	afterEach(() => {
		vi.useRealTimers()
		removeRecorderEnvironment()
	})

	it('запись: доступ к микрофону, время, уровень, статус; остановка — прослушивание, «Отправить» отдаёт запись', async () => {
		const { env, emitted, container } = await startRecording()
		expect(env.getUserMedia).toHaveBeenCalledWith({ audio: true })
		expect(env.recorder().mimeType).toBe('audio/webm;codecs=opus')
		expect(screen.getByRole('status')).toHaveTextContent('Идёт запись')
		expect(container.querySelectorAll('.base-voice-recorder__level')).toHaveLength(32)
		await vi.advanceTimersByTimeAsync(3100)
		expect(container.querySelector('.base-voice-recorder__time')).toHaveTextContent('0:03')

		await fireEvent.click(screen.getByRole('button', { name: 'Остановить запись' }))
		expect(env.track.stop).toHaveBeenCalled()
		expect(screen.getByRole('group', { name: 'Записанное сообщение' })).toBeInTheDocument()
		expect(screen.getByRole('status')).toHaveTextContent('Запись 0:03 готова')
		await fireEvent.click(screen.getByRole('button', { name: 'Отправить' }))
		const [recording] = (emitted('record') as Array<[VoiceRecording]>)[0]
		expect(recording).toMatchObject({ mimeType: 'audio/webm;codecs=opus' })
		expect(recording.duration).toBeGreaterThanOrEqual(3)
		expect(recording.peaks).toHaveLength(48)
		expect(await recording.blob.text()).toBe('voice')
		expect(env.revokeObjectURL).toHaveBeenCalledWith('blob:recording')
		expect(screen.getByRole('button', { name: 'Записать голосовое сообщение' })).toBeInTheDocument()
		expect((emitted('state-change') as Array<[string]>).map(([state]) => state)).toEqual(['requesting', 'recording', 'preview', 'idle'])
	})

	it('«Удалить» в прослушивании и «Отменить» во время записи: запись не отдаётся', async () => {
		const { emitted, env } = await startRecording({ variant: 'soft' })
		env.close.mockRejectedValueOnce(new Error('closed'))
		await fireEvent.click(screen.getByRole('button', { name: 'Отменить запись' }))
		expect(env.track.stop).toHaveBeenCalled()
		await fireEvent.click(screen.getByRole('button', { name: 'Записать голосовое сообщение' }))
		await vi.waitFor(() => expect(screen.getByRole('button', { name: 'Остановить запись' })).toBeEnabled())
		await fireEvent.click(screen.getByRole('button', { name: 'Остановить запись' }))
		await fireEvent.click(screen.getByRole('button', { name: 'Удалить запись' }))
		expect(emitted('record')).toBeUndefined()
		expect(emitted('cancel')).toHaveLength(2)
	})

	it('без прослушивания запись отдаётся сразу; по maxDuration запись останавливается сама', async () => {
		const { emitted } = await startRecording({ hasPreview: false, maxDuration: 2 })
		await vi.advanceTimersByTimeAsync(2200)
		expect(emitted('record')).toHaveLength(1)
		expect(screen.getByRole('button', { name: 'Записать голосовое сообщение' })).toBeInTheDocument()
	})

	it.each([
		['NotAllowedError', 'Нет доступа к микрофону. Разрешите его в настройках браузера', 'denied'],
		['NotFoundError', 'Микрофон не найден', 'no-device'],
		['AbortError', 'Не удалось записать звук', 'failed'],
	])('отказ %s — сообщение и событие error', async (name, text, code) => {
		const env = installRecorderEnvironment()
		env.getUserMedia.mockRejectedValueOnce(new DOMException('no', name))
		const { emitted } = render(BaseVoiceRecorder)
		await fireEvent.click(screen.getByRole('button', { name: 'Записать голосовое сообщение' }))
		await vi.waitFor(() => expect(screen.getByText(text)).toBeInTheDocument())
		expect((emitted('error') as Array<[{ code: string }]>)[0][0].code).toBe(code)
	})

	it('браузер без записи звука — «Браузер не умеет записывать звук»', async () => {
		installRecorderEnvironment()
		vi.stubGlobal('MediaRecorder', undefined)
		render(BaseVoiceRecorder)
		await fireEvent.click(screen.getByRole('button', { name: 'Записать голосовое сообщение' }))
		expect(screen.getByText('Браузер не умеет записывать звук')).toBeInTheDocument()
	})

	it('requestStream — свой источник звука вместо микрофона, даже без mediaDevices', async () => {
		const env = installRecorderEnvironment()
		Reflect.deleteProperty(navigator, 'mediaDevices')
		const requestStream = vi.fn(async () => env.stream)
		render(BaseVoiceRecorder, { props: { requestStream } })
		await fireEvent.click(screen.getByRole('button', { name: 'Записать голосовое сообщение' }))
		await vi.waitFor(() => expect(screen.getByRole('button', { name: 'Остановить запись' })).toBeEnabled())
		expect(requestStream).toHaveBeenCalledOnce()
		expect(env.getUserMedia).not.toHaveBeenCalled()
	})

	it('страница не по HTTPS — браузер не даёт микрофон: сообщение и код insecure; со своим источником записывает', async () => {
		const env = installRecorderEnvironment()
		vi.stubGlobal('isSecureContext', false)
		const { emitted, rerender } = render(BaseVoiceRecorder)
		await fireEvent.click(screen.getByRole('button', { name: 'Записать голосовое сообщение' }))
		expect(screen.getByText('Микрофон доступен только на странице с HTTPS или на localhost')).toBeInTheDocument()
		expect((emitted('error') as Array<[{ code: string }]>)[0][0].code).toBe('insecure')
		expect(env.getUserMedia).not.toHaveBeenCalled()

		await rerender({ requestStream: async () => env.stream })
		await fireEvent.click(screen.getByRole('button', { name: 'Записать голосовое сообщение' }))
		await vi.waitFor(() => expect(screen.getByRole('button', { name: 'Остановить запись' })).toBeEnabled())
	})

	it('методы через ref; повторный старт во время записи и старт отключённого — без действия; удаление компонента освобождает микрофон', async () => {
		const env = installRecorderEnvironment()
		vi.stubGlobal('AudioContext', undefined)
		const wrapper = mount(BaseVoiceRecorder, { props: { mimeType: 'audio/ogg;codecs=opus' } })
		const exposed = wrapper.vm as unknown as BaseVoiceRecorderExpose
		await exposed.start()
		await exposed.start()
		expect(env.getUserMedia).toHaveBeenCalledOnce()
		expect(env.recorder().mimeType).toBe('audio/webm;codecs=opus')
		exposed.stop()
		await nextTick()
		exposed.cancel()
		await wrapper.setProps({ isDisabled: true })
		await exposed.start()
		expect(env.getUserMedia).toHaveBeenCalledOnce()
		await wrapper.setProps({ isDisabled: false })
		await exposed.start()
		wrapper.unmount()
		expect(env.track.stop).toHaveBeenCalledTimes(2)
	})

	it('«Отменить» во время запроса микрофона: поздний ответ останавливает поток, запись не начинается', async () => {
		const env = installRecorderEnvironment()
		const late = deferredStream()
		env.getUserMedia.mockReturnValueOnce(late.promise)
		const { emitted } = render(BaseVoiceRecorder)
		await fireEvent.click(screen.getByRole('button', { name: 'Записать голосовое сообщение' }))
		expect(screen.getByRole('button', { name: 'Остановить запись' })).toBeDisabled()
		await fireEvent.click(screen.getByRole('button', { name: 'Отменить запись' }))
		late.resolve(env.stream)
		await vi.advanceTimersByTimeAsync(500)
		expect(env.track.stop).toHaveBeenCalledOnce()
		expect(env.recorder()).toBeUndefined()
		expect(screen.getByRole('button', { name: 'Записать голосовое сообщение' })).toBeInTheDocument()
		expect(emitted('cancel')).toHaveLength(1)
		expect((emitted('state-change') as Array<[string]>).map(([state]) => state)).toEqual(['requesting', 'idle'])
	})

	it('отказ после отмены — без ошибки; stop() во время запроса — отмена; новый запрос после отмены записывает', async () => {
		const env = installRecorderEnvironment()
		const denied = deferredStream()
		env.getUserMedia.mockReturnValueOnce(denied.promise)
		const wrapper = mount(BaseVoiceRecorder)
		const exposed = wrapper.vm as unknown as BaseVoiceRecorderExpose
		const started = exposed.start()
		exposed.stop()
		denied.reject(new DOMException('no', 'NotAllowedError'))
		await started
		expect(wrapper.emitted('error')).toBeUndefined()
		expect(wrapper.emitted('cancel')).toHaveLength(1)
		await exposed.start()
		expect(wrapper.emitted('state-change')?.at(-1)).toEqual(['recording'])
		expect(env.track.stop).not.toHaveBeenCalled()
	})

	it('удаление компонента до ответа getUserMedia — поток останавливается', async () => {
		const env = installRecorderEnvironment()
		const late = deferredStream()
		env.getUserMedia.mockReturnValueOnce(late.promise)
		const wrapper = mount(BaseVoiceRecorder)
		const started = (wrapper.vm as unknown as BaseVoiceRecorderExpose).start()
		wrapper.unmount()
		late.resolve(env.stream)
		await started
		expect(env.track.stop).toHaveBeenCalledOnce()
		expect(env.recorder()).toBeUndefined()
	})

	it('исключение new MediaRecorder — поток останавливается, событие error', async () => {
		const env = installRecorderEnvironment()
		const failure = new DOMException('bad mime', 'NotSupportedError')
		vi.stubGlobal(
			'MediaRecorder',
			Object.assign(
				vi.fn(function MediaRecorder() {
					throw failure
				}),
				{ isTypeSupported: () => true },
			),
		)
		const { emitted } = render(BaseVoiceRecorder)
		await fireEvent.click(screen.getByRole('button', { name: 'Записать голосовое сообщение' }))
		await vi.waitFor(() => expect(screen.getByText('Не удалось записать звук')).toBeInTheDocument())
		expect(env.track.stop).toHaveBeenCalledOnce()
		expect((emitted('error') as Array<[{ code: string; cause: unknown }]>)[0][0]).toEqual({ code: 'failed', cause: failure })
	})

	it('pickMimeType: сначала желаемый, без поддержки — пустая строка; levelOf: тишина и предел', () => {
		installRecorderEnvironment()
		expect(pickMimeType('audio/webm;codecs=vorbis')).toBe('audio/webm;codecs=vorbis')
		expect(pickMimeType(undefined)).toBe('audio/webm;codecs=opus')
		vi.mocked(MediaRecorder.isTypeSupported).mockReturnValue(false)
		expect(pickMimeType(undefined)).toBe('')
		vi.mocked(MediaRecorder.isTypeSupported).mockImplementation((type: string) => type.startsWith('audio/webm'))
		expect(levelOf(new Uint8Array([128, 128]))).toBe(0)
		expect(levelOf(new Uint8Array([0, 255]))).toBe(1)
		expect(levelOf(new Uint8Array([]))).toBe(0)
	})
})
