<template>
  <div>
    <BranchForm v-if="branch" :key="branch.id" :branch="branch" :title="branch.name" />
    <template v-else>
      <PageHeader :title="t('branches.manage.form.editTitle')" @back="navigateTo('/branches')" />
      <NotFoundState v-if="notFound" :message="t('branches.manage.form.notFound')" back-to="/branches" />
      <DetailSkeleton v-else :header="false" />
    </template>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const { t } = useI18n()

definePageMeta({ hideTabBar: true, adminOnly: true })
useHead({ title: t('branches.manage.form.editTitle') })

const route = useRoute()
const branchStore = useBranchStore()
const { notifyApiError } = useApiErrorNotifier()

const branch = ref<Branch | null>(null)
const notFound = ref(false)

onMounted(async () => {
  const id = Number(route.params.id)
  if (!Number.isInteger(id) || id < 1) {
    notFound.value = true
    return
  }
  try {
    branch.value = await branchStore.fetchOne(id)
  } catch (err) {
    notFound.value = true
    if (getApiErrorStatus(err) !== 404) notifyApiError(err)
  }
})
</script>
