<template>
  <!-- Profile: the customer's regular branch (สาขาประจำ). Saved on the account,
  so it follows them to a new phone; the home page lists it first. One tap on
  the row opens the list, one tap on a branch saves it. -->
  <div>
    <button
      type="button"
      class="flex w-full items-center justify-between gap-3 px-4 py-3 text-left"
      data-cy="account-regular-branch"
      @click="() => { open = true }"
    >
      <span class="text-(--color-gray)">{{ t('account.branch') }}</span>
      <span class="flex min-w-0 items-center gap-1 text-(--color-brand-ink)">
        <span class="truncate" data-cy="account-regular-branch-name">{{ current?.name ?? t('account.noBranch') }}</span>
        <UIcon name="material-symbols:chevron-right" class="size-5 shrink-0 text-(--color-gray)" aria-hidden="true" />
      </span>
    </button>

    <UModal v-model:open="open" :title="t('account.branchPick.title')" :description="t('account.branchPick.description')">
      <template #body>
        <ul class="flex flex-col gap-2">
          <li v-for="branch in branchStore.items" :key="branch.id">
            <button
              type="button"
              class="flex min-h-14 w-full items-center justify-between gap-3 rounded-2xl px-4 py-3 text-left text-base ring-1 transition"
              :class="branch.id === userStore.preferred_branch_id ? 'bg-(--color-primary-50) ring-2 ring-(--color-primary)' : 'bg-white ring-(--color-card-border) hover:ring-(--color-primary)'"
              :disabled="loading"
              :data-cy="`regular-branch-${branch.id}`"
              @click="save(branch.id)"
            >
              <span class="min-w-0">
                <span class="block font-medium text-(--color-brand-ink)">{{ branch.name }}</span>
                <span v-if="branch.address" class="block truncate text-sm text-(--color-gray)">{{ branch.address }}</span>
              </span>
              <UIcon v-if="branch.id === userStore.preferred_branch_id" name="material-symbols:check-circle" class="size-6 shrink-0 text-(--color-primary)" aria-hidden="true" />
            </button>
          </li>
        </ul>
        <ButtonPrimary
          v-if="userStore.preferred_branch_id"
          class="mt-3"
          cancel
          block
          :label="t('account.branchPick.clear')"
          :loading-auto="false"
          :disabled="loading"
          data-cy="regular-branch-clear"
          @click="save(null)"
        />
      </template>
    </UModal>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
const userStore = useUserStore()
const branchStore = useBranchStore()
const { success, error } = useNotify()
const { put, loading } = useMutateApi<User, { branch_id: number | null }>('/auth/preferred-branch')

const open = ref(false)
const current = computed(() => branchStore.items.find(b => b.id === userStore.preferred_branch_id) ?? null)

const save = async (id: number | null) => {
  try {
    const response = await put({ branch_id: id })
    userStore.setUser(response.data)
    // Ordering now starts at the regular branch too.
    if (id) branchStore.select(id)
    open.value = false
    success(t('account.branchPick.saved'))
  } catch (err) {
    error(getApiErrorMessage(err, t('global.genericError')))
  }
}
</script>
