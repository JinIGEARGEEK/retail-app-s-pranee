<template>
  <div v-if="branch" class="lg:grid lg:grid-cols-[1fr_20rem] lg:gap-6">
    <div class="min-w-0">
      <div class="mb-4">
        <h2 class="text-xl font-medium" data-cy="shop-greeting">{{ greeting }}</h2>
        <p class="text-sm text-(--color-gray)">{{ t('shop.subheading') }}</p>
        <p v-if="price_tier === 'contractor'" class="mt-2 flex w-fit items-center gap-1.5 rounded-lg bg-(--color-primary-bg) px-3 py-1.5 text-sm text-(--color-primary)" data-cy="shop-contractor-banner">
          <UIcon name="material-symbols:engineering-outline" class="size-5" aria-hidden="true" />
          {{ t('shop.contractorBanner') }}
        </p>
      </div>

      <InputText
        v-model="search"
        class="mb-3"
        :placeholder="t('shop.searchPlaceholder')"
        name="search"
        type="search"
        data-cy="shop-search"
      />

      <!-- Category bar: full-bleed on mobile. "All" stays pinned on the left;
      the categories scroll sideways next to it. -->
      <div
        class="-mx-4 mb-4 flex items-center border-y border-(--color-card-border) bg-white md:mx-0 md:rounded-lg md:border"
        role="group"
        :aria-label="t('shop.categories')"
      >
        <div class="shrink-0 border-r border-(--color-light-gray-2) py-1.5 pr-1.5 pl-4 md:pl-1.5">
          <button
            type="button"
            :class="chipClass('all')"
            :aria-pressed="category === 'all'"
            data-cy="shop-category-all"
            @click="() => { category = 'all' }"
          >
            <UIcon name="material-symbols:apps" class="size-4" />
            {{ t('shop.allCategories') }}
          </button>
        </div>
        <div class="relative min-w-0 flex-1">
          <div
            ref="categoryScroller"
            class="flex scroll-px-7 gap-1 overflow-x-auto scroll-smooth px-1.5 py-1.5 scrollbar-hide"
            @scroll.passive="updateScrollCues"
          >
            <button
              v-for="option in categoryOptions"
              :key="option.value"
              type="button"
              :class="chipClass(option.value)"
              :aria-pressed="category === option.value"
              :data-category="option.value"
              :data-cy="`shop-category-${option.value}`"
              @click="() => { category = option.value }"
            >
              <UIcon :name="option.icon" class="size-4" />
              {{ option.label }}
            </button>
          </div>

          <!-- Scroll cues: a thin edge shadow plus a small chevron on a short
          white fade — only on a side with more categories to reveal. Kept
          narrow so they barely cover the chips behind them. -->
          <Transition enter-active-class="transition-opacity duration-150" enter-from-class="opacity-0" leave-active-class="transition-opacity duration-150" leave-to-class="opacity-0">
            <button
              v-if="canScrollLeft"
              type="button"
              class="absolute inset-y-0 left-0 flex w-7 cursor-pointer items-center justify-start bg-linear-to-r from-white from-50% to-transparent pl-0.5 text-(--color-dark-gray) shadow-[inset_6px_0_6px_-6px_rgb(0_0_0/0.25)] hover:text-(--color-primary)"
              :aria-label="t('shop.scrollCategoriesLeft')"
              @click="scrollCategories(-1)"
            >
              <UIcon name="material-symbols:chevron-left" class="size-4" />
            </button>
          </Transition>
          <Transition enter-active-class="transition-opacity duration-150" enter-from-class="opacity-0" leave-active-class="transition-opacity duration-150" leave-to-class="opacity-0">
            <button
              v-if="canScrollRight"
              type="button"
              class="absolute inset-y-0 right-0 flex w-7 cursor-pointer items-center justify-end bg-linear-to-l from-white from-50% to-transparent pr-0.5 text-(--color-dark-gray) shadow-[inset_-6px_0_6px_-6px_rgb(0_0_0/0.25)] hover:text-(--color-primary) md:rounded-r-lg"
              :aria-label="t('shop.scrollCategoriesRight')"
              data-cy="shop-category-more"
              @click="scrollCategories(1)"
            >
              <UIcon name="material-symbols:chevron-right" class="size-4" />
            </button>
          </Transition>
        </div>
      </div>

      <div v-if="loading" class="grid gap-3 md:grid-cols-2">
        <USkeleton v-for="n in 6" :key="n" class="h-40 rounded-xl" />
      </div>
      <UCard v-else-if="!products.length">
        <TableEmpty
          icon="material-symbols:search-off"
          :title="t('shop.emptyTitle')"
          :description="t('shop.emptyDescription')"
          :filtered="!!search || category !== 'all'"
          @clear-filters="clearFilters"
        />
      </UCard>
      <div v-else class="grid gap-3 md:grid-cols-2" data-cy="product-grid">
        <ShopProductCard
          v-for="product in products"
          :key="product.id"
          :product="product"
          :branch-id="branch.id"
          :category-icon="categoryIcon(product.category_id)"
        />
      </div>
      <!-- Room for the floating cart bar so it never covers the last row. -->
      <div v-if="!cartStore.isEmpty" class="h-16 lg:hidden" aria-hidden="true" />
    </div>

    <!-- Desktop: the cart stays visible beside the catalog. -->
    <aside class="hidden lg:block">
      <UCard class="sticky top-[calc(var(--layout-header-height)+4.25rem)]" :ui="{ body: 'max-h-[calc(100vh-var(--layout-header-height)-9rem)] flex flex-col' }">
        <template #header>
          <p class="font-medium">{{ t('cart.title') }}</p>
        </template>
        <ShopCartPanel @checkout="navigateTo('/checkout')" />
      </UCard>
    </aside>

    <!-- Mobile: a sticky bar above the tab bar opens the cart. -->
    <div v-if="!cartStore.isEmpty" class="fixed inset-x-3 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-10 md:bottom-4 lg:hidden">
      <button
        type="button"
        class="flex w-full cursor-pointer items-center justify-between rounded-xl bg-(--color-brand-blue) px-4 py-3 text-white shadow-xl"
        data-cy="shop-mobile-cart"
        @click="() => { cartStore.drawerOpen = true }"
      >
        <span class="flex items-center gap-2 text-sm font-medium">
          <UIcon name="material-symbols:shopping-cart-outline" class="size-5" />
          {{ t('cart.items', { count: cartStore.count }) }}
        </span>
        <span class="font-medium">{{ currency(cartStore.total) }}</span>
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

