<template>
  <div class="mx-auto flex max-w-5xl flex-col gap-4">
    <div>
      <h2 class="text-xl font-medium">{{ t('roadmap.heading') }}</h2>
      <p class="text-sm text-(--color-gray)">{{ t('roadmap.description') }}</p>
    </div>

    <div class="grid gap-3 md:grid-cols-3">
      <section
        v-for="col in COLUMNS"
        :key="col.key"
        class="flex flex-col gap-3 rounded-xl p-4 ring sm:p-5"
        :class="col.box"
        :data-cy="`roadmap-${col.key}`"
      >
        <h3 class="text-lg font-medium">{{ t(`roadmap.columns.${col.key}.title`) }}</h3>
        <ul class="flex flex-col gap-2.5">
          <li v-for="(item, n) in items(col.key)" :key="n" class="flex gap-2 text-(--color-dark-gray)">
            <span class="mt-2 size-2 shrink-0 rounded-full" :class="col.dot" aria-hidden="true" />
            <span>{{ item }}</span>
          </li>
        </ul>
      </section>
    </div>

    <section class="rounded-xl bg-white p-4 ring ring-(--color-card-border) sm:p-5" data-cy="roadmap-scale">
      <h3 class="text-lg font-medium">{{ t('roadmap.scale.title') }}</h3>
      <p class="mt-1 text-(--color-dark-gray)">{{ t('roadmap.scale.body') }}</p>
    </section>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

// Where the system goes next: three columns, now / to go live / to grow. Static, written for the owners.
const { t, tm, rt } = useI18n()
useHead({ title: t('roadmap.pageTitle') })

const COLUMNS = [
  { key: 'now', box: 'bg-white ring-(--color-card-border)', dot: 'bg-green-600' },
  { key: 'live', box: 'bg-(--color-light-gray-1) ring-(--color-card-border)', dot: 'bg-(--color-primary)' },
  { key: 'grow', box: 'bg-white ring-(--color-card-border)', dot: 'bg-(--color-brand-orange)' },
] as const

const items = (col: string) => (tm(`roadmap.columns.${col}.items`) as unknown[]).map(m => rt(m as Parameters<typeof rt>[0]))
</script>
