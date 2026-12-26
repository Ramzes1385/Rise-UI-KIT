import '@testing-library/jest-dom/vitest'
import { h } from 'vue'
import { defineComponent, ref } from 'vue'
import { BaseForm } from '@components/BaseForm'
import { UI_COLOR_PICKER } from '@/locales/messages'
import BaseColorPicker from '../ui/BaseColorPicker.vue'
import { afterEach, describe, expect, it } from 'vitest'
import { DEFAULT_COLOR_PRESETS } from '../model/colorPresets'
import { fireEvent, render, screen } from '@testing-library/vue'

const Host = defineComponent({
	components: { BaseColorPicker },
	setup() {
		const color = ref('#ff0000')
		function setExternal(): void {
			color.value = '#0000ff'
		}
		return { color, setExternal }
	},
	template: `
		<div>
			<BaseColorPicker v-model="color" />
			<button type="button" data-testid="external" @click="setExternal">Внешнее</button>
			<span data-testid="value">{{ color }}</span>
		</div>
	`,
})

afterEach(() => {
	document.body.querySelectorAll('.base-dropdown__panel').forEach(element => element.remove())
})

describe('BaseColorPicker — integration', () => {
	it('обновляет модель родителя при выборе пресета', async () => {
		const { container, getByTestId } = render(Host)
		await fireEvent.click(container.querySelector('.base-color-picker__swatch')!)
		const preset = document.body.querySelector('.base-color-picker__preset')
		if (!preset) throw new Error('Пресет не найден')
		await fireEvent.click(preset)
		expect(getByTestId('value').textContent).not.toBe('#ff0000')
	})

	it('записывает в модель родителя точный HEX выбранного пресета', async () => {
		const { container, getByTestId } = render(Host)
		await fireEvent.click(container.querySelector('.base-color-picker__swatch')!)
		const [preset] = DEFAULT_COLOR_PRESETS
		await fireEvent.click(screen.getByRole('button', { name: `${UI_COLOR_PICKER.PRESET} ${preset}` }))
		expect(getByTestId('value').textContent).toBe(preset)
		expect(container.querySelector<HTMLElement>('.base-color-picker__swatch')?.style.backgroundColor).toBe('rgb(249, 115, 22)')
	})

	it('отражает внешнее изменение модели на swatch', async () => {
		const { container, getByTestId } = render(Host)
		await fireEvent.click(getByTestId('external'))
		const swatch = container.querySelector<HTMLElement>('.base-color-picker__swatch')
		expect(swatch?.style.backgroundColor).toBe('rgb(0, 0, 255)')
	})
})

const FORM_LOCKS = [
	['isDisabled', { isDisabled: true }],
	['isLoading', { isLoading: true }],
] as const

describe('BaseColorPicker в BaseForm', () => {
	it.each(FORM_LOCKS)('форма с %s отключает кнопку-образец', (_, formProps) => {
		render({ render: () => h(BaseForm, formProps, () => h(BaseColorPicker, { modelValue: '#ff0000', ariaLabel: 'Фон' })) })

		expect(screen.getByRole('button', { name: /Фон/ })).toHaveAttribute('disabled')
	})

	it('в открытой форме кнопка-образец доступна', () => {
		render({ render: () => h(BaseForm, null, () => h(BaseColorPicker, { modelValue: '#ff0000', ariaLabel: 'Фон' })) })

		expect(screen.getByRole('button', { name: /Фон/ })).not.toHaveAttribute('disabled')
	})
})
