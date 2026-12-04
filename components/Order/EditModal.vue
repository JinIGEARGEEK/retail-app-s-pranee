<template>
  <UModal
    :open="open"
    :title="t('orders.edit.title', { number: order.number })"
    :description="t('orders.edit.description')"
    :ui="{ content: 'max-h-[80vh]' }"
    @update:open="guardedClose"
  >
    <template #body>
      <Form id="order-edit-form" @submit="onSubmit">
        <div class="grid gap-4 sm:grid-cols-2">
          <InputText v-model="form.contact_name" :label="t('orders.edit.contactName')" name="contact_name" rules="required|max:120" data-cy="order-edit-contact-name" />
          <InputText v-model="form.contact_tel" :label="t('orders.edit.contactTel')" name="contact_tel" type="tel" inputmode="tel" rules="required|phone" data-cy="order-edit-contact-tel" />
          <InputTextarea
            v-if="order.fulfillment === 'delivery'"
            v-model="form.delivery_address"
            class="sm:col-span-2"
            :label="t('orders.edit.deliveryAddress')"
            name="delivery_address"
            rules="required|max:300"
            rows="3"
            data-cy="order-edit-address"
          />
          <div class="sm:col-span-2">
            <InputDatePicker
              v-model="form.preferred_date"
              :label="order.fulfillment === 'delivery' ? t('orders.edit.deliveryDate') : t('orders.edit.pickupDate')"
              name="preferred_date"
              :rules="form.preferred_date !== (order.preferred_date ?? '') ? 'not_past_date' : ''"
              class="sm:max-w-xs"
              :is-date-unavailable="closedOn"
              data-cy="order-edit-date"
            />
            <UButton
              v-if="form.preferred_date"
              variant="link"
              color="neutral"
              size="xs"
              class="mt-1 px-0"
              :label="t('orders.edit.clearDate')"
              data-cy="order-edit-date-clear"
              @click="() => { form.preferred_date = '' }"
            />
          </div>
          <InputTextarea
            v-model="form.note"
            class="sm:col-span-2"
            :label="t('orders.edit.note')"
            name="note"
            rules="max:500"
            rows="2"
            data-cy="order-edit-note"
          />
        </div>

        <!-- Full tax invoice: fix a typo, add one the customer forgot, or drop it. -->
        <div class="mt-4 rounded-lg ring ring-(--color-light-gray-2)" :class="form.wantTaxInvoice ? 'bg-(--color-light-gray-1)/50' : ''">
          <label class="flex cursor-pointer items-start gap-3 p-3.5">
            <UCheckbox v-model="form.wantTaxInvoice" class="mt-0.5" data-cy="order-edit-tax-invoice" />
            <span>
              <span class="block text-sm">{{ t('orders.edit.taxInvoice') }}</span>
              <span class="block text-xs text-(--color-gray)">{{ t('orders.edit.taxInvoiceHint') }}</span>
            </span>
          </label>
          <div v-if="form.wantTaxInvoice" class="grid gap-4 px-3.5 pb-3.5 sm:grid-cols-2">
            <InputText v-model="form.tax.name" class="sm:col-span-2" :label="t('checkout.taxInvoice.name')" name="tax_invoice.name" rules="required|max:120" data-cy="order-edit-tax-name" />
            <InputText v-model="form.tax.tax_id" :label="t('checkout.taxInvoice.taxId')" name="tax_invoice.tax_id" rules="required|tax_id" inputmode="numeric" maxlength="13" data-cy="order-edit-tax-id" />
            <InputText v-model="form.tax.branch_label" :label="t('checkout.taxInvoice.branchLabel')" :placeholder="t('checkout.taxInvoice.branchLabelPlaceholder')" name="tax_invoice.branch_label" data-cy="order-edit-tax-branch" />
            <InputTextarea v-model="form.tax.address" class="sm:col-span-2" :label="t('checkout.taxInvoice.address')" name="tax_invoice.address" rules="required|max:300" rows="2" data-cy="order-edit-tax-address" />
          </div>
        </div>

        <p class="mt-4 flex gap-2 text-xs text-(--color-gray)">
          <UIcon name="material-symbols:info-outline" class="size-4 shrink-0" aria-hidden="true" />
          {{ t('orders.edit.itemsHint') }}
        </p>
      </Form>
    </template>
    <template #footer>
      <div class="grid w-full grid-cols-2 gap-3">
        <ButtonPrimary cancel block :label="t('orders.edit.cancel')" :loading-auto="false" @click="guardedClose(false)" />
        <ButtonPrimary type="submit" form="order-edit-form" block :label="t('orders.edit.save')" :loading="saving" :loading-auto="false" data-cy="order-edit-save" />
      </div>
    </template>
  </UModal>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { SubmissionContext } from 'vee-validate'
import LeaveConfirmModal from '~/components/LeaveConfirmModal.vue'
import { isOpenOnDate } from '~/composables/utils/useOpeningHours'

// Staff → fix an order's details after it was placed: contact, delivery
// address, date, the customer's note and the tax-invoice details. Items,
// prices and how it's received are not editable (the customer already paid
// that amount) — cancel and re-order for those.
const props = defineProps<{ order: Order, branch: Branch | null }>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ saved: [order: Order] }>()

const { t } = useI18n()
const { success, error } = useNotify()
const showFieldErrors = useApiFieldErrors()
const ordersStore = useOrdersStore()
const overlay = useOverlay()

const fromOrder = (o: Order) => ({
  contact_name: o.contact_name,
  contact_tel: o.contact_tel,
  delivery_address: o.delivery_address ?? '',
  preferred_date: o.preferred_date ?? '',
  note: o.note,
  wantTaxInvoice: !!o.tax_invoice,
  tax: { name: '', tax_id: '', branch_label: '', address: '', ...(o.tax_invoice ?? {}) },
})
const form = reactive(fromOrder(props.order))
let snapshot = JSON.stringify(form)
const saving = ref(false)

// Every open starts from the order as it is now.
watch(open, (value) => {
  if (!value) return
  Object.assign(form, fromOrder(props.order))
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

const closedOn = (date: string) => !!props.branch && !isOpenOnDate(props.branch.opening_hours, date)

const onSubmit = async (values: Record<string, unknown>, context: SubmissionContext) => {
  if (saving.value) return
  saving.value = true
  const payload: OrderUpdatePayload = {
    contact_name: form.contact_name.trim(),
    contact_tel: form.contact_tel.replace(/\D/g, ''),
    delivery_address: props.order.fulfillment === 'delivery' ? form.delivery_address.trim() : null,
    preferred_date: form.preferred_date || null,
    note: form.note.trim(),
    tax_invoice: form.wantTaxInvoice
      ? { name: form.tax.name.trim(), tax_id: form.tax.tax_id.replace(/\D/g, ''), branch_label: form.tax.branch_label.trim(), address: form.tax.address.trim() }
      : null,
  }
  try {
    const saved = await ordersStore.update(props.order.id, payload)
    emit('saved', saved)
    open.value = false
    success(t('orders.edit.saved'))
  } catch (err) {
    if (getApiErrorStatus(err) === 409) {
      error(t('orders.edit.locked'))
      open.value = false
    } else if (!showFieldErrors(err, context.setErrors, values)) {
      error(getApiErrorMessage(err, t('global.genericError')))
    }
  } finally {
    saving.value = false
  }
}
</script>
