<template>
  <div v-if="branch" class="lg:grid lg:grid-cols-[1fr_20rem] lg:gap-6">
    <div class="min-w-0">
      <!-- Hero: a small tag, then the greeting large. -->
      <div class="mb-5 pt-1">
        <p class="inline-flex rounded-full bg-white/80 px-3 py-1 text-xs text-(--color-dark-gray) shadow-xs ring-1 ring-(--color-brand-orange)/25">{{ t('shop.subheading') }}</p>
        <h2 class="mt-2.5 text-xl leading-tight tracking-tight text-(--color-brand-ink)" data-cy="shop-greeting">{{ greeting }}</h2>
        <p v-if="price_tier === 'contractor'" class="mt-3 flex w-fit items-center gap-1.5 rounded-full bg-white/80 px-3.5 py-1.5 text-sm text-(--color-primary) shadow-xs ring-1 ring-(--color-primary)/15" data-cy="shop-contractor-banner">
          <UIcon name="material-symbols:engineering-outline" class="size-5" aria-hidden="true" />
          {{ t('shop.contractorBanner') }}
        </p>
      </div>

      <InputText
        v-model="search"
        class="mb-3 [&_input]:rounded-full [&_input]:bg-white/90 [&_input]:shadow-soft [&_input]:ring-white"
        :placeholder="t('shop.searchPlaceholder')"
        name="search"
        type="search"
        data-cy="shop-search"
      />

      <!-- Category bar: full-bleed on mobile. "All" stays pinned on the left;
      the categories scroll sideways next to it. -->
      <div
        class="-mx-4 mb-4 flex items-center md:mx-0"
        role="group"
        :aria-label="t('shop.categories')"
      >
        <div class="shrink-0 py-1.5 pr-1 pl-4 md:pl-0">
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
            class="flex scroll-px-9 gap-1.5 overflow-x-auto scroll-smooth px-1 py-1.5 scrollbar-hide"
            :style="chipFade"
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

          <!-- Scroll cues: the chips themselves fade out at an edge with more
          to reveal (a mask, so it suits any background behind them), plus a
          small round white arrow button in the chips' own style. -->
          <Transition enter-active-class="transition-opacity duration-150" enter-from-class="opacity-0" leave-active-class="transition-opacity duration-150" leave-to-class="opacity-0">
            <button
              v-if="canScrollLeft"
              type="button"
              class="absolute top-1/2 left-0 flex size-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-white text-(--color-dark-gray) shadow-md ring-1 ring-(--color-brand-blue)/8 hover:text-(--color-primary)"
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
              class="absolute top-1/2 right-0 flex size-7 -translate-y-1/2 cursor-pointer before:absolute before:-inset-2 items-center justify-center rounded-full bg-white text-(--color-dark-gray) shadow-md ring-1 ring-(--color-brand-blue)/8 hover:text-(--color-primary)"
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
        <USkeleton v-for="n in 6" :key="n" class="h-40 rounded-3xl bg-white/70" />
      </div>
      <UCard v-else-if="!products.length" :ui="CUSTOMER_CARD_UI">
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
          v-for="product in shownProducts"
          :key="product.id"
          :product="product"
          :branch-id="branch.id"
          :category-icon="categoryIcon(product.category_id)"
        />
      </div>
      <!-- Room for the floating cart bar so it never covers the last row. -->
      <div v-if="!cartStore.isEmpty" class="h-20 lg:hidden" aria-hidden="true" />
    </div>

    <!-- Desktop: the cart stays visible beside the catalog. -->
    <aside class="hidden lg:block">
      <UCard class="sticky top-[calc(var(--layout-header-height)+4.25rem)]" :ui="{ ...CUSTOMER_CARD_UI, body: `${CUSTOMER_CARD_UI.body} max-h-[calc(100vh-var(--layout-header-height)-9rem)] flex flex-col` }">
        <template #header>
          <p class="text-lg">{{ t('cart.title') }}</p>
        </template>
        <ShopCartPanel @checkout="navigateTo('/checkout')" />
      </UCard>
    </aside>

    <!-- Mobile: a sticky bar above the tab bar opens the cart. -->
    <div v-if="!cartStore.isEmpty" class="fixed inset-x-4 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-10 md:bottom-4 lg:hidden">
      <button
        type="button"
        class="flex w-full cursor-pointer items-center justify-between gap-3 rounded-full bg-linear-to-r from-(--color-brand-ink) to-(--color-brand-blue) py-2 pr-2 pl-2.5 text-white shadow-xl shadow-(--color-brand-blue)/30"
        data-cy="shop-mobile-cart"
        @click="() => { cartStore.drawerOpen = true }"
      >
        <!-- Count in a yellow chip, "View cart", then the total: what is in
        it, what tapping does, what it costs. -->
        <span class="flex items-center gap-2.5 text-sm font-medium">
          <span class="flex size-9 items-center justify-center rounded-full bg-(--color-brand-yellow) text-sm font-semibold text-(--color-brand-ink) tabular-nums">{{ cartStore.lineCount }}</span>
          {{ t('cart.view') }}
        </span>
        <span class="flex items-center gap-2.5">
          <span class="font-semibold tabular-nums">{{ currency(cartStore.total) }}</span>
          <span class="flex size-9 items-center justify-center rounded-full bg-white text-(--color-brand-ink)" aria-hidden="true">
            <UIcon name="material-symbols:arrow-forward" class="size-5" />
          </span>
        </span>
      </button>
    </div>
  </div>
  <div v-else class="flex flex-col gap-3" aria-busy="true" data-cy="shop-loading">
    <USkeleton class="h-8 w-48 rounded-lg" />
    <USkeleton class="h-10 w-full rounded-full" />
    <USkeleton v-for="n in 4" :key="n" class="h-28 w-full rounded-3xl" />
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { CUSTOMER_CARD_UI } from '~/constants/ui'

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
// Nothing chosen on this device: go straight to step 1, no need to wait for the branch list.
if (!branchStore.selectedId) navigateTo('/', { replace: true })
const { first_name, price_tier } = storeToRefs(useUserStore())
const greeting = computed(() => (first_name.value ? t('shop.greeting', { name: first_name.value }) : t('shop.greetingFallback')))

// Query-synced so a search/category survives a reload or back-button return.
const search = useQuerySyncedRef('search', '', 300)
const category = useQuerySyncedRef('category')

const products = ref<Product[]>([])
// Out of stock goes to the bottom; otherwise the server's order (stable sort).
const shownProducts = computed(() => [...products.value].sort((x, y) => Number(!x.in_stock) - Number(!y.in_stock)))
const loading = ref(true)

const categoryOptions = computed(() => catalogStore.categories.map(c => ({ value: String(c.id), label: c.name, icon: c.icon })))

// Fade the chips out (mask) on a side with more to scroll to.
const chipFade = computed(() => {
  const l = canScrollLeft.value ? '2.5rem' : '0px'
  const r = canScrollRight.value ? '2.5rem' : '0px'
  const mask = `linear-gradient(to right, transparent 0, #000 ${l}, #000 calc(100% - ${r}), transparent 100%)`
  return { maskImage: mask, WebkitMaskImage: mask }
})

const chipClass = (value: string) => [
  'flex min-h-11 shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-2 text-sm whitespace-nowrap transition-colors',
  category.value === value
    ? 'bg-linear-to-r from-(--color-brand-ink) to-(--color-brand-blue) text-white shadow-md shadow-(--color-brand-blue)/25'
    : 'bg-white/85 text-(--color-dark-gray) shadow-xs ring-1 ring-(--color-brand-blue)/8 hover:bg-white hover:text-(--color-primary)',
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
