<template>
  <div>
    <ItemForm v-if="product" :key="product.id" :product="product" :title="product.name" />
    <template v-else>
      <PageHeader :title="t('items.form.editTitle')" @back="navigateTo('/items')" />
      <NotFoundState v-if="notFound" :message="t('items.form.notFound')" @back="navigateTo('/items')" />
      <DetailSkeleton v-else :header="false" />
    </template>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const { t } = useI18n()

definePageMeta({ hideTabBar: true })
useHead({ title: t('items.form.editTitle') })

const route = useRoute()
const itemsStore = useItemsStore()
const { notifyApiError } = useApiErrorNotifier()

const product = ref<ManagedProduct | null>(null)
const notFound = ref(false)

onMounted(async () => {
  const id = Number(route.params.id)
  if (!Number.isInteger(id) || id < 1) {
    notFound.value = true
    return
  }
  try {
    product.value = await itemsStore.fetchOne(id)
  } catch (err) {
    notFound.value = true
    if (getApiErrorStatus(err) !== 404) notifyApiError(err)
  }
})
</script>
