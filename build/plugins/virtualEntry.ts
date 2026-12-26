/** Виртуальные входы сборки `build.lib.entry`: `virtual:rise-subpath/<Компонент>`, `virtual:rise-locale/<язык>` */

/**
 * Имя входа — всё после префикса; `null` — модуль не из этой группы входов.
 * Vite приводит вход к абсолютному пути (`/work/rise/virtual:rise-locale/zh`), на Windows — с `\`: `D:\rise\virtual:rise-locale\zh`
 */
export function virtualEntryName(id: string, prefix: string): string | null {
	const path = id.replaceAll('\\', '/')
	const index = path.indexOf(prefix)
	return index < 0 ? null : path.slice(index + prefix.length)
}
