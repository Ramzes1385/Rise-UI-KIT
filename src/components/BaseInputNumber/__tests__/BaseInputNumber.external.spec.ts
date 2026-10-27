import '@testing-library/jest-dom/vitest'
import { defineComponent, h, ref } from 'vue'
import BaseInputNumber from '../ui/BaseInputNumber.vue'
import { fireEvent, render, screen } from '@testing-library/vue'

function renderWithParent(step: number) {
	const value = ref<number | null>(5)
	const changes: (number | null)[] = []
	const Parent = defineComponent({
		setup: () => () =>
			h(BaseInputNumber, {
				modelValue: value.value,
				step,
				ariaLabel: 'Количество',
				'onUpdate:modelValue': (next: number | null) => (value.value = next),
				onChange: (next: number | null) => changes.push(next),
			}),
	})
	render(Parent)
	return { value, changes }
}

describe('BaseInputNumber: change после смены modelValue снаружи', () => {
	it('5 → родитель ставит 8 → три «−» кнопками без фокуса: change на каждый шаг', async () => {
		const { value, changes } = renderWithParent(1)
		value.value = 8
		await Promise.resolve()
		const decrement = screen.getByRole('button', { name: 'Уменьшить' })

		for (let index = 0; index < 3; index++) await fireEvent.click(decrement)

		expect(screen.getByRole('spinbutton', { name: 'Количество' })).toHaveValue('5')
		expect(changes).toEqual([7, 6, 5])
	})

	it('5 → родитель ставит 8 → один «−» с шагом 3 возвращает 5: change приходит', async () => {
		const { value, changes } = renderWithParent(3)
		value.value = 8
		await Promise.resolve()

		await fireEvent.click(screen.getByRole('button', { name: 'Уменьшить' }))

		expect(value.value).toBe(5)
		expect(changes).toEqual([5])
	})
})
