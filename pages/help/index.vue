<template>
  <div class="mx-auto flex max-w-3xl flex-col gap-4">
    <div>
      <h2 class="text-xl font-medium">{{ t('help.heading') }}</h2>
      <p class="text-sm text-(--color-gray)">{{ t('help.description') }}</p>
    </div>

    <section
      v-for="(job, i) in JOBS"
      :key="job.key"
      class="rounded-xl bg-white p-4 ring ring-(--color-card-border) sm:p-5"
      :data-cy="`help-${job.key}`"
    >
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h3 class="flex items-center gap-3 text-lg font-medium">
          <span class="flex size-8 shrink-0 items-center justify-center rounded-full bg-(--color-primary) text-sm text-white">{{ i + 1 }}</span>
          {{ t(`help.jobs.${job.key}.title`) }}
        </h3>
        <UButton :to="job.to" size="sm" variant="soft" color="primary" :label="t('help.open', { page: t(`help.jobs.${job.key}.page`) })" />
      </div>
      <ol class="mt-3 flex flex-col gap-2 pl-11">
        <li v-for="(step, n) in steps(job.key)" :key="n" class="list-decimal text-(--color-dark-gray) marker:text-(--color-gray)">{{ step }}</li>
      </ol>
    </section>

    <section class="rounded-xl bg-(--color-light-gray-1) p-4 sm:p-5" data-cy="help-tips">
      <h3 class="text-lg font-medium">{{ t('help.tipsTitle') }}</h3>
      <ul class="mt-2 flex flex-col gap-2">
        <li v-for="(tip, n) in tips" :key="n" class="text-(--color-dark-gray)">{{ tip }}</li>
      </ul>
    </section>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

// Staff quick guide: the three jobs that make up most of a shift, in plain steps, each with a link to the page it is about. Static.
const { t, tm, rt } = useI18n()
useHead({ title: t('help.pageTitle') })

const JOBS = [
  { key: 'slips', to: '/payments?state=to_check' },
  { key: 'orders', to: '/orders' },
  { key: 'delivery', to: '/orders' },
] as const

const list = (key: string) => (tm(key) as unknown[]).map(m => rt(m as Parameters<typeof rt>[0]))
const steps = (job: string) => list(`help.jobs.${job}.steps`)
const tips = computed(() => list('help.tips'))
</script>
