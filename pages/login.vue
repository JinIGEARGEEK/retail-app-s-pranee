<template>
  <AuthCard :title="t('layout.appName')" logo>
    <Form class="relative z-10 flex flex-col gap-3" @submit="onSubmit">
      <InputText
        v-model="state.email"
        :label="t('global.auth.emailLabel')"
        :placeholder="t('global.auth.emailPlaceholder')"
        name="email"
        type="email"
        rules="required|email"
        data-cy="login-email"
      />
      <InputPassword
        v-model="state.password"
        :label="t('global.auth.passwordLabel')"
        :placeholder="t('global.auth.passwordPlaceholder')"
        name="password"
        rules="required"
        data-cy="login-password"
      />

      <button
        type="submit"
        :disabled="loading"
        class="mt-2 w-full cursor-pointer rounded-lg bg-(--color-brand-orange) py-2.5 text-sm font-medium text-[#15164a] transition hover:bg-(--color-secondary-hover) disabled:cursor-not-allowed disabled:opacity-60"
        data-cy="login-submit"
      >
        {{ loading ? t('global.loading') : t('global.auth.signIn') }}
      </button>

      <template v-if="lineEnabled">
        <div class="flex items-center gap-3 text-xs text-white/70">
          <span class="h-px flex-1 bg-white/25" />
          {{ t('global.auth.line.or') }}
          <span class="h-px flex-1 bg-white/25" />
        </div>
        <AuthLineButton :label="t('global.auth.line.continue')" :redirect="redirectTarget" />
      </template>

      <p class="text-center text-xs text-white/80">
        {{ t('global.auth.noAccount') }}
        <NuxtLink to="/register" class="font-medium text-white underline" data-cy="login-register-link">{{ t('global.auth.register') }}</NuxtLink>
      </p>
    </Form>

    <!-- Demo mode only (in-browser mock API): who to sign in as. -->
    <div v-if="isDemo" class="relative z-10 mt-6 rounded-lg border border-white/20 bg-white/10 p-3 text-xs text-white/85" data-cy="demo-accounts">
      <p class="mb-1 font-medium text-white">{{ t('global.demo.title') }}</p>
      <ul class="space-y-0.5">
        <li>{{ t('global.demo.customer') }}: <button type="button" class="cursor-pointer underline" @click="fillDemo('customer@spranee.demo')">customer@spranee.demo</button></li>
        <li>{{ t('global.demo.contractor') }}: <button type="button" class="cursor-pointer underline" @click="fillDemo('prasert@example.com')">prasert@example.com</button></li>
        <li>{{ t('global.demo.admin') }}: <button type="button" class="cursor-pointer underline" @click="fillDemo('admin@spranee.demo')">admin@spranee.demo</button></li>
        <li>{{ t('global.demo.branchStaff') }}: <button type="button" class="cursor-pointer underline" @click="fillDemo('bpl@spranee.demo')">bpl@spranee.demo</button></li>
        <li>{{ t('global.demo.password') }}: demo1234</li>
      </ul>
      <button type="button" class="mt-2 cursor-pointer text-white/70 underline hover:text-white" @click="onResetDemo">
        {{ t('global.demo.reset') }}
      </button>
    </div>
  </AuthCard>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { resetDemoData } from '~/mocks/db'

definePageMeta({
  layout: 'blank',
})

const { t } = useI18n()

useHead({ title: t('global.auth.signIn') })

const { setAccessToken } = useAuth()
const { success, error } = useNotify()
const userStore = useUserStore()
const isDemo = useRuntimeConfig().public.MOCK_API
const { enabled: lineEnabled } = useLineLogin()
const { post } = useMutateApi<AuthResponse, { email: string, password: string }>('/auth/login')

// Session-expiry redirects (plugins/axios.ts) and the auth guard land here
// with `?redirect=` so the user goes back to what they were doing. Only a
// same-origin relative path is accepted (no open redirect).
const route = useRoute()
const redirectTarget = computed(() => safeRedirect(route.query.redirect))

const state = reactive({
  email: '',
  password: '',
})

const fillDemo = (email: string) => {
  state.email = email
  state.password = 'demo1234'
}

const onResetDemo = () => {
  resetDemoData()
  useCartStore().clear()
  success(t('global.demo.resetDone'))
}

const { loading, guard } = useSubmitGuard()
const onSubmit = guard(async () => {
  try {
    const response = await post({ email: state.email, password: state.password })
    setAccessToken(response.data.access_token)
    userStore.setUser(response.data.user)
    success(t('global.auth.loginSuccess'))
    await navigateTo(redirectTarget.value)
  } catch (err) {
    error(getApiErrorCode(err) === 'ACCOUNT_DISABLED' ? t('global.auth.accountDisabled') : t('global.auth.loginFailed'))
  }
})
</script>
