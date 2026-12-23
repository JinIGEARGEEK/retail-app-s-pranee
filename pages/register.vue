<template>
  <AuthCard
    :title="viaLine ? t('global.auth.line.signupTitle') : t('global.auth.registerTitle')"
    :subtitle="viaLine ? t('global.auth.line.signupSubtitle') : t('global.auth.registerSubtitle')"
    :icon="viaLine ? 'material-symbols:chat-bubble-outline' : 'material-symbols:person-add-outline'"
  >
    <!-- Two ways in: LINE (the button below; a new LINE user comes back here
    with ?via=line to finish without a password) or email + password. -->
    <template v-if="!viaLine && lineEnabled">
      <AuthLineButton class="relative z-10" :label="t('global.auth.line.signUp')" data-cy="register-line" />
      <div class="relative z-10 my-4 flex items-center gap-3 text-xs text-white/70">
        <span class="h-px flex-1 bg-white/25" />
        {{ t('global.auth.line.orEmail') }}
        <span class="h-px flex-1 bg-white/25" />
      </div>
    </template>

    <div v-if="viaLine && signup" class="relative z-10 mb-4 flex items-center gap-3 rounded-lg bg-white/10 p-3 ring-1 ring-white/20" data-cy="register-line-profile">
      <img v-if="signup.profile.picture_url" :src="signup.profile.picture_url" alt="" class="size-10 shrink-0 rounded-full object-cover">
      <span v-else class="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#06C755] font-medium text-white">{{ signup.profile.display_name.charAt(0) }}</span>
      <span class="min-w-0 text-white">
        <span class="block text-xs text-white/70">{{ t('global.auth.line.connectedAs') }}</span>
        <span class="block truncate font-medium">{{ signup.profile.display_name }}</span>
      </span>
    </div>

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
      <template v-if="!viaLine">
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
      </template>

      <button
        type="submit"
        :disabled="loading"
        class="mt-2 w-full cursor-pointer rounded-lg bg-(--color-brand-orange) py-2.5 text-sm font-medium text-[#15164a] transition hover:bg-(--color-secondary-hover) disabled:cursor-not-allowed disabled:opacity-60"
        data-cy="register-submit"
      >
        {{ loading ? t('global.loading') : t('global.auth.register') }}
      </button>

      <template v-if="viaLine">
        <p class="text-center text-xs text-white/80">{{ t('global.auth.line.haveAccountHint') }}</p>
        <p class="flex flex-col items-center gap-1 text-center text-xs">
          <NuxtLink to="/login" class="font-medium text-white underline">{{ t('global.auth.signIn') }}</NuxtLink>
          <button type="button" class="cursor-pointer text-white/70 underline hover:text-white" data-cy="register-use-email" @click="useEmailInstead">
            {{ t('global.auth.line.useEmailInstead') }}
          </button>
        </p>
      </template>
      <p v-else class="text-center text-xs text-white/80">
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

const { setAccessToken } = useAuth()
const { success, error } = useNotify()
const userStore = useUserStore()
const showFormErrors = useApiFormErrors()
const route = useRoute()
const { enabled: lineEnabled, pendingSignup, clearSignup } = useLineLogin()
const { post } = useMutateApi<AuthResponse, RegisterPayload>('/auth/register')
const { post: postLine } = useMutateApi<AuthResponse, LineRegisterPayload>('/auth/line/register')

// A LINE sign-in for someone new, parked by /auth/line/callback. Without it
// (opened directly, or another tab finished it) this is the email form.
const signup = ref(pendingSignup())
const viaLine = computed(() => route.query.via === 'line' && !!signup.value)

useHead({ title: () => (viaLine.value ? t('global.auth.line.signupTitle') : t('global.auth.registerTitle')) })

const state = reactive({
  first_name: '',
  last_name: '',
  tel: '',
  // LINE shares the email when the user allowed it.
  email: viaLine.value ? signup.value?.profile.email ?? '' : '',
  password: '',
  confirmPassword: '',
})

const useEmailInstead = () => {
  clearSignup()
  signup.value = null
  navigateTo('/register', { replace: true })
}

const signedIn = async (response: { data: AuthResponse }) => {
  setAccessToken(response.data.access_token)
  userStore.setUser(response.data.user)
  success(t('global.auth.registerSuccess'))
  await navigateTo('/home')
}

const { loading, guard } = useSubmitGuard()
const onSubmit = guard(async (values: Record<string, unknown>, context: SubmissionContext) => {
  const details = {
    first_name: state.first_name.trim(),
    last_name: state.last_name.trim(),
    tel: state.tel.replace(/\D/g, ''),
    email: state.email.trim(),
  }
  try {
    if (viaLine.value && signup.value) {
      const response = await postLine({ ...details, line_token: signup.value.line_token })
      clearSignup()
      await signedIn(response)
      return
    }
    await signedIn(await post({ ...details, password: state.password }))
  } catch (err) {
    const code = getApiErrorCode(err)
    if (viaLine.value && code === 'LINE_TOKEN_EXPIRED') {
      error(t('global.auth.line.expired'))
      useEmailInstead()
      return
    }
    showFormErrors(err, context.setErrors, values, viaLine.value ? { messages: { email: t('global.auth.line.emailTaken') } } : undefined)
  }
})
</script>
