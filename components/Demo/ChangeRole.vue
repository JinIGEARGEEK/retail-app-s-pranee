<template>
  <button
    v-if="show"
    type="button"
    class="fixed right-4 bottom-4 z-40 hidden min-h-11 cursor-pointer items-center gap-2 rounded-full bg-white px-4 text-sm font-medium text-(--color-brand-blue) shadow-[0_8px_24px_-4px_rgb(46_49_146/0.35)] ring-1 ring-(--color-brand-blue)/30 transition-colors hover:bg-(--color-primary-50) md:flex print:hidden"
    data-cy="change-role"
    @click="logout()"
  >
    <UIcon name="material-symbols:switch-account-outline" class="size-5" aria-hidden="true" />
    {{ t('global.welcome.changeRole') }}
  </button>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

// Demo only: a way back to the role picker (pages/welcome.vue) from any
// screen, for the Admin, Staff and customer desktop views. The phone view
// (pages/phone.vue) has its own button outside the frame, so inside that
// frame this one stays away.
const { t } = useI18n()
const { logout } = useAuth()

const show = ref(false)
onMounted(() => {
  show.value = !!useRuntimeConfig().public.MOCK_API && window.self === window.top
})
</script>
