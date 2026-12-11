<template>
  <div class="mx-auto max-w-xl">
    <!-- Centred at the profile page's width; back goes to the profile. -->
    <PageHeader :title="t('global.auth.changePasswordTitle')" @back="navigateTo('/account')" />

    <UCard :ui="isStaff ? GLASS_PANEL_UI : CUSTOMER_CARD_UI">
      <Form class="flex flex-col gap-3" @submit="submit">
        <InputPassword
          v-model="state.currentPassword"
          :label="t('global.auth.currentPasswordLabel')"
          :placeholder="t('global.auth.currentPasswordPlaceholder')"
          name="currentPassword"
          rules="required"
        />
        <InputPassword
          v-model="state.newPassword"
          :label="t('global.auth.newPasswordLabel')"
          :placeholder="t('global.auth.newPasswordPlaceholder')"
          name="newPassword"
          rules="required|min:8"
        />
        <InputPassword
          v-model="state.confirmPassword"
          :label="t('global.auth.confirmPasswordLabel')"
          :placeholder="t('global.auth.confirmPasswordPlaceholder')"
          name="confirmPassword"
          rules="required|confirmed:@newPassword"
        />

        <ButtonPrimary
          type="submit"
          class="mt-2"
          :pill="!isStaff"
          :loading="loading"
          :label="t('global.auth.updatePassword')"
        />
      </Form>
    </UCard>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { CUSTOMER_CARD_UI, GLASS_PANEL_UI } from '~/constants/ui'

const { t } = useI18n()
// Customers get the customer app's soft card and pill button; staff keep the glass panel.
const { isStaff } = storeToRefs(useUserStore())

useHead({ title: t('global.auth.changePasswordTitle') })

const { state, loading, submit } = useChangePasswordForm(() => {
  state.currentPassword = ''
  state.newPassword = ''
  state.confirmPassword = ''
  // The reset above already matches the (empty) initial snapshot, but
  // re-baseline explicitly so a successful change can never prompt.
  markClean()
})

// Stays on this page after a successful change (fields reset in place above,
// no logout/redirect) — so only a half-typed, unsubmitted password prompts.
const { markClean } = useUnsavedChangesGuard(() => state)
</script>
