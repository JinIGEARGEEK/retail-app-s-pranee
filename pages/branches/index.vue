<template>
  <div>
    <div class="mb-4 flex flex-wrap items-center justify-between gap-2">
      <div>
        <h2 class="text-xl font-medium">{{ t('branches.manage.heading') }}</h2>
        <p class="text-sm text-(--color-gray)">{{ t('branches.manage.description') }}</p>
      </div>
      <ButtonPrimary icon="material-symbols:add" :label="t('branches.manage.add')" to="/branches/new" :loading-auto="false" data-cy="branches-add" />
    </div>

    <div v-if="loading" class="grid gap-4 md:grid-cols-2">
      <USkeleton v-for="n in 2" :key="n" class="h-64 rounded-xl" />
    </div>

    <TableEmpty
      v-else-if="!branchStore.items.length"
      :title="t('branches.manage.emptyTitle')"
      :description="t('branches.manage.emptyDescription')"
      icon="material-symbols:store-outline"
      :action-label="t('branches.manage.add')"
      action-to="/branches/new"
    />

    <div v-else class="grid gap-4 md:grid-cols-2">
      <article
        v-for="branch in branchStore.items"
        :key="branch.id"
        class="flex flex-col overflow-hidden rounded-xl bg-white ring ring-(--color-card-border)"
        :class="{ 'opacity-75': !branch.is_active }"
        :data-cy="`branch-card-${branch.id}`"
      >
        <header class="flex items-start gap-3 border-b border-(--color-light-gray-2) px-4 py-3.5">
          <span
            class="flex size-10 shrink-0 items-center justify-center rounded-lg"
            :class="branch.is_active ? 'bg-(--color-brand-blue) text-(--color-brand-yellow)' : 'bg-(--color-light-gray-1) text-(--color-gray)'"
          >
            <UIcon name="material-symbols:storefront" class="size-5" />
          </span>
          <div class="min-w-0 flex-1">
            <p class="truncate font-medium">{{ branch.name }}</p>
            <span class="mt-1 inline-flex items-center rounded bg-(--color-light-gray-1) px-1.5 py-0.5 text-[11px] leading-none tracking-wide text-(--color-dark-gray) ring ring-(--color-light-gray-2)">
              {{ branch.code }}
            </span>
          </div>
          <UBadge
            :color="activeStatusColor(branch.is_active)"
            variant="subtle"
            size="sm"
            class="shrink-0"
            :data-cy="`branch-status-${branch.id}`"
          >
            {{ branch.is_active ? t('branches.manage.open') : t('branches.manage.closed') }}
          </UBadge>
        </header>

        <dl class="grid flex-1 gap-2.5 px-4 py-3.5 text-sm">
          <div class="flex gap-2.5">
            <dt class="sr-only">{{ t('branches.manage.form.fields.address') }}</dt>
            <UIcon name="material-symbols:location-on-outline" class="mt-0.5 size-4 shrink-0 text-(--color-gray)" aria-hidden="true" />
            <dd class="min-w-0">
              {{ branch.address }}
              <a v-if="branch.map_url" :href="branch.map_url" target="_blank" rel="noopener" class="ml-1 text-(--color-primary) underline">{{ t('branches.manage.map') }}</a>
            </dd>
          </div>
          <div class="flex gap-2.5">
            <dt class="sr-only">{{ t('branches.manage.form.fields.tel') }}</dt>
            <UIcon name="material-symbols:call-outline" class="mt-0.5 size-4 shrink-0 text-(--color-gray)" aria-hidden="true" />
            <dd>{{ branch.tel }}</dd>
          </div>
          <div class="flex gap-2.5">
            <dt class="sr-only">{{ t('branches.manage.form.sections.hours') }}</dt>
            <UIcon name="material-symbols:schedule-outline" class="mt-0.5 size-4 shrink-0 text-(--color-gray)" aria-hidden="true" />
            <dd :data-cy="`branch-hours-${branch.id}`">
              <p v-for="line in summaryLines(branch.opening_hours)" :key="line">{{ line }}</p>
            </dd>
          </div>
          <div class="mt-1 rounded-lg bg-(--color-light-gray-1) px-3 py-2.5">
            <dt class="text-xs text-(--color-gray)">{{ t('branches.manage.payTo') }}</dt>
            <dd class="mt-0.5">
              <p>{{ branch.payment.bank_name }} · <span class="tabular-nums">{{ branch.payment.account_number }}</span></p>
              <p class="text-xs text-(--color-gray)">
                {{ branch.payment.account_name }}
                <template v-if="branch.payment.promptpay_id"> · {{ t('branches.manage.promptpay', { id: branch.payment.promptpay_id }) }}</template>
              </p>
            </dd>
          </div>
        </dl>

        <footer class="flex gap-2 border-t border-(--color-light-gray-2) px-4 py-3">
          <ButtonPrimary
            small
            outline
            icon="material-symbols:receipt-long-outline"
            :label="t('branches.manage.viewOrders')"
            :to="{ path: '/orders', query: { branch: String(branch.id) } }"
            :loading-auto="false"
          />
          <ButtonPrimary
            small
            class="ml-auto"
            icon="material-symbols:edit-outline"
            :label="t('branches.manage.edit')"
            :to="`/branches/${branch.id}`"
            :loading-auto="false"
            :data-cy="`branch-edit-${branch.id}`"
          />
        </footer>
      </article>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

// Staff: every branch, open or closed, with what customers see of it.
const { t } = useI18n()

definePageMeta({ adminOnly: true })
useHead({ title: t('branches.manage.pageTitle') })

const { activeStatusColor } = useActiveStatusBadge()
const { summaryLines } = useOpeningHours()
const { notifyApiError } = useApiErrorNotifier()
const branchStore = useBranchStore()
const loading = ref(!branchStore.loaded)

onMounted(async () => {
  try {
    // Always refetch: the list may be a customer-scoped one from before.
    await branchStore.fetchAll()
  } catch (err) {
    notifyApiError(err)
  } finally {
    loading.value = false
  }
})
</script>
