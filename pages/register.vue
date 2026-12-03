<template>
  <AuthCard
    :title="t('global.auth.registerTitle')"
    :subtitle="t('global.auth.registerSubtitle')"
    icon="material-symbols:person-add-outline"
  >
    <Form class="relative z-10 flex flex-col gap-3" @submit="onSubmit">
      <div class="grid grid-cols-2 gap-3">
        <InputText
          v-model="state.first_name"
          :label="t('global.auth.firstNameLabel')"
          name="first_name"
          rules="required"
          data-cy="register-first-name"
        />
        <InputText
          v-model="state.last_name"
          :label="t('global.auth.lastNameLabel')"
          name="last_name"
          rules="required"
          data-cy="register-last-name"
        />
      </div>
      <InputText
        v-model="state.tel"
        :label="t('global.auth.telLabel')"
        placeholder="08x-xxx-xxxx"
        name="tel"
        type="tel"
        inputmode="tel"
        rules="required|phone"
        data-cy="register-tel"
      />
      <InputText
        v-model="state.email"
        :label="t('global.auth.emailLabel')"
        name="email"
        type="email"
        rules="required|email"
        data-cy="register-email"
      />
      <InputPassword
        v-model="state.password"
        :label="t('global.auth.passwordLabel')"
        :placeholder="t('global.auth.newPasswordPlaceholder')"
        name="password"
        rules="required|min:8"
        data-cy="register-password"
      />
      <InputPassword
        v-model="state.confirmPassword"
        :label="t('global.auth.confirmPasswordLabel')"
        name="confirmPassword"
        rules="required|confirmed:@password"
        data-cy="register-confirm-password"
      />

      <button
        type="submit"
        :disabled="loading"
        class="mt-2 w-full cursor-pointer rounded-lg bg-(--color-brand-orange) py-2.5 text-sm font-medium text-[#15164a] transition hover:bg-(--color-secondary-hover) disabled:cursor-not-allowed disabled:opacity-60"
        data-cy="register-submit"
      >
        {{ loading ? t('global.loading') : t('global.auth.register') }}
      </button>

      <p class="text-center text-xs text-white/80">
        {{ t('global.auth.haveAccount') }}
        <NuxtLink to="/login" class="font-medium text-white underline">{{ t('global.auth.signIn') }}</NuxtLink>
      </p>
    </Form>
  </AuthCard>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { SubmissionContext } from 'vee-validate'

definePageMeta({
  layout: 'blank',
})

const { t } = useI18n()

useHead({ title: t('global.auth.registerTitle') })

const { setAccessToken } = useAuth()
const { success } = useNotify()
const userStore = useUserStore()
const showFormErrors = useApiFormErrors()
const { post } = useMutateApi<AuthResponse, RegisterPayload>('/auth/register')

const state = reactive({
  first_name: '',
  last_name: '',
  tel: '',
  email: '',
  password: '',
  confirmPassword: '',
})

const { loading, guard } = useSubmitGuard()
const onSubmit = guard(async (values: Record<string, unknown>, context: SubmissionContext) => {
  try {
    const response = await post({
      first_name: state.first_name.trim(),
      last_name: state.last_name.trim(),
      tel: state.tel.replace(/\D/g, ''),
      email: state.email.trim(),
      password: state.password,
    })
    setAccessToken(response.data.access_token)
    userStore.setUser(response.data.user)
    success(t('global.auth.registerSuccess'))
    await navigateTo('/')
  } catch (err) {
    showFormErrors(err, context.setErrors, values)
  }
})
</script>
