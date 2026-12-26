/** Composable: удержание фокуса внутри модального окна */
import { onBeforeUnmount, onMounted, watch } from 'vue'
import type { UseFocusTrapOptions, UseFocusTrapReturn } from './types/useFocusTrap.types'

const FOCUSABLE_SELECTOR = [
	'a[href]',
	'area[href]',
	'button:not([disabled])',
	'input:not([disabled]):not([type="hidden"])',
	'select:not([disabled])',
	'textarea:not([disabled])',
	'iframe',
	'audio[controls]',
	'video[controls]',
	'summary',
	'[contenteditable]:not([contenteditable="false"])',
	'[tabindex]',
].join(',')

/** Элементы контейнера, достижимые по Tab, в порядке документа */
export function getTabbableElements(container: HTMLElement): HTMLElement[] {
	return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
		element => element.tabIndex >= 0 && !element.closest('[hidden], [inert]'),
	)
}

/**
 * Перевести фокус внутрь контейнера: цель потребителя, иначе [autofocus], иначе первый фокусируемый, иначе сам контейнер.
 * Без прокрутки: панель ещё въезжает из-за края (transform), и браузер прокрутил бы к ней ближайший
 * контейнер с `overflow: hidden` — содержимое под панелью дёргалось бы в сторону и обратно
 */
function moveFocusInside(container: HTMLElement, preferred: HTMLElement | null | undefined): void {
	const target = preferred ?? container.querySelector<HTMLElement>('[autofocus]') ?? getTabbableElements(container)[0]
	if (target) {
		target.focus({ preventScroll: true })
		return
	}

	// Нет фокусируемых элементов — фокусируем сам диалог, чтобы клавиатура и скринридер оказались внутри.
	// tabindex, заданный потребителем, не перезаписываем
	if (!container.hasAttribute('tabindex')) container.setAttribute('tabindex', '-1')
	container.focus({ preventScroll: true })
}

/**
 * Куда перевести фокус по Tab / Shift+Tab: на противоположный край контейнера, если фокус на крайнем элементе
 * или снаружи; `null` — внутри контейнера браузер переводит фокус сам
 */
function getWrapTarget(event: KeyboardEvent, container: HTMLElement, edges: [HTMLElement, HTMLElement]): HTMLElement | null {
	const [first, last] = edges
	const active = document.activeElement
	const isOutside = !container.contains(active)
	// active === container: фокус на самом диалоге (клик по его фону) — Shift+Tab не должен уходить наружу
	if (event.shiftKey) return isOutside || active === first || active === container ? last : null
	return isOutside || active === last ? first : null
}

/** Элементы, достижимые по Tab: сам элемент (если фокусируемый) и его потомки */
function getTabbableWithSelf(element: HTMLElement): HTMLElement[] {
	const self = element.matches(FOCUSABLE_SELECTOR) && element.tabIndex >= 0 ? [element] : []
	return [...self, ...getTabbableElements(element)]
}

/**
 * Tab / Shift+Tab по контейнеру и связанным элементам (цель тура): обход по кругу в порядке «контейнер, затем
 * связанные», не в порядке документа — карточка телепортирована в конец body, а цель стоит раньше
 */
function cycleLinkedFocus(event: KeyboardEvent, container: HTMLElement, linked: HTMLElement[]): void {
	const active = document.activeElement
	const areas = [container, ...linked]
	if (!areas.some(area => area.contains(active)) && active !== null && active !== document.body) return

	const tabbable = areas.flatMap(area => (area === container ? getTabbableElements(area) : getTabbableWithSelf(area)))
	const index = tabbable.indexOf(active as HTMLElement)
	const lastIndex = tabbable.length - 1
	const forward = index === -1 || index === lastIndex ? 0 : index + 1
	const backward = index <= 0 ? lastIndex : index - 1
	const next = tabbable[event.shiftKey ? backward : forward] ?? container
	event.preventDefault()
	next.focus()
}

