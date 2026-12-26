/** Виртуальные входы сборки (подпути компонентов и словари): Vite приводит вход к абсолютному пути, на Windows — с `\\` */

import type { Plugin } from 'vite'
import { createFontsPlugin } from '../plugins/fonts'
import { createSubpathsPlugin } from '../plugins/subpaths'

const ENTRIES = [
	{ plugin: createSubpathsPlugin(), entry: 'virtual:rise-subpath/BaseButton' },
	{ plugin: createFontsPlugin(), entry: 'virtual:rise-locale/zh' },
]

function resolveEntry(plugin: Plugin, id: string): unknown {
	return (plugin.resolveId as (id: string) => unknown)(id)
}

describe('виртуальные входы сборки', () => {
	it.each(ENTRIES)('$entry узнаётся сам по себе и с путём Linux и Windows', ({ plugin, entry }) => {
		const resolved = `\0${entry}`
		expect(resolveEntry(plugin, entry)).toBe(resolved)
		expect(resolveEntry(plugin, `/work/rise/${entry}`)).toBe(resolved)
		expect(resolveEntry(plugin, `D:\\work\\rise\\${entry.replaceAll('/', '\\')}`)).toBe(resolved)
	})

	it.each(ENTRIES)('обычный модуль плагин входа $entry не трогает', ({ plugin }) => {
		expect(resolveEntry(plugin, '/work/rise/src/index.ts')).toBeNull()
		expect(resolveEntry(plugin, 'D:\\work\\rise\\src\\index.ts')).toBeNull()
	})
})
