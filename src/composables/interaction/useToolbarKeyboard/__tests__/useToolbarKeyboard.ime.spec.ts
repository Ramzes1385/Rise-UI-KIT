import { mount } from '@vue/test-utils'
import { defineComponent, h, ref } from 'vue'
import { useToolbarKeyboard } from '../useToolbarKeyboard'

function mountToolbar(content: string) {
	const Host = defineComponent({
		setup() {
			const rootRef = ref<HTMLElement | null>(null)
			const api = useToolbarKeyboard({ rootRef })
			return () =>
				h('div', { ref: rootRef, role: 'toolbar', innerHTML: content, onKeydown: api.handleKeydown, onFocusin: api.handleFocusin })
		},
	})
	return mount(Host, { attachTo: document.body })
}

function press(element: HTMLElement, key: string, init: KeyboardEventInit = {}): KeyboardEvent {
	const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init })
	element.dispatchEvent(event)
	return event
}

describe('useToolbarKeyboard: ввод через IME', () => {
	it.each([
		['Chrome и Firefox: isComposing', { isComposing: true }],
		['Safari: keyCode 229', { keyCode: 229 }],
	] as const)('%s: стрелка у края слова в поле выбирает вариант IME, фокус остаётся в поле', (_name, init) => {
		const wrapper = mountToolbar('<input type="text" aria-label="Поиск"><button>A</button>')
		const input = wrapper.element.querySelector('input') as HTMLInputElement
		const button = wrapper.element.querySelector('button') as HTMLButtonElement
		input.value = 'にほん'
		input.focus()
		input.setSelectionRange(3, 3)

		expect(press(input, 'ArrowRight', init).defaultPrevented).toBe(false)
		expect(document.activeElement).toBe(input)
		expect(press(input, 'End', init).defaultPrevented).toBe(false)

		expect(press(input, 'ArrowRight').defaultPrevented).toBe(true)
		expect(document.activeElement).toBe(button)
		wrapper.unmount()
	})

	it('кнопка панели: нажатие с keyCode 229 фокус не переносит', () => {
		const wrapper = mountToolbar('<button>A</button><button>B</button>')
		const [first, second] = [...(wrapper.element as HTMLElement).querySelectorAll<HTMLElement>('button')]
		first.focus()
		press(first, 'ArrowRight', { keyCode: 229 })
		expect(document.activeElement).toBe(first)
		press(first, 'ArrowRight')
		expect(document.activeElement).toBe(second)
		wrapper.unmount()
	})
})
