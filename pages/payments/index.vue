<template>
  <div>
    <div class="mb-4">
      <h2 class="text-xl font-medium">{{ t('payments.heading') }}</h2>
      <p class="text-sm text-(--color-gray)">{{ t('payments.description') }}</p>
    </div>

    <!-- Headline figures: the money in today, and what waits for staff. -->
    <div class="mb-4 grid grid-cols-2 gap-2 lg:grid-cols-4" data-cy="payments-summary">
      <DashboardStatTile
        :label="t('payments.summary.receivedToday')"
        :value="currency(summary?.paid_today_amount ?? 0)"
        :hint="t('payments.summary.receivedTodayHint', { count: summary?.paid_today_count ?? 0 })"
        data-cy="payments-received-today"
      />
      <DashboardStatTile
        :label="t('payments.summary.toCheck')"
        :value="String(summary?.to_check ?? 0)"
        :hint="t('payments.summary.toCheckHint')"
        :tone="(summary?.to_check ?? 0) > 0 ? 'warning' : 'default'"
        data-cy="payments-to-check"
      />
      <DashboardStatTile
        v-if="autoCheck"
        :label="t('payments.summary.flagged')"
        :value="String(summary?.flagged ?? 0)"
        :hint="(summary?.flagged ?? 0) > 0 ? t('payments.summary.flaggedHint') : t('payments.summary.flaggedNone')"
        :tone="(summary?.flagged ?? 0) > 0 ? 'warning' : 'default'"
        data-cy="payments-flagged"
      />
      <DashboardStatTile
        :label="t('payments.summary.awaiting')"
        :value="String(summary?.awaiting ?? 0)"
        :hint="t('payments.summary.awaitingHint')"
        data-cy="payments-awaiting"
      />
    </div>

    <div class="mb-3 flex flex-wrap items-center gap-2">
      <InputText
        v-model="search"
        size="lg"
        class="min-w-0 flex-1 basis-56 md:max-w-sm"
        :placeholder="t('payments.searchPlaceholder')"
        name="search"
        type="search"
        icon="material-symbols:search"
        data-cy="payments-search"
      />
      <MoreFilters :count="secondaryFilterCount">
        <InputSelect v-if="branchFilterOptions.length > 2" v-model="branchFilter" size="lg" class="w-full md:w-48" :options="branchFilterOptions" name="branch" data-cy="payments-branch-filter" />
        <InputDateRangePicker
          v-model="placedRange"
          size="lg"
          class="w-full md:w-64"
          name="placed"
          :max="todayYmd"
          :number-of-months="2"
          :placeholder="t('payments.placedPlaceholder')"
          :aria-label="t('payments.columns.createdAt')"
          data-cy="payments-placed-filter"
        />
        <ClearFiltersButton v-if="hasActiveFilters" class="self-start md:hidden" @click="clearFilters" />
      </MoreFilters>
      <ClearFiltersButton v-if="hasActiveFilters" class="max-md:hidden" @click="clearFilters" />
    </div>

    <TableData
      v-model:page="page"
      even-gaps
      server-paginated
      :row-click="(r) => openReview(r as unknown as PaymentRow)"
      :columns="columns"
      :rows="displayRows"
      :total="total"
      :total-page="totalPage"
      :per-page="perPage"
      :loading="loading"
      :empty-title="t('payments.emptyTitle')"
      :empty-description="t('payments.emptyDescription')"
      empty-icon="material-symbols:payments-outline"
      :filtered="hasActiveFilters"
      :sort-field="sortField"
      :sort-dir="sortDir"
      @clear-filters="clearFilters"
      @change-page="onChangePage"
      @change-per-page="onChangePerPage"
      @sort="onSort"
      @view-detail="(r) => openReview(r as unknown as PaymentRow)"
    >
      <template #mobile-row="{ row }">
        <div class="min-w-0 flex-1" :data-cy="`payment-card-${row.id}`">
          <div class="flex items-center justify-between gap-2">
            <span class="font-medium text-(--color-primary)">{{ row.order_number }}</span>
            <UBadge :color="paymentStateColor(row.state as PaymentState)" variant="subtle" size="sm">{{ paymentStateLabel(row.state as PaymentState) }}</UBadge>
          </div>
          <p class="mt-0.5 truncate text-sm">{{ row.contact_name }}</p>
          <p class="mt-0.5 text-xs text-(--color-gray)">{{ row.createdAt }} · {{ row.branch_name }}</p>
          <div class="mt-1.5 flex items-center justify-between gap-2 text-sm">
            <UBadge v-if="row.showCheck" :color="row.checkColor as BadgeColor" variant="subtle" size="sm">{{ row.checkText }}</UBadge>
            <span v-else class="text-(--color-gray)">{{ row.checkText }}</span>
            <span class="font-medium text-(--color-brand-ink) tabular-nums">{{ row.amountText }}</span>
          </div>
        </div>
      </template>
      <template #toolbar>
        <FilterTiles
          v-model="stateFilter"
          class="p-2 sm:p-2.5"
          :items="stateChips"
          :label="t('payments.columns.state')"
          cy-prefix="payments-chip"
          data-cy="payments-state-chips"
        />
      </template>
    </TableData>

    <PaymentReviewModal v-if="reviewing" v-model:open="reviewOpen" :row="reviewing" :waiting="summary?.to_check" @changed="onChanged" @decided="onDecided" />
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import dayjs from 'dayjs'
import TABLE_CARD_TYPE from '~/constants/tableCardType'
import type { FilterTile } from '~/components/FilterTiles.vue'
import type { BadgeColor } from '~/composables/utils/useBadgeColor'
import { PAYMENT_STATES, paymentStateColor, paymentStateLabel, slipCheckColor, slipCheckLabel } from '~/composables/utils/usePaymentCheck'

