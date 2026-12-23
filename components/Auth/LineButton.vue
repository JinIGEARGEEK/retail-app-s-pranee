<template>
  <!-- LINE Login button in LINE's own green (#06C755, darker on hover/press,
  as LINE's button guidelines ask), so people recognise it. Starts the
  LINE round trip (useLineLogin); hidden when LINE isn't configured. -->
  <button
    v-if="enabled"
    type="button"
    :disabled="busy"
    class="flex w-full cursor-pointer items-center justify-center gap-2 min-h-11 rounded-lg bg-[#06C755] py-2.5 text-sm font-medium text-white transition hover:bg-[#05B34C] active:bg-[#048B3B] disabled:cursor-not-allowed disabled:opacity-60"
    :data-cy="dataCy"
    @click="onClick"
  >
    <UIcon name="material-symbols:chat-bubble" class="size-4" aria-hidden="true" />
    {{ busy ? t('global.auth.line.connecting') : label }}
  </button>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { LineLoginMode } from '~/composables/utils/useLineLogin'

const props = withDefaults(defineProps<{
  label: string
  mode?: LineLoginMode
  // Where to land after signing in.
  redirect?: string
  dataCy?: string
}>(), {
  mode: 'login',
  redirect: '/home',
  dataCy: 'line-login',
})

const { t } = useI18n()
const { enabled, start } = useLineLogin()
const busy = ref(false)

const onClick = async () => {
  busy.value = true
  try {
    await start(props.mode, props.redirect)
  } finally {
    // An external redirect leaves the page; the demo page is a route change.
    busy.value = false
  }
}
</script>
