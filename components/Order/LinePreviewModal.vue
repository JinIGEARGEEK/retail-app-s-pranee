<template>
  <UModal
    v-model:open="open"
    :title="t('line.preview.title')"
    :description="t('line.preview.description')"
    :ui="{ content: 'sm:max-w-4xl' }"
  >
    <template #body>
      <div class="flex flex-col items-center gap-6 md:flex-row md:items-start" data-cy="line-preview">
        <LineChatPreview :views="views" />

        <div class="flex w-full min-w-0 flex-col gap-4 text-sm">
          <section>
            <p class="mb-1 text-xs text-(--color-gray)">{{ t('line.preview.altText') }}</p>
            <p class="flex items-start gap-2 rounded-lg bg-(--color-light-gray-1) px-3 py-2.5" data-cy="line-preview-alt">
              <UIcon name="material-symbols:notifications-outline" class="mt-0.5 size-4 shrink-0 text-(--color-primary)" aria-hidden="true" />
              {{ latest?.altText }}
            </p>
          </section>

          <section>
            <p class="mb-1.5 font-medium">{{ t('line.preview.howTitle') }}</p>
            <ul class="flex flex-col gap-1.5 text-(--color-dark-gray)">
              <li v-for="key in ['s1', 's2', 's3']" :key="key" class="flex gap-2">
                <UIcon name="material-symbols:check-circle-outline" class="mt-0.5 size-4 shrink-0 text-(--color-primary)" aria-hidden="true" />
                {{ t(`line.preview.how.${key}`) }}
              </li>
            </ul>
          </section>

          <section class="flex flex-col gap-2 border-t border-(--color-light-gray-2) pt-4">
            <div class="flex flex-wrap gap-2">
              <UButton
                color="neutral"
                variant="outline"
                class="rounded-lg"
                icon="material-symbols:content-copy-outline"
                :label="t('line.preview.copyJson')"
                data-cy="line-preview-copy"
                @click="copyJson"
              />
              <UButton
                color="neutral"
                variant="ghost"
                class="rounded-lg"
                icon="material-symbols:open-in-new"
                :label="t('line.preview.simulator')"
                to="https://developers.line.biz/flex-simulator/"
                target="_blank"
              />
            </div>
            <p class="text-xs text-(--color-gray)">{{ t('line.preview.simulatorHint') }}</p>
          </section>

          <p class="flex items-center gap-2 rounded-lg bg-(--color-warning-bg) px-3 py-2 text-xs">
            <UIcon name="material-symbols:info-outline" class="size-4 shrink-0" aria-hidden="true" />
            {{ t('line.preview.demo') }}
          </p>
        </div>
      </div>
    </template>
  </UModal>
</template>

<script setup lang="ts">
import { LINE_LOCALE, orderAtEvent, orderFlexMessage } from '~/composables/utils/useLineFlex'

// Staff: what the customer receives on LINE for this order — one Flex
// Message per status change so far (the last few), plus the real Flex JSON.
const props = defineProps<{ order: Order }>()
const open = defineModel<boolean>('open', { default: false })

const SHOWN = 3

const { t } = useI18n()
const { success, error } = useNotify()
const { view } = useLineFlex()

const origin = import.meta.client ? window.location.origin : ''
const views = computed(() => {
  const n = props.order.status_history.length
  return Array.from({ length: Math.min(SHOWN, n) }, (_, k) => n - Math.min(SHOWN, n) + k)
    .map(i => view(orderAtEvent(props.order, i), origin))
})
const latest = computed(() => views.value.at(-1))

const copyJson = async () => {
  if (!latest.value) return
  const message = orderFlexMessage(latest.value, `${origin}/apple-touch-icon.png`, {
    name: t('line.brand', {}, { locale: LINE_LOCALE }),
    sub: t('line.brandSub', {}, { locale: LINE_LOCALE }),
    title: t('line.title', {}, { locale: LINE_LOCALE }),
    noteLabel: t('line.noteLabel', {}, { locale: LINE_LOCALE }),
  })
  try {
    // The Flex Simulator takes the bubble ("contents") itself.
    await navigator.clipboard.writeText(JSON.stringify(message.contents, null, 2))
    success(t('line.preview.copied'))
  } catch {
    error(t('global.genericError'))
  }
}
</script>
