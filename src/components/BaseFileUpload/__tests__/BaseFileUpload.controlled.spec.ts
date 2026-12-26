import '@testing-library/jest-dom/vitest'
import { formatMessage } from '@/locales/state'
import userEvent from '@testing-library/user-event'
import BaseFileUpload from '../ui/BaseFileUpload.vue'
import { defineComponent, ref, shallowRef } from 'vue'
import { UI_FILE_UPLOAD, UI_TEXT } from '@/locales/messages'
import type { BaseFileUploadExpose, FileListValidator } from '../types/BaseFileUpload.types'
import { createEvent, fireEvent, render, screen, waitFor, within } from '@testing-library/vue'

const doc = (name: string, type = 'application/pdf') => new File(['текст'], name, { type })
const removeName = (name: string) => formatMessage(UI_TEXT.DELETE_ITEM, { name })

function fileInput(container: Element): HTMLInputElement {
	return container.querySelector<HTMLInputElement>('input[type="file"]')!
}

async function choose(container: Element, files: File[]): Promise<void> {
	const input = fileInput(container)
	Object.defineProperty(input, 'files', { value: files, configurable: true })
	await fireEvent.change(input)
}

function renderHost(options: { files?: File[]; attrs?: string; slots?: string; validator?: FileListValidator; keep?: boolean } = {}) {
	const files = shallowRef<File[]>(options.files ?? [])
	const upload = ref<BaseFileUploadExpose | null>(null)
	const onUpdate = vi.fn((next: File[]) => {
		if (options.keep !== false) files.value = next
	})
	const onRemove = vi.fn()
	const Host = defineComponent({
		components: { BaseFileUpload },
		setup: () => ({ files, upload, onUpdate, onRemove, validator: options.validator }),
		template: `
			<BaseFileUpload
				ref="upload"
				:model-value="files"
				:validator="validator"
				aria-label="Вложения"
				@update:model-value="onUpdate"
				@remove="onRemove"
				${options.attrs ?? 'is-multiple'}>${options.slots ?? ''}</BaseFileUpload>
		`,
	})
	return { ...render(Host), files, upload, onUpdate, onRemove }
}

describe('BaseFileUpload: v-model', () => {
	it('показывает готовые файлы, выбор и удаление уходят приложению', async () => {
		const user = userEvent.setup()
		const ready = doc('Договор.pdf')
		const added = doc('Смета.pdf')
		const { container, onUpdate, onRemove } = renderHost({ files: [ready] })
		expect(screen.getByText('Договор.pdf')).toBeInTheDocument()

		await choose(container, [added])
		expect(onUpdate).toHaveBeenLastCalledWith([ready, added])
		expect(await screen.findByText('Смета.pdf')).toBeInTheDocument()

		await user.click(screen.getByRole('button', { name: removeName('Договор.pdf') }))
		expect(onUpdate).toHaveBeenLastCalledWith([added])
		expect(onRemove).toHaveBeenCalledOnce()
		await waitFor(() => expect(screen.queryByText('Договор.pdf')).not.toBeInTheDocument())
	})

	it('приложение забирает файлы себе — список остаётся пустым', async () => {
		const { container, onUpdate } = renderHost({ keep: false })
		const file = doc('Фото.png', 'image/png')
		await choose(container, [file])
		expect(onUpdate).toHaveBeenCalledWith([file])
		expect(screen.queryByRole('listitem')).not.toBeInTheDocument()
	})

	it('изменение списка снаружи обновляет строки', async () => {
		const first = doc('Первый.pdf')
		const { files } = renderHost({ files: [first] })
		files.value = [first, doc('Второй.pdf')]
		await waitFor(() => expect(screen.getAllByRole('listitem')).toHaveLength(2))
		files.value = []
		await waitFor(() => expect(screen.queryAllByRole('listitem')).toHaveLength(0))
	})
})

describe('BaseFileUpload: validator', () => {
	it('отклоняет выбор целиком одним текстом, удаление файла снимает ошибку', async () => {
		const user = userEvent.setup()
		const validator = vi.fn((next: File[]) => (next.length > 2 ? 'Не больше двух файлов' : undefined))
		const { container, onUpdate } = renderHost({ files: [doc('1.pdf')], validator })

		await choose(container, [doc('2.pdf'), doc('3.pdf')])
		expect(validator.mock.lastCall![0]).toHaveLength(3)
		expect(onUpdate).not.toHaveBeenCalled()
		expect(screen.getByRole('alert')).toHaveTextContent('Не больше двух файлов')

		await user.click(screen.getByRole('button', { name: removeName('1.pdf') }))
		expect(screen.getByRole('alert')).toBeEmptyDOMElement()
	})

	it('заменяет проверку accept и maxSize: что подходит, решает приложение', async () => {
		const file = doc('Заметка.txt', 'text/plain')
		const { container, onUpdate } = renderHost({ validator: () => undefined, attrs: 'is-multiple accept=".pdf"' })
		await choose(container, [file])
		expect(onUpdate).toHaveBeenCalledWith([file])
		expect(fileInput(container)).toHaveAttribute('accept', '.pdf')
	})
})

