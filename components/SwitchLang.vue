<template>
  <div
    class="inline-flex items-center gap-0.5 rounded-lg p-0.5 text-xs"
    :style="{ backgroundColor: 'color-mix(in srgb, currentColor 8%, transparent)' }"
  >
    <button
      v-for="lang in APP_LANGUAGES"
      :key="lang.code"
      type="button"
      class="cursor-pointer rounded-md px-2 py-1 transition-all"
      :style="{
        backgroundColor: locale === lang.code ? 'color-mix(in srgb, currentColor 18%, transparent)' : 'transparent',
        opacity: locale === lang.code ? 1 : 0.55,
      }"
      :aria-pressed="locale === lang.code"
      @click="switchLang(lang.code)"
    >
      {{ lang.short }}
    </button>
  </div>
</template>

<script setup lang="ts">
import { APP_LANGUAGES } from '~/composables/utils/useLanguage'

// Compact TH/EN toggle for the sign-in screens and the profile page.
// The app header uses LayoutLangMenu (a dropdown) instead.
const { locale, switchLang } = useLanguage()
</script>
