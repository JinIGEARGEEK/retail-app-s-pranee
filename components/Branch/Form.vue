<template>
  <VeeForm v-slot="{ meta, errors }" @submit="onSubmit" @invalid-submit="showFirstErrorTab">
    <FormStickyHeader
      :title="title"
      back-to="/branches"
      :cancel-label="t('branches.manage.form.cancel')"
      :save-label="branch ? t('branches.manage.form.save') : t('branches.manage.form.create')"
      :saving="saving"
      :invalid="meta.touched && !meta.valid"
      data-cy="branch"
    />
    <!-- One tab per group of settings. Every panel stays mounted (v-show), so
    the whole form validates and saves together; tabs with a problem are marked. -->
    <UTabs v-model="tab" :items="tabItems" :content="false" variant="link" class="mb-4" data-cy="branch-tabs">
      <template #default="{ item }">
        <span :class="tabHasError(errors, item.value) ? 'text-(--color-danger-text)' : ''">{{ item.label }}</span>
      </template>
    </UTabs>
    <div class="flex min-w-0 flex-col gap-4" :class="{ 'max-w-3xl': tab !== 'payment' && tab !== 'delivery' }">
      <div v-show="tab === 'details'" class="flex flex-col gap-4" data-cy="branch-tab-details">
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
      </div>
      <div v-show="tab === 'hours'" class="flex flex-col gap-4" data-cy="branch-tab-hours">
        <!-- Opening hours -->
        <UCard>
          <template #header>
            <p class="font-medium">{{ t('branches.manage.form.sections.hours') }}</p>
            <p class="text-xs text-(--color-gray)">{{ t('branches.manage.form.sections.hoursHint') }}</p>
          </template>
          <BranchHoursEditor v-model="form.opening_hours" :server-errors="hoursServerErrors" @edited="delete hoursServerErrors[$event]" />
        </UCard>
      </div>
      <div v-show="tab === 'payment'" class="flex flex-col gap-4" data-cy="branch-tab-payment">
        <!-- Payment account -->
        <UCard>
          <template #header>
            <p class="font-medium">{{ t('branches.manage.form.sections.payment') }}</p>
            <p class="text-xs text-(--color-gray)">{{ t('branches.manage.form.sections.paymentHint') }}</p>
          </template>
          <!-- Several accounts, one active: customers pay to the active one. -->
          <ul class="flex flex-col gap-4">
            <li
              v-for="(account, index) in form.payment_accounts"
              :key="account.id"
              class="rounded-lg border p-3"
              :class="account.is_active ? 'border-(--color-success-text) bg-(--color-success-bg)' : 'border-(--color-light-gray-2)'"
              :data-cy="`branch-account-${index}`"
            >
              <div class="mb-3 flex items-center justify-between gap-2">
                <p class="flex items-center gap-2 text-sm font-medium">
                  {{ t('branches.manage.form.accounts.title', { n: index + 1 }) }}
                  <span v-if="account.is_active" class="rounded-full bg-(--color-success-text) px-2.5 py-1 text-xs leading-none font-medium whitespace-nowrap text-white" :data-cy="`branch-account-active-${index}`">{{ t('branches.manage.form.accounts.active') }}</span>
                </p>
                <div class="flex items-center gap-2">
                  <UButton
                    v-if="!account.is_active"
                    size="sm"
                    color="primary"
                    variant="solid"
                    class="rounded-lg"
                    :label="t('branches.manage.form.accounts.makeActive')"
                    :data-cy="`branch-account-activate-${index}`"
                    @click="activateAccount(account.id)"
                  />
                  <UButton
                    v-if="!account.is_active"
                    size="sm"
                    color="error"
                    variant="outline"
                    class="rounded-lg"
                    :label="t('branches.manage.form.accounts.remove')"
                    :data-cy="`branch-account-remove-${index}`"
                    @click="askRemove({ kind: 'account', index })"
                  />
                </div>
              </div>
              <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <InputText
                  v-model="account.bank_name"
                  :label="t('branches.manage.form.fields.bankName')"
                  :name="`payment_accounts.${index}.bank_name`"
                  rules="required"
                  size="lg"
                  :data-cy="`branch-bank-${index}`"
                />
                <InputText
                  v-model="account.account_number"
                  :label="t('branches.manage.form.fields.accountNumber')"
                  :name="`payment_accounts.${index}.account_number`"
                  inputmode="numeric"
                  rules="required"
                  size="lg"
                  :data-cy="`branch-account-number-${index}`"
                />
                <InputText
                  v-model="account.promptpay_id"
                  :label="t('branches.manage.form.fields.promptpay')"
                  :name="`payment_accounts.${index}.promptpay_id`"
                  inputmode="numeric"
                  size="lg"
                  :data-cy="`branch-promptpay-${index}`"
                />
                <InputText
                  v-model="account.account_name"
                  class="sm:col-span-2 lg:col-span-3"
                  :label="t('branches.manage.form.fields.accountName')"
                  :name="`payment_accounts.${index}.account_name`"
                  rules="required"
                  size="lg"
                  :data-cy="`branch-account-name-${index}`"
                />
              </div>
            </li>
          </ul>
          <UButton
            v-if="form.payment_accounts.length < MAX_PAYMENT_ACCOUNTS"
            class="mt-3 rounded-lg"
            color="primary"
            variant="soft"
            icon="material-symbols:add"
            :label="t('branches.manage.form.accounts.add')"
            data-cy="branch-account-add"
            @click="addAccount"
          />
        </UCard>
      </div>
      <div v-show="tab === 'delivery'" class="grid gap-4 lg:grid-cols-2 lg:items-start" data-cy="branch-tab-delivery">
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
            <!-- How delivery is charged: per km (own truck) or a flat fee per area. -->
            <div>
              <p class="mb-2 text-sm">{{ t('branches.manage.form.fields.pricing') }}</p>
              <URadioGroup
                v-model="form.delivery.pricing"
                :items="[
                  { value: 'km', label: t('branches.manage.form.fields.pricingPerKm') },
                  { value: 'area', label: t('branches.manage.form.fields.pricingPerArea') },
                ]"
                orientation="horizontal"
                :ui="{ fieldset: 'flex flex-wrap gap-x-8 gap-y-2' }"
                data-cy="branch-delivery-pricing"
              />
              <p class="mt-1 text-xs text-(--color-gray)">{{ t('branches.manage.form.fields.pricingHint') }}</p>
            </div>
            <InputText
              v-if="form.delivery.pricing === 'km'"
              v-model="form.delivery.rate_per_km"
              :label="t('branches.manage.form.fields.ratePerKm')"
              :placeholder="t('branches.manage.form.fields.ratePerKmPlaceholder')"
              name="delivery.rate_per_km"
              rules="required|positive_amount"
              inputmode="decimal"
              thousands
              :decimals="2"
              size="lg"
              data-cy="branch-delivery-rate"
            />
            <!-- Delivery period: how many days after the order it arrives (min to max). -->
            <fieldset data-cy="branch-delivery-period">
              <legend class="text-sm">{{ t('branches.manage.form.period.heading') }}</legend>
              <div class="mt-2 grid grid-cols-2 gap-3">
                <InputText
                  v-model="form.delivery.min_days"
                  :label="t('branches.manage.form.period.min')"
                  :placeholder="t('branches.manage.form.period.minPlaceholder')"
                  name="delivery.min_days"
                  :rules="String(form.delivery.max_days).trim() ? 'required|stock_quantity' : String(form.delivery.min_days).trim() ? 'stock_quantity' : ''"
                  inputmode="numeric"
                  size="lg"
                  data-cy="branch-delivery-min-days"
                />
                <InputText
                  v-model="form.delivery.max_days"
                  :label="t('branches.manage.form.period.max')"
                  :placeholder="t('branches.manage.form.period.maxPlaceholder')"
                  name="delivery.max_days"
                  :rules="String(form.delivery.min_days).trim() ? 'required|stock_quantity' : String(form.delivery.max_days).trim() ? 'stock_quantity' : ''"
                  inputmode="numeric"
                  size="lg"
                  data-cy="branch-delivery-max-days"
                />
              </div>
              <p class="mt-1 text-xs text-(--color-gray)">{{ t('branches.manage.form.period.hint') }}</p>
            </fieldset>
            <!-- Delivery areas: where the branch delivers, each at its own fee.
            The customer picks one at checkout. -->
            <fieldset data-cy="branch-delivery-zones">
              <legend class="text-sm">{{ t('branches.manage.form.zones.heading') }}</legend>
              <p class="mt-0.5 text-xs text-(--color-gray)">{{ t('branches.manage.form.zones.hint') }}</p>
              <!-- One line per area; column headings once. Long lists scroll. -->
              <div class="mt-3 grid items-center gap-x-2 px-0.5 text-xs text-(--color-gray)" :class="zoneColumns" aria-hidden="true">
                <span>{{ t('branches.manage.form.zones.name') }}</span>
                <span>{{ form.delivery.pricing === 'area' ? t('branches.manage.form.zones.fee') : t('branches.manage.form.zones.distance') }}</span>
                <span />
              </div>
              <ul class="mt-1 flex max-h-80 flex-col gap-1.5 overflow-y-auto pr-0.5">
                <li
                  v-for="(zone, index) in form.delivery.zones"
                  :key="zone.id"
                  class="grid items-start gap-x-2"
                  :class="zoneColumns"
                  :data-cy="`branch-zone-${index}`"
                >
                  <InputText
                    v-model="zone.name"
                    :aria-label="t('branches.manage.form.zones.name')"
                    :placeholder="t('branches.manage.form.zones.namePlaceholder')"
                    :name="`delivery.zones.${index}.name`"
                    rules="required|max:60"
                    size="md"
                    :data-cy="`branch-zone-name-${index}`"
                  />
                  <InputText
                    v-if="form.delivery.pricing === 'km'"
                    v-model="zone.distance_km"
                    :aria-label="t('branches.manage.form.zones.distance')"
                    :placeholder="t('branches.manage.form.zones.distancePlaceholder')"
                    :name="`delivery.zones.${index}.distance_km`"
                    rules="required|positive_amount"
                    inputmode="decimal"
                    thousands
                    :decimals="2"
                    size="md"
                    :data-cy="`branch-zone-distance-${index}`"
                  >
                    <template #trailing>
                      <span class="text-sm text-(--color-gray)">{{ t('branches.manage.form.zones.km') }}</span>
                    </template>
                  </InputText>
                  <InputText
                    v-else
                    v-model="zone.fee"
                    :aria-label="t('branches.manage.form.zones.fee')"
                    :placeholder="t('branches.manage.form.zones.feePlaceholder')"
                    :name="`delivery.zones.${index}.fee`"
                    rules="required|stock_quantity"
                    inputmode="numeric"
                    thousands
                    size="md"
                    :data-cy="`branch-zone-fee-${index}`"
                  >
                    <template #trailing>
                      <span class="text-sm text-(--color-gray)">{{ t('branches.manage.form.zones.baht') }}</span>
                    </template>
                  </InputText>
                  <UButton
                    icon="material-symbols:delete-outline"
                    color="error"
                    variant="ghost"
                    square
                    class="size-8 justify-center rounded-lg"
                    :disabled="form.delivery.zones.length === 1"
                    :aria-label="t('branches.manage.form.zones.remove', { name: zone.name || t('branches.manage.form.zones.unnamed') })"
                    :data-cy="`branch-zone-remove-${index}`"
                    @click="askRemove({ kind: 'zone', index })"
                  />
                </li>
              </ul>
              <UButton
                v-if="form.delivery.zones.length < MAX_DELIVERY_ZONES"
                class="mt-2 rounded-lg"
                color="primary"
                variant="soft"
                size="sm"
                icon="material-symbols:add"
                :label="t('branches.manage.form.zones.add')"
                data-cy="branch-zone-add"
                @click="addZone"
              />
            </fieldset>
          </div>
        </UCard>
        <!-- Promotion: the owner changes it whenever (e.g. each month). -->
        <UCard v-if="form.delivery.enabled" data-cy="branch-delivery-promo">
          <template #header>
            <p class="font-medium">{{ t('branches.manage.form.promo.heading') }}</p>
            <p class="text-xs text-(--color-gray)">{{ t('branches.manage.form.promo.hint') }}</p>
          </template>
          <p v-if="!form.delivery.promos.length" class="text-sm text-(--color-gray)" data-cy="branch-promo-empty">{{ t('branches.manage.form.promo.empty') }}</p>
          <ul v-else class="flex flex-col gap-4">
            <li
              v-for="(promo, index) in form.delivery.promos"
              :key="promo.id"
              class="flex flex-col gap-3 rounded-xl border border-(--ui-border) p-4"
              :data-cy="`branch-promo-${index}`"
            >
              <div class="flex items-center justify-between gap-3">
                <p class="text-sm font-medium">{{ t('branches.manage.form.promo.title', { n: index + 1 }) }}</p>
                <UButton
                  icon="material-symbols:delete-outline"
                  color="error"
                  variant="ghost"
                  square
                  class="size-8 justify-center rounded-lg"
                  :aria-label="t('branches.manage.form.promo.remove', { name: promoLabel(index) })"
                  :data-cy="`branch-promo-remove-${index}`"
                  @click="askRemove({ kind: 'promo', index })"
                />
              </div>
              <InputText
                v-model="promo.name"
                :label="t('branches.manage.form.promo.name')"
                :placeholder="t('branches.manage.form.promo.namePlaceholder')"
                :name="`delivery.promotions.${index}.name`"
                rules="max:60"
                size="lg"
                :data-cy="`branch-promo-name-${index}`"
              />
              <div class="grid gap-3 sm:grid-cols-2">
                <InputText
                  v-model="promo.min_subtotal"
                  :label="t('branches.manage.form.promo.minSubtotal')"
                  :name="`delivery.promotions.${index}.min_subtotal`"
                  rules="required|positive_amount"
                  inputmode="numeric"
                  thousands
                  size="lg"
                  :data-cy="`branch-promo-min-${index}`"
                />
                <div v-if="form.delivery.pricing === 'km'">
                  <InputText
                    v-model="promo.free_km"
                    :label="t('branches.manage.form.promo.freeKm')"
                    :placeholder="t('branches.manage.form.promo.freeKmPlaceholder')"
                    :name="`delivery.promotions.${index}.free_km`"
                    :rules="String(promo.free_km).trim() ? 'positive_amount' : ''"
                    inputmode="decimal"
                    thousands
                    :decimals="2"
                    size="lg"
                    :data-cy="`branch-promo-free-km-${index}`"
                  />
                  <p class="mt-1 text-xs text-(--color-gray)">{{ t('branches.manage.form.promo.freeKmHint') }}</p>
                </div>
                <InputDatePicker
                  v-model="promo.starts_on"
                  :label="t('branches.manage.form.promo.startsOn')"
                  :name="`delivery.promotions.${index}.starts_on`"
                  :data-cy="`branch-promo-starts-${index}`"
                />
                <InputDatePicker
                  v-model="promo.ends_on"
                  :label="t('branches.manage.form.promo.endsOn')"
                  :name="`delivery.promotions.${index}.ends_on`"
                  :data-cy="`branch-promo-ends-${index}`"
                />
              </div>
              <p
                v-if="promoClash(index) !== -1"
                class="text-sm text-(--ui-error)"
                role="alert"
                :data-cy="`branch-promo-overlap-${index}`"
              >
                {{ t('branches.manage.form.promo.overlap', { other: promoLabel(promoClash(index)) }) }}
              </p>
            </li>
          </ul>
          <p class="mt-3 text-xs text-(--color-gray)">{{ t('branches.manage.form.promo.datesHint') }}</p>
          <UButton
            v-if="form.delivery.promos.length < MAX_DELIVERY_PROMOTIONS"
            class="mt-3 rounded-lg"
            color="primary"
            variant="soft"
            size="sm"
            icon="material-symbols:add"
            :label="t('branches.manage.form.promo.add')"
            data-cy="branch-promo-add"
            @click="addPromo"
          />
        </UCard>
      </div>
    </div>
    <div class="h-24 lg:hidden" aria-hidden="true" />
    <ConfirmDeleteModal v-model:open="removeOpen" :name="removeName" @confirm="confirmRemove" />
  </VeeForm>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
