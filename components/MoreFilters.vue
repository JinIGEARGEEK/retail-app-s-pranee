<template>
  <!-- Phones: the slotted (secondary) filters hide behind one clearly
  labelled button, with a badge counting the ones that are on so a hidden
  filter is never invisible. md+: always shown. The wrapper uses
  `display: contents`, so the slotted fields sit straight in the caller's
  own flex/grid row (same pattern as the Sales System's CrmMoreFilters). -->
  <div class="md:hidden">
    <UButton
      :label="expanded ? t('global.fewerFilters') : t('global.filters')"
      :icon="expanded ? 'material-symbols:expand-less' : 'material-symbols:tune'"
      color="primary"
      variant="outline"
      size="md"
      class="h-9 whitespace-nowrap"
      :class="pill ? 'rounded-full bg-white px-4 shadow-soft hover:bg-(--color-primary-50) active:bg-(--color-primary-100)' : 'rounded-lg'"
      :aria-expanded="expanded"
      data-cy="more-filters-toggle"
      @click="() => { expanded = !expanded }"
    >
      <template v-if="count > 0" #trailing>
        <span class="flex h-5 min-w-5 items-center justify-center rounded-full bg-(--color-primary) px-1.5 text-[11px] leading-none text-white tabular-nums">{{ count }}</span>
      </template>
    </UButton>
  </div>
  <div :class="expanded ? 'contents' : 'hidden md:contents'">
    <slot />
  </div>
</template>

<script setup lang="ts">
withDefaults(defineProps<{
  // How many of the slotted filters hold a non-default value.
  count?: number
  // Customer app style: a pill like the search and filter fields beside it.
  pill?: boolean
}>(), { count: 0, pill: false })

const { t } = useI18n()
const expanded = ref(false)
</script>