// Staff + Admin: every order's payment, the slip check and today's money.
const { t } = useI18n()
const autoCheck = useRuntimeConfig().public.SLIP_AUTOCHECK
useHead({ title: t('payments.pageTitle') })

const { currency, dateTimeFormat } = useFormatter()
const { notifyApiError } = useApiErrorNotifier()
const userStore = useUserStore()
const paymentsStore = usePaymentsStore()
const branchStore = useBranchStore()
const alertsStore = useAlertsStore()
const summary = computed(() => paymentsStore.summary)

const search = useQuerySyncedRef('search', '', 400)
const stateFilter = useQuerySyncedRef('state')
const branchFilter = useQuerySyncedRef('branch')
const fromQuery = useQuerySyncedRef('from', '')
const toQuery = useQuerySyncedRef('to', '')
const YMD = /^\d{4}-\d{2}-\d{2}$/
const todayYmd = dayjs().format('YYYY-MM-DD')
const placedRange = computed<{ start: string, end: string } | null>({
  get: () => (YMD.test(fromQuery.value) && YMD.test(toQuery.value) ? { start: fromQuery.value, end: toQuery.value } : null),
  set: (value) => {
    fromQuery.value = value?.start ?? ''
    toQuery.value = value?.end ?? ''
  },
})
const placedFilter = computed({
  get: () => (placedRange.value ? `${fromQuery.value}..${toQuery.value}` : ''),
  set: (value: string) => { if (!value) placedRange.value = null },
})

const { secondaryCount: secondaryFilterCount, hasActive: hasActiveFilters, clear: clearFilters } = useListFilters({
  search,
  filters: [{ ref: stateFilter }, { ref: branchFilter, secondary: true }, { ref: placedFilter, default: '', secondary: true }],
})

const branchFilterOptions = computed(() => [
  { label: t('payments.allBranches'), value: 'all' },
  ...branchStore.items.filter(b => userStore.canAccessBranch(b.id)).map(b => ({ label: b.name, value: String(b.id) })),
])

// Every state at once; slips waiting for staff are the urgent tile.
const stateChips = computed<FilterTile[]>(() => {
  const s = summary.value
  const all = s ? PAYMENT_STATES.reduce((sum, st) => sum + s[st], 0) : undefined
  return [
    { value: 'all', label: t('payments.tabs.all'), count: all, tone: 'plain' },
    ...PAYMENT_STATES.map(state => ({
      value: state as string,
      label: t(`payments.tabs.${state}`),
      title: paymentStateLabel(state),
      count: s?.[state],
      urgent: state === 'to_check' && (s?.to_check ?? 0) > 0,
      tone: paymentStateColor(state),
    })),
  ]
})

const SORT_FIELD_MAP: Record<string, string> = { createdAt: 'created_at', amountText: 'amount_due' }
const { sortField, sortDir, onSort } = useQuerySyncedSort(() => refetchFromStart())

const buildParams = () => ({
  search: search.value || undefined,
  state: stateFilter.value !== 'all' ? stateFilter.value : undefined,
  branch_id: branchFilter.value !== 'all' ? branchFilter.value : undefined,
  from: placedRange.value?.start,
  to: placedRange.value?.end,
  sort: sortField.value ? `${sortDir.value === 'desc' ? '-' : ''}${SORT_FIELD_MAP[sortField.value] || sortField.value}` : '-created_at',
})

