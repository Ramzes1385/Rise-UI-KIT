import '@testing-library/jest-dom/vitest'
import { createUiKitPlugin } from '@/plugin'
import { render, screen } from '@testing-library/vue'
import BaseSignaturePad from '../ui/BaseSignaturePad.vue'

const plugin = createUiKitPlugin({
	defaults: {
		BaseSignaturePad: { width: 300, height: 100, placeholder: 'Подпишите здесь' },
		global: { penColor: 'rgb(1, 2, 3)' },
	},
})

describe('BaseSignaturePad: умолчания из плагина', () => {
	it('defaults.BaseSignaturePad и defaults.global применяются к пропсам без значения', () => {
		render(BaseSignaturePad, { global: { plugins: [plugin] } })
		const group = screen.getByRole('group', { name: 'Подпись' })

		expect(screen.getByRole('img', { name: 'Подписи нет' })).toHaveAttribute('viewBox', '0 0 300 100')
		expect(screen.getByText('Подпишите здесь')).toBeInTheDocument()
		expect(group.style.getPropertyValue('--signature-width')).toBe('300px')
		expect(group.style.getPropertyValue('--signature-pen')).toBe('rgb(1, 2, 3)')
	})

	it('проп экземпляра важнее настроек плагина', () => {
		render(BaseSignaturePad, { props: { width: 500, placeholder: 'Своя подсказка' }, global: { plugins: [plugin] } })

		expect(screen.getByRole('img', { name: 'Подписи нет' })).toHaveAttribute('viewBox', '0 0 500 100')
		expect(screen.getByText('Своя подсказка')).toBeInTheDocument()
	})
})
