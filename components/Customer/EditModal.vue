<template>
  <UModal :open="open" :title="t('customers.edit.title')" :description="t('customers.edit.description')" @update:open="guardedClose">
    <template #body>
      <Form id="customer-edit-form" @submit="onSubmit">
        <div class="grid gap-4 sm:grid-cols-2">
          <InputText v-model="form.first_name" :label="t('customers.edit.firstName')" name="first_name" rules="required|max:60" data-cy="customer-edit-first-name" />
          <InputText v-model="form.last_name" :label="t('customers.edit.lastName')" name="last_name" rules="required|max:60" data-cy="customer-edit-last-name" />
          <InputText v-model="form.tel" :label="t('customers.edit.tel')" name="tel" type="tel" inputmode="tel" rules="required|phone" data-cy="customer-edit-tel" />
          <InputText v-model="form.email" :label="t('customers.edit.email')" name="email" type="email" rules="required|email" data-cy="customer-edit-email" />
        </div>
        <p v-if="emailChanged" class="mt-3 flex gap-2 text-xs text-(--color-gray)" data-cy="customer-edit-email-hint">
          <UIcon name="material-symbols:info-outline" class="size-4 shrink-0" aria-hidden="true" />
          {{ t('customers.edit.emailHint') }}
        </p>
      </Form>
    </template>
    <template #footer>
      <div class="grid w-full grid-cols-2 gap-3">
        <ButtonPrimary cancel block :label="t('customers.edit.cancel')" :loading-auto="false" @click="guardedClose(false)" />
        <ButtonPrimary type="submit" form="customer-edit-form" block :label="t('customers.edit.save')" :loading="saving" :loading-auto="false" data-cy="customer-edit-save" />
      </div>
    </template>
  </UModal>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { SubmissionContext } from 'vee-validate'
import LeaveConfirmModal from '~/components/LeaveConfirmModal.vue'

// Staff → correct a customer's name, phone or sign-in email (e.g. they
// called in with a new number). Past orders keep the contact they were
// placed with; edit those on the order itself.
const props = defineProps<{ customer: CustomerDetail }>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ saved: [customer: CustomerDetail] }>()

const { t } = useI18n()
const { success, error } = useNotify()
const showFieldErrors = useApiFieldErrors()
const customersStore = useCustomersStore()
const overlay = useOverlay()

const fromCustomer = (c: CustomerDetail): CustomerProfilePayload => ({
  first_name: c.first_name,
  last_name: c.last_name,
  tel: c.tel,
  email: c.email,
})
const form = reactive(fromCustomer(props.customer))
let snapshot = JSON.stringify(form)
const saving = ref(false)
const emailChanged = computed(() => form.email.trim().toLowerCase() !== props.customer.email.toLowerCase())

watch(open, (value) => {
  if (!value) return
  Object.assign(form, fromCustomer(props.customer))
  snapshot = JSON.stringify(form)
})

const guardedClose = async (value: boolean) => {
  if (value || saving.value || JSON.stringify(form) === snapshot) {
    open.value = value
    return
  }
  const leave = await overlay.create(LeaveConfirmModal, { destroyOnClose: true }).open().result
  if (leave === true) open.value = false
}

const onSubmit = async (values: Record<string, unknown>, context: SubmissionContext) => {
  if (saving.value) return
  saving.value = true
  try {
    const saved = await customersStore.updateProfile(props.customer.id, {
      first_name: form.first_name.trim(),
      last_name: form.last_name.trim(),
      tel: form.tel.replace(/\D/g, ''),
      email: form.email.trim(),
    })
    emit('saved', saved)
    open.value = false
    success(t('customers.edit.saved', { name: saved.first_name }))
  } catch (err) {
    if (!showFieldErrors(err, context.setErrors, values)) error(getApiErrorMessage(err, t('global.genericError')))
  } finally {
    saving.value = false
  }
}
</script>
