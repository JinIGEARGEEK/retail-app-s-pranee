<template>
  <AuthCard :title="t('layout.appName')" :subtitle="t('global.welcome.subtitle')" logo card-class="max-w-md!">
    <div class="relative z-10 flex flex-col gap-3">
      <h2 class="sr-only">{{ t('global.welcome.title') }}</h2>

      <!-- Customer: two ways to see it -->
      <section class="rounded-xl border border-white/25 bg-white/10 p-4" data-cy="role-customer">
        <p class="text-sm font-medium text-white">{{ t('global.welcome.customer') }}</p>
        <p class="mb-3 text-xs text-white/70">{{ t('global.welcome.customerHint') }}</p>
        <div class="grid grid-cols-2 gap-2">
          <button
            type="button"
            :disabled="busy"
            class="cursor-pointer rounded-lg bg-(--color-brand-orange) py-2.5 text-sm font-medium text-[#15164a] transition hover:bg-(--color-secondary-hover) disabled:cursor-not-allowed disabled:opacity-60"
            data-cy="role-customer-mobile"
            @click="enter(CUSTOMER, onPhone ? '/' : '/phone')"
          >
            {{ t('global.welcome.mobile') }}
          </button>
          <button
            type="button"
            :disabled="busy"
            class="cursor-pointer rounded-lg bg-white py-2.5 text-sm font-medium text-(--color-brand-blue) transition hover:bg-white/90 disabled:cursor-not-allowed disabled:opacity-60"
            data-cy="role-customer-desktop"
            @click="enter(CUSTOMER, '/')"
          >
            {{ t('global.welcome.desktop') }}
          </button>
        </div>
      </section>

      <button
        v-for="role in BACK_OFFICE"
        :key="role.key"
        type="button"
        :disabled="busy"
        class="cursor-pointer rounded-xl border border-white/25 bg-white/10 p-4 text-left transition hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-60"
        :data-cy="`role-${role.key}`"
        @click="enter(role.email, role.to)"
      >
        <span class="block text-sm font-medium text-white">{{ t(`global.welcome.${role.key}`) }}</span>
        <span class="block text-xs text-white/70">{{ t(`global.welcome.${role.key}Hint`) }}</span>
      </button>

      <NuxtLink to="/login" class="mt-1 text-center text-xs text-white/80 underline" data-cy="role-other">
        {{ t('global.welcome.other') }}
      </NuxtLink>
      <button type="button" class="cursor-pointer text-center text-xs text-white/70 underline hover:text-white" data-cy="role-reset-demo" @click="onResetDemo">
        {{ t('global.demo.reset') }}
      </button>
    </div>
  </AuthCard>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { resetDemoData } from '~/mocks/db'

// First page (demo): pick a role and go straight in with its demo account.
// Customer can be seen as a phone (inside a phone-sized frame, /phone) or as
// a desktop window. Outside demo mode there is no role picker: use /login.
definePageMeta({ layout: 'blank' })

const { t } = useI18n()
useHead({ title: t('global.welcome.title') })

if (!useRuntimeConfig().public.MOCK_API) await navigateTo('/login', { replace: true })

const CUSTOMER = 'customer@spranee.demo'
const BACK_OFFICE = [
  { key: 'staff', email: 'bpl@spranee.demo', to: '/orders' },
  { key: 'admin', email: 'admin@spranee.demo', to: '/dashboard' },
]

const { setAccessToken } = useAuth()
const { success, error } = useNotify()
const userStore = useUserStore()
const { post } = useMutateApi<AuthResponse, { email: string, password: string }>('/auth/login')

// On a real phone the app already is the phone view: no frame.
const onPhone = import.meta.client && window.innerWidth < 768

const onResetDemo = () => {
  resetDemoData()
  useCartStore().clear()
  success(t('global.demo.resetDone'))
}

const busy = ref(false)
const enter = async (email: string, to: string) => {
  if (busy.value) return
  busy.value = true
  try {
    const response = await post({ email, password: 'demo1234' })
    setAccessToken(response.data.access_token)
    userStore.setUser(response.data.user)
    await navigateTo(to)
  } catch {
    error(t('global.welcome.failed'))
  } finally {
    busy.value = false
  }
}
</script>
