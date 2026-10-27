import '@testing-library/jest-dom/vitest'
import BaseCommandPalette from '../ui/BaseCommandPalette.vue'
import type { CommandItem } from '../types/BaseCommandPalette.types'
import { fireEvent, render, screen, within } from '@testing-library/vue'

const COMMANDS: CommandItem[] = [
	{ id: 'home', label: 'ホーム' },
	{ id: 'tasks', label: 'タスク' },
]

describe('BaseCommandPalette: ввод через IME', () => {
	it.each([
		['Chrome и Firefox: isComposing', { isComposing: true }],
		['Safari: keyCode 229', { keyCode: 229 }],
	] as const)('%s: стрелки, Home, End и Enter принадлежат IME, команда не выполняется', async (_name, init) => {
		const { emitted } = render(BaseCommandPalette, { props: { commands: COMMANDS, isOpen: true } })
		const search = within(screen.getByRole('dialog', { name: 'Палитра команд' })).getByRole('combobox', { name: 'Поиск команды' })
		const firstId = search.getAttribute('aria-activedescendant')

		for (const key of ['ArrowDown', 'ArrowUp', 'End', 'Home']) await fireEvent.keyDown(search, { key, ...init })
		expect(search).toHaveAttribute('aria-activedescendant', firstId)
		await fireEvent.keyDown(search, { key: 'Enter', ...init })
		expect(emitted('select')).toBeUndefined()

		await fireEvent.keyDown(search, { key: 'ArrowDown' })
		expect(search).not.toHaveAttribute('aria-activedescendant', firstId)
		await fireEvent.keyDown(search, { key: 'Enter', keyCode: 13 })
		expect(emitted('select')).toEqual([[COMMANDS[1]]])
	})
})
