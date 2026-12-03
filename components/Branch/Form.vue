<template>
  <VeeForm v-slot="{ meta }" @submit="onSubmit">
    <FormStickyHeader
      :title="title"
      back-to="/branches"
      :cancel-label="t('branches.manage.form.cancel')"
      :save-label="branch ? t('branches.manage.form.save') : t('branches.manage.form.create')"
      :saving="saving"
      :invalid="meta.touched && !meta.valid"
      data-cy="branch"
    />
    <div class="grid gap-4 lg:grid-cols-[1fr_20rem]">
      <div class="flex min-w-0 flex-col gap-4">
        <!-- Details -->
        <UCard>
          <template #header>
            <p class="font-medium">{{ t('branches.manage.form.sections.details') }}</p>
          </template>
          <div class="grid gap-4 sm:grid-cols-2">
            <InputText
              v-model="form.name"
              :label="t('branches.manage.form.fields.name')"
              :placeholder="t('branches.manage.form.fields.namePlaceholder')"
              name="name"
              rules="required|max:80"
              size="lg"
              data-cy="branch-name"
            />
            <div>
              <InputText
                v-model="form.code"
                :label="t('branches.manage.form.fields.code')"
                placeholder="BPL"
                name="code"
                rules="required|min:2|max:10"
                maxlength="10"
                size="lg"
                data-cy="branch-code"
              />
              <p class="mt-1 text-xs text-(--color-gray)">{{ t('branches.manage.form.fields.codeHint') }}</p>
            </div>
            <InputText
              v-model="form.tel"
              :label="t('branches.manage.form.fields.tel')"
              placeholder="042-000-000"
              name="tel"
              type="tel"
              inputmode="tel"
              rules="required|phone"
              size="lg"
              data-cy="branch-tel"
            />
            <InputText
              v-model="form.map_url"
              :label="t('branches.manage.form.fields.mapUrl')"
              :placeholder="t('branches.manage.form.fields.mapUrlPlaceholder')"
              name="map_url"
              type="url"
              rules="url"
              size="lg"
              data-cy="branch-map"
            />
            <InputTextarea
              v-model="form.address"
              class="sm:col-span-2"
              :label="t('branches.manage.form.fields.address')"
              name="address"
              rules="required|max:300"
              rows="2"
              maxlength="300"
              data-cy="branch-address"
            />
          </div>
        </UCard>

        <!-- Opening hours -->
        <UCard>
          <template #header>
            <p class="font-medium">{{ t('branches.manage.form.sections.hours') }}</p>
            <p class="text-xs text-(--color-gray)">{{ t('branches.manage.form.sections.hoursHint') }}</p>
          </template>
          <BranchHoursEditor v-model="form.opening_hours" :server-errors="hoursServerErrors" @edited="delete hoursServerErrors[$event]" />
        </UCard>

        <!-- Payment account -->
        <UCard>
          <template #header>
            <p class="font-medium">{{ t('branches.manage.form.sections.payment') }}</p>
            <p class="text-xs text-(--color-gray)">{{ t('branches.manage.form.sections.paymentHint') }}</p>
          </template>
          <div class="grid gap-4 sm:grid-cols-2">
            <InputText
              v-model="form.payment.bank_name"
              :label="t('branches.manage.form.fields.bankName')"
              name="payment.bank_name"
              rules="required"
              size="lg"
              data-cy="branch-bank"
            />
            <InputText
              v-model="form.payment.account_number"
              :label="t('branches.manage.form.fields.accountNumber')"
              name="payment.account_number"
              inputmode="numeric"
              rules="required"
              size="lg"
              data-cy="branch-account-number"
            />
            <InputText
              v-model="form.payment.account_name"
              class="sm:col-span-2"
              :label="t('branches.manage.form.fields.accountName')"
              name="payment.account_name"
              rules="required"
              size="lg"
              data-cy="branch-account-name"
            />
            <InputText
              v-model="form.payment.promptpay_id"
              :label="t('branches.manage.form.fields.promptpay')"
              name="payment.promptpay_id"
              inputmode="numeric"
              size="lg"
              data-cy="branch-promptpay"
            />
          </div>
        </UCard>
      </div>

      <div class="flex flex-col gap-4 lg:sticky lg:top-[calc(var(--layout-header-height)+5rem)] lg:self-start">
        <!-- Taking orders -->
        <UCard>
          <template #header>
            <p class="font-medium">{{ t('branches.manage.form.sections.status') }}</p>
          </template>
          <div class="flex items-start justify-between gap-3">
            <div>
              <p class="text-sm">{{ t('branches.manage.form.fields.active') }}</p>
              <p class="mt-0.5 text-xs text-(--color-gray)">{{ t('branches.manage.form.fields.activeHint') }}</p>
            </div>
            <USwitch v-model="form.is_active" :aria-label="t('branches.manage.form.fields.active')" data-cy="branch-active" />
          </div>
          <p v-if="activeError" class="mt-2 text-xs text-(--color-danger-text)" data-cy="branch-active-error">{{ activeError }}</p>
        </UCard>

        <!-- Delivery -->
        <UCard>
          <template #header>
            <p class="font-medium">{{ t('branches.manage.form.sections.delivery') }}</p>
          </template>
          <div class="flex items-start justify-between gap-3">
            <div>
              <p class="text-sm">{{ t('branches.manage.form.fields.deliveryEnabled') }}</p>
              <p class="mt-0.5 text-xs text-(--color-gray)">{{ t('branches.manage.form.fields.deliveryEnabledHint') }}</p>
            </div>
            <USwitch v-model="form.delivery.enabled" :aria-label="t('branches.manage.form.fields.deliveryEnabled')" data-cy="branch-delivery-enabled" />
          </div>
          <div v-if="form.delivery.enabled" class="mt-4 flex flex-col gap-4">
            <InputText
              v-model="form.delivery.fee"
              :label="t('branches.manage.form.fields.deliveryFee')"
              name="delivery.fee"
              rules="required|stock_quantity"
              inputmode="numeric"
              thousands
              size="lg"
              data-cy="branch-delivery-fee"
            />
            <div>
              <InputText
                v-model="form.delivery.free_over"
                :label="t('branches.manage.form.fields.freeOver')"
                :placeholder="t('branches.manage.form.fields.freeOverPlaceholder')"
                name="delivery.free_over"
                rules="stock_quantity"
                inputmode="numeric"
                thousands
                size="lg"
                data-cy="branch-delivery-free-over"
              />
              <p class="mt-1 text-xs text-(--color-gray)">{{ t('branches.manage.form.fields.freeOverHint') }}</p>
            </div>
          </div>
        </UCard>

      </div>
    </div>
    <div class="h-24 lg:hidden" aria-hidden="true" />
  </VeeForm>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
