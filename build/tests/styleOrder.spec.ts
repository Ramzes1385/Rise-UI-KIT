/**
 * Порядок стилей (docs/CONTRIBUTING.md, раздел об импортах): если стили родителя переопределяют корень дочернего компонента
 * селектором той же специфичности, родитель импортирует стили дочернего раньше своих. Иначе побеждает тот файл, что загрузился
 * позже: на dev-сервере и у подпутей пакета (`components/<Имя>/index.js`) это дочерний, и правка родителя теряется.
 *
 * Тест сам находит такие пары: классы, которые шаблон родителя вешает на дочерний компонент, и правила обоих файлов с равной
 * специфичностью и общими свойствами. Затем в каждом модуле, который импортирует стили родителя, проверяет порядок импортов.
 */

import { parse } from 'vue/compiler-sfc'
import { compile, initAsyncCompiler, type AsyncCompiler } from 'sass-embedded'
import { basename, dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'

interface CssRule {
	selector: string
	/** Последний составной селектор: классы элемента, к которому относится правило */
	classes: string[]
	pseudoElement: string
	specificity: number
	declarations: Map<string, string>
}

interface TemplateNode {
	tag?: string
	props?: { name: string; value?: { content: string }; arg?: { content: string }; exp?: { content: string } }[]
	children?: TemplateNode[]
}

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const SRC = join(ROOT, 'src')
const COMPONENTS = join(SRC, 'components')
const STYLES = join(SRC, 'styles')
const PRELUDE = '@use "@styles/variables" as *;\n@use "@styles/mixins" as *;\n@use "@styles/functions" as *;\n'
const IMPORT = /^\s*(?:import|export)\s+(?!type\b)(?:[^'"]*?from\s+)?['"]([^'"]+)['"]/gm

function listFiles(dir: string): string[] {
	return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
		if (entry.isDirectory()) return ['stories', '__tests__'].includes(entry.name) ? [] : listFiles(join(dir, entry.name))
		return [join(dir, entry.name)]
	})
}

const kebab = (name: string): string => name.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase()
const show = (file: string): string => relative(COMPONENTS, file).replaceAll('\\', '/')
const ownerOf = (file: string): string => show(file).split('/')[0]!

function resolveImport(specifier: string, importer: string): string | null {
	const alias = /^@(components|composables|icons|utils|styles)?\//.exec(specifier)
	if (!alias && !specifier.startsWith('.')) return null
	const base = alias ? join(SRC, alias[1] ?? '', specifier.slice(alias[0].length)) : resolve(dirname(importer), specifier)
	return ['', '.ts', '.vue', '/index.ts'].map(ext => join(base + ext)).find(file => existsSync(file) && statSync(file).isFile()) ?? null
}

const importsCache = new Map<string, string[]>()

/** Файлы, которые модуль импортирует статически, в порядке импортов */
function importsOf(file: string): string[] {
	let list = importsCache.get(file)
	if (!list) {
		const isCode = /\.(vue|ts)$/.test(file)
		const matches = isCode ? [...readFileSync(file, 'utf8').matchAll(IMPORT)] : []
		list = matches.map(match => resolveImport(match[1]!, file)).filter(target => target !== null)
		importsCache.set(file, list)
	}
	return list
}

/** Стили модуля в порядке выполнения ESM: сначала всё, что тянут его импорты */
function styleOrder(entry: string): string[] {
	const order: string[] = []
	const seen = new Set<string>()
	const visit = (file: string): void => {
		if (seen.has(file)) return
		seen.add(file)
		importsOf(file).forEach(visit)
		if (file.endsWith('.scss')) order.push(file)
	}
	visit(entry)
	return order
}

/** `:not(…)` и `:where(…)` со списком внутри (один уровень вложенных скобок) */
const FUNCTIONAL = /:(?:not|where|has)\((?:[^()]|\([^()]*\))*\)/g

/** Сколько классов, атрибутов и псевдоклассов в селекторе: теги и id в стилях компонентов на порядок не влияют */
function specificityOf(selector: string): number {
	const flat = selector.replace(FUNCTIONAL, part => (part.startsWith(':where') ? '' : '.x')).replace(/::[\w-]+/g, '')
	return flat.match(/\.[\w-]+|\[[^\]]+\]|:[\w-]+/g)?.length ?? 0
}

