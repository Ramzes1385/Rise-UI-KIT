import '@testing-library/jest-dom/vitest'
import { setLocale } from '@/locales/state'
import { fireEvent, within } from '@testing-library/vue'
import { guardConsole } from '../../helpers/consoleGuard.test-utils'
import { editData, mountEdit, screen, settle } from '../editHarness'

guardConsole()

const RU_TIME = /\b\d{2}:\d{2}:\d{2}\b/
const EN_TIME = /\b\d{1,2}:\d{2}:\d{2}\s[AP]M\b/

afterEach(() => {
	setLocale('ru')
})

describe('RISEU-43: время правки — по языку кита, а не браузера', () => {
	it('история изменений: язык кита ru при браузере en-US — 24-часовое время; смена языка кита на en — время по-английски', async () => {
		expect(Intl.DateTimeFormat().resolvedOptions().locale).toBe('en-US')
		const map = await mountEdit({ data: editData() })
		map.controller.select(['gw'])
		await settle()
		await map.press('ArrowRight', { shiftKey: true })
		await fireEvent.click(screen.getByRole('button', { name: 'История изменений' }))
		const list = await screen.findByRole('list', { name: 'История изменений' })
		const [item] = within(list).getAllByRole('listitem')
		expect(item).toHaveTextContent(RU_TIME)
		expect(item).not.toHaveTextContent(/[AP]M/)
		setLocale('en')
		await settle()
		expect(within(list).getAllByRole('listitem')[0]).toHaveTextContent(EN_TIME)
	})

	it('строка состояния: время сохранения черновика по языку кита ru и en', async () => {
		await mountEdit({ data: editData(), savedAt: new Date(2026, 9, 27, 15, 5, 9) })
		const status = screen.getByRole('status', { name: 'Состояние правки' })
		expect(status).toHaveTextContent('15:05:09')
		expect(status).not.toHaveTextContent(/[AP]M/)
		setLocale('en')
		await settle()
		expect(status).toHaveTextContent(/3:05:09\sPM/)
	})
})
