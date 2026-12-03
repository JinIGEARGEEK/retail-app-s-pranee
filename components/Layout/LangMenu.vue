<template>
  <UDropdownMenu :items="items" :content="{ align: 'end' }">
    <button
      type="button"
      class="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-lg bg-(--color-light-gray-1) px-3 text-sm text-(--color-black) transition-colors hover:bg-(--color-primary-bg)"
      :aria-label="t('layout.language')"
      data-cy="header-lang"
    >
      <UIcon name="material-symbols:language" class="size-4.5" />
      {{ current.short }}
      <UIcon name="material-symbols:keyboard-arrow-down" class="size-4 text-(--color-gray)" />
    </button>
  </UDropdownMenu>
</template>

<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'

const { t } = useI18n()
const { locale, switchLang } = useLanguage()

const current = computed(() => APP_LANGUAGES.find(l => l.code === locale.value) ?? APP_LANGUAGES[0])

const items = computed<DropdownMenuItem[]>(() => APP_LANGUAGES.map(lang => ({
  label: lang.label,
  icon: locale.value === lang.code ? 'material-symbols:check' : undefined,
  onSelect: () => switchLang(lang.code),
})))
</script>