// Step 2: pick items from the selected branch's catalog into the cart.
const { t } = useI18n()

definePageMeta({ branchBar: true })
useHead({ title: t('shop.pageTitle') })

const { currency } = useFormatter()
const { notifyApiError } = useApiErrorNotifier()
const branchStore = useBranchStore()
const catalogStore = useCatalogStore()
const cartStore = useCartStore()

const branch = computed(() => branchStore.selected)
const { first_name, price_tier } = storeToRefs(useUserStore())
const greeting = computed(() => (first_name.value ? t('shop.greeting', { name: first_name.value }) : t('shop.greetingFallback')))

// Query-synced so a search/category survives a reload or back-button return.
const search = useQuerySyncedRef('search', '', 300)
const category = useQuerySyncedRef('category')

const products = ref<Product[]>([])
const loading = ref(true)

const categoryOptions = computed(() => catalogStore.categories.map(c => ({ value: String(c.id), label: c.name, icon: c.icon })))

const chipClass = (value: string) => [
  'flex shrink-0 cursor-pointer items-center gap-1.5 rounded-md px-3 py-1.5 text-sm whitespace-nowrap transition-colors',
  category.value === value ? 'bg-(--color-primary-bg) text-(--color-primary)' : 'text-(--color-dark-gray) hover:bg-(--color-light-gray-1)',
]

// Keep the chosen category visible in the scroller (e.g. after a reload
// with ?category= or when picked near the edge).
const categoryScroller = ref<HTMLElement | null>(null)
const revealCategory = () => nextTick(() => {
  const chip = categoryScroller.value?.querySelector<HTMLElement>(`[data-category="${category.value}"]`)
  chip?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' })
})
watch([category, () => catalogStore.categories.length], revealCategory)

const canScrollLeft = ref(false)
const canScrollRight = ref(false)
const updateScrollCues = () => {
  const el = categoryScroller.value
  if (!el) return
  canScrollLeft.value = el.scrollLeft > 4
  canScrollRight.value = el.scrollLeft + el.clientWidth < el.scrollWidth - 4
}
const scrollCategories = (direction: 1 | -1) => {
  const el = categoryScroller.value
  if (el) el.scrollBy({ left: direction * el.clientWidth * 0.7, behavior: 'smooth' })
}
watch(() => catalogStore.categories.length, () => nextTick(updateScrollCues))
onMounted(() => window.addEventListener('resize', updateScrollCues, { passive: true }))
onBeforeUnmount(() => window.removeEventListener('resize', updateScrollCues))
const categoryIcon = (id: number) => catalogStore.categories.find(c => c.id === id)?.icon

const loadProducts = async () => {
  if (!branch.value) return
  loading.value = true
  try {
    products.value = await catalogStore.fetchProducts(branch.value.id, {
      search: search.value || undefined,
      category_id: category.value !== 'all' ? Number(category.value) : undefined,
    })
    // Keep cart prices/stock current with what the shop now shows.
    cartStore.syncProducts(branch.value.id, products.value)
  } catch (err) {
    notifyApiError(err, loadProducts)
  } finally {
    loading.value = false
  }
}

const clearFilters = () => {
  search.value = ''
  category.value = 'all'
}

onMounted(async () => {
  try {
    await branchStore.ensureLoaded()
  } catch (err) {
    notifyApiError(err)
    return
  }
  // No branch chosen yet → step 1 first.
  if (!branch.value) return navigateTo('/', { replace: true })
  catalogStore.fetchCategories().catch(() => {})
  loadProducts()
})

let searchTimer: ReturnType<typeof setTimeout> | undefined
watch(search, () => {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(loadProducts, 300)
})
watch(category, loadProducts)
</script>
