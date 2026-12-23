<template>
  <div class="flex min-h-screen flex-col items-center justify-center gap-4 bg-[linear-gradient(135deg,#15164a_0%,#2E3192_55%,#5257c4_100%)] p-4">
    <!-- A real 390px-wide window onto the app, so the phone layout (and its
    media queries) is exactly what a customer's phone gets. -->
    <div class="h-[min(844px,calc(100vh-6rem))] w-[390px] max-w-full overflow-hidden rounded-[2.5rem] border-8 border-[#0b0c2a] bg-white shadow-[0_8px_40px_rgba(2,8,31,0.45)]">
      <iframe src="/home" :title="t('global.welcome.phoneTitle')" class="size-full border-0" data-cy="phone-frame" />
    </div>
    <button
      type="button"
      class="cursor-pointer rounded-lg bg-white px-4 py-2 text-sm font-medium text-(--color-brand-blue) transition hover:bg-white/90"
      data-cy="phone-change-role"
      @click="logout()"
    >
      {{ t('global.welcome.changeRole') }}
    </button>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

// Demo: the customer app as a phone (see pages/index.vue). Customers only.
definePageMeta({ layout: 'blank' })

const { t } = useI18n()
useHead({ title: t('global.welcome.phoneTitle') })

const { logout } = useAuth()
// Staff, or a real phone (no need for a frame): straight to the app.
if (useUserStore().isStaff || window.innerWidth < 768) await navigateTo('/home', { replace: true })
</script>
