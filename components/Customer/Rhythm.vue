<template>
  <div class="flex flex-col gap-5" data-cy="customer-rhythm">
    <!-- When they're due: last order + their typical gap. Icon + words, never
    colour alone. -->
    <div class="flex items-start gap-3 rounded-lg bg-(--color-light-gray-1) p-3" data-cy="customer-rhythm-status">
      <UIcon :name="status.icon" class="mt-0.5 size-5 shrink-0" :class="status.tone" aria-hidden="true" />
      <div class="min-w-0 text-sm">
        <p class="font-medium" :class="status.tone">{{ status.title }}</p>
        <p v-if="status.detail" class="text-xs text-(--color-dark-gray)">{{ status.detail }}</p>
      </div>
    </div>

    <!-- Every paid order on one strip from the first to the last day of the
    period; dot size follows the order's value. -->
    <div>
      <p class="mb-2 text-xs text-(--color-gray)">{{ t('customers.insights.rhythm.timeline', { count: timeline.length }, timeline.length) }}</p>
      <div class="relative h-12" data-cy="customer-timeline">
        <div class="absolute inset-x-0 top-1/2 h-px bg-(--color-light-gray-2)" />
        <UTooltip v-for="o in timeline" :key="o.order_id" :text="dotLabel(o)" :delay-duration="0">
          <NuxtLink
            :to="`/orders/${o.order_id}`"
            class="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-(--color-brand-blue) ring-2 ring-white transition-transform hover:scale-125 focus-visible:outline-2 focus-visible:outline-(--color-primary)"
            :style="{ left: `${xOf(o.created_at)}%`, width: `${dotSize(o.total)}px`, height: `${dotSize(o.total)}px` }"
            :aria-label="dotLabel(o)"
            :data-cy="`customer-timeline-${o.order_id}`"
          />
        </UTooltip>
      </div>
      <div class="flex justify-between text-[11px] text-(--color-gray) tabular-nums" aria-hidden="true">
        <span>{{ dateFormat(from) }}</span>
        <span>{{ dateFormat(to) }}</span>
      </div>
    </div>

    <dl class="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
      <div v-for="s in stats" :key="s.key">
        <dt class="text-xs text-(--color-gray)">{{ s.label }}</dt>
        <dd class="tabular-nums" :data-cy="`customer-rhythm-${s.key}`">{{ s.value }}</dd>
      </div>
    </dl>

    <!-- Which days of the week they order: one hue, count per day. -->
    <div>
      <p class="mb-2 text-xs text-(--color-gray)">{{ t('customers.insights.rhythm.weekdays') }}</p>
      <div class="flex h-20 items-end gap-1.5" role="list" :aria-label="t('customers.insights.rhythm.weekdays')" data-cy="customer-weekdays">
        <UTooltip v-for="d in weekdays" :key="d.weekday" :text="weekdayLabel(d)" :delay-duration="0">
          <div class="flex h-full min-w-0 flex-1 cursor-default flex-col justify-end" role="listitem" :aria-label="weekdayLabel(d)">
            <span class="mb-0.5 text-center text-[11px] text-(--color-dark-gray) tabular-nums">{{ d.orders || '' }}</span>
            <div
              class="w-full rounded-t-[4px]"
              :class="d.orders ? 'bg-(--color-brand-blue)' : 'bg-(--color-light-gray-2)'"
              :style="{ height: d.orders ? `${(d.orders / weekdayTop) * 70}%` : '2px' }"
            />
          </div>
        </UTooltip>
      </div>
      <div class="mt-1 flex gap-1.5 text-[11px] text-(--color-gray)" aria-hidden="true">
        <span v-for="d in weekdays" :key="d.weekday" class="min-w-0 flex-1 truncate text-center">{{ dayName(d.weekday) }}</span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import dayjs from 'dayjs'