// Aliased: inside a file named Form.vue, <Form> would mean this component.
import { Form as VeeForm } from 'vee-validate'
import type { SubmissionContext } from 'vee-validate'

// Create/edit a branch: what customers see when choosing it, and the
// account they transfer to at checkout. Saves itself and returns to the list.
const props = defineProps<{ branch?: Branch | null, title: string }>()

const { t } = useI18n()
const { success, error } = useNotify()
const showFieldErrors = useApiFieldErrors()
const branchStore = useBranchStore()

const form = reactive({
  name: props.branch?.name ?? '',
  code: props.branch?.code ?? '',
  tel: props.branch?.tel ?? '',
  opening_hours: (props.branch?.opening_hours ?? defaultOpeningHours()).map(d => ({ ...d, breaks: d.breaks.map(b => ({ ...b })) })),
  address: props.branch?.address ?? '',
  map_url: props.branch?.map_url ?? '',
  is_active: props.branch?.is_active ?? true,
  delivery: {
    enabled: (props.branch?.delivery ?? defaultDelivery()).enabled,
    fee: (props.branch?.delivery ?? defaultDelivery()).fee as number | string,
    free_over: (props.branch?.delivery?.free_over ?? '') as number | string,
  },
  payment: {
    bank_name: props.branch?.payment.bank_name ?? '',
    account_name: props.branch?.payment.account_name ?? '',
    account_number: props.branch?.payment.account_number ?? '',
    promptpay_id: props.branch?.payment.promptpay_id ?? '',
  },
})
const saving = ref(false)
const activeError = ref('')
const hoursServerErrors = ref<Record<number, string>>({})
const hoursInvalid = computed(() => form.opening_hours.some(d => openingDayProblem(d)))

// Codes are upper-case tags; normalise as they're typed.
watch(() => form.code, (value) => {
  const upper = value.toUpperCase()
  if (upper !== value) form.code = upper
})
watch(() => form.is_active, () => { activeError.value = '' })

const { markClean } = useUnsavedChangesGuard(() => form)

const onSubmit = async (values: Record<string, unknown>, context: SubmissionContext) => {
  if (saving.value) return
  if (hoursInvalid.value) {
    error(t('branches.manage.form.hours.fixErrors'))
    return
  }
  saving.value = true
  activeError.value = ''
  const payload: BranchSavePayload = {
    name: form.name.trim(),
    code: form.code.trim(),
    tel: form.tel.trim(),
    opening_hours: form.opening_hours.map(d => ({ ...d, breaks: d.is_open ? sortBreaks(d.breaks) : [] })),
    address: form.address.trim(),
    map_url: form.map_url.trim() || null,
    is_active: form.is_active,
    delivery: {
      enabled: form.delivery.enabled,
      fee: Number(String(form.delivery.fee).replace(/,/g, '')) || 0,
      free_over: String(form.delivery.free_over).trim() ? Number(String(form.delivery.free_over).replace(/,/g, '')) : null,
    },
    payment: {
      bank_name: form.payment.bank_name.trim(),
      account_name: form.payment.account_name.trim(),
      account_number: form.payment.account_number.trim(),
      promptpay_id: form.payment.promptpay_id.trim() || null,
    },
  }
  try {
    const saved = props.branch
      ? await branchStore.update(props.branch.id, payload)
      : await branchStore.create(payload)
    markClean()
    success(t(props.branch ? 'branches.manage.form.updated' : 'branches.manage.form.created', { name: saved.name }))
    await navigateTo('/branches')
  } catch (err) {
    const fields = getApiErrorFields(err) ?? {}
    if (fields.is_active) activeError.value = t(`global.apiFieldError.${fields.is_active[0]}`)
    // Per-day hours errors come back as `opening_hours.<index>`.
    const hourKeys = Object.keys(fields).filter(k => k.startsWith('opening_hours'))
    hoursServerErrors.value = Object.fromEntries(hourKeys.map(k => [Number(k.split('.')[1] ?? 0), fields[k]![0]!]))
    const rest = Object.fromEntries(Object.entries(fields).filter(([k]) => k !== 'is_active' && !k.startsWith('opening_hours')))
    const shown = Object.keys(rest).length ? showFieldErrors(err, context.setErrors, values) : !!(fields.is_active || hourKeys.length)
    if (!shown) error(getApiErrorMessage(err, t('global.genericError')))
  } finally {
    saving.value = false
  }
}
</script>
