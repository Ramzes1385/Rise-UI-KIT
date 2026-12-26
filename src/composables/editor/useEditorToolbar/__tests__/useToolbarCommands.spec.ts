import { ref } from 'vue'
import { useToolbarCommands } from '../useToolbarCommands'
import type { UseToolbarCommandsOptions } from '../types/useToolbarCommands.types'

function createOptions(html: string) {
	const editor = document.createElement('div')
	editor.setAttribute('contenteditable', 'true')
	editor.innerHTML = html
	document.body.appendChild(editor)
	const options = {
		editorRef: ref<HTMLDivElement | null>(editor),
		isCodeMode: ref(false),
		ensureSelection: vi.fn(),
		saveSelection: vi.fn(),
		updateActiveStates: vi.fn(),
		onInput: vi.fn(),
	} as unknown as UseToolbarCommandsOptions
	return { editor, options }
}

describe('useToolbarCommands', () => {
	afterEach(() => {
		window.getSelection()?.removeAllRanges()
		document.body.innerHTML = ''
	})

	it('deleteSelection удаляет выделенный текст и сообщает о вводе', () => {
		const { editor, options } = createOptions('<p>hello</p>')
		const text = editor.querySelector('p')!.firstChild!
		window.getSelection()?.setBaseAndExtent(text, 1, text, 4)

		expect(useToolbarCommands(options).deleteSelection()).toBe(true)

		expect(editor.innerHTML).toBe('<p>ho</p>')
		expect(options.onInput).toHaveBeenCalledWith('command')
	})
})
