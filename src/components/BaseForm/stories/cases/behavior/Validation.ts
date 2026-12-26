import { ref } from 'vue'
import type meta from '../../BaseForm.stories'
import BaseForm from '../../../ui/BaseForm.vue'
import { BaseInput } from '@components/BaseInput'
import { BaseButton } from '@components/BaseButton'
import type { StoryObj } from '@storybook/vue3-vite'
import { storySource, useStorySetup } from '@/stories/helpers'

const template = `
	<div class="story-narrow">
		<BaseForm v-bind="args" aria-label="Заявка на консультацию" @submit="handleSubmit">
			<div class="story-col">
				<BaseInput v-model="name" label="Имя" placeholder="Введите имя" is-required :error="errors.name" />
				<BaseInput v-model="email" type="email" label="Email" placeholder="name@example.com" is-required :error="errors.email" />
				<BaseButton type="submit">Отправить</BaseButton>
				<p v-if="isSent" role="status" style="margin: 0; color: var(--rise-success-text);">Заявка отправлена</p>
			</div>
		</BaseForm>
	</div>
`

const script = `
const name = ref('')
const email = ref('')
const errors = ref<{ name?: string; email?: string }>({})
const isSent = ref(false)

function handleSubmit(): void {
	errors.value = {
		name: name.value.trim() ? undefined : 'Введите имя',
		email: email.value.includes('@') ? undefined : 'Введите email, например name@example.com',
	}
	isSent.value = !errors.value.name && !errors.value.email
}
`

export const Validation: StoryObj<typeof meta> = {
	parameters: {
		docs: {
			description: {
				story: [
					'Валидация при отправке: пустые обязательные поля получают ошибку, после исправления форма отправляется.',
					'Story без play: её сценарий (отправка пустой и заполненной формы) проверяет e2e-тест `BaseForm.e2e.spec.ts`.',
				].join('\n'),
			},
			source: storySource({
				template,
				imports: ['BaseForm', 'BaseInput', 'BaseButton'],
				vue: ['ref'],
				script,
				omit: ['default', 'onSubmit'],
			}),
		},
		controls: { include: ['variant', 'sizeScale'] },
	},
	render: args => ({
		components: { BaseForm, BaseInput, BaseButton },
		setup: useStorySetup(args, {
			slots: ['default', 'onSubmit'],
			setup: () => {
				const name = ref('')
				const email = ref('')
				const errors = ref<{ name?: string; email?: string }>({})
				const isSent = ref(false)

				function handleSubmit(): void {
					errors.value = {
						name: name.value.trim() ? undefined : 'Введите имя',
						email: email.value.includes('@') ? undefined : 'Введите email, например name@example.com',
					}
					isSent.value = !errors.value.name && !errors.value.email
				}

				return { name, email, errors, isSent, handleSubmit }
			},
		}),
		template,
	}),
}
