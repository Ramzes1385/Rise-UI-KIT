import '@testing-library/jest-dom/vitest'
import { defineComponent, ref } from 'vue'
import { render } from '@testing-library/vue'
import { useEyeDropper } from '../../model/useEyeDropper'
import { useColorPicker } from '@composables/form/useColorPicker'
import { useColorPickerArea } from '../../model/useColorPickerArea'
import { useColorPickerFields } from '../../model/useColorPickerFields'
import type { ColorPickerProps } from '../../types/BaseColorPicker.types'

function createPicker() {
	return useColorPicker({ getValue: () => '#ff0000', getFormat: () => 'hex', hasAlpha: () => true, onChange: vi.fn() })
}

describe('BaseColorPicker: model', () => {
	afterEach(() => vi.unstubAllGlobals())

	it('область без элемента не меняет цвет и не начинает перетаскивание окна', () => {
		const picker = createPicker()
		const setSaturationValue = vi.spyOn(picker, 'setSaturationValue')
		const isDragging = ref(false)
		let area: ReturnType<typeof useColorPickerArea> | undefined
		render(
			defineComponent({
				setup() {
					area = useColorPickerArea(picker, isDragging)
					return () => null
				},
			}),
		)

		area!.handleAreaPointerDown(new PointerEvent('pointerdown'))
		expect(setSaturationValue).not.toHaveBeenCalled()
		expect(isDragging.value).toBe(true)
		window.dispatchEvent(new Event('pointerup'))
		expect(isDragging.value).toBe(false)
	})

	it('поле прозрачности меняет альфу, событие без поля ввода игнорируется', () => {
		const picker = createPicker()
		const setAlpha = vi.spyOn(picker, 'setAlpha')
		const props = { formats: ['rgb'], format: 'rgb', hasAlpha: true } as unknown as ColorPickerProps
		const fields = useColorPickerFields(props, picker)
		const alpha = fields.channels.value.find(channel => channel.key === 'a')!
		const input = document.createElement('input')
		input.value = '40'

		fields.handleChannelChange(alpha, { target: input } as unknown as Event)
		fields.handleChannelChange(alpha, { target: document.createElement('div') } as unknown as Event)

		expect(setAlpha).toHaveBeenCalledOnce()
		expect(setAlpha).toHaveBeenCalledWith(0.4)
	})

	it('пипетка без EyeDropper API и без window — недоступна, вызов ничего не делает', async () => {
		const picker = createPicker()
		const setHex = vi.spyOn(picker, 'setHex')

		const dropper = useEyeDropper(picker)
		expect(dropper.isEyeDropperSupported).toBe(false)
		await dropper.pickFromScreen()
		expect(setHex).not.toHaveBeenCalled()

		vi.stubGlobal('window', undefined)
		expect(useEyeDropper(picker).isEyeDropperSupported).toBe(false)
	})

	it('формат вне списка заменяется первым из formats, пустой список — HEX', () => {
		const picker = createPicker()
		const outside = useColorPickerFields(
			{ formats: ['hsl', 'rgb'], format: 'hex', hasAlpha: false } as unknown as ColorPickerProps,
			picker,
		)
		expect(outside.inputFormat.value).toBe('hsl')
		const empty = useColorPickerFields({ formats: [], format: 'rgb', hasAlpha: false } as unknown as ColorPickerProps, picker)
		expect(empty.inputFormat.value).toBe('hex')
		expect(empty.channels.value).toEqual([])
	})

	it('HEX, тон и прозрачность меняются только из поля ввода', () => {
		const picker = createPicker()
		const setHex = vi.spyOn(picker, 'setHex')
		const setHue = vi.spyOn(picker, 'setHue')
		const setAlpha = vi.spyOn(picker, 'setAlpha')
		const fields = useColorPickerFields({ formats: ['hex'], format: 'hex', hasAlpha: true } as unknown as ColorPickerProps, picker)
		const notInput = { target: document.createElement('div') } as unknown as Event
		const input = document.createElement('input')

		fields.handleHexChange(notInput)
		fields.handleHueInput(notInput)
		fields.handleAlphaInput(notInput)
		expect(setHex).not.toHaveBeenCalled()
		expect(setHue).not.toHaveBeenCalled()
		expect(setAlpha).not.toHaveBeenCalled()

		input.value = '#00ff00'
		fields.handleHexChange({ target: input } as unknown as Event)
		input.value = '120'
		fields.handleHueInput({ target: input } as unknown as Event)
		input.value = '50'
		fields.handleAlphaInput({ target: input } as unknown as Event)
		expect(setHex).toHaveBeenCalledWith('#00ff00')
		expect(setHue).toHaveBeenCalledWith(120)
		expect(setAlpha).toHaveBeenCalledWith(0.5)
	})
})