/** Обработать Tab / Shift+Tab: удержать фокус внутри контейнера, переходя с края на край */
function cycleTabFocus(event: KeyboardEvent, container: HTMLElement): void {
	const active = document.activeElement
	// Фокус во вложенном телепортированном слое (панель селекта, поповер) — это его навигация
	if (!container.contains(active) && active !== null && active !== document.body) return

	const tabbable = getTabbableElements(container)
	const first = tabbable[0]
	const last = tabbable[tabbable.length - 1]
	if (!first || !last) {
		event.preventDefault()
		container.focus()
		return
	}

	const target = getWrapTarget(event, container, [first, last])
	if (!target) return
	event.preventDefault()
	target.focus()
}

/**
 * Composable для модальных окон: удерживает фокус клавиатуры внутри контейнера.
 * При активации запоминает элемент с фокусом (обычно триггер) и переводит фокус внутрь:
 * на элемент из `getInitialFocus`, иначе с [autofocus], иначе на первый фокусируемый, иначе на сам контейнер (tabindex="-1").
 * Если фокус уже внутри (дочерний компонент сфокусировал поле при монтировании), он не перебивается.
 * Tab и Shift+Tab циклически обходят элементы контейнера, не уходя на страницу под оверлеем.
 * При деактивации или размонтировании возвращает фокус на запомненный элемент, если он ещё в DOM.
 * `focusInitial` из результата повторяет перевод фокуса, когда содержимое открытого окна сменилось.
 * Работает только в браузере: до монтирования (и при SSR) к document не обращается.
 *
 * @example
 * ```ts
 * const dialogRef = ref<HTMLElement | null>(null)
 *
 * useFocusTrap({
 *   containerRef: dialogRef,
 *   isActive: () => props.isOpen,
 * })
 * ```
 */
function useFocusTrap(options: UseFocusTrapOptions): UseFocusTrapReturn {
	const { containerRef, isActive, getLinkedElements, getInitialFocus } = options

	/** Элемент, с которого открыли окно: на него вернётся фокус после закрытия */
	let returnFocusTarget: HTMLElement | null = null

	/** Циклический обход Tab / Shift+Tab внутри контейнера */
	function handleKeydown(event: KeyboardEvent): void {
		const container = containerRef.value
		// Контейнер не отрендерен (например, не найдена цель Teleport) — удерживать фокус негде
		if (event.key !== 'Tab' || !container) return
		const linked = getLinkedElements?.().filter(element => element.isConnected) ?? []
		if (linked.length > 0) {
			cycleLinkedFocus(event, container, linked)
			return
		}
		cycleTabFocus(event, container)
	}

	function focusInitial(): void {
		const container = containerRef.value
		// Окно закрыто или контейнер не отрендерен — фокус не трогаем
		if (isActive() && container) moveFocusInside(container, getInitialFocus?.(container))
	}

	/** Включить ловушку. Вызывается только при переходе в активное состояние, дважды подряд не срабатывает */
	function activate(): void {
		document.addEventListener('keydown', handleKeydown)

		const container = containerRef.value
		const active = document.activeElement
		// Фокус уже внутри (дочерний компонент сфокусировал поле при монтировании) — не перебиваем
		if (container?.contains(active)) return

		returnFocusTarget = active instanceof HTMLElement && active !== document.body ? active : null
		focusInitial()
	}

	/**
	 * Выключить ловушку и вернуть фокус на запомненный элемент.
	 * Идемпотентна: для неактивной ловушки (окно закрыто при монтировании или уже закрыто перед размонтированием)
	 * снимать нечего, а запомненного элемента нет
	 */
	function deactivate(): void {
		document.removeEventListener('keydown', handleKeydown)

		const target = returnFocusTarget
		returnFocusTarget = null
		// Триггер мог быть удалён из DOM, пока окно было открыто
		if (target?.isConnected) target.focus()
	}

	// Единственная точка включения/выключения. watch создаётся после монтирования: DOM контейнера уже есть,
	// а при SSR ловушка не запускается. immediate обрабатывает окно, открытое сразу; flush: 'post' — смены
	// isActive после обновления DOM (содержимое окна отрендерено, ref контейнера выставлен).
	// Созданный в хуке watch привязан к экземпляру компонента и останавливается при размонтировании
	onMounted(() => {
		watch(
			isActive,
			active => {
				if (active) {
					activate()
				} else {
					deactivate()
				}
			},
			{ immediate: true, flush: 'post' },
		)
	})

	onBeforeUnmount(deactivate)

	return { focusInitial }
}

export { useFocusTrap }