// How often a customer buys: when they're due next, every order on a
// timeline, the gaps between orders, and the days of the week they order.
const props = defineProps<{
  from: string
  to: string
  timeline: CustomerInsights['timeline']
  rhythm: CustomerRhythm
  weekdays: CustomerInsights['by_weekday']
}>()

const { t, locale } = useI18n()
const { currency, dateFormat, numberFormat } = useFormatter()

const span = computed(() => Math.max(1, dayjs(props.to).diff(dayjs(props.from), 'day') + 1))
const xOf = (iso: string) => {
  const d = dayjs(iso)
  return Math.min(100, Math.max(0, ((d.diff(dayjs(props.from), 'minute') / 1440) / span.value) * 100))
}
const maxTotal = computed(() => Math.max(1, ...props.timeline.map(o => o.total)))
// Area follows value: 10–24 px.
const dotSize = (total: number) => Math.round(10 + 14 * Math.sqrt(total / maxTotal.value))
const dotLabel = (o: CustomerInsights['timeline'][number]) =>
  `${o.number} · ${dateFormat(o.created_at)} · ${currency(o.total)} · ${o.branch_name}`

// One decimal under 10 days; a fraction ("1.2 days") takes the plural form.
const days = (n: number | null) => {
  if (n == null) return '-'
  const value = n < 10 ? Math.round(n * 10) / 10 : Math.round(n)
  return t('customers.insights.rhythm.days', { value }, Number.isInteger(value) ? value : 2)
}

const stats = computed(() => [
  { key: 'typical', label: t('customers.insights.rhythm.typical'), value: days(props.rhythm.median_days) },
  { key: 'average', label: t('customers.insights.rhythm.average'), value: days(props.rhythm.average_days) },
  { key: 'shortest', label: t('customers.insights.rhythm.shortest'), value: days(props.rhythm.shortest_days) },
  { key: 'longest', label: t('customers.insights.rhythm.longest'), value: days(props.rhythm.longest_days) },
])

const status = computed(() => {
  const r = props.rhythm
  if (!r.last_order_at) return { icon: 'material-symbols:hourglass-empty', tone: 'text-(--color-gray)', title: t('customers.insights.rhythm.never'), detail: '' }
  const since = t('customers.insights.rhythm.since', { date: dateFormat(r.last_order_at), ago: numberFormat(r.days_since_last ?? 0) }, r.days_since_last ?? 0)
  if (!r.next_expected_at) return { icon: 'material-symbols:schedule-outline', tone: 'text-(--color-dark-gray)', title: since, detail: t('customers.insights.rhythm.notEnough') }
  const late = dayjs().startOf('day').diff(dayjs(r.next_expected_at), 'day')
  if (late > 0) {
    return {
      icon: 'material-symbols:warning-outline',
      tone: 'text-(--color-danger-text)',
      title: t('customers.insights.rhythm.overdue', { n: late }, late),
      detail: `${since} · ${t('customers.insights.rhythm.expected', { date: dateFormat(r.next_expected_at) })}`,
    }
  }
  return {
    icon: 'material-symbols:event-available-outline',
    tone: 'text-(--color-success-text)',
    title: late === 0 ? t('customers.insights.rhythm.dueToday') : t('customers.insights.rhythm.onTrack', { date: dateFormat(r.next_expected_at) }),
    detail: since,
  }
})

const weekdayTop = computed(() => Math.max(1, ...props.weekdays.map(d => d.orders)))
// 2024-01-01 was a Monday.
const dayName = (weekday: number, style: 'short' | 'long' = 'short') =>
  new Intl.DateTimeFormat(locale.value === 'th' ? 'th-TH' : 'en-GB', { weekday: style }).format(new Date(2024, 0, weekday))
const weekdayLabel = (d: CustomerInsights['by_weekday'][number]) =>
  t('customers.insights.rhythm.weekdayTooltip', { day: dayName(d.weekday, 'long'), count: d.orders, sales: currency(d.sales) }, d.orders)
</script>
