<template>
  <div class="flex min-h-screen flex-col items-center justify-center gap-3 bg-[linear-gradient(135deg,#15164a_0%,#2E3192_45%,#5257c4_75%,#F07F3C_130%)] p-4 text-white" data-cy="line-callback">
    <UIcon name="material-symbols:progress-activity" class="size-8 animate-spin" aria-hidden="true" />
    <p class="text-sm">{{ t('global.auth.line.connecting') }}</p>
  </div>
</template>

<script setup lang="ts">
// LINE Login lands here with ?code&state (or ?error when the user
// declined). Sign in, hand a new LINE user to /register?via=line, or link
// LINE to the signed-in account, then move on.
import { useI18n } from 'vue-i18n'

definePageMeta({
  layout: 'blank',
})

const { t } = useI18n()
useHead({ title: t('global.auth.line.connecting') })

const route = useRoute()
const { post: postLogin } = useMutateApi<LineAuthResponse, { code: string, redirect_uri: string }>('/auth/line')
const { post: postLink } = useMutateApi<User, { code: string, redirect_uri: string }>('/auth/line/link')
const { consume, redirectUri, saveSignup, clearSignup } = useLineLogin()
const { setAccessToken, isAuthenticated } = useAuth()
const userStore = useUserStore()
const { success, error } = useNotify()

// Where to go when it didn't work: back to where the attempt started.
const backTo = (mode: string | undefined) => (mode === 'link' && isAuthenticated() ? '/account' : '/login')

const finish = async () => {
  const attempt = consume(route.query.state)
  const code = typeof route.query.code === 'string' ? route.query.code : ''

  if (!attempt) {
    error(t('global.auth.line.failed'))
    return navigateTo(backTo(undefined), { replace: true })
  }
  if (route.query.error || !code) {
    error(t('global.auth.line.cancelled'))
    return navigateTo(backTo(attempt.mode), { replace: true })
  }

  const body = { code, redirect_uri: redirectUri() }
  try {
    if (attempt.mode === 'link') {
      const response = await postLink(body)
      userStore.setUser(response.data)
      success(t('global.auth.line.linkSuccess'))
      return navigateTo('/account', { replace: true })
    }

    const result = (await postLogin(body)).data
    if (result.status === 'signed_in') {
      clearSignup()
      setAccessToken(result.access_token)
      userStore.setUser(result.user)
      success(t('global.auth.loginSuccess'))
      return navigateTo(attempt.redirect, { replace: true })
    }
    saveSignup({ line_token: result.line_token, profile: result.profile })
    return navigateTo({ path: '/register', query: { via: 'line' } }, { replace: true })
  } catch (err) {
    const code = getApiErrorCode(err)
    error(
      code === 'ACCOUNT_DISABLED'
        ? t('global.auth.accountDisabled')
        : code === 'LINE_ALREADY_LINKED'
          ? t('global.auth.line.alreadyLinked')
          : t('global.auth.line.failed'),
    )
    return navigateTo(backTo(attempt.mode), { replace: true })
  }
}

onMounted(finish)
</script>
