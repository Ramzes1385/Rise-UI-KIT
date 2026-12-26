import '@testing-library/jest-dom/vitest'
import { defineComponent } from 'vue'
import { render, screen } from '@testing-library/vue'
import BaseSearchInput from '../ui/BaseSearchInput.vue'
import BaseSearchResults from '../ui/BaseSearchResults.vue'
import { useBaseSearchOverlay } from '../model/useBaseSearchOverlay'
import type { BaseSearchOverlayProps } from '../types/BaseSearchOverlay.types'

const ui = (): string => ''

describe('BaseSearch: внутренние части без необязательных пропсов', () => {
	afterEach(() => {
		document.body.innerHTML = ''
	})

	it('список без listboxId — опции без id, пустой результат — «Ничего не найдено»', async () => {
		const props = {
			visibleResults: [{ id: 1, title: 'Закат' }],
			query: 'зак',
			isLoading: false,
			sizeScale: 100,
			highlightedIndex: 0,
			classes: {},
			ui,
		}
		const { rerender } = render(BaseSearchResults, { props })

		expect(screen.getByRole('option')).not.toHaveAttribute('id')
		await rerender({ ...props, visibleResults: [] })
		expect(screen.getByText('Ничего не найдено')).toBeInTheDocument()
	})

	it('поле без comboboxAttributes — обычное текстовое поле без роли combobox', () => {
		render(BaseSearchInput, {
			props: {
				modelValue: '',
				placeholder: 'Поиск',
				variant: 'default',
				sizeScale: 100,
				isDisabled: false,
				error: '',
				hasIcon: false,
				hasClear: false,
				isLoading: false,
				classes: {},
				ui,
			},
		})

		expect(screen.getByRole('textbox', { name: 'Поиск' })).toBeInTheDocument()
		expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
	})

	it('окно поиска закрывается только когда диалог сообщает о закрытии', () => {
		const emit = vi.fn()
		let overlay: ReturnType<typeof useBaseSearchOverlay> | undefined
		const props = { panel: 'modal', classes: {}, ui, sizeScale: 100, isDisabled: false } as unknown as BaseSearchOverlayProps
		render(
			defineComponent({
				setup() {
					overlay = useBaseSearchOverlay(props, emit)
					return () => null
				},
			}),
		)

		overlay!.open()
		overlay!.onDialogToggle(true)
		expect(overlay!.isOpen.value).toBe(true)
		expect(emit).not.toHaveBeenCalled()
		overlay!.onDialogToggle(false)
		expect(overlay!.isOpen.value).toBe(false)
		expect(emit).toHaveBeenCalledWith('close')
	})
})
