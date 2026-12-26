import { ref } from 'vue'
import { stripInlineStyle } from '../commands/colorCommands'
import type { UseToolbarCommandsOptions } from '../types/useToolbarCommands.types'

function createContext(html: string) {
	const editor = document.createElement('div')
	editor.innerHTML = html
	document.body.appendChild(editor)
	const ctx = { editorRef: ref<HTMLDivElement | null>(editor) } as unknown as UseToolbarCommandsOptions
	return { editor, ctx }
}

function selectContents(node: Node): void {
	const range = document.createRange()
	range.selectNodeContents(node)
	window.getSelection()?.removeAllRanges()
	window.getSelection()?.addRange(range)
}

describe('colorCommands: stripInlineStyle', () => {
	afterEach(() => {
		window.getSelection()?.removeAllRanges()
		document.body.innerHTML = ''
	})

	it('без области редактора ничего не меняет', () => {
		const { editor, ctx } = createContext('<span style="color: red">a</span>')
		selectContents(editor)
		ctx.editorRef.value = null

		stripInlineStyle(ctx, 'color')

		expect(editor.querySelector('span')?.style.color).toBe('red')
	})

	it('без выделения ничего не меняет', () => {
		const { editor, ctx } = createContext('<span style="color: red">a</span>')
		window.getSelection()?.removeAllRanges()

		stripInlineStyle(ctx, 'color')

		expect(editor.querySelector('span')?.style.color).toBe('red')
	})

	it('убирает цвет у элементов в выделении и атрибут color у font', () => {
		const { editor, ctx } = createContext('<span style="color: red; font-weight: bold">a</span><font color="blue">b</font>')
		selectContents(editor)

		stripInlineStyle(ctx, 'color')

		const span = editor.querySelector('span')!
		expect(span.style.color).toBe('')
		expect(span.style.fontWeight).toBe('bold')
		expect(editor.querySelector('font')?.hasAttribute('color')).toBe(false)
	})

	it('сброс фона не трогает атрибут color у font и элементы вне выделения', () => {
		const { editor, ctx } = createContext(
			'<p><font color="blue" style="background-color: yellow">a</font></p><p><span style="background-color: green">b</span></p>',
		)
		selectContents(editor.querySelector('p')!)

		stripInlineStyle(ctx, 'backgroundColor')

		const font = editor.querySelector('font')!
		expect(font.style.backgroundColor).toBe('')
		expect(font.getAttribute('color')).toBe('blue')
		expect(editor.querySelector('span')?.style.backgroundColor).toBe('green')
	})
})
