<template>
	<div
		ref="rootRef"
		:class="[
			ui('root'),
			variantClass,
			classes.root,
			{ 'base-kanban--disabled': isDisabled, 'base-kanban--dragging': Boolean(drag), 'base-kanban--wrapped': isWrapped },
		]"
		:style="[sizeScaleStyle, variantStyle, customColorStyle]"
		role="group"
		:aria-label="UI_KANBAN.BOARD">
		<BaseContextMenu
			ref="contextMenuRef"
			:items="menuItems"
			:is-disabled="isDisabled"
			:aria-label="UI_KANBAN.MENU"
			:size-scale="sizeScale">
			<div :class="ui('board')" @contextmenu="handleBoardContextMenu">
				<div
					v-for="view in columnsView"
					:key="view.column.id"
					:class="[
						ui('column'),
						classes.column,
						{
							'base-kanban__column--over': view.isOverLimit,
							'base-kanban__column--collapsed': view.isCollapsed,
							'base-kanban__column--colored': Boolean(view.column.color),
						},
					]"
					:style="view.column.color ? { '--kanban-column-color': view.column.color } : undefined"
					:data-column-id="view.column.id">
					<div :class="ui('header')">
						<span v-if="view.column.color" :class="ui('dot')" aria-hidden="true" />
						<component :is="headingTag" :class="ui('title')">{{ view.column.title }}</component>
						<span :class="ui('count')" aria-hidden="true">{{ view.count }}</span>
						<BaseButton
							v-if="isCollapsible"
							variant="ghost"
							:class="ui('toggle')"
							:aria-label="collapseLabel(view)"
							:aria-expanded="view.isCollapsed ? 'false' : 'true'"
							:size-scale="sizeScale"
							@click="toggleColumn(view.column.id)">
							<BaseIcon :name="view.isCollapsed ? 'chevron-right' : 'chevron-left'" />
						</BaseButton>
					</div>
					<template v-if="!view.isCollapsed">
						<TransitionGroup
							tag="ul"
							:class="ui('list')"
							:aria-label="view.label"
							name="base-kanban__item"
							@before-enter="handleItemBeforeEnter"
							@after-enter="handleItemAfterEnter"
							@before-leave="handleItemBeforeLeave">
							<li v-for="card in view.cards" :key="card.id" :class="ui('item')" @click.capture="guardCardClick">
								<KanbanTextEditor
									v-if="card.id === renamingId"
									:value="card.title"
									:ui="ui"
									:label="UI_KANBAN.RENAME_LABEL"
									:size-scale="sizeScale"
									@submit="saveRename(card, $event)"
									@cancel="cancelRename(card)"
									@leave="saveRename(card, $event, false)" />
								<component
									:is="cardRoot(card).is"
									v-else
									v-bind="cardRoot(card).attrs"
									:class="[
										ui('card'),
										classes.card,
										{
											'base-kanban__card--grabbed': card.id === grabbedId,
											'base-kanban__card--placeholder': isPlaceholder(card),
										},
									]"
									:tabindex="card.id === activeId ? 0 : -1"
									:aria-label="card.title"
									:aria-describedby="cardDescribedBy(card)"
									:aria-disabled="isDisabled ? 'true' : undefined"
									:data-card-id="card.id"
									@pointerdown="handlePointerDown($event, card)"
									@dragstart.prevent
									@click="handleCardClick($event, card)"
									@focus="handleCardFocus(card)"
									@keydown="handleCardKeydown($event, card)">
									<slot name="card" :card="card" :is-dragging="card.id === grabbedId || isPlaceholder(card)">
										<KanbanCardContent :card="card" :today="today" :is-done="isDoneColumn(card.columnId)" :ui="ui" />
									</slot>
									<span :id="summaryId(card)" class="base-kanban__summary">{{ cardSummary(card) }}</span>
								</component>
							</li>
						</TransitionGroup>
						<p v-if="view.cards.length === 0 && addingColumnId !== view.column.id" :class="ui('empty')">
							{{ view.emptyText }}
						</p>
						<template v-if="isEditable && !isDisabled">
							<KanbanTextEditor
								v-if="addingColumnId === view.column.id"
								value=""
								:ui="ui"
								:label="composerLabel(view.column)"
								:submit-label="UI_KANBAN.ADD"
								:size-scale="sizeScale"
								is-repeating
								@submit="addCard(view.column.id, $event)"
								@cancel="closeAdd"
								@leave="leaveAdd" />
							<BaseButton v-else variant="ghost" :class="ui('add')" :size-scale="sizeScale" @click="startAdd(view.column.id)">
								<template #left><BaseIcon name="plus" /></template>
								{{ UI_KANBAN.ADD_CARD }}
							</BaseButton>
						</template>
						<slot name="column-footer" :column="view.column" :cards="view.cards" />
					</template>
				</div>
			</div>
		</BaseContextMenu>
		<Teleport defer :to="teleportTarget">
			<div
				v-if="drag"
				ref="ghostRef"
				:class="ui('ghost')"
				:style="[sizeScaleStyle, ghostStyle]"
				v-bind="inheritedTheme"
				aria-hidden="true">
				<div class="base-kanban__ghost-card" :class="classes.card">
					<slot name="card" :card="drag.item" :is-dragging="true">
						<KanbanCardContent :card="drag.item" :today="today" :is-done="isDoneColumn(drag.item.columnId)" :ui="ui" />
					</slot>
				</div>
			</div>
		</Teleport>
		<span :id="hintId" class="base-kanban__hint">{{ isEditable && !isDisabled ? UI_KANBAN.HINT_EDITABLE : UI_KANBAN.HINT }}</span>
		<span class="base-kanban__status" role="status">{{ announcement }}</span>
	</div>