const {
  rows,
  total,
  totalPage,
  page,
  perPage,
  loading,
  fetch,
  refetchFromStart,
  refetchDebounced,
  onChangePage,
  onChangePerPage,
} = useServerListPage<PaymentRow>(params => paymentsStore.fetchList(params), buildParams, 10, { syncQuery: true })

const refreshSummary = () => paymentsStore.fetchSummary().catch(() => {})
onMounted(() => {
  fetch()
  refreshSummary()
  branchStore.ensureLoaded().catch(notifyApiError)
})
watch(search, () => refetchDebounced())
watch([stateFilter, branchFilter, fromQuery, toQuery], () => refetchFromStart())

const displayRows = computed(() => rows.value.map((row) => {
  const check = row.slip?.verification
  return {
    ...row,
    numberLink: { path: `/orders/${row.id}`, label: row.order_number },
    createdAt: dateTimeFormat(row.created_at),
    methodText: row.method ? t(`payments.method.${row.method}`) : t('payments.method.none'),
    amountText: currency(row.amount_due),
    // Money already in whose slip was never checked: nothing to show, not "not checked".
    checkText: !row.slip ? t('payments.noSlip') : check ? slipCheckLabel(check.status) : row.state === 'paid' ? t('payments.method.none') : t('payments.notChecked'),
    checkColor: check ? slipCheckColor(check.status) : 'neutral',
    // The check column: a coloured badge, or a dash when there is no slip.
    showCheck: autoCheck && !!row.slip && (!!check || row.state !== 'paid'),
    checkBadge: row.slip && (check || row.state !== 'paid')
      ? { title: check ? slipCheckLabel(check.status) : t('payments.notChecked'), color: check ? slipCheckColor(check.status) : 'neutral', isNoData: false }
      : { title: '', color: 'neutral', isNoData: true },
    stateBadge: { title: paymentStateLabel(row.state), color: paymentStateColor(row.state), isNoData: false },
  }
}))

const columns = computed<TableDataColumn[]>(() => [
  { label: t('payments.columns.order'), align: 'left', field: 'numberLink', type: TABLE_CARD_TYPE.LINK },
  { label: t('payments.columns.createdAt'), align: 'left', field: 'createdAt', isSort: true, wrap: true },
  { label: t('payments.columns.customer'), align: 'left', field: 'contact_name', wrap: true },
  { label: t('payments.columns.branch'), align: 'left', field: 'branch_name', wrap: true },
  { label: t('payments.columns.method'), align: 'left', field: 'methodText' },
  { label: t('payments.columns.amount'), align: 'right', field: 'amountText', isSort: true },
  ...(autoCheck ? [{ label: t('payments.columns.check'), align: 'left' as const, field: 'checkBadge', type: TABLE_CARD_TYPE.STATUS }] : []),
  { label: t('payments.columns.state'), align: 'left', field: 'stateBadge', type: TABLE_CARD_TYPE.STATUS },
  {
    label: t('global.table.actions'),
    field: 'actions',
    type: TABLE_CARD_TYPE.ACTION,
    rowName: (r: TableRowData) => String(r.order_number),
    actions: [
      { label: t('payments.rowActions.review'), emitName: 'viewDetail', icon: 'material-symbols:fact-check-outline' },
      { label: t('payments.rowActions.openOrder'), emitName: 'openOrder', icon: 'material-symbols:visibility-outline', to: (r: TableRowData) => `/orders/${r.id}` },
    ],
  },
])

// ── Review dialog: confirm or reject from the list ──
const reviewOpen = ref(false)
const reviewing = ref<PaymentRow | null>(null)
const openReview = (row: PaymentRow) => {
  reviewing.value = rows.value.find(r => r.id === row.id) ?? row
  reviewOpen.value = true
}
// A slip was checked again, or the payment was decided: refresh the list and counts.
const onChanged = () => {
  fetch()
  refreshSummary()
  alertsStore.fetchOrderCounts().catch(() => {})
}
// A payment was confirmed or rejected. Opened on a waiting slip, the dialog
// moves on to the oldest one still waiting; the queue empty, it closes.
const { info } = useNotify()
const onDecided = async () => {
  const fromQueue = reviewing.value?.state === 'to_check'
  onChanged()
  if (!fromQueue) {
    reviewOpen.value = false
    return
  }
  try {
    const { items } = await paymentsStore.fetchList({ state: 'to_check', sort: 'created_at', per_page: 1 })
    if (items[0]) {
      reviewing.value = items[0]
      return
    }
    info(t('payments.review.queueDone'))
  } catch (err) {
    notifyApiError(err)
  }
  reviewOpen.value = false
}
</script>