// Aliased: inside a file named Form.vue, <Form> would mean this component.
import { Form as VeeForm } from 'vee-validate'
import { MAX_DELIVERY_PROMOTIONS, MAX_DELIVERY_ZONES, promotionsOverlap } from '~/composables/utils/useDeliveryFee'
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
    zones: (props.branch?.delivery.zones ?? []).map(z => ({ id: z.id, name: z.name, fee: z.fee as number | string, distance_km: (z.distance_km || '') as number | string })),
    // 'km' = the shop's own truck at a rate per km; 'area' = a flat fee per area.
    pricing: (props.branch?.delivery?.rate_per_km != null ? 'km' : 'area') as 'km' | 'area',
    rate_per_km: (props.branch?.delivery?.rate_per_km ?? '') as number | string,
    min_days: (props.branch?.delivery?.min_days ?? '') as number | string,
    max_days: (props.branch?.delivery?.max_days ?? '') as number | string,
    // Any number of promotions, as long as their dates never overlap.
    promos: (props.branch?.delivery?.promotions ?? []).map(p => ({
      id: p.id,
      name: p.name,
      min_subtotal: p.min_subtotal as number | string,
      free_km: (p.free_km ?? '') as number | string,
      starts_on: p.starts_on ?? '',
      ends_on: p.ends_on ?? '',
    })),
  },
  // Exactly one is active: the one customers transfer to.
  payment_accounts: (props.branch?.payment_accounts?.length
    ? props.branch.payment_accounts
    : [{ id: 1, bank_name: '', account_name: '', account_number: '', promptpay_id: null, is_active: true }]
  ).map(a => ({ id: a.id, bank_name: a.bank_name, account_name: a.account_name, account_number: a.account_number, promptpay_id: a.promptpay_id ?? '', is_active: a.is_active })),
})
// ── Delivery areas ──
// Ids are the branch's own (kept on edit so open carts keep their pick);
// a new area takes the next one.
const addZone = () => {
  const id = Math.max(0, ...form.delivery.zones.map(z => z.id)) + 1
  form.delivery.zones.push({ id, name: '', fee: '', distance_km: '' })
}
const removeZone = (index: number) => {
  form.delivery.zones.splice(index, 1)
}
// Turning delivery on starts with one empty area to fill in.
watch(() => form.delivery.enabled, (on) => {
  if (on && !form.delivery.zones.length) addZone()
})

