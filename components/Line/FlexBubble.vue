<template>
  <!-- Mirrors orderFlexMessage() (useLineFlex.ts): header, status, rows,
  timeline, button — same order, same colours. -->
  <div class="w-[272px] overflow-hidden rounded-[18px] bg-white text-[#111] shadow-sm" data-cy="line-flex-bubble">
    <div class="flex items-center gap-3 px-4 py-3.5" :style="{ backgroundColor: LINE_BRAND }">
      <img src="/favicon.svg" alt="" class="size-10 rounded-lg ring-1 ring-white/30">
      <div class="min-w-0 leading-tight">
        <p class="truncate text-[17px] font-bold text-white">{{ t('line.brand', {}, { locale: LINE_LOCALE }) }}</p>
        <p class="truncate text-[11px] text-white/80">{{ t('line.brandSub', {}, { locale: LINE_LOCALE }) }}</p>
      </div>
    </div>

    <div class="flex flex-col gap-3 p-4">
      <p class="text-[15px] font-bold">{{ t('line.title', {}, { locale: LINE_LOCALE }) }}</p>

      <div class="rounded-lg px-3 py-2.5" :style="{ backgroundColor: `${view.statusHex}1A` }">
        <p class="text-[15px] font-bold" :style="{ color: view.statusHex }" data-cy="line-flex-status">{{ view.statusLabel }}</p>
        <p class="text-[13px] leading-snug text-[#333]">{{ view.message }}</p>
        <p v-if="view.note" class="mt-1.5 text-[11px] leading-snug text-[#555]" data-cy="line-flex-note">
          {{ t('line.noteLabel', {}, { locale: LINE_LOCALE }) }}: {{ view.note }}
        </p>
      </div>

      <dl class="flex flex-col gap-1.5 text-[13px]">
        <div v-for="row in view.rows" :key="row.label" class="grid grid-cols-[3fr_5fr] gap-2">
          <dt class="truncate text-[#8C8C8C]">{{ row.label }}</dt>
          <dd class="break-words" :class="{ 'font-bold': row.strong }">{{ row.value }}</dd>
        </div>
      </dl>

      <hr class="border-[#E5E7EB]">

      <ol class="flex flex-col gap-2.5">
        <li v-for="(e, i) in view.timeline" :key="i" class="grid grid-cols-[3fr_auto_6fr] gap-3">
          <span class="text-[11px] leading-tight text-[#8C8C8C]">{{ e.time }}</span>
          <span class="mt-1 size-2 rounded-full" :style="{ backgroundColor: e.current ? view.statusHex : '#C9CDD6' }" />
          <span class="min-w-0">
            <span class="block text-[13px] leading-tight" :class="e.current ? 'font-bold text-[#111]' : 'text-[#555]'">{{ e.label }}</span>
            <span v-if="e.note" class="block text-[11px] leading-snug text-[#8C8C8C]">{{ e.note }}</span>
          </span>
        </li>
      </ol>
    </div>

    <div class="px-4 pb-4">
      <span class="flex h-11 items-center justify-center rounded-lg text-[14px] font-bold text-white" :style="{ backgroundColor: LINE_BRAND }" data-cy="line-flex-button">
        {{ view.button.label }}
      </span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { LINE_BRAND, LINE_LOCALE } from '~/composables/utils/useLineFlex'
import type { OrderFlexView } from '~/composables/utils/useLineFlex'

defineProps<{ view: OrderFlexView }>()
const { t } = useI18n()
</script>
