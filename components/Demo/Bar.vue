<template>
  <!-- Demo only: a small dark bar that floats over the app, so it reads as a
  guide for the person trying the demo, not as a part of the system (the
  app itself is white and blue). "สารบัญ" goes back to the contents page,
  "เปลี่ยนบทบาท" back to the role picker. Hidden inside the guide's phone
  frame, on the guide itself, and on full-screen steps like checkout. -->
  <aside
    v-if="shown"
    class="fixed right-3 z-40 flex items-center gap-1 rounded-2xl border border-dashed border-white/40 bg-[#15164a]/90 py-1 pr-1 pl-3 text-white shadow-xl backdrop-blur print:hidden"
    :class="isStaff ? 'bottom-28 md:bottom-3' : 'bottom-32 md:bottom-3'"
    :aria-label="t('guide.bar.label')"
    data-cy="demo-bar"
  >
    <span class="text-sm text-(--color-brand-yellow)">{{ t('guide.bar.label') }}</span>
    <NuxtLink
      v-if="route.path !== '/guide'"
      to="/guide"
      class="flex min-h-10 items-center gap-1.5 rounded-xl px-3 text-sm font-medium text-white transition-colors hover:bg-white/15"
      :aria-label="t('guide.buttonLabel')"
      data-cy="guide-button"
    >
      <UIcon name="material-symbols:menu-book-outline" class="size-5" aria-hidden="true" />
      {{ t('guide.button') }}
    </NuxtLink>
    <button
      v-if="wide"
      type="button"
      class="flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl px-3 text-sm font-medium text-white transition-colors hover:bg-white/15"
      data-cy="change-role"
      @click="logout()"
    >
      <UIcon name="material-symbols:switch-account-outline" class="size-5" aria-hidden="true" />
      {{ t('global.welcome.changeRole') }}
    </button>
  </aside>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
const route = useRoute()
const { logout } = useAuth()
const { isStaff } = storeToRefs(useUserStore())

// Only in demo mode, and only in the top window (the guide's phone frame has
// its own controls outside the frame).
const visible = ref(false)
// "Change role" is for screens wide enough to have room; a phone goes back through the contents page.
const wide = ref(false)
onMounted(() => {
  // The e2e suite hides it (test-only key, like e2e-lang): it floats over the page corner the tests click in.
  visible.value = !!useRuntimeConfig().public.MOCK_API && window.self === window.top && !localStorage.getItem('e2e-hide-demo-bar')
  wide.value = window.innerWidth >= 768
})
// Not on the welcome page: there is nothing to go back from.
const shown = computed(() => visible.value && route.path !== '/' && !route.meta.hideTabBar)
</script>