describe('BaseFileUpload: isReadonly', () => {
	it('список без зоны выбора и кнопок удаления', () => {
		const { container } = renderHost({ files: [doc('Договор.pdf')], attrs: 'is-readonly label="Документы" is-required' })
		expect(screen.getByText('Документы')).toBeInTheDocument()
		expect(screen.getByText('Договор.pdf')).toBeInTheDocument()
		expect(fileInput(container)).toBeNull()
		expect(screen.queryByRole('button')).not.toBeInTheDocument()
	})

	it('у файла с ошибкой загрузки нет кнопки повтора, обязательность не проверяется', async () => {
		const uploader = () => Promise.reject(new Error('Нет связи'))
		const { container, rerender } = render(BaseFileUpload, { props: { uploader } })
		await choose(container, [doc('Акт.pdf')])
		const retry = formatMessage(UI_FILE_UPLOAD.RETRY, { name: 'Акт.pdf' })
		expect(await screen.findByRole('button', { name: retry })).toBeInTheDocument()

		await rerender({ isReadonly: true })
		expect(screen.queryByRole('button', { name: retry })).not.toBeInTheDocument()

		const { upload } = renderHost({ attrs: 'is-readonly is-required' })
		expect(upload.value!.validate()).toBe(true)
	})
})

describe('BaseFileUpload: имя поля', () => {
	it('ariaLabel называет поле и зону, label важнее', () => {
		const { container, unmount } = renderHost()
		expect(fileInput(container)).toHaveAttribute('aria-label', 'Вложения')
		expect(screen.getByRole('button', { name: 'Вложения' })).toBeInTheDocument()
		unmount()

		const labelled = renderHost({ attrs: 'label="Документы"' })
		expect(fileInput(labelled.container)).not.toHaveAttribute('aria-label')
	})
})

const CONTROL = `
	<template #control="{ open, isDisabled, isDragOver, errorsId }">
		<button type="button" :disabled="isDisabled" :aria-describedby="errorsId" @click="open">{{ isDragOver ? 'Отпустите' : 'Добавить' }}</button>
	</template>
`

describe('BaseFileUpload: слот control', () => {
	it('своя кнопка открывает выбор, focus() и blur() работают с ней', async () => {
		const user = userEvent.setup()
		const { container, upload } = renderHost({ slots: CONTROL })
		const button = screen.getByRole('button', { name: 'Добавить' })
		const onOpen = vi.fn()
		fileInput(container).addEventListener('click', onOpen)

		await user.click(button)
		expect(onOpen).toHaveBeenCalledOnce()
		expect(container.querySelector('.base-file-upload__dropzone')).toBeNull()

		upload.value!.blur()
		expect(button).not.toHaveFocus()
		upload.value!.focus()
		expect(button).toHaveFocus()
	})

	it('файл можно отпустить над всем компонентом', async () => {
		const { container, onUpdate } = renderHost({ slots: CONTROL, attrs: 'is-multiple accept=".pdf"' })
		const root = container.querySelector('.base-file-upload')!
		const over = createEvent.dragOver(root)
		await fireEvent(root, over)
		expect(over.defaultPrevented).toBe(true)
		expect(root).toHaveClass('base-file-upload--dragover')
		expect(screen.getByRole('button', { name: 'Отпустите' })).toBeInTheDocument()

		await fireEvent.dragLeave(root)
		expect(root).not.toHaveClass('base-file-upload--dragover')

		const file = doc('Акт.pdf')
		const drop = createEvent.drop(root, { dataTransfer: { files: [file] } })
		await fireEvent(root, drop)
		expect(drop.defaultPrevented).toBe(true)
		expect(onUpdate).toHaveBeenCalledWith([file])

		await fireEvent.drop(root, { dataTransfer: { files: [doc('Архив.zip', 'application/zip')] } })
		const errorsId = screen.getByRole('button', { name: 'Добавить' }).getAttribute('aria-describedby')!
		expect(document.getElementById(errorsId)).toHaveTextContent('Архив.zip')
	})

	it('отключённое поле не принимает файлы', async () => {
		const { container, onUpdate } = renderHost({ slots: CONTROL, attrs: 'is-disabled' })
		const root = container.querySelector('.base-file-upload')!
		await fireEvent.dragOver(root)
		await fireEvent.drop(root, { dataTransfer: { files: [doc('Акт.pdf')] } })
		expect(root).not.toHaveClass('base-file-upload--dragover')
		expect(onUpdate).not.toHaveBeenCalled()
	})
})

describe('BaseFileUpload: слот item', () => {
	it('своё содержимое строки получает файл, номер и удаление', async () => {
		const user = userEvent.setup()
		const { onUpdate } = renderHost({
			files: [doc('Один.pdf'), doc('Два.pdf')],
			slots: `
				<template #item="{ item, index, remove, isDisabled }">
					<span>{{ index + 1 }}. {{ item.name }}</span>
					<button type="button" :disabled="isDisabled" @click="remove">Убрать</button>
				</template>
			`,
		})
		const second = screen.getAllByRole('listitem')[1]!
		expect(second).toHaveTextContent('2. Два.pdf')
		expect(within(second).queryByRole('button', { name: removeName('Два.pdf') })).not.toBeInTheDocument()

		await user.click(within(second).getByRole('button', { name: 'Убрать' }))
		expect(onUpdate.mock.lastCall![0].map(file => file.name)).toEqual(['Один.pdf'])
	})
})
