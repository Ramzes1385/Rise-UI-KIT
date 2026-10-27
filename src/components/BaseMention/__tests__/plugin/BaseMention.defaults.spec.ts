import '@testing-library/jest-dom/vitest'
import { createUiKitPlugin } from '@/plugin'
import BaseMention from '../../ui/BaseMention.vue'
import { fireEvent, render, screen } from '@testing-library/vue'

const OPTIONS = [
	{ value: 'anna', label: 'Анна' },
	{ value: 'ivan', label: 'Иван' },
	{ value: 'igor', label: 'Игорь' },
]

const plugin = createUiKitPlugin({
	defaults: { BaseMention: { trigger: '#', rows: 6, maxSuggestions: 2 }, global: { isDisabled: true } },
})

async function typeAt(field: HTMLTextAreaElement, value: string): Promise<void> {
	field.focus()
	await fireEvent.update(field, value)
	field.setSelectionRange(value.length, value.length)
	await fireEvent.keyUp(field, { key: value.at(-1) })
}

describe('BaseMention: умолчания из плагина', () => {
	it('defaults.BaseMention и defaults.global применяются к пропсам без значения', () => {
		render(BaseMention, { props: { label: 'Комментарий', options: OPTIONS }, global: { plugins: [plugin] } })
		const field = screen.getByRole('textbox', { name: 'Комментарий' })

		expect(field).toHaveAttribute('rows', '6')
		expect(field).toBeDisabled()
	})

	it('триггер и предел подсказок из плагина работают, проп экземпляра важнее', async () => {
		render(BaseMention, { props: { label: 'Комментарий', options: OPTIONS, isDisabled: false }, global: { plugins: [plugin] } })
		const field = screen.getByRole('textbox', { name: 'Комментарий' }) as HTMLTextAreaElement

		expect(field).toBeEnabled()
		await typeAt(field, '@')
		expect(screen.queryByRole('listbox')).toBeNull()
		await typeAt(field, '#')
		expect(screen.getAllByRole('option')).toHaveLength(2)
	})
})
