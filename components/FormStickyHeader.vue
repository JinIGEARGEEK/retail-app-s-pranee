<template>
  <!-- Edit-page header that stays under the top bar while the form scrolls:
  back, title, and (desktop) Cancel/Save. Phones get the same two buttons
  in a fixed bottom bar instead (thumb reach), rendered here too. -->
  <div
    class="sticky top-(--layout-header-height) z-10 -mx-4 -mt-5 mb-4 flex items-center gap-3 border-b px-4 py-3 transition-[background-color,border-color,box-shadow] duration-150 md:-mx-5 md:px-5"
    :class="stuck
      ? 'border-(--color-light-gray-2) bg-white shadow-[0_6px_16px_-6px_rgb(21_22_74/0.18)]'
      : 'border-transparent bg-(--color-content-bg)'"
    data-cy="form-sticky-header"
  >
    <UButton
      icon="material-symbols:arrow-back"
      variant="ghost"
      color="neutral"
      class="shrink-0 cursor-pointer p-0 hover:bg-transparent"
      :aria-label="t('global.back')"
      @click="() => { navigateTo(backTo) }"
    />
    <h2 class="min-w-0 flex-1 truncate text-xl font-medium">{{ title }}</h2>

    <div class="hidden shrink-0 items-center gap-3 lg:flex">
      <p v-if="invalid" class="text-xs text-(--color-danger-text)">{{ t('checkout.fixErrors') }}</p>
      <ButtonPrimary cancel class="min-w-28" :label="cancelLabel" :to="backTo" :loading-auto="false" :data-cy="`${dataCy}-cancel`" />
      <ButtonPrimary type="submit" class="min-w-28" :label="saveLabel" :loading="saving" :loading-auto="false" :data-cy="`${dataCy}-save`" />
    </div>
  </div>

  <div class="fixed inset-x-0 bottom-0 z-20 border-t border-(--color-light-gray-2) bg-white px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] lg:hidden">
    <p v-if="invalid" class="mb-2 text-center text-xs text-(--color-danger-text)">{{ t('checkout.fixErrors') }}</p>
    <div class="mx-auto grid max-w-3xl grid-cols-2 gap-3">
      <ButtonPrimary cancel block :label="cancelLabel" :to="backTo" :loading-auto="false" :data-cy="`${dataCy}-cancel-mobile`" />
      <ButtonPrimary type="submit" block :label="saveLabel" :loading="saving" :loading-auto="false" :data-cy="`${dataCy}-save-mobile`" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

// Must sit inside the <Form> so its submit buttons submit it.
defineProps<{
  title: string
  backTo: string
  cancelLabel: string
  saveLabel: string
  saving?: boolean
  invalid?: boolean
  // Prefix for data-cy hooks: `<dataCy>-save`, `<dataCy>-cancel` (desktop)
  // and `-mobile` variants.
  dataCy: string
}>()

const { t } = useI18n()

// Once the page scrolls, the header is stuck over the form: give it a white
// surface, a border and a shadow so the frozen edge is obvious.
const stuck = ref(false)
const onScroll = () => { stuck.value = window.scrollY > 4 }
onMounted(() => {
  onScroll()
  window.addEventListener('scroll', onScroll, { passive: true })
})
onBeforeUnmount(() => window.removeEventListener('scroll', onScroll))
</script>
