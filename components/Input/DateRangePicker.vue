<template>
  <InputFormField
    v-slot="{ field, errors, fieldId, errorId }"
    :model-value="props.modelValue?.start"
    :name="props.name"
    :rules="props.rules"
    :label="props.label"
    :data-cy="props.dataCy"
  >
    <UPopover v-model:open="open">
      <UInput
        :id="fieldId"
        readonly
        v-bind="omitFieldValue(field)"
        type="text"
        :data-cy="dataCy"
        :placeholder="placeholder || t('global.input.dateRangePlaceholder')"
        :model-value="rangeLabel"
        :disabled="disable"
        :size="size"
        :aria-invalid="errors.length > 0"
        :aria-describedby="errors.length ? errorId : undefined"
        :aria-label="inputAriaLabel(props, placeholder || t('global.input.dateRangePlaceholder'))"
        :ui="{ base: 'truncate pr-8' }"
        class="w-full cursor-pointer"
        style="text-align: left"
      >
        <template #trailing>
          <UIcon name="material-symbols:date-range-outline" class="shrink-0 text-(--color-dark-gray)" />
        </template>
      </UInput>
      <template #content>
        <InputCalendar v-model="calendarValue" range class="p-2" :max-value="maxDate" :number-of-months="monthsShown" />
      </template>
    </UPopover>
  </InputFormField>
</template>

<script setup lang="ts">
import { parseDate } from '@internationalized/date'
import type { DateRange } from 'reka-ui'

const props = defineProps({
  modelValue: {
    type: Object as PropType<{ start: string; end: string } | null>,
    default: null,
  },
  ...useInputBaseProps(),
  disable: {
    type: Boolean,
    default: false,
  },
  size: {
    type: String as PropType<'xs' | 'sm' | 'md' | 'lg' | 'xl'>,
    default: 'md',
  },
  // Latest pickable day, 'YYYY-MM-DD' (e.g. today for reports).
  max: {
    type: String,
    default: null,
  },
  numberOfMonths: {
    type: Number,
    default: 1,
  },
})

const emit = defineEmits(['update:model-value'])

// The default placeholder (global.input.date*Placeholder) mirrors the
// Buddhist-era date the field shows.
const { t } = useI18n()
const { dateFormat } = useFormatter()

const open = ref(false)

// Two months side by side need a wide screen; on a phone they would stack into
// a tall calendar, so a phone always shows one month.
const wide = window.matchMedia('(min-width: 768px)')
const isWide = ref(wide.matches)
const onWideChange = (e: MediaQueryListEvent) => { isWide.value = e.matches }
onMounted(() => wide.addEventListener('change', onWideChange))
onBeforeUnmount(() => wide.removeEventListener('change', onWideChange))
const monthsShown = computed(() => (isWide.value ? props.numberOfMonths : 1))
const maxDate = computed(() => (props.max ? parseDate(props.max) : undefined))

const rangeLabel = computed(() => {
  if (!props.modelValue?.start || !props.modelValue?.end) return ''
  return `${dateFormat(props.modelValue.start)} - ${dateFormat(props.modelValue.end)}`
})

// reka-ui's RangeCalendarRoot only manages its own internal start/end state when its bound
// value is `undefined` ("passive" mode) — passing `null` instead makes it treat the range as
// externally controlled and immediately read `.start` off that `null`, crashing on open. So
// "no range yet" must be represented as `undefined` here, never `null`.
const fromProp = (value: { start: string; end: string } | null): DateRange | undefined => {
  if (!value?.start || !value?.end) return undefined
  try {
    return { start: parseDate(value.start), end: parseDate(value.end) }
  } catch {
    return undefined
  }
}

// A range calendar needs to hold a mid-selection state (start picked, end not yet) while
// the user is clicking through it. Binding the calendar directly to a computed derived from
// props.modelValue would collapse that mid-selection back to empty on every first click,
// since the parent's value isn't a complete range yet — so a plain local ref holds the
// calendar's live state instead, and only fires the parent update once a range completes.
const calendarValue = ref<DateRange | undefined>(fromProp(props.modelValue))

// Guard both directions on value equality, not object identity — fromProp()/emit() build a
// fresh plain object every time, so without this the two watchers would ping-pong forever
// even when the actual dates haven't changed.
watch(() => props.modelValue, (value) => {
  const start = value?.start ?? null
  const end = value?.end ?? null
  const current = calendarValue.value
  if ((current?.start?.toString() ?? null) === start && (current?.end?.toString() ?? null) === end) return
  calendarValue.value = fromProp(value)
})

watch(calendarValue, (value) => {
  if (!value?.start || !value?.end) return
  const start = value.start.toString()
  const end = value.end.toString()
  if (props.modelValue?.start === start && props.modelValue?.end === end) return
  emit('update:model-value', { start, end })
  // A finished range closes the popover (the second click).
  open.value = false
})
</script>
