<template>
  <!-- Where a branch delivers and what each area costs: area | fee rows. -->
  <ul class="flex flex-col gap-0.5 rounded-lg bg-(--color-light-gray-1) px-2.5 py-1.5 text-sm" :aria-label="t('branches.delivery.zones')">
    <li v-for="zone in zones" :key="zone.id" class="flex justify-between gap-3">
      <span class="min-w-0 truncate">{{ zone.name }}</span>
      <span v-if="perKm" class="shrink-0 tabular-nums">{{ t('branches.delivery.km', { km: zone.distance_km }) }}</span>
      <span v-else class="shrink-0 tabular-nums" :class="zone.fee === 0 ? 'text-(--color-success-text)' : ''">{{ zone.fee === 0 ? t('branches.delivery.zoneFree') : currency(zone.fee) }}</span>
    </li>
  </ul>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

// `perKm`: priced by distance, so each area shows its km instead of a flat fee.
defineProps<{ zones: DeliveryZone[], perKm?: boolean }>()

const { t } = useI18n()
const { currency } = useFormatter()
</script>
