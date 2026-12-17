<template>
  <!-- Order progress for the customer: the happy-path steps for this order's
  fulfillment method, each with the time it was reached. A rejected payment
  marks the first step in red; a cancelled order greys the whole tracker
  (the page shows the reason in an alert above). -->
  <!-- Phones get a short summary (where it is now, one segment per step) so
  the page is not a long list; the full list shows from md up. -->
  <div class="md:hidden" :class="{ 'opacity-50': order.status === 'cancelled' }" data-cy="order-progress">
    <p class="text-base font-medium text-(--color-brand-ink)" data-cy="order-progress-label">{{ summary.label }}</p>
    <p class="text-xs text-(--color-gray)">
      {{ t('orders.detail.stepOf', { current: summary.position, total: steps.length }) }}<template v-if="summary.at"> · {{ dateTimeFormat(summary.at) }}</template>
    </p>
    <div class="mt-3 flex gap-1" aria-hidden="true">
      <span
        v-for="step in steps"
        :key="step.status"
        class="h-1.5 flex-1 rounded-full"
        :class="{
          'bg-(--color-primary)': step.state === 'done',
          'bg-(--color-brand-orange)': step.state === 'current',
          'bg-(--color-danger-toast)': step.state === 'error',
          'bg-(--color-light-gray-2)': step.state === 'todo',
        }"
      />
    </div>
  </div>
  <ol class="hidden flex-col gap-0 md:flex md:flex-row md:gap-2" :class="{ 'opacity-50': order.status === 'cancelled' }" data-cy="order-tracker">
    <li
      v-for="(step, index) in steps"
      :key="step.status"
      class="relative flex gap-3 pb-5 last:pb-0 md:flex-1 md:flex-col md:items-center md:pb-0 md:text-center"
      :data-cy="`tracker-step-${step.status}`"
      :data-state="step.state"
    >
      <!-- connector -->
      <span
        v-if="index < steps.length - 1"
        class="absolute top-8 bottom-0 left-4 w-0.5 -translate-x-1/2 md:top-4 md:right-[-50%] md:bottom-auto md:left-1/2 md:h-0.5 md:w-auto md:translate-x-4"
        :class="step.state === 'done' ? 'bg-(--color-primary)' : 'bg-(--color-light-gray-2)'"
        aria-hidden="true"
      />
      <span
        class="relative z-10 flex size-8 shrink-0 items-center justify-center rounded-full ring-4 ring-white"
        :class="{
          'bg-(--color-primary) text-white': step.state === 'done',
          'bg-(--color-brand-orange) text-[#15164a]': step.state === 'current',
          'bg-(--color-danger-toast) text-white': step.state === 'error',
          'bg-(--color-light-gray-2) text-(--color-gray)': step.state === 'todo',
        }"
      >
        <UIcon :name="step.state === 'error' ? 'material-symbols:priority-high' : step.state === 'done' ? 'material-symbols:check' : (STEP_ICONS[step.status] ?? 'material-symbols:circle')" class="size-4" />
      </span>
      <div class="min-w-0 pt-1 md:pt-0">
        <p class="text-sm" :class="step.state === 'todo' ? 'text-(--color-gray)' : 'font-medium'">
          {{ step.state === 'error' ? orderStatusLabel('payment_rejected') : orderStatusLabel(step.status) }}
        </p>
        <p v-if="step.at" class="text-xs text-(--color-gray)">{{ dateTimeFormat(step.at) }}</p>
      </div>
    </li>
  </ol>
</template>

<script setup lang="ts">
const props = defineProps<{ order: Order }>()

const { t } = useI18n()
const { dateTimeFormat } = useFormatter()

const STEP_ICONS: Partial<Record<OrderStatus, string>> = {
  pending_approval: 'material-symbols:approval-outline',
  awaiting_payment: 'material-symbols:qr-code-2',
  pending_review: 'material-symbols:receipt-long-outline',
  confirmed: 'material-symbols:verified-outline',
  preparing: 'material-symbols:inventory-2-outline',
  ready_for_pickup: 'material-symbols:storefront-outline',
  out_for_delivery: 'material-symbols:local-shipping-outline',
  completed: 'material-symbols:task-alt',
}

type StepState = 'done' | 'current' | 'todo' | 'error'

const steps = computed(() => {
  // Placed without a slip: a "pay" step comes first.
  const flow = orderTrackerSteps(props.order.fulfillment, props.order.status_history.some(e => e.status === 'awaiting_payment'), !!props.order.approval)
  // The furthest happy-path step reached; a rejected payment sits on the
  // "checking payment" step.
  const checkIndex = flow.indexOf('pending_review')
  const reachedIndex = props.order.status === 'payment_rejected'
    ? checkIndex
    : Math.max(0, ...props.order.status_history.map(e => flow.indexOf(e.status)))
  const lastAt = (status: OrderStatus) => [...props.order.status_history].reverse().find(e => e.status === status)?.created_at ?? null

  return flow.map((status, index): { status: OrderStatus, state: StepState, at: Date | null } => {
    let state: StepState = 'todo'
    if (props.order.status === 'payment_rejected' && index === checkIndex) state = 'error'
    else if (index < reachedIndex || (index === reachedIndex && status === 'completed')) state = 'done'
    else if (index === reachedIndex) state = props.order.status === 'cancelled' ? 'done' : 'current'
    return { status, state, at: state === 'todo' ? null : lastAt(status) }
  })
})

// The step the order is on (the red one when payment was rejected).
const summary = computed(() => {
  const list = steps.value
  const found = list.findIndex(s => s.state === 'error')
  const index = found !== -1 ? found : Math.max(0, list.map(s => s.state).lastIndexOf('current'), list.map(s => s.state).lastIndexOf('done'))
  const step = list[index]!
  return {
    label: props.order.status === 'cancelled' ? orderStatusLabel('cancelled') : orderStatusLabel(props.order.status === 'payment_rejected' ? 'payment_rejected' : step.status),
    position: index + 1,
    at: step.at,
  }
})
</script>
