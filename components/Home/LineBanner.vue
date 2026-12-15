<template>
  <!-- Customer home: one tap to link LINE, so sign-in is quicker and every
  order update arrives in LINE. Hidden once linked, or when LINE is off. -->
  <section
    v-if="enabled && !userStore.line"
    class="flex flex-col gap-3 rounded-2xl bg-white p-4 ring-1 ring-[#06C755]/40 sm:flex-row sm:items-center sm:justify-between"
    data-cy="home-line-banner"
  >
    <div class="min-w-0">
      <p class="font-medium">{{ t('branches.home.line.title') }}</p>
      <p class="text-sm text-(--color-gray)">{{ t('branches.home.line.body') }}</p>
    </div>
    <AuthLineButton class="w-full! px-4 sm:w-auto!" mode="link" :label="t('branches.home.line.action')" data-cy="home-line-link" />
  </section>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
const userStore = useUserStore()
const { enabled } = useLineLogin()
</script>