function parseRules(css: string): CssRule[] {
	return [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{};]+)\{([^{}]*)\}/g)].flatMap(([, selectors, body]) => {
		const declarations = new Map(
			body!.split(';').flatMap(line => {
				const at = line.indexOf(':')
				return at < 0 ? [] : [[line.slice(0, at).trim(), line.slice(at + 1).trim()] as const]
			}),
		)
		// Правила для тега (`:is(h1, h2)`) и языка (`:lang(zh)`) к дочернему в шаблоне обычно не относятся
		const own = selectors!.split(/,(?![^(]*\))/).filter(selector => !/:(?:is|lang)\(/.test(selector))
		return own.map(selector => {
			const last = selector
				.replace(FUNCTIONAL, '')
				.trim()
				.split(/[\s>+~]+/)
				.at(-1)!
			return {
				selector: selector.trim(),
				classes: (last.match(/\.[\w-]+/g) ?? []).map(name => name.slice(1)),
				pseudoElement: /::[\w-]+/.exec(last)?.[0] ?? '',
				specificity: specificityOf(selector),
				declarations,
			}
		})
	})
}

async function compileRules(compiler: AsyncCompiler, file: string): Promise<CssRule[]> {
	const { css } = await compiler.compileStringAsync(PRELUDE + readFileSync(file, 'utf8'), {
		url: pathToFileURL(file),
		importers: [
			{ findFileUrl: url => (url.startsWith('@styles/') ? pathToFileURL(join(STYLES, url.slice('@styles/'.length))) : null) },
		],
		loadPaths: [STYLES],
	})
	return parseRules(css)
}

/** `padding-inline-start` — часть `padding`; `flex: none` и `flex-shrink: 0` — одно и то же, их не сравниваем */
function isLonghand(name: string, shorthand: string): boolean {
	return name.startsWith(`${shorthand}-`) && shorthand !== 'flex'
}

/** Общее свойство с разными значениями: побеждает более позднее правило */
function shareProperty(left: CssRule, right: CssRule): boolean {
	return [...left.declarations].some(([a, value]) =>
		[...right.declarations].some(([b, other]) => value !== other && (a === b || isLonghand(a, b) || isLonghand(b, a))),
	)
}

function isSameWeight(left: CssRule, right: CssRule): boolean {
	return left.specificity === right.specificity && left.pseudoElement === right.pseudoElement
}

const files = listFiles(COMPONENTS)
const modules = files.filter(file => /\.(vue|ts)$/.test(file) && importsOf(file).some(target => target.endsWith('.scss')))
const styles = [...new Set(modules.flatMap(importsOf).filter(file => file.endsWith('.scss')))]

interface Template {
	/** Корневой элемент, если он один: на него попадает `class` компонента */
	root: TemplateNode | undefined
	/** Элементы, которые могут оказаться компонентами: `<BaseIcon>`, `<component :is="isLink ? BaseLink : 'a'">` */
	components: TemplateNode[]
}

const templates = new Map<string, Template>()

function templateOf(file: string): Template {
	let template = templates.get(file)
	if (!template) {
		const components: TemplateNode[] = []
		const visit = (node: TemplateNode): void => {
			if (node.tag === 'component' || /^[A-Z]/.test(node.tag ?? '')) components.push(node)
			for (const child of node.children ?? []) if (typeof child === 'object') visit(child)
		}
		const ast = parse(readFileSync(file, 'utf8')).descriptor.template?.ast as unknown as TemplateNode | undefined
		if (ast) visit(ast)
		template = { root: ast?.children?.find(node => node.tag), components }
		templates.set(file, template)
	}
	return template
}

function componentNames(node: TemplateNode): string[] {
	if (node.tag !== 'component') return /^[A-Z]/.test(node.tag ?? '') ? [node.tag!] : []
	const is = node.props?.find(prop => (prop.arg?.content ?? prop.name) === 'is')
	return is?.exp?.content.match(/\b[A-Z]\w+/g) ?? []
}

const componentFiles = new Map(files.filter(file => file.endsWith('.vue')).map(file => [basename(file, '.vue'), file]))
const fileOf = (name: string): string | undefined => componentFiles.get(name)
const isHelper = (name: string): boolean => Boolean(fileOf(name)) && ownerOf(fileOf(name)!) !== name

