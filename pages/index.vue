<template>
  <AuthCard :title="t('layout.appName')" :subtitle="t('global.welcome.subtitle')" logo card-class="max-w-md!">
    <div class="relative z-10 flex flex-col gap-3">
      <h2 class="sr-only">{{ t('global.welcome.title') }}</h2>

      <!-- Customer: two ways to see it -->
      <section class="rounded-xl border border-white/30 bg-[#15164a]/55 p-4" data-cy="role-customer">
        <p class="text-base font-medium text-white">{{ t('global.welcome.customer') }}</p>
        <p class="mb-3 text-sm text-white">{{ t('global.welcome.customerHint') }}</p>
        <ul class="mb-4 grid list-disc grid-cols-1 gap-x-4 gap-y-1 pl-5 marker:text-(--color-brand-yellow) sm:grid-cols-2" :aria-label="t('global.welcome.canTry')" data-cy="role-customer-topics">
          <li v-for="topic in customerTopics" :key="topic" class="text-sm text-white">{{ t(topic) }}</li>
        </ul>
        <div class="grid grid-cols-2 gap-2">
          <button
            type="button"
            :disabled="busy"
            class="cursor-pointer rounded-lg bg-(--color-brand-orange) py-3 text-sm font-medium text-[#15164a] transition hover:bg-(--color-secondary-hover) disabled:cursor-not-allowed disabled:opacity-60"
            data-cy="role-customer-mobile"
            @click="enter(CUSTOMER, onPhone ? '/guide' : '/guide?view=phone')"
          >
            {{ t('global.welcome.mobile') }}
          </button>
          <button
            type="button"
            :disabled="busy"
            class="cursor-pointer rounded-lg bg-white py-3 text-sm font-medium text-(--color-brand-blue) transition hover:bg-white/90 disabled:cursor-not-allowed disabled:opacity-60"
            data-cy="role-customer-desktop"
            @click="enter(CUSTOMER, '/guide')"
          >
            {{ t('global.welcome.desktop') }}
          </button>
        </div>
      </section>

      <!-- Team: staff and admin together -->
      <section class="rounded-xl border border-white/30 bg-[#15164a]/55 p-4" data-cy="role-team">
        <p class="text-base font-medium text-white">{{ t('global.welcome.team') }}</p>
        <p class="mb-3 text-sm text-white">{{ t('global.welcome.teamHint') }}</p>
        <ul class="mb-4 grid list-disc grid-cols-1 gap-x-4 gap-y-1 pl-5 marker:text-(--color-brand-yellow) sm:grid-cols-2" :aria-label="t('global.welcome.canTry')" data-cy="role-team-topics">
          <li v-for="topic in teamTopics" :key="topic" class="text-sm text-white">{{ t(topic) }}</li>
        </ul>
        <div class="grid grid-cols-2 gap-2">
          <button
            v-for="role in BACK_OFFICE"
            :key="role.key"
            type="button"
            :disabled="busy"
            class="cursor-pointer rounded-lg bg-white py-3 text-sm font-medium text-(--color-brand-blue) transition hover:bg-white/90 disabled:cursor-not-allowed disabled:opacity-60"
            :data-cy="`role-${role.key}`"
            @click="enter(role.email, role.to)"
          >
            {{ t(`global.welcome.${role.key}`) }}
          </button>
        </div>
      </section>
    </div>
  </AuthCard>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { GUIDE_ITEMS } from '~/composables/utils/guideFlows'

// First page (demo, "/"): what each side can try, then pick a role and sign in
// with its demo account; the contents page (/guide) comes next.
// Customer can be seen as a phone (inside a phone-sized frame, /phone) or as
// a desktop window. Outside demo mode the route guard skips this page.
definePageMeta({ layout: 'blank' })

const { t } = useI18n()
useHead({ title: t('global.welcome.title') })

const CUSTOMER = 'customer@spranee.demo'
const BACK_OFFICE = [
  { key: 'admin', email: 'admin@spranee.demo', to: '/guide' },
  { key: 'staff', email: 'bpl@spranee.demo', to: '/guide' },
]

// The topics of the contents page, so this list never drifts from it. The team
// list is the Admin's plus what only Staff have.
const topicsOf = (role: Role) => GUIDE_ITEMS[role].map(item => ({ item: item.key, label: `guide.items.${role}.${item.key}.title` }))
const customerTopics = topicsOf('Customer').map(topic => topic.label)
const adminTopics = topicsOf('Admin')
const teamTopics = [...adminTopics, ...topicsOf('Staff').filter(s => !adminTopics.some(a => a.item === s.item))].map(topic => topic.label)

const { setAccessToken } = useAuth()
const { error } = useNotify()
const userStore = useUserStore()
const { post } = useMutateApi<AuthResponse, { email: string, password: string }>('/auth/login')

// On a real phone the app already is the phone view: no frame.
const onPhone = import.meta.client && window.innerWidth < 768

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
