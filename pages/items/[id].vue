<template>
  <div>
    <template v-if="product">
      <!-- Admin: full item form. Staff: read-only details + stock at their branches. -->
      <ItemForm v-if="userStore.isAdmin" :key="product.id" :product="product" :title="product.name" />
      <template v-else>
        <PageHeader :title="product.name" @back="navigateTo('/items')" />
        <UCard class="mb-4" data-cy="item-readonly">
          <div class="flex gap-4">
            <span class="size-20 shrink-0 overflow-hidden rounded-lg ring ring-(--color-card-border)">
              <ShopProductImage :src="product.image_url" :alt="product.name" />
            </span>
            <div class="min-w-0">
              <p class="text-xs text-(--color-gray)">{{ product.sku }}</p>
              <p class="font-medium">{{ product.name }}</p>
              <p class="text-sm">{{ currency(product.price) }} <span class="text-(--color-gray)">/ {{ product.unit }}</span></p>
              <p class="mt-1 text-xs text-(--color-gray)">{{ t('items.readOnly') }}</p>
            </div>
          </div>
          <div class="mt-4 grid gap-2 sm:grid-cols-2">
            <div
              v-for="branch in myBranches"
              :key="branch.id"
              class="flex items-center justify-between gap-3 rounded-lg bg-(--color-light-gray-1) px-3.5 py-2.5"
            >
              <div>
                <p class="text-xs text-(--color-gray)">{{ branch.name }}</p>
                <p class="font-medium tabular-nums" :data-cy="`item-onhand-${branch.id}`">{{ stockOf(branch.id).toLocaleString('en-US') }} {{ product.unit }}</p>
              </div>
              <UButton
                color="neutral"
                variant="outline"
                class="rounded-lg"
                icon="material-symbols:edit-outline"
                :label="t('items.adjustStock')"
                :data-cy="`item-adjust-${branch.id}`"
                @click="openAdjust(branch)"
              />
            </div>
          </div>
        </UCard>
      </template>

      <ItemStockHistory ref="history" :class="{ 'lg:mr-[21rem]': userStore.isAdmin }" :product-id="product.id" :branches="myBranches" />
      <ItemStockAdjustModal v-model:open="adjustOpen" :product="product" :branch="adjustBranch" @saved="onAdjusted" />
      <div class="h-24 lg:hidden" aria-hidden="true" />
    </template>
    <template v-else>
      <PageHeader :title="t('items.form.editTitle')" @back="navigateTo('/items')" />
      <NotFoundState v-if="notFound" :message="t('items.form.notFound')" @back="navigateTo('/items')" />
      <DetailSkeleton v-else :header="false" />
    </template>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const { t } = useI18n()

definePageMeta({ hideTabBar: true })
useHead({ title: t('items.form.editTitle') })

const route = useRoute()
const itemsStore = useItemsStore()
const branchStore = useBranchStore()
const userStore = useUserStore()
const { currency } = useFormatter()
const { notifyApiError } = useApiErrorNotifier()

const product = ref<ManagedProduct | null>(null)
const notFound = ref(false)
const history = ref<{ refresh: () => void } | null>(null)
const adjustOpen = ref(false)
const adjustBranch = ref<Branch | null>(null)

const myBranches = computed(() => branchStore.items.filter(b => userStore.canAccessBranch(b.id)))
const stockOf = (branchId: number) => product.value?.stock.find(s => s.branch_id === branchId)?.quantity ?? 0

const openAdjust = (branch: Branch) => {
  adjustBranch.value = branch
  adjustOpen.value = true
}
const onAdjusted = (updated: ManagedProduct) => {
  product.value = updated
  history.value?.refresh()
}

onMounted(async () => {
  branchStore.ensureLoaded().catch(notifyApiError)
  const id = Number(route.params.id)
  if (!Number.isInteger(id) || id < 1) {
    notFound.value = true
    return
  }
  try {
    product.value = await itemsStore.fetchOne(id)
  } catch (err) {
    notFound.value = true
    if (getApiErrorStatus(err) !== 404) notifyApiError(err)
  }
})
</script>