</template>

<script setup lang="ts">
import '../styles/BaseKanban.style.scss'
import { UI_KANBAN } from '@/locales/messages'
import { BaseIcon } from '@components/BaseIcon'
import { BaseButton } from '@components/BaseButton'
import KanbanTextEditor from './KanbanTextEditor.vue'
import { useBaseKanban } from '../model/useBaseKanban'
import KanbanCardContent from './KanbanCardContent.vue'
import { BaseContextMenu } from '@components/BaseContextMenu'
import { SIZE_SCALE_DEFAULT } from '@composables/base/useBaseComponent'
import type { BaseKanbanEmits, BaseKanbanProps, BaseKanbanSlots } from '../types/BaseKanban.types'

const props = withDefaults(defineProps<BaseKanbanProps>(), {
	cards: () => [],
	canMove: undefined,
	cardActions: undefined,
	today: undefined,
	isEditable: false,
	filter: undefined,
	isCollapsible: false,
	collapsedColumns: undefined,
	createCardId: undefined,
	headingLevel: undefined,
	isWrapped: false,
	isDisabled: false,
	sizeScale: SIZE_SCALE_DEFAULT,
})

const emit = defineEmits<BaseKanbanEmits>()

defineSlots<BaseKanbanSlots>()

const {
	sizeScaleStyle,
	variantClass,
	variantStyle,
	customColorStyle,
	classes,
	ui,
	rootRef,
	ghostRef,
	headingTag,
	columnsView,
	collapseLabel,
	toggleColumn,
	renamingId,
	saveRename,
	cancelRename,
	addingColumnId,
	composerLabel,
	startAdd,
	addCard,
	closeAdd,
	leaveAdd,
	activeId,
	grabbedId,
	drag,
	ghostStyle,
	hintId,
	today,
	isDoneColumn,
	summaryId,
	cardSummary,
	cardDescribedBy,
	announcement,
	cardRoot,
	contextMenuRef,
	menuItems,
	teleportTarget,
	inheritedTheme,
	isPlaceholder,
	handleBoardContextMenu,
	handlePointerDown,
	guardCardClick,
	handleCardClick,
	handleCardFocus,
	handleCardKeydown,
	handleItemBeforeEnter,
	handleItemAfterEnter,
	handleItemBeforeLeave,
} = useBaseKanban(props, emit)
</script>
