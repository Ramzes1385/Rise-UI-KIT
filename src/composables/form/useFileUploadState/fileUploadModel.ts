/** Утилиты: управляемый список файлов — элементы повторяют список приложения (`v-model`) */
import { buildUploadItem, disposeItem } from './fileUploadItems'
import type { FileUploadContext } from './types/useFileUploadState.types'
import type { UploadedFile } from '@components/BaseFileUpload/types/BaseFileUpload.types'

/** Описание: список хранит приложение */
function isControlled(ctx: FileUploadContext): boolean {
	return ctx.options.getFiles?.() !== undefined
}

/**
 * Описание: приводит элементы к списку приложения. Файл, который уже в списке, сохраняет элемент — id, превью и ход загрузки;
 * загрузка начинается только у файлов, выбранных пользователем: готовые файлы приложения уже где-то хранятся.
 */
function syncFiles(ctx: FileUploadContext, files: File[]): void {
	const unused = [...ctx.uploadedFiles.value]
	const takeItem = (file: File): UploadedFile => {
		const index = unused.findIndex(item => item.file === file)
		return index === -1 ? buildUploadItem(ctx, file) : unused.splice(index, 1)[0]!
	}
	const items = files.map(takeItem)
	ctx.uploadedFiles.value = items
	unused.forEach(item => disposeItem(ctx, item))

	const started = items.filter(item => ctx.chosenFiles.has(item.file))
	ctx.chosenFiles.clear()
	started.forEach(item => ctx.transfer.start(item.id))
}

export { isControlled, syncFiles }
