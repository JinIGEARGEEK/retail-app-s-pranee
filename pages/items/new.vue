<template>
  <div>
    <ItemForm :title="kind === 'custom' ? t('items.custom.newTitle') : t('items.form.newTitle')" :kind="kind" />
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
// ?kind=custom opens the made-to-order form.
const kind = useRoute().query.kind === 'custom' ? 'custom' : 'stock'

definePageMeta({ hideTabBar: true, adminOnly: true })
useHead({ title: t('items.form.newTitle') })
</script>