// ── Delivery promotions ──
const addPromo = () => {
  const id = Math.max(0, ...form.delivery.promos.map(p => p.id)) + 1
  form.delivery.promos.push({ id, name: '', min_subtotal: '', free_km: '', starts_on: '', ends_on: '' })
}
const removePromo = (index: number) => {
  form.delivery.promos.splice(index, 1)
}
const promoLabel = (index: number) => form.delivery.promos[index]?.name.trim() || t('branches.manage.form.promo.title', { n: index + 1 })
// Index of an earlier promotion this one shares a day with, else -1.
const promoClash = (index: number): number => {
  const days = (i: number) => ({ starts_on: form.delivery.promos[i]!.starts_on || null, ends_on: form.delivery.promos[i]!.ends_on || null })
  const mine = days(index)
  if (mine.starts_on && mine.ends_on && mine.ends_on < mine.starts_on) return -1
  return form.delivery.promos.findIndex((_, j) => {
    if (j >= index) return false
    const other = days(j)
    return !(other.starts_on && other.ends_on && other.ends_on < other.starts_on) && promotionsOverlap(mine, other)
  })
}
const promosClash = computed(() => form.delivery.enabled && form.delivery.promos.some((_, i) => promoClash(i) !== -1))

const toNumber = (value: unknown) => Number(String(value ?? '').replace(/,/g, '')) || 0

