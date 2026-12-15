<template>
  <div>
    <ul class="divide-y divide-(--color-light-gray-2)">
      <li
        v-for="(d, index) in days"
        :key="d.day"
        class="grid gap-x-4 gap-y-2 py-3 first:pt-0 last:pb-0 sm:grid-cols-[13rem_1fr]"
        :data-cy="`hours-day-${d.day}`"
      >
        <!-- Day + open/closed -->
        <div class="flex items-center justify-between gap-3 sm:h-10 sm:justify-start">
          <span class="w-24 text-sm font-medium">{{ dayLong(d.day) }}</span>
          <label class="flex cursor-pointer items-center gap-2 text-xs text-(--color-gray)">
            <USwitch
              :model-value="d.is_open"
              size="sm"
              :aria-label="`${dayLong(d.day)}: ${t('branches.manage.form.hours.open')}`"
              :data-cy="`hours-open-${d.day}`"
              @update:model-value="setOpen(index, $event)"
            />
            <span class="whitespace-nowrap">{{ d.is_open ? t('branches.manage.form.hours.open') : t('branches.manage.form.hours.closed') }}</span>
          </label>
        </div>

        <!-- Times -->
        <div v-if="d.is_open" class="flex flex-wrap items-center gap-x-3 gap-y-2">
          <div class="flex items-center gap-1.5">
            <UInput
              :model-value="d.open"
              type="time"
              class="w-28"
              :aria-label="`${dayLong(d.day)}: ${t('branches.manage.form.hours.opens')}`"
              :color="isHoursError(index) ? 'error' : undefined"
              :highlight="isHoursError(index)"
              :data-cy="`hours-from-${d.day}`"
              @update:model-value="patch(index, { open: String($event) })"
            />
            <span class="text-xs text-(--color-gray)">{{ t('branches.manage.form.hours.to') }}</span>
            <UInput
              :model-value="d.close"
              type="time"
              class="w-28"
              :aria-label="`${dayLong(d.day)}: ${t('branches.manage.form.hours.closes')}`"
              :color="isHoursError(index) ? 'error' : undefined"
              :highlight="isHoursError(index)"
              :data-cy="`hours-to-${d.day}`"
              @update:model-value="patch(index, { close: String($event) })"
            />
          </div>

          <button
            v-if="d.breaks.length < MAX_BREAKS"
            type="button"
            class="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1.5 text-xs text-(--color-primary) transition-colors hover:bg-(--color-primary-bg)"
            :data-cy="`hours-break-add-${d.day}`"
            @click="addBreak(index)"
          >
            <UIcon name="material-symbols:add" class="size-4" />
            {{ t('branches.manage.form.hours.addBreak') }}
          </button>
          <span v-else class="text-xs text-(--color-gray)">{{ t('branches.manage.form.hours.maxBreaks', { max: MAX_BREAKS }) }}</span>

          <!-- Breaks, one row each -->
          <ul v-if="d.breaks.length" class="flex w-full flex-col gap-1.5">
            <li
              v-for="(br, bi) in d.breaks"
              :key="bi"
              class="flex w-fit items-center gap-1.5 rounded-lg bg-(--color-warning-bg) py-1 pr-1 pl-2.5 ring ring-(--color-brand-yellow)/50"
              :data-cy="`hours-break-${d.day}-${bi}`"
            >
              <UIcon name="material-symbols:pause-circle-outline" class="hidden size-4 text-(--color-dark-gray) sm:block" aria-hidden="true" />
              <span class="w-10 shrink-0 text-xs sm:w-12">{{ t('branches.manage.form.hours.break') }} {{ d.breaks.length > 1 ? bi + 1 : '' }}</span>
              <UInput
                :model-value="br.start"
                type="time"
                size="sm"
                class="w-24 sm:w-26"
                :aria-label="`${dayLong(d.day)}: ${t('branches.manage.form.hours.breakStart')} ${bi + 1}`"
                :color="isBreakError(index) ? 'error' : undefined"
                :highlight="isBreakError(index)"
                :data-cy="`hours-break-from-${d.day}-${bi}`"
                @update:model-value="patchBreak(index, bi, { start: String($event) })"
              />
              <span class="text-xs text-(--color-gray)">-</span>
              <UInput
                :model-value="br.end"
                type="time"
                size="sm"
                class="w-24 sm:w-26"
                :aria-label="`${dayLong(d.day)}: ${t('branches.manage.form.hours.breakEnd')} ${bi + 1}`"
                :color="isBreakError(index) ? 'error' : undefined"
                :highlight="isBreakError(index)"
                :data-cy="`hours-break-to-${d.day}-${bi}`"
                @update:model-value="patchBreak(index, bi, { end: String($event) })"
              />
              <button
                type="button"
                class="flex w-7 shrink-0 cursor-pointer items-center justify-center self-stretch rounded-md text-(--color-gray) transition-colors hover:bg-white hover:text-(--color-danger-text)"
                :aria-label="`${dayLong(d.day)}: ${t('branches.manage.form.hours.removeBreak')} ${bi + 1}`"
                :data-cy="`hours-break-remove-${d.day}-${bi}`"
                @click="askRemoveBreak(index, bi)"
              >
                <UIcon name="material-symbols:close" class="size-4" />
              </button>
            </li>
          </ul>
        </div>
        <p v-else class="hidden text-sm text-(--color-gray) sm:flex sm:h-10 sm:items-center">-</p>

        <p v-if="rowError(index)" class="text-xs text-(--color-danger-text) sm:col-start-2" :data-cy="`hours-error-${d.day}`">
          {{ t(`branches.manage.form.hours.errors.${rowError(index)}`, { max: MAX_BREAKS }) }}
        </p>
      </li>
    </ul>

    <div class="mt-3 border-t border-(--color-light-gray-2) pt-3">
      <button
        type="button"
        class="inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm text-(--color-primary) transition-colors hover:bg-(--color-primary-bg)"
        data-cy="hours-copy-all"
        @click="copyToAll"
      >
        <UIcon name="material-symbols:content-copy-outline" class="size-4" />
        {{ t('branches.manage.form.hours.copyToAll', { day: dayLong(days[0]?.day ?? 1) }) }}
      </button>
    </div>
    <ConfirmDeleteModal v-model:open="breakOpen" :name="breakName" @confirm="confirmRemoveBreak" />
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
// Template-used constants need an explicit import (auto-imports don't reach templates).
import { MAX_BREAKS, addMinutes, openingDayProblem, sortBreaks } from '~/composables/utils/useOpeningHours'

