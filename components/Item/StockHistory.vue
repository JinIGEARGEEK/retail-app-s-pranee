<template>
  <UCard data-cy="stock-history">
    <template #header>
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p class="font-medium">{{ t('items.history.title') }}</p>
          <p class="text-xs text-(--color-gray)">{{ t('items.history.description') }}</p>
        </div>
        <InputSelect v-if="branches.length > 1" v-model="branchFilter" class="w-44" :options="branchOptions" name="history_branch" data-cy="stock-history-branch" />
      </div>
    </template>

    <div v-if="loading && !rows.length" class="flex flex-col gap-2">
      <USkeleton v-for="i in 4" :key="i" class="h-10 w-full" />
    </div>
    <p v-else-if="!rows.length" class="py-6 text-center text-sm text-(--color-gray)">{{ t('items.history.empty') }}</p>
    <ul v-else class="-my-1 divide-y divide-(--color-light-gray-2)">
      <li v-for="row in rows" :key="row.id" class="flex items-center gap-3 py-2.5" :data-cy="`stock-move-${row.id}`">
        <span
          class="flex size-8 shrink-0 items-center justify-center rounded-full"
          :class="row.change > 0 ? 'bg-(--color-success-toast-bg) text-(--color-success-toast)' : row.change < 0 ? 'bg-(--color-danger-toast-bg) text-(--color-danger-text)' : 'bg-(--color-light-gray-1) text-(--color-gray)'"
          aria-hidden="true"
        >
          <UIcon :name="REASON_ICON[row.reason]" class="size-4" />
        </span>
        <div class="min-w-0 flex-1">
          <p class="flex flex-wrap items-center gap-x-2 text-sm">
            <span>{{ t(`items.history.reasons.${row.reason}`) }}</span>
            <NuxtLink v-if="row.order_id" :to="`/orders/${row.order_id}`" class="text-(--color-primary) hover:underline">{{ row.order_number }}</NuxtLink>
            <span v-if="branches.length > 1 && !branchFilterId" class="text-xs text-(--color-gray)">· {{ branchName(row.branch_id) }}</span>
          </p>
          <p class="truncate text-xs text-(--color-gray)">
            {{ dateTimeFormat(row.created_at) }} · {{ t('items.history.by', { name: row.by_name }) }}<template v-if="row.note"> · {{ row.note }}</template>
          </p>
        </div>
        <div class="shrink-0 text-right tabular-nums">
          <p class="text-sm font-medium" :class="row.change > 0 ? 'text-(--color-success-text)' : row.change < 0 ? 'text-(--color-danger-text)' : ''">
            {{ row.change > 0 ? '+' : '' }}{{ number(row.change) }}
          </p>
          <p class="text-xs text-(--color-gray)">{{ t('items.history.columns.after') }} {{ number(row.quantity_after) }}</p>
        </div>
      </li>
    </ul>

    <div v-if="page < totalPage" class="mt-3 flex justify-center">
      <UButton variant="ghost" color="neutral" class="rounded-lg" :loading="loading" :label="t('items.history.loadMore')" data-cy="stock-history-more" @click="load(page + 1)" />
    </div>
  </UCard>
</template>

<script setup lang="ts">
// The stock ledger for one item: opening, orders taken, cancellations given
// back, deliveries received and counts — each with who and the result.
const props = defineProps<{ productId: number, branches: Branch[] }>()

const { t } = useI18n()
const { dateTimeFormat } = useFormatter()
const { notifyApiError } = useApiErrorNotifier()
const itemsStore = useItemsStore()

const REASON_ICON: Record<StockMovementReason, string> = {
  opening: 'material-symbols:inventory-2-outline',
  receive: 'material-symbols:local-shipping-outline',
  count: 'material-symbols:fact-check-outline',
  order: 'material-symbols:shopping-cart-outline',
  cancel: 'material-symbols:undo',
  item_form: 'material-symbols:edit-outline',
}

const PER_PAGE = 15
const rows = ref<StockMovement[]>([])
const page = ref(1)
const totalPage = ref(1)
const loading = ref(false)
const branchFilter = ref('all')
const branchFilterId = computed(() => (branchFilter.value === 'all' ? null : Number(branchFilter.value)))

const branchOptions = computed(() => [
  { label: t('items.history.allBranches'), value: 'all' },
  ...props.branches.map(b => ({ label: b.name, value: String(b.id) })),
])
const branchName = (id: number) => props.branches.find(b => b.id === id)?.name ?? ''
const number = (n: number) => n.toLocaleString('en-US')

const load = async (nextPage = 1) => {
  loading.value = true
  try {
    const result = await itemsStore.fetchMovements(props.productId, { page: nextPage, per_page: PER_PAGE, branch_id: branchFilterId.value ?? undefined })
    rows.value = nextPage === 1 ? result.items : [...rows.value, ...result.items]
    page.value = nextPage
    totalPage.value = result.totalPage
  } catch (err) {
    notifyApiError(err)
  } finally {
    loading.value = false
  }
}

onMounted(() => load())
watch(branchFilter, () => load())

defineExpose({ refresh: () => load() })
</script>