// Area rows: name | fee (per-area pricing only) | remove.
const zoneColumns = 'grid-cols-[1fr_9rem_2rem]'

// ── Transfer accounts ──
// Turning one on turns the others off; the active one can't be removed
// (activate another first), so there is always exactly one.
const MAX_PAYMENT_ACCOUNTS = 10
const addAccount = () => {
  const id = Math.max(0, ...form.payment_accounts.map(a => a.id)) + 1
  form.payment_accounts.push({ id, bank_name: '', account_name: '', account_number: '', promptpay_id: '', is_active: false })
}
const activateAccount = (id: number) => {
  for (const a of form.payment_accounts) a.is_active = a.id === id
}
const removeAccount = (index: number) => {
  if (!form.payment_accounts[index]?.is_active) form.payment_accounts.splice(index, 1)
}

// Removing an account or a delivery area asks first.
const { open: removeOpen, targetName: removeName, request: askRemove, confirm: confirmRemove } = useConfirmRemove<{ kind: 'account' | 'zone' | 'promo', index: number }>({
  remove: ({ kind, index }) => ({ account: removeAccount, zone: removeZone, promo: removePromo })[kind](index),
  name: ({ kind, index }) => kind === 'account'
    ? t('branches.manage.form.accounts.title', { n: index + 1 })
    : kind === 'promo'
      ? promoLabel(index)
      : form.delivery.zones[index]?.name || t('branches.manage.form.zones.unnamed'),
})

