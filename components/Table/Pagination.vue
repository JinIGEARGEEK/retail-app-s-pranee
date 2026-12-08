<template>
  <!-- Below the table card, on the page background. Left: which rows
  these are and how many per page. Right: numbered pages, always 7 slots so
  the bar doesn't jump: "1 2 3 4 5 … 10" at the start, "1 … 4 5 6 … 10" in
  the middle, "1 … 6 7 8 9 10" at the end. Wraps onto two lines on a
  phone. -->
  <div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
    <div class="flex flex-wrap items-center gap-3 text-sm text-(--color-dark-gray)">
      <span class="tabular-nums" data-cy="pagination-range">{{ rangeText }}</span>
      <USelect
        v-model="perPage"
        :items="perPageItems"
        :aria-label="$t('global.table.pagination.rowPerPage')"
        size="sm"
        class="w-28 bg-white"
        @update:model-value="emit('changePerPage', $event)"
      />
    </div>

    <nav
      v-if="props.totalPage > 1"
      class="flex items-center gap-1"
      :aria-label="$t('global.table.pagination.label')"
      data-cy="pagination"
    >
      <button
        type="button"
        :aria-label="$t('global.previous')"
        :disabled="disabledChevronLeft"
        data-cy="pagination-prev"
        :class="[NAV_BUTTON, disabledChevronLeft ? 'cursor-default text-(--color-light-gray-2)' : 'cursor-pointer text-(--color-dark-gray) hover:bg-white']"
        @click="goTo(currentPage - 1)"
      >
        <UIcon name="material-symbols:chevron-left" class="size-5" aria-hidden="true" />
      </button>
      <template v-for="(slot, i) in pageSlots" :key="slot === 'gap' ? `gap-${i}` : slot">
        <span v-if="slot === 'gap'" class="w-6 text-center text-sm text-(--color-gray) select-none" aria-hidden="true">…</span>
        <button
          v-else
          type="button"
          :aria-label="$t('global.table.pagination.page', { page: slot })"
          :aria-current="slot === currentPage ? 'page' : undefined"
          :data-cy="`pagination-page-${slot}`"
          :class="[NAV_BUTTON, 'min-w-8 px-1.5 text-sm tabular-nums', slot === currentPage
            ? 'cursor-default bg-white font-semibold text-(--color-primary) shadow-xs ring-1 ring-(--color-light-gray-2)'
            : 'cursor-pointer text-(--color-dark-gray) hover:bg-white hover:text-(--color-black)']"
          @click="goTo(slot)"
        >
          {{ slot }}
        </button>
      </template>
      <button
        type="button"
        :aria-label="$t('global.next')"
        :disabled="disabledChevronRight"
        data-cy="pagination-next"
        :class="[NAV_BUTTON, disabledChevronRight ? 'cursor-default text-(--color-light-gray-2)' : 'cursor-pointer text-(--color-dark-gray) hover:bg-white']"
        @click="goTo(currentPage + 1)"
      >
        <UIcon name="material-symbols:chevron-right" class="size-5" aria-hidden="true" />
      </button>
    </nav>
  </div>
</template>

<script setup lang="ts">
const props = defineProps({
  page: {
    type: Number,
    default: 0,
  },
  total: {
    type: Number,
    default: 0,
  },
  totalPage: {
    type: Number,
    default: 1,
  },
  perPage: {
    type: Number,
    default: 10,
  },
})

const currentPage = ref(props.page)
const perPage = ref(props.perPage)
const perPageOptions = ref([10, 50, 100])

// Remembers the user's last-chosen page size across sessions so a table
// doesn't reset to 10 rows every time they come back — falls back silently
// if localStorage is unavailable (private mode, etc). Namespaced by route
// path: this component is mounted by ~30 different tables across the app
// (Leads, Deals, Contacts, admin panels, reports, ...), and a single shared
// key would mean picking "100 rows" on one table silently forced every
// other table in the app to 100 rows too.
const PER_PAGE_STORAGE_KEY = `table-per-page:${useRoute().path}`

onMounted(() => {
  try {
    const stored = Number(localStorage.getItem(PER_PAGE_STORAGE_KEY))
    if (stored && perPageOptions.value.includes(stored) && stored !== props.perPage) {
      perPage.value = stored
      emit('changePerPage', stored)
    }
  } catch {
    // localStorage unavailable — just use the default perPage prop.
  }
})

watch(
  () => props.page,
  (value) => {
    currentPage.value = value
  },
)

watch(
  () => props.perPage,
  (value) => {
    perPage.value = value
    try {
      localStorage.setItem(PER_PAGE_STORAGE_KEY, String(value))
    } catch {
      // Ignore — persistence is a convenience, not a requirement.
    }
  },
)

const emit = defineEmits(['changePage', 'changePerPage'])

const disabledChevronLeft = computed(() => {
  return currentPage.value === 1
})

const disabledChevronRight = computed(() => {
  return currentPage.value === props.totalPage
})

const startItem = computed(() => {
  return (currentPage.value - 1) * perPage.value + 1
})

const endItem = computed(() => {
  return Math.min(currentPage.value * perPage.value, props.total)
})

const { t } = useI18n()
const { numberFormat } = useFormatter()
const perPageItems = computed(() => perPageOptions.value.map(size => ({ label: t('global.table.pagination.perPageOption', { size }), value: size })))
const rangeText = computed(() => t('global.table.pagination.range', {
  from: numberFormat(props.total ? startItem.value : 0),
  to: numberFormat(endItem.value),
  total: numberFormat(props.total),
}))

const NAV_BUTTON = 'flex h-8 min-w-8 items-center justify-center rounded-lg transition-colors focus-visible:outline-2 focus-visible:outline-(--color-primary)'

// Page numbers with "gap" for the skipped runs: all of them up to 7 pages,
// otherwise always 7 slots (first, last, and the current page's
// neighbourhood).
const pageSlots = computed<(number | 'gap')[]>(() => {
  const last = props.totalPage
  const p = currentPage.value
  const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i)
  if (last <= 7) return range(1, last)
  if (p <= 4) return [...range(1, 5), 'gap', last]
  if (p >= last - 3) return [1, 'gap', ...range(last - 4, last)]
  return [1, 'gap', p - 1, p, p + 1, 'gap', last]
})

const goTo = (page: number) => {
  const value = Math.min(Math.max(page, 1), props.totalPage)
  if (value === currentPage.value) return
  currentPage.value = value
  emit('changePage', value)
}
</script>
