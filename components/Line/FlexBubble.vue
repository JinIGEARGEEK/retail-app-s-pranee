<template>
  <!-- Mirrors orderFlexMessage() (useLineFlex.ts): header, status, rows,
  timeline, button — same order, same colours. -->
  <div class="max-w-[320px] overflow-hidden rounded-[16px] bg-white text-[#111] shadow-sm" data-cy="line-flex-bubble">
    <div class="flex items-center gap-2.5 px-3 py-2.5" :style="{ backgroundColor: LINE_BRAND }">
      <img src="/apple-touch-icon.png" alt="" class="size-8 rounded-md ring-1 ring-white/30">
      <div class="min-w-0 leading-tight">
        <p class="truncate text-[14px] font-bold text-white">{{ t('line.brand', {}, { locale: LINE_LOCALE }) }}</p>
        <p class="truncate text-[10px] text-white/80">{{ t('line.brandSub', {}, { locale: LINE_LOCALE }) }}</p>
      </div>
    </div>

    <div class="flex flex-col gap-2.5 p-3">
      <p class="text-[13px] font-bold">{{ t('line.title', {}, { locale: LINE_LOCALE }) }}</p>

      <div class="rounded-md px-2.5 py-2" :style="{ backgroundColor: `${view.statusHex}1A` }">
        <p class="text-[13px] font-bold leading-tight" :style="{ color: view.statusHex }" data-cy="line-flex-status">{{ view.statusLabel }}</p>
        <p class="mt-0.5 text-[11px] leading-snug text-[#333]">{{ view.message }}</p>
        <p v-if="view.note" class="mt-1 text-[10px] leading-snug text-[#555]" data-cy="line-flex-note">
          {{ t('line.noteLabel', {}, { locale: LINE_LOCALE }) }}: {{ view.note }}
        </p>
      </div>

      <!-- Labels size to the longest one; values get the rest of the width. -->
      <dl class="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-[11px] leading-snug">
        <template v-for="row in view.rows" :key="row.label">
          <dt class="whitespace-nowrap text-[#8C8C8C]">{{ row.label }}</dt>
          <dd class="min-w-0 break-words text-right" :class="{ 'font-bold': row.strong }">{{ row.value }}</dd>
        </template>
      </dl>

      <hr class="border-[#E5E7EB]">

      <ol class="grid grid-cols-[auto_auto_1fr] gap-x-2 gap-y-1.5">
        <li v-for="(e, i) in view.timeline" :key="i" class="col-span-3 grid grid-cols-subgrid">
          <span class="whitespace-nowrap text-[10px] leading-tight text-[#8C8C8C] tabular-nums">{{ e.time }}</span>
          <span class="mt-[3px] size-1.5 rounded-full" :style="{ backgroundColor: e.current ? view.statusHex : '#C9CDD6' }" />
          <span class="min-w-0">
            <span class="block text-[11px] leading-tight" :class="e.current ? 'font-bold text-[#111]' : 'text-[#555]'">{{ e.label }}</span>
            <span v-if="e.note" class="block text-[10px] leading-snug text-[#8C8C8C]">{{ e.note }}</span>
          </span>
        </li>
      </ol>
    </div>

    <div class="px-3 pb-3">
      <span class="flex h-9 items-center justify-center rounded-md text-[12px] font-bold text-white" :style="{ backgroundColor: LINE_BRAND }" data-cy="line-flex-button">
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
