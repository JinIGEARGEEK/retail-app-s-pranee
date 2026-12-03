<template>
  <div>
    <div class="mb-5">
      <h2 class="text-xl font-medium">{{ t('branches.heading') }}</h2>
      <p class="text-sm text-(--color-gray)">{{ t('branches.description') }}</p>
    </div>

    <div v-if="loading" class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <USkeleton v-for="n in 3" :key="n" class="h-44 rounded-xl" />
    </div>

    <UAlert
      v-else-if="loadFailed"
      color="error"
      variant="subtle"
      icon="material-symbols:error-outline"
      :title="t('global.genericError')"
      :actions="[{ label: t('global.retry'), color: 'error', variant: 'outline', onClick: load }]"
    />

    <div v-else class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <UCard
        v-for="branch in branchStore.items"
        :key="branch.id"
        :class="branch.id === branchStore.selectedId ? 'ring-2 ring-(--color-primary)' : ''"
        :ui="{ body: 'flex h-full flex-col gap-3' }"
        :data-cy="`branch-card-${branch.id}`"
      >
        <div class="flex items-start gap-3">
          <div class="flex size-10 shrink-0 items-center justify-center rounded-full bg-(--color-primary-bg)">
            <UIcon name="material-symbols:storefront-outline" class="size-5 text-(--color-primary)" />
          </div>
          <div class="min-w-0 flex-1">
            <p class="font-medium">{{ branch.name }}</p>
            <p class="mt-0.5 flex items-center gap-1.5 text-xs" :data-cy="`branch-open-${branch.id}`">
              <span class="size-2 rounded-full" :class="OPEN_DOT[openStateAt(branch.opening_hours).state]" aria-hidden="true" />
              {{ openStateText(branch.opening_hours) }}
            </p>
            <UBadge v-if="branch.id === branchStore.selectedId" color="secondary" variant="subtle" size="sm" class="mt-1">
              {{ t('branches.current') }}
            </UBadge>
          </div>
        </div>
        <ul class="space-y-1 text-sm text-(--color-dark-gray)">
          <li class="flex gap-2"><UIcon name="material-symbols:location-on-outline" class="mt-0.5 size-4 shrink-0" />{{ branch.address }}</li>
          <li class="flex gap-2">
            <UIcon name="material-symbols:schedule-outline" class="mt-0.5 size-4 shrink-0" />
            <span><span v-for="line in summaryLines(branch.opening_hours)" :key="line" class="block">{{ line }}</span></span>
          </li>
          <li class="flex gap-2"><UIcon name="material-symbols:call-outline" class="mt-0.5 size-4 shrink-0" />{{ branch.tel }}</li>
          <li class="flex gap-2" :data-cy="`branch-delivery-${branch.id}`">
            <UIcon name="material-symbols:local-shipping-outline" class="mt-0.5 size-4 shrink-0" />{{ deliveryText(branch) }}
          </li>
        </ul>
        <ButtonPrimary
          class="mt-auto"
          block
          :outline="branch.id !== branchStore.selectedId"
          :label="branch.id === branchStore.selectedId ? t('branches.continue') : t('branches.select')"
          :loading-auto="false"
          :data-cy="`branch-select-${branch.id}`"
          @click="choose(branch)"
        />
      </UCard>
    </div>

    <ConfirmDeleteModal
      v-model:open="confirmOpen"
      :title="t('branches.switchTitle')"
      :body="t('branches.switchBody', { count: cartCount })"
      :confirm-label="t('branches.switchConfirm')"
      confirm-color="primary"
      @confirm="confirmSwitch"
    />
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { openStateAt } from '~/composables/utils/useOpeningHours'

// Step 1 of ordering: pick the branch to order from. Prices, stock and the
// account to transfer to all come from the branch.
const { t } = useI18n()
const { summaryLines, openStateText } = useOpeningHours()
const { currency } = useFormatter()

const OPEN_DOT = { open: 'bg-(--color-success-toast)', break: 'bg-(--color-brand-yellow)', closed: 'bg-(--color-gray)' }

const deliveryText = (branch: Branch) => {
  const d = branch.delivery
  if (!d?.enabled) return t('branches.delivery.none')
  if (d.fee === 0) return t('branches.delivery.free')
  return d.free_over != null
    ? t('branches.delivery.feeFreeOver', { fee: currency(d.fee), over: currency(d.free_over) })
    : t('branches.delivery.fee', { fee: currency(d.fee) })
}

useHead({ title: t('branches.pageTitle') })

const branchStore = useBranchStore()
const { choose, confirmOpen, confirmSwitch, cartCount } = useBranchSwitch(() => navigateTo('/shop'))

const loading = ref(true)
const loadFailed = ref(false)

const load = async () => {
  loading.value = true
  loadFailed.value = false
  try {
    await branchStore.fetchAll()
  } catch {
    loadFailed.value = true
  } finally {
    loading.value = false
  }
}
onMounted(load)
</script>
