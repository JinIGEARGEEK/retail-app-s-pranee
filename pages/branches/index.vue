<template>
  <div>
    <div class="mb-4 flex flex-wrap items-center justify-between gap-2">
      <div>
        <h2 class="text-xl font-medium">{{ t('branches.manage.heading') }}</h2>
        <p class="text-sm text-(--color-gray)">{{ t('branches.manage.description') }}</p>
      </div>
      <ButtonPrimary icon="material-symbols:add" :label="t('branches.manage.add')" to="/branches/new" :loading-auto="false" data-cy="branches-add" />
    </div>

    <!-- One row per branch (room for many): name + code + phone + address,
    hours, the account customers pay into, whether it takes orders. The row
    opens the branch; its orders, edit and delete are icons at the row's end. -->
    <TableData
      :row-to="(r) => `/branches/${asBranch(r).id}`"
      :columns="columns"
      :rows="rows"
      :per-page="Math.max(rows.length, 1)"
      :loading="loading"
      :empty-title="t('branches.manage.emptyTitle')"
      :empty-description="t('branches.manage.emptyDescription')"
      empty-icon="material-symbols:store-outline"
      :empty-action-label="t('branches.manage.add')"
      empty-action-to="/branches/new"
      even-gaps
      data-cy="branches-table"
      @delete="(r) => requestDelete(asBranch(r))"
    >
      <template #cell-branch="{ row: r, isMobile }">
        <div class="min-w-0 md:max-w-72" :class="{ 'opacity-60': !asBranch(r).is_active }" :data-cy="isMobile ? undefined : `branch-card-${asBranch(r).id}`">
          <p class="flex flex-wrap items-center gap-1.5">
            <NuxtLink :to="`/branches/${asBranch(r).id}`" class="font-medium text-(--color-primary) hover:underline" :data-cy="isMobile ? undefined : `branch-edit-${asBranch(r).id}`">{{ asBranch(r).name }}</NuxtLink>
            <span class="rounded bg-(--color-light-gray-1) px-1.5 py-0.5 text-[11px] leading-none tracking-wide text-(--color-dark-gray) ring ring-(--color-light-gray-2)">{{ asBranch(r).code }}</span>
          </p>
          <p class="mt-0.5 text-sm tabular-nums">{{ asBranch(r).tel }}</p>
          <p class="mt-0.5 line-clamp-2 text-xs text-(--color-gray)">
            {{ asBranch(r).address }}
            <a v-if="asBranch(r).map_url" :href="asBranch(r).map_url" target="_blank" rel="noopener" class="ml-1 text-(--color-primary) underline">{{ t('branches.manage.map') }}</a>
          </p>
        </div>
      </template>
      <template #cell-hours="{ row: r, isMobile }">
        <BranchHoursList :hours="asBranch(r).opening_hours" :data-cy="isMobile ? undefined : `branch-hours-${asBranch(r).id}`" />
      </template>
      <template #cell-payTo="{ row: r }">
        <!-- Bank, then the number, then whose account and PromptPay, each on
        its own line, so a long account name wraps inside the column instead
        of running into the next one. -->
        <div class="min-w-0 text-sm break-words md:max-w-72">
          <p>{{ asBranch(r).payment.bank_name }}</p>
          <p class="tabular-nums">{{ asBranch(r).payment.account_number }}</p>
          <p class="text-xs text-(--color-gray)">{{ asBranch(r).payment.account_name }}</p>
          <p v-if="asBranch(r).payment.promptpay_id" class="text-xs text-(--color-gray) tabular-nums">{{ t('branches.manage.promptpay', { id: asBranch(r).payment.promptpay_id }) }}</p>
        </div>
      </template>
      <template #cell-status="{ row: r, isMobile }">
        <UBadge :color="activeStatusColor(asBranch(r).is_active)" variant="subtle" size="sm" class="whitespace-nowrap" :data-cy="isMobile ? undefined : `branch-status-${asBranch(r).id}`">
          {{ asBranch(r).is_active ? t('branches.manage.open') : t('branches.manage.closed') }}
        </UBadge>
      </template>
    </TableData>

    <ConfirmDeleteModal v-model:open="deleteOpen" :name="deleteName" @confirm="confirmDelete" />
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import TABLE_CARD_TYPE from '~/constants/tableCardType'

// Staff: every branch, open or closed, with what customers see of it.
const { t } = useI18n()

definePageMeta({ adminOnly: true })
useHead({ title: t('branches.manage.pageTitle') })

const { activeStatusColor } = useActiveStatusBadge()
const { notifyApiError } = useApiErrorNotifier()
const branchStore = useBranchStore()
const loading = ref(!branchStore.loaded)

const asBranch = (row: TableRowData) => row as unknown as Branch
const rows = computed(() => branchStore.items as unknown as TableRowData[])
// `even-gaps`: every column fits its content and the spare width is shared
// out equally, so the gaps between columns match. The branch and account
// cells wrap past 18rem.
const columns = computed<TableDataColumn[]>(() => [
  { label: t('branches.manage.columns.branch'), align: 'left', field: 'branch', wrap: true },
  { label: t('branches.manage.columns.hours'), align: 'left', field: 'hours' },
  { label: t('branches.manage.columns.payTo'), align: 'left', field: 'payTo', wrap: true },
  { label: t('branches.manage.columns.status'), align: 'left', field: 'status' },
  {
    label: t('global.table.actions'),
    field: 'actions',
    type: TABLE_CARD_TYPE.ACTION,
    rowName: r => asBranch(r).name,
    actions: [
      { label: t('branches.manage.viewOrders'), emitName: 'viewOrders', icon: 'material-symbols:receipt-long-outline', to: r => ({ path: '/orders', query: { branch: String(asBranch(r).id) } }) },
      { label: t('global.table.rowActions.edit'), emitName: 'edit', icon: 'material-symbols:edit-outline', color: 'primary', to: r => `/branches/${asBranch(r).id}` },
      { label: t('global.table.rowActions.delete'), emitName: 'delete', icon: 'material-symbols:delete-outline', color: 'error' },
    ],
  },
])

// A branch that has taken orders, or the last open one, is refused (422):
// close it instead.
const { open: deleteOpen, targetName: deleteName, requestDelete, confirmDelete } = useDeleteConfirm<Branch>({
  remove: branch => branchStore.remove(branch.id),
  name: branch => branch.name,
  deletedMessage: branch => t('global.table.rowActions.deleted', { name: branch.name }),
})

onMounted(async () => {
  try {
    // Always refetch: the list may be a customer-scoped one from before.
    await branchStore.fetchAll()
  } catch (err) {
    notifyApiError(err)
  } finally {
    loading.value = false
  }
})
</script>
