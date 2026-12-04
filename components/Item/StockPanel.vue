<template>
  <div data-cy="item-stock-panel">
    <p v-if="branches.length > 1" class="mb-3 text-sm text-(--color-dark-gray)" data-cy="item-stock-total">
      {{ t('items.stockPanel.total', { quantity: number(total), unit: product.unit }) }}
    </p>
    <ul class="flex flex-col gap-3">
      <li
        v-for="branch in branches"
        :key="branch.id"
        class="rounded-lg ring ring-(--color-light-gray-2)"
        :data-cy="`item-stock-row-${branch.id}`"
      >
        <div class="flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-3">
          <div class="min-w-0 flex-1 basis-40">
            <p class="flex items-center gap-1.5 text-sm text-(--color-dark-gray)">
              <UIcon name="material-symbols:storefront-outline" class="size-4 text-(--color-primary)" aria-hidden="true" />
              {{ branch.name }}
            </p>
            <p class="mt-0.5 flex flex-wrap items-center gap-2">
              <span class="text-lg font-medium tabular-nums" :data-cy="`item-onhand-${branch.id}`">{{ number(row(branch.id).quantity) }} {{ product.unit }}</span>
              <span class="rounded-full px-2 py-0.5 text-xs ring" :class="LEVEL_CLASS[level(branch.id)]" :data-cy="`item-level-${branch.id}`">
                {{ t(`items.stockPanel.level.${level(branch.id)}`) }}
              </span>
            </p>
            <p v-if="!$slots.settings" class="mt-0.5 text-xs text-(--color-gray)" :data-cy="`item-alert-at-${branch.id}`">
              {{ t('items.stockPanel.alertAt', { at: number(row(branch.id).low_stock_at), unit: product.unit }) }}
            </p>
          </div>
          <div class="flex w-full gap-2 sm:w-auto">
            <UButton
              color="primary"
              variant="solid"
              class="flex-1 justify-center rounded-lg sm:flex-none"
              icon="material-symbols:add"
              :label="t('items.stockPanel.receive')"
              :aria-label="t('items.stockPanel.receiveAt', { branch: branch.name })"
              :data-cy="`item-adjust-${branch.id}`"
              @click="emit('adjust', branch, 'add')"
            />
            <UButton
              color="neutral"
              variant="outline"
              class="flex-1 justify-center rounded-lg sm:flex-none"
              icon="material-symbols:edit-outline"
              :label="t('items.stockPanel.edit')"
              :aria-label="t('items.stockPanel.editAt', { branch: branch.name })"
              :data-cy="`item-count-${branch.id}`"
              @click="emit('adjust', branch, 'set')"
            />
          </div>
        </div>
        <!-- Per-branch settings (Admin's item form: the alert level). -->
        <div v-if="$slots.settings" class="border-t border-(--color-light-gray-2) px-4 py-3">
          <slot name="settings" :branch="branch" />
        </div>
      </li>
    </ul>
    <p class="mt-2 text-xs text-(--color-gray)">{{ t('items.stockPanel.hint') }}</p>
  </div>
</template>

<script setup lang="ts">
// On-hand stock per branch the user works at, with the two ways to change
// it: Receive (adds) and Edit quantity (a stock count, replaces). Every
// change is saved straight away and lands in the stock history. Each branch
// has its own low-stock alert level.
const props = defineProps<{ product: ManagedProduct, branches: Branch[] }>()
const emit = defineEmits<{ adjust: [branch: Branch, mode: 'add' | 'set'] }>()

const { t } = useI18n()

const LEVEL_CLASS = {
  out: 'bg-(--color-error-bg) text-(--color-danger-text) ring-(--color-danger-text)/30',
  low: 'bg-(--color-warning-bg) text-(--color-black) ring-(--color-brand-yellow)',
  ok: 'bg-(--color-success-bg) text-(--color-success-text) ring-(--color-success-text)/30',
}

const number = (n: number) => n.toLocaleString('en-US')
const row = (branchId: number): ProductBranchStock =>
  props.product.stock.find(s => s.branch_id === branchId) ?? { branch_id: branchId, quantity: 0, low_stock_at: 0 }
const level = (branchId: number): keyof typeof LEVEL_CLASS => {
  const { quantity, low_stock_at } = row(branchId)
  if (quantity <= 0) return 'out'
  return quantity <= low_stock_at ? 'low' : 'ok'
}
const total = computed(() => props.branches.reduce((sum, b) => sum + row(b.id).quantity, 0))
</script>
