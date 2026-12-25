/** Утилиты: добавление, замена и удаление файлов в состоянии загрузки */
import { formatMessage } from '@/locales/state'
import { isControlled } from './fileUploadModel'
import { UI_FILE_UPLOAD } from '@/locales/messages'
import type { FileUploadContext } from './types/useFileUploadState.types'
import type { FileListValidator, UploadedFile } from '@components/BaseFileUpload/types/BaseFileUpload.types'
import { buildUploadItem, commitUploadItem, releaseItem, reportError, validateFiles } from './fileUploadItems'

function maxCountMessage(ctx: FileUploadContext): string {
	return formatMessage(UI_FILE_UPLOAD.MAX_COUNT, { count: ctx.options.getMaxCount() })
}

function isMultiple(ctx: FileUploadContext): boolean {
	return ctx.options.getIsMultiple?.() ?? true
}

function currentFiles(ctx: FileUploadContext): File[] {
	return ctx.uploadedFiles.value.map(uploadedFile => uploadedFile.file)
}

function emitChange(ctx: FileUploadContext): void {
	ctx.options.onChange(currentFiles(ctx))
}

/**
 * Проверка приложения решает судьбу выбора целиком: она видит список, каким он станет, и либо принимает все новые файлы,
 * либо отклоняет их одним текстом.
 */
function selectByValidator(ctx: FileUploadContext, files: File[], validator: FileListValidator): File[] {
	const message = validator(isMultiple(ctx) ? [...currentFiles(ctx), ...files] : files)
	if (!message) return files
	reportError(ctx, message)
	return []
}

/**
 * Файлы, которые войдут в список. Множественный режим: сначала проверка, потом лимит — невалидные файлы не занимают места,
 * а не поместившиеся валидные отбрасываются с одной ошибкой лимита. В одиночном режиме maxCount не применяется.
 */
function selectFiles(ctx: FileUploadContext, files: File[]): File[] {
	const validator = ctx.options.getValidator?.()
	if (validator) return selectByValidator(ctx, files, validator)

	const valid = validateFiles(ctx, files)
	if (!isMultiple(ctx)) return valid
	const remaining = Math.max(0, ctx.options.getMaxCount() - ctx.uploadedFiles.value.length)
	if (valid.length > remaining) reportError(ctx, maxCountMessage(ctx))
	return valid.slice(0, remaining)
}

function appendFiles(ctx: FileUploadContext, files: File[]): void {
	files.forEach(file => commitUploadItem(ctx, buildUploadItem(ctx, file)))
	emitChange(ctx)
}

/**
 * Управляемый список: выбор уходит приложению, а элементы появятся, когда оно вернёт файлы в `v-model`.
 * Приложение может их не вернуть — забрать файлы себе или отказать.
 */
function requestFiles(ctx: FileUploadContext, files: File[]): void {
	files.forEach(file => ctx.chosenFiles.add(file))
	if (!isMultiple(ctx)) ctx.uploadedFiles.value.forEach(item => ctx.options.onRemove(item))
	ctx.options.onChange(isMultiple(ctx) ? [...currentFiles(ctx), ...files] : files)
}

/**
 * Одиночный режим: новый валидный файл заменяет выбранный, как у нативного input без multiple.
 * Невалидный файл выбранный не вытесняет.
 */
function replaceFile(ctx: FileUploadContext, file: File): void {
	const replacedItems = ctx.uploadedFiles.value
	ctx.uploadedFiles.value = []
	replacedItems.forEach(item => releaseItem(ctx, item))
	commitUploadItem(ctx, buildUploadItem(ctx, file))
	ctx.options.onChange([file])
}

/** Описание: добавляет файлы с учётом режима выбора; ошибки прошлого выбора заменяются новыми */
function addFiles(ctx: FileUploadContext, files: File[]): void {
	if (files.length === 0) return
	ctx.internalErrors.value = []

	const selected = selectFiles(ctx, files)
	const [first] = selected
	if (!first) return
	const accepted = isMultiple(ctx) ? selected : [first]

	if (isControlled(ctx)) requestFiles(ctx, accepted)
	else if (isMultiple(ctx)) appendFiles(ctx, accepted)
	else replaceFile(ctx, first)
}

/** Ошибка лимита и текст проверки приложения относятся ко всему списку — без удалённого файла они устарели */
function dropListErrors(ctx: FileUploadContext): void {
	const limitMessage = maxCountMessage(ctx)
	const isListError = (message: string): boolean => message === limitMessage || ctx.options.getValidator?.() !== undefined
	ctx.internalErrors.value = ctx.internalErrors.value.filter(message => !isListError(message))
}

/** Описание: удаляет файл из списка, снимает ошибки списка и сообщает новый список */
function removeFile(ctx: FileUploadContext, item: UploadedFile): void {
	const rest = ctx.uploadedFiles.value.filter(uploadedFile => uploadedFile.id !== item.id)
	dropListErrors(ctx)
	if (isControlled(ctx)) {
		ctx.options.onRemove(item)
		ctx.options.onChange(rest.map(uploadedFile => uploadedFile.file))
		return
	}
	ctx.uploadedFiles.value = rest
	releaseItem(ctx, item)
	emitChange(ctx)
}

/** Описание: очищает список и ошибки (reset формы); change — только если файлы были */
function clearFiles(ctx: FileUploadContext): void {
	const items = ctx.uploadedFiles.value
	ctx.internalErrors.value = []
	if (isControlled(ctx)) {
		items.forEach(item => ctx.options.onRemove(item))
		if (items.length > 0) ctx.options.onChange([])
		return
	}
	ctx.uploadedFiles.value = []
	items.forEach(item => releaseItem(ctx, item))
	if (items.length > 0) emitChange(ctx)
}

/** Описание: повторяет загрузку файла со статусом `error` */
function retryFile(ctx: FileUploadContext, item: UploadedFile): void {
	const live = ctx.uploadedFiles.value.find(uploadedFile => uploadedFile.id === item.id)
	if (live?.status === 'error') ctx.transfer.start(live.id)
}

export { addFiles, clearFiles, removeFile, retryFile }
