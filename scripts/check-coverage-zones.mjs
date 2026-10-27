#!/usr/bin/env node
/**
 * Пороги покрытия по зонам на одном общем отчёте: CI гоняет unit-тесты один раз (частями, `--shard`) и сливает покрытие
 * в `coverage/coverage-final.json`, а этот скрипт проверяет те же пороги, что `test:components:coverage`,
 * `test:composables:coverage` и `test:utils:coverage` (100 % на каждый файл), — без трёх полных прогонов.
 * Зоны совпадают с include/exclude этих npm-скриптов; меняются вместе с ними.
 *
 * `node scripts/check-coverage-zones.mjs [путь к coverage-final.json]` — код выхода 1, если хоть один файл ниже порога.
 */

import { existsSync, readFileSync } from 'node:fs'
import { relative, resolve, sep } from 'node:path'

import libCoverage from 'istanbul-lib-coverage'

const HEAVY_COMPONENTS = [
	'BaseChat',
	'BaseTable',
	'BaseEditor',
	'BaseCalendar',
	'BaseDatePicker',
	'BaseFileUpload',
	'BaseImage',
	'BaseSelect',
	'BaseSlider',
	'BaseRange',
	'BaseTabs',
	'BaseTooltip',
	'BaseTree',
	'BaseSlideover',
]

const FULL = ['lines', 'functions', 'statements', 'branches']

const ZONES = [
	{
		name: 'components',
		include: ['src/components/**/*.vue', 'src/components/**/model/use*.ts', 'src/components/BaseConfirm/useConfirm.ts'],
		exclude: HEAVY_COMPONENTS.map(name => `src/components/${name}/**`),
		metrics: ['lines', 'functions', 'statements'],
	},
	{ name: 'composables', include: ['src/composables/**/*.ts'], exclude: [], metrics: FULL },
	{ name: 'utils', include: ['src/utils/**/*.ts'], exclude: [], metrics: FULL },
]

/** Glob → RegExp: `**` — любое число папок, `*` — любые символы внутри имени. */
function globToRegExp(glob) {
	const parts = glob.split('/')
	const source = parts
		.map((part, index) => {
			const last = index === parts.length - 1
			if (part === '**') return last ? '.*' : '(?:[^/]+/)*'
			const escaped = part.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^/]*')
			return last ? escaped : `${escaped}/`
		})
		.join('')
	return new RegExp(`^${source}$`)
}

function matcher(globs) {
	const patterns = globs.map(globToRegExp)
	return file => patterns.some(pattern => pattern.test(file))
}

function main() {
	const reportPath = resolve(process.cwd(), process.argv[2] ?? 'coverage/coverage-final.json')
	if (!existsSync(reportPath)) {
		console.error(`Нет отчёта покрытия: ${reportPath}`)
		process.exit(1)
	}

	const map = libCoverage.createCoverageMap(JSON.parse(readFileSync(reportPath, 'utf8')))
	const files = map.files().map(file => ({ file, rel: relative(process.cwd(), file).split(sep).join('/') }))
	let failed = 0

	for (const zone of ZONES) {
		const included = matcher(zone.include)
		const excluded = matcher(zone.exclude)
		const zoneFiles = files.filter(({ rel }) => included(rel) && !excluded(rel))
		const misses = []

		for (const { file, rel } of zoneFiles) {
			const summary = map.fileCoverageFor(file).toSummary()
			const low = zone.metrics.filter(metric => summary[metric].pct < 100)
			if (low.length) misses.push(`  ${rel}: ${low.map(metric => `${metric} ${summary[metric].pct}%`).join(', ')}`)
		}

		if (zoneFiles.length === 0) {
			console.error(`✗ ${zone.name}: в отчёте нет ни одного файла зоны — прогон без покрытия?`)
			failed++
			continue
		}
		if (misses.length) {
			console.error(`✗ ${zone.name}: ${misses.length} из ${zoneFiles.length} файлов ниже 100 % (${zone.metrics.join(', ')})`)
			console.error(misses.join('\n'))
			failed++
			continue
		}
		console.log(`✓ ${zone.name}: ${zoneFiles.length} файлов, 100 % (${zone.metrics.join(', ')})`)
	}

	process.exit(failed ? 1 : 0)
}

main()
