import type { Ref } from 'vue'

export interface UseFocusTrapOptions {
	/** Контейнер, внутри которого удерживается фокус (элемент с role="dialog") */
	containerRef: Ref<HTMLElement | null>
	/** Активна ли ловушка: окно открыто и модально */
	isActive: () => boolean
	/**
	 * Элементы вне контейнера, до которых тоже доходит Tab (подсвеченная цель тура): обход по кругу — элементы
	 * контейнера, затем эти элементы и их потомки. Фокус на них не считается ушедшим из ловушки
	 */
	getLinkedElements?: () => HTMLElement[]
	/**
	 * Куда перевести фокус при открытии, например заголовок с tabindex="-1". Без опции и при `null` —
	 * на [autofocus], иначе на первый фокусируемый элемент
	 */
	getInitialFocus?: (container: HTMLElement) => HTMLElement | null
}

export interface UseFocusTrapReturn {
	/** Повторить перевод фокуса, как при открытии: содержимое открытого окна сменилось (шаг мастера). Закрытое окно — без действия */
	focusInitial: () => void
}
