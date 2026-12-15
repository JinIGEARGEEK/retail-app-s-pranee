<template>
  <!-- A phone showing the customer's chat with the store's LINE Official
  Account: one Flex Message per status change, newest at the bottom.
  Purely illustrative chrome (status bar, chat header, input bar). -->
  <figure class="mx-auto w-full max-w-[380px] shrink-0" :aria-label="t('line.preview.phone')" data-cy="line-chat-preview">
    <div class="overflow-hidden rounded-[44px] border-[10px] border-[#1C1C1E] bg-[#1C1C1E] shadow-xl">
      <div class="flex h-[660px] flex-col overflow-hidden rounded-[36px] bg-[#8CA5CC]">
        <!-- Status bar -->
        <div class="relative flex h-9 shrink-0 items-center justify-between bg-white px-6 text-[12px] font-semibold text-black" aria-hidden="true">
          <span>{{ clock }}</span>
          <span class="absolute left-1/2 top-1.5 h-5 w-24 -translate-x-1/2 rounded-full bg-[#1C1C1E]" />
          <span class="flex items-center gap-1">
            <UIcon name="material-symbols:signal-cellular-4-bar" class="size-3.5" />
            <UIcon name="material-symbols:wifi" class="size-3.5" />
            <UIcon name="material-symbols:battery-full" class="size-4 rotate-90" />
          </span>
        </div>

        <!-- Chat header -->
        <div class="flex h-12 shrink-0 items-center gap-2 border-b border-black/5 bg-white px-3 text-black" aria-hidden="true">
          <UIcon name="material-symbols:arrow-back-ios-new" class="size-5" />
          <div class="min-w-0 flex-1">
            <p class="flex items-center gap-1 truncate text-[16px] font-semibold">
              <UIcon name="material-symbols:verified" class="size-4 shrink-0 text-[#06C755]" />
              {{ t('line.brand', {}, { locale: LINE_LOCALE }) }}
            </p>
          </div>
          <UIcon name="material-symbols:search" class="size-5" />
          <UIcon name="material-symbols:call-outline" class="size-5" />
          <UIcon name="material-symbols:menu" class="size-5" />
        </div>

        <!-- Messages -->
        <div ref="scroller" class="flex-1 overflow-y-auto px-2 py-3" data-cy="line-chat-messages">
          <p class="mx-auto mb-3 w-fit rounded-full bg-black/15 px-3 py-0.5 text-[12px] text-white">{{ dayLabel }}</p>
          <div v-for="(v, i) in views" :key="i" class="mb-4 flex items-start gap-1.5">
            <img src="/apple-touch-icon.png" alt="" class="size-7 shrink-0 rounded-full ring-1 ring-white/60">
            <div class="min-w-0 flex-1">
              <p class="mb-1 text-[10px] text-white">{{ t('line.brand', {}, { locale: LINE_LOCALE }) }}</p>
              <div class="flex items-end gap-1">
                <LineFlexBubble class="min-w-0 flex-1" :view="v" />
                <span class="shrink-0 whitespace-nowrap pb-0.5 text-[10px] leading-tight text-white/90">{{ thaiTime(v.sentAt) }}</span>
              </div>
            </div>
          </div>
        </div>

        <!-- Input bar -->
        <div class="flex h-14 shrink-0 items-center gap-3 bg-white px-3 pb-1 text-[#555]" aria-hidden="true">
          <UIcon name="material-symbols:add" class="size-6" />
          <UIcon name="material-symbols:photo-camera-outline" class="size-5" />
          <UIcon name="material-symbols:image-outline" class="size-5" />
          <span class="flex h-8 flex-1 items-center justify-between rounded-full bg-[#F2F3F5] px-3 text-[14px] text-[#B0B3B8]">
            {{ t('line.preview.inputPlaceholder', {}, { locale: LINE_LOCALE }) }}
            <UIcon name="material-symbols:sentiment-satisfied-outline" class="size-5" />
          </span>
          <UIcon name="material-symbols:mic-outline" class="size-5" />
        </div>
      </div>
    </div>
  </figure>
</template>

<script setup lang="ts">
import { LINE_LOCALE, thaiShortDate, thaiTime } from '~/composables/utils/useLineFlex'
import type { OrderFlexView } from '~/composables/utils/useLineFlex'

const props = defineProps<{ views: OrderFlexView[] }>()
const { t } = useI18n()

const scroller = ref<HTMLElement | null>(null)
const now = new Date()
const clock = `${now.getHours()}:${String(now.getMinutes()).padStart(2, '0')}`
const dayLabel = computed(() => {
  const last = props.views.at(-1)
  if (!last) return ''
  const d = new Date(last.sentAt)
  return d.toDateString() === now.toDateString()
    ? t('line.preview.today', {}, { locale: LINE_LOCALE })
    : thaiShortDate(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`)
})

// Open on the newest message, like LINE does.
const toBottom = () => nextTick(() => {
  if (scroller.value) scroller.value.scrollTop = scroller.value.scrollHeight
})
onMounted(toBottom)
watch(() => props.views.length, toBottom)
</script>
