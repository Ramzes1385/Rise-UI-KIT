import { mount } from '@vue/test-utils'
import { useFileUploadState } from '../useFileUploadState'
import { defineComponent, h, nextTick, shallowRef } from 'vue'
import type { UseFileUploadStateOptions } from '../types/useFileUploadState.types'

const image = (name: string) => new File(['x'], name, { type: 'image/png' })
const doc = (name: string) => new File(['doc'], name, { type: 'application/pdf' })

function setup(initial: File[], overrides: Partial<UseFileUploadStateOptions> = {}) {
	const files = shallowRef<File[] | undefined>(initial)
	const options = {
		getMaxSize: () => 1,
		getAccept: () => '',
		getMaxCount: () => 3,
		getFiles: () => files.value,
		onError: vi.fn(),
		onChange: vi.fn((next: File[]) => {
			files.value = next
		}),
		onRemove: vi.fn(),
		...overrides,
	}
	let state!: ReturnType<typeof useFileUploadState>
	mount(
		defineComponent({
			setup() {
				state = useFileUploadState(options)
				return () => h('div')
			},
		}),
	)
	const names = () => state.uploadedFiles.value.map(item => item.name)
	return { state, options, files, names }
}

describe('useFileUploadState: управляемый список', () => {
	beforeEach(() => {
		vi.stubGlobal('URL', { ...URL, createObjectURL: vi.fn((file: File) => `blob:${file.name}`), revokeObjectURL: vi.fn() })
	})

	afterEach(() => {
		vi.restoreAllMocks()
		vi.unstubAllGlobals()
	})

	it('готовые файлы видны сразу и не загружаются, выбранные — загружаются', async () => {
		const uploader = vi.fn(() => new Promise<unknown>(() => {}))
		const { state, names } = setup([doc('готов.pdf')], { getUploader: () => uploader })
		expect(names()).toEqual(['готов.pdf'])
		expect(state.uploadedFiles.value[0]!.status).toBe('selected')

		state.addFiles([doc('новый.pdf')])
		await nextTick()
		expect(state.uploadedFiles.value.map(item => item.status)).toEqual(['selected', 'uploading'])
		await vi.waitFor(() => expect(uploader).toHaveBeenCalledOnce())
	})

	it('оставшийся файл сохраняет элемент и превью, пропавший — освобождает превью', async () => {
		const kept = image('а.png')
		const { state, files, names } = setup([kept, image('б.png')])
		const { id } = state.uploadedFiles.value[0]!

		files.value = [image('в.png'), kept]
		await nextTick()
		expect(names()).toEqual(['в.png', 'а.png'])
		expect(state.uploadedFiles.value[1]!.id).toBe(id)
		expect(URL.revokeObjectURL).toHaveBeenCalledExactlyOnceWith('blob:б.png')
	})

	it('приложение не вернуло файлы — список прежний, загрузка не начинается', async () => {
		const uploader = vi.fn(() => Promise.resolve())
		const onChange = vi.fn()
		const { state, names } = setup([doc('готов.pdf')], { onChange, getUploader: () => uploader })
		state.addFiles([doc('новый.pdf')])
		await nextTick()
		expect(onChange).toHaveBeenCalledOnce()
		expect(names()).toEqual(['готов.pdf'])
		expect(uploader).not.toHaveBeenCalled()
	})

	it('одиночный режим заменяет файл и сообщает об удалённом', async () => {
		const { state, options, names } = setup([doc('старый.pdf')], { getIsMultiple: () => false })
		state.addFiles([doc('новый.pdf'), doc('лишний.pdf')])
		await nextTick()
		expect(options.onRemove).toHaveBeenCalledOnce()
		expect(names()).toEqual(['новый.pdf'])
	})

	it('удаление и очистка проходят через приложение', async () => {
		const { state, options, names } = setup([doc('а.pdf'), doc('б.pdf')])
		state.handleRemove(state.uploadedFiles.value[0]!)
		await nextTick()
		expect(names()).toEqual(['б.pdf'])

		state.clear()
		await nextTick()
		expect(names()).toEqual([])
		expect(options.onRemove).toHaveBeenCalledTimes(2)

		state.clear()
		expect(options.onChange).toHaveBeenCalledTimes(2)
	})

	it('приложение перестало управлять списком — элементы остаются', async () => {
		const { state, files, names } = setup([doc('а.pdf')])
		files.value = undefined
		await nextTick()
		expect(names()).toEqual(['а.pdf'])
		state.addFiles([doc('б.pdf')])
		expect(names()).toEqual(['а.pdf', 'б.pdf'])
	})
})

describe('useFileUploadState: проверка приложения', () => {
	it('одиночный режим передаёт в проверку только новый выбор', () => {
		const validator = vi.fn((next: File[]) => (next.length > 1 ? 'Один файл' : undefined))
		const { state, options } = setup([doc('старый.pdf')], { getIsMultiple: () => false, getValidator: () => validator })
		state.addFiles([doc('а.pdf'), doc('б.pdf')])
		expect(validator.mock.lastCall![0].map(file => file.name)).toEqual(['а.pdf', 'б.pdf'])
		expect(state.displayErrors.value).toEqual(['Один файл'])
		expect(options.onError).toHaveBeenCalledWith('Один файл')
		expect(options.onChange).not.toHaveBeenCalled()
	})
	it('множественный режим передаёт будущий список, без ошибки принимаются любые файлы', () => {
		const validator = vi.fn(() => undefined)
		const onChange = vi.fn()
		const [ready, added] = [doc('старый.pdf'), doc('новый.pdf')]
		const { state } = setup([ready], { onChange, getAccept: () => '.png', getValidator: () => validator })
		state.addFiles([added])
		expect(validator).toHaveBeenCalledExactlyOnceWith([ready, added])
		expect(onChange).toHaveBeenCalledExactlyOnceWith([ready, added])
		expect(state.displayErrors.value).toEqual([])
	})
})
