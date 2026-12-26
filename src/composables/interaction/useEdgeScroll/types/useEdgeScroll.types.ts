/** Точка указателя в координатах окна, px */
export interface EdgeScrollPoint {
	x: number
	y: number
}

/** Сколько px реально прокрутилось за шаг: окно плюс прокручиваемые предки */
export interface EdgeScrollDelta {
	dx: number
	dy: number
}

/** Прямоугольник области окна, у краёв которой работает прокрутка, px */
export interface EdgeScrollBounds {
	left: number
	top: number
	right: number
	bottom: number
}

/** Прокрутка у края на время перетаскивания */
export interface UseEdgeScrollReturn {
	/** Прокрутка включена: идёт перетаскивание */
	readonly isRunning: boolean
	/** Начать: предки элемента и окно прокручиваются, пока точка у их края. Элемент спрашивают каждый кадр: он мог сменить место */
	start: (element: () => HTMLElement | null, start: EdgeScrollPoint) => void
	/** Новая точка указателя */
	move: (next: EdgeScrollPoint) => void
	stop: () => void
}
