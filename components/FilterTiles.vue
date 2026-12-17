<template>
  <!-- One-tap quick filter shown as small tiles, every option at once and
  never scrolled. In a narrow card (phones) a 3-across grid; from a
  tablet-wide card up the tiles flow and stretch to fill each row, so they
  sit in one row whenever they fit, with no empty slot when they don't.
  Each tile is a short name and its count in the option's badge colour (no
  dots); the picked tile is filled in that colour, an option that needs
  attention is tinted, and an empty one (count 0) goes gray. The full name
  or rule is the tooltip. A radio group: Tab lands on the picked tile,
  arrow keys / Home / End move and pick. -->
  <div class="@container">
    <div
      ref="group"
      class="grid grid-cols-3 gap-1.5 @lg:flex @lg:flex-wrap @lg:gap-1 @5xl:gap-1.5"
      role="radiogroup"
      :aria-label="label"
      @keydown="onKeydown"
    >
      <button
        v-for="(item, i) in items"
        :key="item.value"
        type="button"
        role="radio"
        :aria-checked="modelValue === item.value"
        :tabindex="i === focusIndex ? 0 : -1"
        :title="item.title"
        class="flex h-9 min-w-0 cursor-pointer items-center justify-between gap-1.5 rounded-lg border px-2.5 text-sm whitespace-nowrap @lg:px-2 @lg:text-[14px] @5xl:px-2.5 @5xl:text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-(--color-primary) @lg:shrink @lg:grow @lg:basis-(--tile-basis)"
        :class="[tileClass(item), ONE_ROW[oneRowAt ?? '5xl'], { 'col-span-3': i === 0 && items.length % 3 === 1, 'col-span-2': i === 0 && items.length % 3 === 2 }]"
        :style="{ '--tile-basis': twoRowBasis }"
        :data-active="modelValue === item.value || undefined"
        :data-empty="isEmpty(item) || undefined"
        :data-cy="`${cyPrefix}-${item.value}`"
        @click="pick(i)"
      >
        <span class="truncate">{{ item.label }}</span>
        <span
          v-if="item.count !== undefined"
          class="shrink-0 font-semibold tabular-nums"
          :data-cy="`${cyPrefix}-${item.value}-count`"
        >{{ numberFormat(item.count) }}</span>
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { BadgeColor } from '~/composables/utils/useBadgeColor'

// A badge colour (useBadgeColor.ts), or 'plain' for the uncoloured "All".
export type FilterTileTone = BadgeColor | 'plain'
export interface FilterTile {
  value: string
  label: string
  title?: string
  count?: number
  tone: FilterTileTone
  urgent?: boolean
}

const props = defineProps<{
  modelValue: string
  items: FilterTile[]
  label: string
  cyPrefix: string
  // Card width (container query) from which all tiles fit in one row.
  oneRowAt?: '3xl' | '5xl'
}>()
const emit = defineEmits<{ 'update:modelValue': [value: string] }>()

const { numberFormat } = useFormatter()

// Colours by badge tone (the 700 shades, >= 4.5:1 with white; purple uses
// its 700 too). Idle: white tile, tinted border, text in that colour;
// urgent: tinted fill; picked: filled with white text. Written out so
// Tailwind sees every class.
const TILE_TONE: Record<FilterTileTone, { on: string, border: string, text: string, urgent: string }> = {
  // "All": no colour of its own until picked.
  plain: { on: 'border-primary bg-primary', border: 'border-(--color-light-gray-2)', text: 'text-(--color-black)', urgent: 'bg-(--color-light-gray-1)' },
  primary: { on: 'border-primary bg-primary', border: 'border-primary/30', text: 'text-primary', urgent: 'bg-primary/10' },
  secondary: { on: 'border-(--color-secondary-700) bg-(--color-secondary-700)', border: 'border-(--color-secondary-700)/30', text: 'text-(--color-secondary-700)', urgent: 'bg-(--color-secondary-700)/10' },
  warning: { on: 'border-warning bg-warning', border: 'border-warning/30', text: 'text-warning', urgent: 'bg-warning/10 hover:bg-warning/15' },
  error: { on: 'border-error bg-error', border: 'border-error/30', text: 'text-error', urgent: 'bg-error/10 hover:bg-error/15' },
  info: { on: 'border-info bg-info', border: 'border-info/30', text: 'text-info', urgent: 'bg-info/10 hover:bg-info/15' },
  purple: { on: 'border-(--ui-color-purple-700) bg-(--ui-color-purple-700)', border: 'border-(--ui-color-purple-700)/30', text: 'text-(--ui-color-purple-700)', urgent: 'bg-(--ui-color-purple-700)/10' },
  success: { on: 'border-success bg-success', border: 'border-success/30', text: 'text-success', urgent: 'bg-success/10 hover:bg-success/15' },
  neutral: { on: 'border-(--color-dark-gray) bg-(--color-dark-gray)', border: 'border-(--color-light-gray-2)', text: 'text-(--color-dark-gray)', urgent: 'bg-(--color-light-gray-1)' },
}

// Phones show 3 across; with one tile over (10 = All + 9) the first
// takes its own row so the rest fill the grid evenly.
// Two even rows below `oneRowAt`: half the tiles (rounded up) per row.
const twoRowBasis = computed(() => {
  const perRow = Math.ceil(props.items.length / 2)
  return `calc((100% - ${perRow - 1} * 0.25rem) / ${perRow})`
})
const ONE_ROW = { '3xl': '@3xl:basis-auto', '5xl': '@5xl:basis-auto' } as const

// Nothing in it (and not picked): gray, so the busy ones stand out. Still
// tappable; "All" never goes gray.
const isEmpty = (item: FilterTile) => item.count === 0 && item.tone !== 'plain' && props.modelValue !== item.value

const tileClass = (item: FilterTile) => {
  const tone = TILE_TONE[item.tone]
  if (props.modelValue === item.value) return ['font-medium text-white shadow-sm', tone.on]
  if (isEmpty(item)) return 'border-(--color-light-gray-2) bg-white text-(--color-gray) hover:bg-(--color-light-gray-1)'
  return [item.urgent ? tone.urgent : 'bg-white hover:bg-(--color-primary-bg)', tone.border, tone.text]
}

// Roving focus: only the picked tile (or the first) is in the Tab order.
const group = useTemplateRef<HTMLElement>('group')
const focusIndex = computed(() => Math.max(0, props.items.findIndex(i => i.value === props.modelValue)))
const pick = (i: number) => {
  const item = props.items[i]
  if (item && item.value !== props.modelValue) emit('update:modelValue', item.value)
}
const onKeydown = (e: KeyboardEvent) => {
  const n = props.items.length
  const step: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }
  let next: number
  if (e.key in step) next = (focusIndex.value + step[e.key]! + n) % n
  else if (e.key === 'Home') next = 0
  else if (e.key === 'End') next = n - 1
  else return
  e.preventDefault()
  pick(next)
  group.value?.querySelectorAll<HTMLButtonElement>('[role=radio]')[next]?.focus()
}
</script>
