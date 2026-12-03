<template>
  <div>
    <BranchForm :title="t('branches.manage.form.newTitle')" />
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const { t } = useI18n()

definePageMeta({ hideTabBar: true, adminOnly: true })
useHead({ title: t('branches.manage.form.newTitle') })
</script>
