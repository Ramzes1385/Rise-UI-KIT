import { useUi } from '@composables/base/useUi'
import { computed, ref, useId, useSlots } from 'vue'
import { usePopup } from '@composables/overlay/usePopup'
import { useLayerIndex } from '@composables/app/useLayerStack'
import { useFocusTrap } from '@composables/overlay/useFocusTrap'
import { useStandardBaseComponent } from '@composables/base/useBaseComponent'
import { useScrollableRegion } from '@composables/interaction/useScrollableRegion'
import { useOwnThemeAttrs, useTeleportTarget } from '@composables/app/useTeleportTarget'
import type { BaseModalEmits, BaseModalExpose, BaseModalProps } from '../types/BaseModal.types'

const MODAL_ELEMENTS = ['root', 'content', 'header', 'headerLeft', 'title', 'close', 'body', 'footer']

function useModalClose(props: BaseModalProps, emit: BaseModalEmits) {
	const { handleOverlayClick, handleOverlayPointerdown, close } = usePopup({
		isOpen: () => props.isOpen,
		closeOnOverlay: () => props.closeOnOverlay ?? true,
		closeOnEscape: () => props.closeOnEscape ?? true,
		lockScroll: () => !props.isContained,
		onClose: () => {
			emit('update:isOpen', false)
			emit('close')
		},
	})
	return { handleOverlayClick, handleOverlayPointerdown, handleClose: close }
}

function useModalDialog(props: BaseModalProps) {
	const contentRef = ref<HTMLElement | null>(null)
	const bodyRef = ref<HTMLElement | null>(null)
	const titleId = useId()
	const { isScrollable: isBodyScrollable } = useScrollableRegion({ elementRef: bodyRef })
	const isModal = computed(() => !props.isContained)
	const { focusInitial } = useFocusTrap({
		containerRef: contentRef,
		isActive: () => Boolean(props.isOpen) && isModal.value,
		getInitialFocus: container => (props.initialFocus ? container.querySelector<HTMLElement>(props.initialFocus) : null),
	})
	const exposed: BaseModalExpose = {
		get contentRef() {
			return contentRef.value
		},
		focusInitial,
	}

	return { contentRef, bodyRef, titleId, isBodyScrollable, isModal, exposed }
}

function useModalNaming(props: BaseModalProps, titleId: string) {
	const labelledby = computed(() => (props.title ? titleId : props.ariaLabelledby))
	return {
		labelledby,
		label: computed(() => (labelledby.value ? undefined : props.ariaLabel)),
	}
}

export function useBaseModal(props: BaseModalProps, emit: BaseModalEmits) {
	const teleportTarget = useTeleportTarget()
	const standard = useStandardBaseComponent('base-modal', props, MODAL_ELEMENTS)
	const slots = useSlots()
	const dialog = useModalDialog(props)

	return {
		...standard,
		teleportTarget,
		ui: useUi(props, 'base-modal'),
		animationClass: computed(() => `base-modal--animation-${props.animation ?? 'scale'}`),
		themeAttrs: useOwnThemeAttrs(() => Boolean(props.isOpen)),
		hasFooter: computed(() => Boolean(slots.footer)),
		fullScreenClass: computed(() => (props.fullScreen ? `base-modal--fullscreen-${props.fullScreen}` : undefined)),
		placementClass: computed(() => `base-modal--placement-${props.placement ?? 'center'}`),
		layerStyle: useLayerIndex(() => props.isOpen),
		...useModalClose(props, emit),
		...useModalNaming(props, dialog.titleId),
		...dialog,
	}
}
