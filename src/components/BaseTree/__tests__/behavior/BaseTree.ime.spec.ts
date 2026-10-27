import '@testing-library/jest-dom/vitest'
import BaseTree from '../../ui/BaseTree.vue'
import type { TreeNode } from '../../types/BaseTree.types'
import { fireEvent, render, screen } from '@testing-library/vue'

const NODES: TreeNode[] = [
	{ id: 'docs', label: '文書', children: [{ id: 'report', label: '報告' }] },
	{ id: 'photos', label: '写真' },
	{ id: 'music', label: 'ミュージック' },
]

const SLOTS = { label: '<template #label="{ node }">{{ node.label }}</template>' }

const IME_CASES = [
	['Chrome и Firefox: isComposing', { isComposing: true }],
	['Safari: keyCode 229', { keyCode: 229 }],
] as const

function treeItem(name: string): HTMLElement {
	return screen.getByRole('treeitem', { name, hidden: true })
}

describe('BaseTree: ввод через IME', () => {
	it.each(IME_CASES)('%s: стрелки, Enter, пробел и поиск по буквам принадлежат IME', async (_name, init) => {
		const { emitted } = render(BaseTree, { props: { items: NODES }, slots: SLOTS })
		const docs = treeItem('文書')
		docs.focus()

		await fireEvent.keyDown(docs, { key: 'ArrowDown', ...init })
		await fireEvent.keyDown(docs, { key: 'ArrowRight', ...init })
		await fireEvent.keyDown(docs, { key: 'End', ...init })
		await fireEvent.keyDown(docs, { key: 'Enter', ...init })
		await fireEvent.keyDown(docs, { key: ' ', ...init })
		await fireEvent.keyDown(docs, { key: 'ミ', ...init })
		expect(docs).toHaveFocus()
		expect(docs).toHaveAttribute('aria-expanded', 'false')
		expect(emitted('select')).toBeUndefined()
		expect(emitted('update:expandedIds')).toBeUndefined()

		await fireEvent.keyDown(docs, { key: 'ArrowDown' })
		expect(treeItem('写真')).toHaveFocus()
	})

	it('событие с keyCode 229 не отменяется: браузер отдаёт его IME', async () => {
		render(BaseTree, { props: { items: NODES }, slots: SLOTS })
		const docs = treeItem('文書')
		docs.focus()
		const event = new KeyboardEvent('keydown', { key: 'ArrowDown', keyCode: 229, bubbles: true, cancelable: true })
		docs.dispatchEvent(event)
		expect(event.defaultPrevented).toBe(false)
	})
})
