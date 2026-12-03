<template>
  <div>
    <ItemForm :title="t('items.form.newTitle')" />
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const { t } = useI18n()

definePageMeta({ hideTabBar: true, adminOnly: true })
useHead({ title: t('items.form.newTitle') })
</script>