// Weekly opening hours, Monday first: each day open/closed, its opening and
// closing time, and any breaks (up to MAX_BREAKS). Shows each row's problem as it's
// edited; `serverErrors` (row index → code) come from a 422.
const props = defineProps<{ serverErrors?: Record<number, string> }>()
const days = defineModel<BranchDayHours[]>({ required: true })
const emit = defineEmits<{ edited: [index: number] }>()

const { t } = useI18n()
const { success } = useNotify()
const { dayLong } = useOpeningHours()

const rowError = (index: number) => {
  const d = days.value[index]
  return (d && openingDayProblem(d)) || props.serverErrors?.[index] || null
}

// Which inputs to outline: the open/close pair, or the breaks.
const BREAK_PROBLEMS = ['break', 'overlap', 'too_many']
const isBreakError = (index: number) => BREAK_PROBLEMS.includes(rowError(index) ?? '')
const isHoursError = (index: number) => {
  const d = days.value[index]
  const problem = rowError(index)
  if (!problem || isBreakError(index)) return false
  // A blank break time is a 'time' problem too — blame the break then.
  return !(problem === 'time' && d && /^\d\d:\d\d$/.test(d.open) && /^\d\d:\d\d$/.test(d.close))
}

const patch = (index: number, changes: Partial<BranchDayHours>) => {
  days.value = days.value.map((d, i) => (i === index ? { ...d, ...changes } : d))
  emit('edited', index)
}

const setOpen = (index: number, open: boolean) => patch(index, { is_open: open })

const patchBreak = (index: number, breakIndex: number, changes: Partial<BranchBreak>) => {
  const d = days.value[index]
  if (!d) return
  patch(index, { breaks: d.breaks.map((b, i) => (i === breakIndex ? { ...b, ...changes } : b)) })
}

const removeBreak = (index: number, breakIndex: number) => {
  const d = days.value[index]
  if (d) patch(index, { breaks: d.breaks.filter((_, i) => i !== breakIndex) })
}

// Removing a break asks first.
const breakTarget = ref<{ index: number, breakIndex: number } | null>(null)
const breakOpen = ref(false)
const breakName = computed(() => (breakTarget.value ? `${dayLong(days.value[breakTarget.value.index]?.day ?? 1)}: ${t('branches.manage.form.hours.break')} ${breakTarget.value.breakIndex + 1}` : ''))
const askRemoveBreak = (index: number, breakIndex: number) => {
  breakTarget.value = { index, breakIndex }
  breakOpen.value = true
}
const confirmRemoveBreak = () => {
  if (breakTarget.value) removeBreak(breakTarget.value.index, breakTarget.value.breakIndex)
  breakOpen.value = false
  breakTarget.value = null
}

// First break defaults to lunch; later ones to a 15-minute pause an hour
// after the last, when that still fits before closing (else left blank).
const addBreak = (index: number) => {
  const d = days.value[index]
  if (!d || d.breaks.length >= MAX_BREAKS) return
  const last = sortBreaks(d.breaks).at(-1)
  const start = last ? addMinutes(last.end, 60) : '12:00'
  const end = start ? addMinutes(start, last ? 15 : 60) : null
  const fits = !!(start && end && start > d.open && end < d.close)
  patch(index, { breaks: [...d.breaks, fits ? { start: start!, end: end! } : { start: '', end: '' }] })
}

const copyToAll = () => {
  const first = days.value[0]
  if (!first) return
  days.value = days.value.map(d => ({ ...first, day: d.day, breaks: first.breaks.map(b => ({ ...b })) }))
  days.value.forEach((_, i) => emit('edited', i))
  success(t('branches.manage.form.hours.copied'))
}
</script>
