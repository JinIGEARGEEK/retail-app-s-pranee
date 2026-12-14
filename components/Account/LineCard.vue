<template>
  <!-- Profile: the LINE account linked for LINE Login and order updates on
  LINE. Link goes through LINE (useLineLogin, mode 'link'); unlinking asks
  first, and needs a password on the account (else it couldn't sign in). -->
  <UCard v-if="enabled" :ui="{ body: 'p-4 sm:p-4' }" data-cy="account-line">
    <div class="flex items-center gap-3">
      <img v-if="line?.picture_url" :src="line.picture_url" alt="" class="size-10 shrink-0 rounded-full object-cover">
      <span
        v-else
        class="flex size-10 shrink-0 items-center justify-center rounded-full font-medium"
        :class="line ? 'bg-[#06C755] text-white' : 'bg-(--color-light-gray-2) text-(--color-gray)'"
      >{{ line ? line.display_name.charAt(0) : 'L' }}</span>
      <div class="min-w-0 flex-1">
        <p class="font-medium">{{ t('account.line.title') }}</p>
        <p class="text-sm text-(--color-gray)" data-cy="account-line-status">
          {{ line ? t('account.line.linked', { name: line.display_name }) : t('account.line.notLinked') }}
        </p>
      </div>
      <ButtonPrimary
        v-if="line"
        outline
        color="error"
        small
        :label="t('account.line.unlink')"
        :loading-auto="false"
        data-cy="account-line-unlink"
        @click="askUnlink"
      />
      <AuthLineButton v-else class="w-auto! px-4" mode="link" :label="t('account.line.link')" data-cy="account-line-link" />
    </div>

    <UModal v-model:open="confirmOpen" :title="t('account.line.unlinkTitle')" :description="t('account.line.unlinkDescription')">
      <template #footer>
        <div class="grid w-full grid-cols-2 gap-3">
          <ButtonPrimary cancel block :label="t('global.confirmDeleteModal.cancel')" :loading-auto="false" @click="confirmOpen = false" />
          <ButtonPrimary color="error" block :loading="loading" :label="t('account.line.unlink')" data-cy="account-line-unlink-confirm" @click="unlink" />
        </div>
      </template>
    </UModal>
  </UCard>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
const userStore = useUserStore()
const { line, has_password: hasPassword } = storeToRefs(userStore)
const { enabled } = useLineLogin()
const { success, error } = useNotify()
const { delete: remove, loading } = useMutateApi<User, never>('/auth/line/link')

const confirmOpen = ref(false)

const askUnlink = () => {
  if (!hasPassword.value) {
    error(t('global.auth.line.passwordRequired'))
    return
  }
  confirmOpen.value = true
}

const unlink = async () => {
  try {
    const response = await remove()
    userStore.setUser(response.data)
    confirmOpen.value = false
    success(t('global.auth.line.unlinkSuccess'))
  } catch (err) {
    error(getApiErrorCode(err) === 'PASSWORD_REQUIRED' ? t('global.auth.line.passwordRequired') : getApiErrorMessage(err, t('global.genericError')))
  }
}
</script>
