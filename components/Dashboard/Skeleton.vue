<template>
  <!-- The dashboard's own shape while the report loads: white cards with
  pulsing bars (the page background is nearly the skeleton colour, so bare
  skeletons were invisible). -->
  <div class="flex flex-col gap-4" aria-busy="true" :aria-label="t('dashboard.loading')" data-cy="dashboard-skeleton">
    <div class="grid grid-cols-2 gap-3 xl:grid-cols-4">
      <div v-for="n in 4" :key="n" class="flex h-28 flex-col justify-center gap-3 rounded-xl bg-white px-4 ring ring-(--color-card-border)">
        <USkeleton class="h-4 w-24 rounded-md" />
        <USkeleton class="h-6 w-32 rounded-md" />
        <USkeleton class="h-3 w-20 rounded-md" />
      </div>
    </div>
    <div class="grid grid-cols-2 gap-3 lg:grid-cols-3">
      <div v-for="n in 3" :key="n" class="flex h-28 flex-col justify-center gap-3 rounded-xl bg-white px-4 ring ring-(--color-card-border)" :class="{ 'col-span-2 lg:col-span-1': n === 3 }">
        <USkeleton class="h-4 w-24 rounded-md" />
        <USkeleton class="h-6 w-32 rounded-md" />
        <USkeleton class="h-3 w-20 rounded-md" />
      </div>
    </div>
    <USkeleton class="h-9 w-56 rounded-lg" />
    <div class="rounded-xl bg-white p-4 ring ring-(--color-card-border)">
      <USkeleton class="mb-4 h-5 w-40 rounded-md" />
      <USkeleton class="h-56 w-full rounded-lg" />
    </div>
    <div class="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
      <div v-for="n in 2" :key="n" class="flex flex-col gap-4 rounded-xl bg-white p-4 ring ring-(--color-card-border)">
        <USkeleton class="h-5 w-40 rounded-md" />
        <USkeleton v-for="m in 4" :key="m" class="h-4 w-full rounded-md" />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
</script>
