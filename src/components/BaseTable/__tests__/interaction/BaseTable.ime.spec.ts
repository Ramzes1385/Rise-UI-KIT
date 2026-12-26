import '@testing-library/jest-dom/vitest'
import { nextTick } from 'vue'
import BaseTable from '../../ui/BaseTable.vue'
import { fireEvent, render, screen } from '@testing-library/vue'
import type { TableColumn, TableRow } from '../../types/BaseTable.types'

const COLUMNS: TableColumn[] = [
	{ key: 'name', label: '名前', width: '120px' },
	{ key: 'city', label: '都市', width: '100px' },
]

const ROWS: TableRow[] = [
	{ id: 1, data: { name: '山田', city: '東京' } },
	{ id: 2, data: { name: '佐藤', city: '大阪' } },
]

const IME_CASES = [
	['Chrome и Firefox: isComposing', { isComposing: true }],
	['Safari: keyCode 229', { keyCode: 229 }],
] as const

function bodyRows(): HTMLElement[] {
	return [...document.querySelectorAll<HTMLElement>('tbody tr.base-table__tr')]
}

describe('BaseTable: ввод через IME', () => {
	it.each(IME_CASES)('%s: Enter, пробел и стрелки на строке не дают row-click и не переносят фокус', async (_name, init) => {
		const onRowClick = vi.fn()
		render(BaseTable, { props: { columns: COLUMNS, rows: ROWS, 'onRow-click': onRowClick } })
		const [first, second] = bodyRows()
		first.focus()

		await fireEvent.keyDown(first, { key: 'Enter', ...init })
		await fireEvent.keyDown(first, { key: ' ', ...init })
		await fireEvent.keyDown(first, { key: 'ArrowDown', ...init })
		expect(onRowClick).not.toHaveBeenCalled()
		expect(first).toHaveFocus()

		await fireEvent.keyDown(first, { key: 'ArrowDown' })
		expect(second).toHaveFocus()
		await fireEvent.keyDown(second, { key: 'Enter' })
		expect(onRowClick).toHaveBeenCalledWith(ROWS[1])
	})

	it.each(IME_CASES)('%s: стрелки на ручке ширины колонки ширину не меняют', async (_name, init) => {
		const spy = vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (this: HTMLElement) {
			if (this.tagName !== 'TH') return 0
			return this.textContent?.includes('名前') ? 120 : 100
		})
		const { emitted } = render(BaseTable, { props: { columns: COLUMNS, rows: ROWS, behavior: { resizable: true } } })
		await nextTick()
		const handle = screen.getByRole('separator', { name: 'Ширина колонки: 名前' })
		handle.focus()

		await fireEvent.keyDown(handle, { key: 'ArrowRight', ...init })
		expect(emitted('column-resize')).toBeUndefined()
		await fireEvent.keyDown(handle, { key: 'ArrowRight' })
		expect(emitted('column-resize')).toEqual([['name', 130]])
		spy.mockRestore()
	})
})