// ── Tabs ──
type BranchTab = 'details' | 'hours' | 'payment' | 'delivery'
const tab = ref<BranchTab>('details')
const tabItems = computed(() => (['details', 'hours', 'payment', 'delivery'] as const).map(value => ({ value, label: t(`branches.manage.form.tabs.${value}`) })))
const tabOf = (field: string): BranchTab =>
  field.startsWith('opening_hours') ? 'hours' : field.startsWith('payment') ? 'payment' : field.startsWith('delivery') ? 'delivery' : 'details'
const tabHasError = (errors: Record<string, string | undefined>, value: string) =>
  Object.keys(errors).some(k => errors[k] && tabOf(k) === value) || (value === 'hours' && hoursInvalid.value) || (value === 'delivery' && promosClash.value) || (value === 'details' && !!activeError.value)
// A failed save opens the first tab that has something to fix.
const showFirstErrorTab = ({ errors }: { errors: Record<string, string | undefined> }) => {
  const first = Object.keys(errors).find(k => errors[k])
  if (first) tab.value = tabOf(first)
}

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
    tab.value = 'hours'
    error(t('branches.manage.form.hours.fixErrors'))
    return
  }
  if (promosClash.value) {
    tab.value = 'delivery'
    error(t('branches.manage.form.promo.fixOverlap'))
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
      zones: form.delivery.enabled
        ? form.delivery.zones.map(z => ({ id: z.id, name: z.name.trim(), fee: toNumber(z.fee), distance_km: toNumber(z.distance_km) }))
        : props.branch?.delivery.zones ?? [],
      rate_per_km: form.delivery.pricing === 'km' ? toNumber(form.delivery.rate_per_km) : null,
      min_days: String(form.delivery.min_days).trim() ? toNumber(form.delivery.min_days) : null,
      max_days: String(form.delivery.max_days).trim() ? toNumber(form.delivery.max_days) : null,
      promotions: form.delivery.enabled
        ? form.delivery.promos.map(p => ({
            id: p.id,
            name: p.name.trim(),
            min_subtotal: toNumber(p.min_subtotal),
            free_km: form.delivery.pricing === 'km' && String(p.free_km).trim() ? toNumber(p.free_km) : null,
            starts_on: p.starts_on || null,
            ends_on: p.ends_on || null,
          }))
        : props.branch?.delivery.promotions ?? [],
    },
    payment_accounts: form.payment_accounts.map(a => ({
      id: a.id,
      bank_name: a.bank_name.trim(),
      account_name: a.account_name.trim(),
      account_number: a.account_number.trim(),
      promptpay_id: a.promptpay_id.trim() || null,
      is_active: a.is_active,
    })),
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
    const firstField = Object.keys(fields)[0]
    if (firstField) tab.value = tabOf(firstField)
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