/** Куда попадает класс: на корень (`class`), туда, где вспомогательный ставит `className`, или на любую часть (`custom-class`, `ui`) */
type Target = 'root' | 'className' | 'parts'

/**
 * Компоненты кита, до которых дойдёт класс: сам компонент, его корень-компонент (`BasePopover` → `BaseDropdown`), а для классов
 * частей ещё и всё, что стоит в шаблоне вспомогательных (`FormFieldLabel`, `DropdownMenuContent`).
 */
function kitComponents(name: string, target: Target, seen: string[] = []): string[] {
	const file = fileOf(name)
	if (!file || seen.includes(name)) return []
	const { root, components } = templateOf(file)
	const inside = components.flatMap(componentNames)
	const named = components.filter(node => node.props?.some(prop => prop.exp?.content.includes('className')))
	const parts = isHelper(name) ? inside : inside.filter(isHelper)
	const rest = { root: [], className: named.flatMap(componentNames), parts }[target]
	const next = [...(root ? componentNames(root) : []), ...rest]
	return [ownerOf(file), ...next.flatMap(child => kitComponents(child, target, [...seen, name]))]
}

/** Классы в выражении: строки в кавычках и `ui('icon')` — часть одного из блоков компонента */
function classNames(blocks: string[], expression: string): string[] {
	const parts = [...expression.matchAll(/ui\('([\w-]+)'\)/gi)].flatMap(([, part]) =>
		blocks.map(block => (part === 'root' ? block : `${block}__${part}`)),
	)
	const strings = [...expression.replace(/ui\('[\w-]+'\)/gi, '').matchAll(/(['"`])([^'"`]*)\1/g)].flatMap(([, , text]) =>
		text!.split(/\s+/),
	)
	return [...parts, ...strings.filter(name => /^[a-z][\w-]+$/.test(name))]
}

/** Текст значения `name: …` или `name = …` в скрипте: до закрытия всех скобок */
function definitionOf(name: string, script: string): string {
	const start = new RegExp(`\\b${name}\\s*[:=]\\s*`).exec(script)
	if (!start) return ''
	const from = start.index + start[0].length
	let depth = 0
	for (let at = from; at < script.length; at++) {
		if ('([{'.includes(script[at]!)) depth++
		else if (')]}'.includes(script[at]!)) depth--
		if (depth < 0 || (depth === 0 && /[,\n]/.test(script[at]!))) return script.slice(from, at)
	}
	return ''
}

/** Классы, которые компонент `owner` вешает на дочерние: на корень (`class`) или на любую часть (`custom-class`, `ui`, объект из скрипта) */
function childClasses(owner: string): { child: string; className: string; isRoot: boolean }[] {
	const own = files.filter(file => ownerOf(file) === owner && /\.(vue|ts)$/.test(file))
	const scripts = own.map(file => readFileSync(file, 'utf8').replace(/<template>[\s\S]*<\/template>/, ''))
	/** Блоки БЭМ компонента: `useUi(props, 'base-user')`, `\`base-notification-item__\${part}\`` */
	const literals = scripts.flatMap(text => [...text.matchAll(/['"`](base-[a-z0-9-]+)(?:['"]|__\$\{)/g)].map(match => match[1]!))
	const blocks = [...new Set([kebab(owner), ...literals])]
	/** Объект классов, собранный в скрипте: `:custom-class="modalClass"` */
	const scripted = (name: string): string[] =>
		scripts.flatMap(text => {
			const value = definitionOf(name, text)
			return /^\w+$/.test(value) && value !== name ? scripted(value) : classNames(blocks, value)
		})
	return own
		.filter(file => file.endsWith('.vue'))
		.flatMap(file => templateOf(file).components)
		.flatMap(node =>
			(node.props ?? []).flatMap(prop => {
				const name = prop.arg?.content ?? prop.name
				if (!/class|^ui$/i.test(name)) return []
				const target = name === 'class' ? 'root' : /^class-?name$/i.test(name) ? 'className' : 'parts'
				const expression = prop.exp?.content ?? ''
				const literal = prop.value ? prop.value.content.split(/\s+/) : classNames(blocks, expression)
				const isObject = target === 'parts' && /^\w+$/.test(expression) && expression !== 'ui'
				const names = (isObject ? scripted(expression) : literal).filter(className => !className.endsWith('__visually-hidden'))
				if (!names.length) return []
				return componentNames(node)
					.flatMap(child => [...new Set(kitComponents(child, target))])
					.flatMap(child => names.map(className => ({ child, className, isRoot: target !== 'parts' })))
			}),
		)
}

function belongsTo(rule: CssRule, child: string, isRoot: boolean): boolean {
	const block = kebab(child)
	return (
		rule.classes.length > 0 &&
		rule.classes.every(name => name === block || name.startsWith(`${block}--`) || (!isRoot && name.startsWith(`${block}__`)))
	)
}

/** Пары «стили родителя → стили дочернего, которые нужны раньше» */
async function findOverrides(): Promise<Map<string, Set<string>>> {
	const compiler = await initAsyncCompiler()
	const rules = new Map(await Promise.all(styles.map(async file => [file, await compileRules(compiler, file)] as const)))
	await compiler.dispose()
	const stylesOf = (owner: string): string[] => styles.filter(file => ownerOf(file) === owner)
	const overrides = new Map<string, Set<string>>()
	for (const owner of new Set(files.map(ownerOf))) {
		const uses = childClasses(owner).filter(({ child }) => child !== owner)
		for (const parentStyle of stylesOf(owner)) {
			const parentRules = rules.get(parentStyle)!
			for (const { child, className, isRoot } of uses) {
				const own = parentRules.filter(rule => rule.classes.includes(className))
				for (const childStyle of own.length ? stylesOf(child) : []) {
					const childRules = rules.get(childStyle)!.filter(rule => belongsTo(rule, child, isRoot))
					if (!own.some(mine => childRules.some(rule => isSameWeight(mine, rule) && shareProperty(mine, rule)))) continue
					overrides.set(parentStyle, (overrides.get(parentStyle) ?? new Set()).add(childStyle))
				}
			}
		}
	}
	return overrides
}

describe('порядок стилей компонентов', () => {
	let overrides: Map<string, Set<string>>

	beforeAll(async () => {
		overrides = await findOverrides()
	}, 60_000)

	/** Дочерние стили, которые в порядке `order` стоят позже места `at`, хотя `style` их переопределяет */
	const lateChildren = (order: string[], style: string, at: number): string[] =>
		[...(overrides.get(style) ?? [])].filter(child => order.indexOf(child) > at)

	it('пары «родитель переопределяет дочерний» находятся', () => {
		expect(overrides.size).toBeGreaterThan(20)
	})

	it('каждый модуль подключает стили дочернего раньше стилей родителя', () => {
		const misplaced = modules.flatMap(file => {
			const order = styleOrder(file)
			return importsOf(file).flatMap(style =>
				lateChildren(order, style, order.indexOf(style)).map(
					child => `${show(file)}: сначала ${basename(child)}, затем ${basename(style)}`,
				),
			)
		})
		expect(misplaced).toEqual([])
	})

	// В пакете у компонента один `style.css`, и подпуть подключает его на месте самого первого из стилей компонента
	it('у компонента с несколькими файлами стилей дочерние стоят раньше первого из них', () => {
		const misplaced = [...new Set(styles.map(ownerOf))].flatMap(owner => {
			const order = styleOrder(join(COMPONENTS, owner, 'index.ts'))
			const own = order.filter(style => ownerOf(style) === owner)
			const late = own.flatMap(style => lateChildren(order, style, order.indexOf(own[0]!))).filter(child => ownerOf(child) !== owner)
			return [...new Set(late)].map(child => `${owner}: сначала ${basename(child)}, затем ${basename(own[0]!)}`)
		})
		expect(misplaced).toEqual([])
	})

	it('тема не перебивает фон полей, который поверхность задаёт на том же элементе', () => {
		const rules = parseRules(compile(join(STYLES, '_tokens.scss')).css)
		const themed = rules.filter(rule => rule.selector.includes('data-theme') && rule.declarations.has('--rise-field-bg'))
		expect(themed.length).toBeGreaterThan(0)
		expect(themed.filter(rule => rule.specificity > 0).map(rule => rule.selector)).toEqual([])
	})
})
