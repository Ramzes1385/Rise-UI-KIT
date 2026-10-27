/**
 * Время зафиксировано на STORY_TODAY (15 мая 2025, 10:30), чтобы календари и относительные даты не зависели от дня прогона.
 * Пресет движения — `none`: JS-анимации (твины чисел и графиков) сразу в конечном состоянии; CSS останавливает `animations: 'disabled'`.
 */

import { expect, type Page } from '@playwright/test'

export const VISUAL_THEMES = ['light', 'dark'] as const

type VisualTheme = (typeof VISUAL_THEMES)[number]

interface OpenStoryOptions {
	theme?: VisualTheme
	width?: number
	height?: number
}

/** Фазы рендера Storybook, после которых story отрисована (у истории без play — и готова к снимку). */
const RENDER_DONE_PHASES = ['played', 'completed', 'finished', 'errored', 'aborted']
/**
 * Конец play. Во время play Storybook перерисовывает историю после каждого `updateArgs` (v-model через `models`),
 * и каждая перерисовка проходит `completing → completed → afterEach → finished` ещё посреди play — такой `finished`
 * концом не считается. Настоящий конец play — `played` (при исключении — `errored`, при отмене — `aborted`),
 * как в `scripts/check-stories.mjs`.
 */
const PLAY_END_PHASES = ['played', 'errored', 'aborted']

type StoryRenderPhaseEvent = { newPhase?: string }
type StoryChannel = { on: (event: string, listener: (payload: StoryRenderPhaseEvent) => void) => void }
type PreviewWindow = {
	__STORYBOOK_PREVIEW__?: { currentRender?: { phase?: string; story?: { playFunction?: unknown } } }
	__STORYBOOK_ADDONS_CHANNEL__?: StoryChannel
	__riseStoryPlayWatch?: boolean
	__riseStoryPlayEnded?: boolean
}

/** Слушатель фаз рендера в iframe: отмечает конец play. Выполняется в браузере до скриптов страницы. */
function watchStoryPlay(playEndPhases: string[]): void {
	const win = window as unknown as PreviewWindow
	if (win.__riseStoryPlayWatch) return
	win.__riseStoryPlayWatch = true
	win.__riseStoryPlayEnded = false
	const attach = (): void => {
		const channel = win.__STORYBOOK_ADDONS_CHANNEL__
		if (!channel) {
			setTimeout(attach, 5)
			return
		}
		channel.on('storyRenderPhaseChanged', ({ newPhase }) => {
			if (playEndPhases.includes(newPhase ?? '')) win.__riseStoryPlayEnded = true
		})
	}
	attach()
}

/**
 * Открывает story в iframe Storybook и ждёт, пока она отрисуется, её play-функция завершится
 * (play может открыть оверлей или переключить состояние — снимок должен быть конечным) и загрузятся шрифты.
 * У истории с play ждём именно конец play (`played`), а не `finished` перерисовки посреди play.
 */
export async function openStory(
	page: Page,
	id: string,
	{ theme = 'light', width = 800, height = 400 }: OpenStoryOptions = {},
): Promise<void> {
	await page.clock.setFixedTime(new Date(2025, 4, 15, 10, 30))
	await page.setViewportSize({ width, height })
	await page.addInitScript(watchStoryPlay, PLAY_END_PHASES)
	await page.goto(`/iframe.html?id=${id}&viewMode=story&globals=theme:${theme};motion:none`)
	await page.locator('#storybook-root > *').first().waitFor({ timeout: 25_000 })
	await page.waitForFunction(
		({ donePhases, playEndPhases }) => {
			const win = window as unknown as PreviewWindow
			const render = win.__STORYBOOK_PREVIEW__?.currentRender
			const phase = render?.phase ?? ''
			if (render?.story?.playFunction && !win.__riseStoryPlayEnded && !playEndPhases.includes(phase)) return false
			return donePhases.includes(phase)
		},
		{ donePhases: RENDER_DONE_PHASES, playEndPhases: PLAY_END_PHASES },
		{ timeout: 25_000 },
	)
	await page.evaluate(() => document.fonts.ready)
}

/**
 * Скриншот story. `scope: 'root'` — только область компонента; `'page'` — вся страница
 * (для оверлеев, которые телепортируются в body: Modal, Slideover, Dropdown, Tooltip, Notification).
 */
export async function expectStoryScreenshot(page: Page, name: string, scope: 'root' | 'page' = 'root'): Promise<void> {
	const options = { animations: 'disabled', caret: 'hide', scale: 'css' } as const
	if (scope === 'page') await expect(page).toHaveScreenshot(name, options)
	else await expect(page.locator('#storybook-root')).toHaveScreenshot(name, options)
}
