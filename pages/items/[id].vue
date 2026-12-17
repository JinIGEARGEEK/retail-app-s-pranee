<template>
  <div>
    <template v-if="product">
      <!-- Admin: full item form; its stock section is the stock panel plus each
      branch's alert level.
      Staff: read-only details + the stock panel for their branches. -->
      <ItemForm v-if="userStore.isAdmin" :key="product.id" :product="product" :title="product.name" @adjust="openAdjust" />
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
              <p class="text-sm">
                {{ t('global.priceTier.general') }} {{ currency(product.price) }}
                <span class="text-(--color-gray)">/ {{ priceUnit }}</span>
              </p>
              <p class="text-sm" data-cy="item-readonly-contractor">
                {{ t('global.priceTier.contractor') }} {{ currency(product.contractor_price ?? product.price) }}
                <span class="text-(--color-gray)">/ {{ priceUnit }}</span>
              </p>
              <p class="mt-1 text-xs text-(--color-gray)">{{ t('items.readOnly') }}</p>
            </div>
          </div>
        </UCard>
        <UCard v-if="product.kind !== 'custom'" class="mb-4">
          <template #header>
            <p class="font-medium">{{ t('items.form.sections.stock') }}</p>
          </template>
          <ItemStockPanel :product="product" :branches="myBranches" @adjust="openAdjust" />
        </UCard>
      </template>

      <ItemStockHistory v-if="product.kind !== 'custom'" ref="history" :class="{ 'lg:mr-[21rem]': userStore.isAdmin }" :product-id="product.id" :branches="myBranches" />
      <ItemStockAdjustModal v-if="product.kind !== 'custom'" v-model:open="adjustOpen" :product="product" :branch="adjustBranch" :initial-mode="adjustMode" @saved="onAdjusted" />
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
import { rateUnit } from '~/composables/utils/useMadeToOrder'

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
const adjustMode = ref<'add' | 'set'>('add')

const priceUnit = computed(() => (product.value?.custom ? rateUnit(product.value.custom, product.value.unit) : product.value?.unit ?? ''))
const myBranches = computed(() => branchStore.items.filter(b => userStore.canAccessBranch(b.id)))

const openAdjust = (branch: Branch, mode: 'add' | 'set' = 'add') => {
  adjustBranch.value = branch
  adjustMode.value = mode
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
