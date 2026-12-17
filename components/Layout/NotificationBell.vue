<template>
  <UPopover v-model:open="open" :content="{ align: 'end', sideOffset: 8 }">
    <button
      type="button"
      class="relative flex size-10 cursor-pointer items-center justify-center rounded-full bg-white text-(--color-brand-blue) before:absolute before:-inset-0.5 shadow-soft ring-1 ring-(--color-brand-blue)/30 transition-colors hover:bg-(--color-primary-50)"
      :aria-label="t('layout.bell.open', { count: alertsStore.unread })"
      data-cy="header-bell"
    >
      <UIcon :name="alertsStore.unread ? 'material-symbols:notifications-unread-outline' : 'material-symbols:notifications-outline'" class="size-6" />
      <span
        v-if="alertsStore.unread > 0"
        class="absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-(--color-brand-orange) px-1.5 text-[12px] leading-none font-medium text-(--color-brand-ink) tabular-nums ring-2 ring-white"
        aria-hidden="true"
        data-cy="header-bell-count"
      >{{ alertsStore.unread > 99 ? '99+' : alertsStore.unread }}</span>
    </button>

    <template #content>
      <div class="w-[min(22rem,calc(100vw-2rem))]" data-cy="bell-panel">
        <div class="flex items-center justify-between gap-2 border-b border-(--color-light-gray-2) px-4 py-3">
          <span class="font-medium">{{ t('layout.bell.title') }}</span>
          <button
            v-if="alertsStore.unread > 0"
            type="button"
            class="cursor-pointer text-sm text-(--color-primary) hover:underline"
            data-cy="bell-mark-all"
            @click="markAll"
          >
            {{ t('layout.bell.markAll') }}
          </button>
        </div>

        <p v-if="!alertsStore.notifications.length" class="px-4 py-8 text-center text-sm text-(--color-gray)">
          {{ t('layout.bell.empty') }}
        </p>
        <ul v-else class="flex max-h-[min(26rem,70vh)] flex-col gap-2 overflow-y-auto bg-white p-2">
          <li v-for="n in alertsStore.notifications" :key="n.id">
            <button
              type="button"
              class="flex w-full cursor-pointer gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors"
              :class="n.read_at
                ? 'border-(--color-light-gray-2) bg-white hover:border-(--color-primary)/40'
                : 'border-(--color-primary)/20 bg-(--color-primary)/5 hover:border-(--color-primary)/50'"
              :data-cy="`bell-item-${n.id}`"
              @click="openOrder(n)"
            >
              <span class="mt-1.5 size-2 shrink-0 rounded-full" :class="n.read_at ? 'bg-transparent' : 'bg-(--color-brand-orange)'" aria-hidden="true" />
              <span class="min-w-0 flex-1">
                <span class="flex items-center justify-between gap-2">
                  <span class="truncate text-sm" :class="n.read_at ? 'text-(--color-dark-gray)' : 'font-medium'">{{ t('layout.bell.order', { number: n.order_number }) }}</span>
                  <span class="shrink-0 text-xs text-(--color-gray)">{{ dateTimeFormat(n.created_at) }}</span>
                </span>
                <span class="mt-1 block">
                  <UBadge :label="orderStatusLabel(n.status)" :color="orderStatusColor(n.status)" variant="subtle" size="sm" />
                </span>
                <span v-if="n.note" class="mt-1 line-clamp-2 block text-xs text-(--color-dark-gray)">{{ n.note }}</span>
              </span>
            </button>
          </li>
        </ul>
      </div>
    </template>
  </UPopover>
</template>

<script setup lang="ts">
import { orderStatusColor, orderStatusLabel } from '~/composables/utils/useOrderStatus'

// Customer: status updates on their orders. Staff moves write these; the
// layout polls them. A real backend also pushes the same update to LINE.
const { t } = useI18n()
const { dateTimeFormat } = useFormatter()
const alertsStore = useAlertsStore()
const open = ref(false)

const openOrder = async (n: AppNotification) => {
  open.value = false
  alertsStore.markRead(n.id).catch(() => {})
  await navigateTo(`/orders/${n.order_id}`)
}

const markAll = () => {
  alertsStore.markAllRead().catch(() => {})
}
</script>
