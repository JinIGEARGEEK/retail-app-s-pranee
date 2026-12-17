<template>
  <div class="mx-auto flex max-w-xl flex-col gap-4">
    <h2 class="text-xl font-medium">{{ t('account.heading') }}</h2>

    <div class="flex items-center gap-4 rounded-xl bg-white p-4 ring ring-(--color-card-border)" data-cy="account-summary">
      <span class="flex size-14 shrink-0 items-center justify-center rounded-full bg-(--color-brand-blue) text-lg text-white">
        {{ initials }}
      </span>
      <div class="min-w-0">
        <p class="truncate text-lg font-medium">{{ userStore.fullName || t('layout.user.defaultName') }}</p>
        <UBadge v-if="!userStore.isStaff && userStore.price_tier === 'contractor'" color="primary" variant="subtle" size="sm" icon="material-symbols:engineering-outline" data-cy="account-contractor">
          {{ t('global.priceTier.contractor') }}
        </UBadge>
        <UBadge :color="userStore.isStaff ? 'secondary' : 'primary'" variant="subtle" size="sm">{{ roleLabel(userStore.role) }}</UBadge>
      </div>
    </div>

    <UCard :ui="{ body: 'p-0 sm:p-0' }">
      <dl class="divide-y divide-(--color-light-gray-2)">
        <div class="flex items-center justify-between gap-3 px-4 py-3">
          <dt class="text-(--color-gray)">{{ t('account.email') }}</dt>
          <dd class="truncate">{{ userStore.email }}</dd>
        </div>
        <div class="flex items-center justify-between gap-3 px-4 py-3">
          <dt class="text-(--color-gray)">{{ t('account.tel') }}</dt>
          <dd>{{ userStore.tel ? phoneFormat(userStore.tel) : '-' }}</dd>
        </div>
        <div v-if="!userStore.isStaff" class="flex items-center justify-between gap-3 px-4 py-3">
          <dt class="text-(--color-gray)">{{ t('account.branch') }}</dt>
          <dd class="truncate">{{ branchStore.selected?.name ?? t('account.noBranch') }}</dd>
        </div>
      </dl>
    </UCard>

    <AccountLineCard v-if="!userStore.isStaff" />

    <UCard :ui="{ body: 'p-0 sm:p-0' }">
      <ul class="divide-y divide-(--color-light-gray-2)">
        <li v-if="!userStore.isStaff">
          <NuxtLink to="/orders" class="account-row">
            <UIcon name="material-symbols:receipt-long-outline" class="size-5 text-(--color-primary)" />
            <span class="flex-1">{{ t('account.myOrders') }}</span>
            <UIcon name="material-symbols:chevron-right" class="size-5 text-(--color-gray)" />
          </NuxtLink>
        </li>
        <li v-if="!userStore.isStaff">
          <NuxtLink to="/" class="account-row">
            <UIcon name="material-symbols:storefront-outline" class="size-5 text-(--color-primary)" />
            <span class="flex-1">{{ t('layout.chooseBranch') }}</span>
            <UIcon name="material-symbols:chevron-right" class="size-5 text-(--color-gray)" />
          </NuxtLink>
        </li>
        <li v-if="userStore.isStaff">
          <NuxtLink to="/help" class="account-row" data-cy="account-help">
            <UIcon name="material-symbols:help-outline" class="size-5 text-(--color-primary)" />
            <span class="flex-1">{{ t('layout.nav.help') }}</span>
            <UIcon name="material-symbols:chevron-right" class="size-5 text-(--color-gray)" />
          </NuxtLink>
        </li>
        <li v-if="userStore.isStaff">
          <NuxtLink to="/roadmap" class="account-row" data-cy="account-roadmap">
            <UIcon name="material-symbols:route" class="size-5 text-(--color-primary)" />
            <span class="flex-1">{{ t('layout.nav.roadmap') }}</span>
            <UIcon name="material-symbols:chevron-right" class="size-5 text-(--color-gray)" />
          </NuxtLink>
        </li>
        <li v-if="userStore.isStaff" class="md:hidden">
          <NuxtLink to="/customers" class="account-row" data-cy="account-customers">
            <UIcon name="material-symbols:group-outline" class="size-5 text-(--color-primary)" />
            <span class="flex-1">{{ t('layout.nav.customers') }}</span>
            <UIcon name="material-symbols:chevron-right" class="size-5 text-(--color-gray)" />
          </NuxtLink>
        </li>
        <li v-if="userStore.isAdmin" class="md:hidden">
          <NuxtLink to="/branches" class="account-row" data-cy="account-branches">
            <UIcon name="material-symbols:store-outline" class="size-5 text-(--color-primary)" />
            <span class="flex-1">{{ t('layout.nav.branches') }}</span>
            <UIcon name="material-symbols:chevron-right" class="size-5 text-(--color-gray)" />
          </NuxtLink>
        </li>
        <li v-if="userStore.isAdmin" class="md:hidden">
          <NuxtLink to="/staff" class="account-row" data-cy="account-staff">
            <UIcon name="material-symbols:badge-outline" class="size-5 text-(--color-primary)" />
            <span class="flex-1">{{ t('layout.nav.staff') }}</span>
            <UIcon name="material-symbols:chevron-right" class="size-5 text-(--color-gray)" />
          </NuxtLink>
        </li>
        <li>
          <NuxtLink to="/account/change-password" class="account-row" data-cy="account-change-password">
            <UIcon name="material-symbols:lock-reset" class="size-5 text-(--color-primary)" />
            <span class="flex-1">
              {{ userStore.has_password ? t('account.changePassword') : t('account.setPassword') }}
              <span v-if="!userStore.has_password" class="block text-xs text-(--color-gray)">{{ t('account.setPasswordHint') }}</span>
            </span>
            <UIcon name="material-symbols:chevron-right" class="size-5 text-(--color-gray)" />
          </NuxtLink>
        </li>
      </ul>
    </UCard>

    <ButtonPrimary
      outline
      color="error"
      block
      class="min-h-11"
      icon="material-symbols:logout"
      :label="t('account.logout')"
      :loading-auto="false"
      data-cy="account-logout"
      @click="logout()"
    />
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
useHead({ title: t('account.pageTitle') })

const userStore = useUserStore()
const branchStore = useBranchStore()
const { logout } = useAuth()
const { phoneFormat } = useFormatter()
const { roleLabel } = useRole()

const initials = computed(() => nameInitials(userStore.first_name, userStore.last_name))

onMounted(() => {
  if (!userStore.isStaff) branchStore.ensureLoaded().catch(() => {})
})
</script>

<style scoped>
.account-row {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.875rem 1rem;
  transition: background-color 0.15s ease;
}

a.account-row:hover,
a.account-row:focus-visible {
  background-color: var(--color-light-gray-1);
  outline: none;
}
</style>
