<template>
  <div class="flex min-h-screen items-center justify-center bg-(--color-light-gray-1) p-4">
    <div class="w-full max-w-sm overflow-hidden rounded-xl bg-white shadow-lg ring-1 ring-(--color-card-border)" data-cy="line-demo">
      <div class="bg-[#06C755] px-5 py-4 text-white">
        <p class="text-lg font-medium">{{ t('global.auth.line.demo.title') }}</p>
        <p class="mt-1 text-xs text-white/90">{{ t('global.auth.line.demo.notice') }}</p>
      </div>

      <div class="flex flex-col gap-4 p-5">
        <p v-if="mode === 'link'" class="text-sm text-(--color-dark-gray)">{{ t('global.auth.line.demo.linkNotice') }}</p>

        <div class="flex flex-col gap-2" role="radiogroup" :aria-label="t('global.auth.line.demo.title')">
          <button
            v-for="p in DEMO_LINE_PROFILES"
            :key="p.key"
            type="button"
            role="radio"
            :aria-checked="picked === p.key"
            class="flex cursor-pointer items-center gap-3 rounded-lg p-3 text-left ring-1 transition-colors"
            :class="picked === p.key ? 'bg-[#06C755]/8 ring-2 ring-[#06C755]' : 'ring-(--color-card-border) hover:bg-(--color-light-gray-1)'"
            :data-cy="`line-demo-${p.key}`"
            @click="picked = p.key"
          >
            <span class="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#06C755] font-medium text-white">{{ p.display_name.charAt(0) }}</span>
            <span class="min-w-0">
              <span class="block truncate font-medium">{{ p.display_name }}</span>
              <span class="block truncate text-xs text-(--color-gray)">{{ p.email ? t('global.auth.line.demo.withEmail', { email: p.email }) : t('global.auth.line.demo.noEmail') }}</span>
            </span>
          </button>
        </div>

        <div class="grid grid-cols-2 gap-3">
          <ButtonPrimary cancel block :label="t('global.auth.line.demo.cancel')" :loading-auto="false" data-cy="line-demo-cancel" @click="back({ error: 'access_denied' })" />
          <button
            type="button"
            class="w-full cursor-pointer rounded-lg bg-[#06C755] py-2.5 text-sm font-medium text-white transition hover:bg-[#05B34C]"
            data-cy="line-demo-allow"
            @click="back({ code: DEMO_LINE_CODE_PREFIX + picked })"
          >
            {{ t('global.auth.line.demo.allow') }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
// Demo mode only: stands in for LINE's consent screen (there is no LINE
// channel in the demo). Picking a sample account returns to the callback with
// a code the mock API understands, exactly as LINE would. Clearly labelled as
// a simulation; it never looks like or asks for a real LINE sign-in.
import { useI18n } from 'vue-i18n'
import { DEMO_LINE_CODE_PREFIX, DEMO_LINE_PROFILES } from '~/mocks/lineDemo'
import { LINE_CALLBACK_PATH } from '~/composables/utils/useLineLogin'

definePageMeta({
  layout: 'blank',
})

const { t } = useI18n()
useHead({ title: t('global.auth.line.demo.title') })

const route = useRoute()
const state = typeof route.query.state === 'string' ? route.query.state : ''
const mode = route.query.mode === 'link' ? 'link' : 'login'
const picked = ref(DEMO_LINE_PROFILES[0]!.key)

// Only the demo has a pretend LINE.
if (!useRuntimeConfig().public.MOCK_API) await navigateTo('/login', { replace: true })

const back = (query: Record<string, string>) =>
  navigateTo({ path: LINE_CALLBACK_PATH, query: { ...query, state } }, { replace: true })
</script>
