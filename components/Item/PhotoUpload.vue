<template>
  <div>
    <input
      :id="inputId"
      ref="inputRef"
      type="file"
      :accept="SLIP_ACCEPT"
      class="sr-only"
      data-cy="item-photo-input"
      :aria-invalid="!!error"
      :aria-describedby="hintId"
      @change="onPick"
    >
    <div class="flex flex-col gap-3">
      <div class="relative aspect-square w-full max-w-60 overflow-hidden rounded-xl bg-(--color-light-gray-1) ring ring-(--color-card-border)">
        <img v-if="shownUrl" :src="shownUrl" :alt="t('items.form.photo.alt')" class="size-full object-cover" data-cy="item-photo-preview">
        <div v-else class="flex size-full items-center justify-center text-(--color-gray)">
          <UIcon name="material-symbols:image-outline" class="size-8" />
        </div>
      </div>
      <div class="flex min-w-0 flex-col gap-2">
        <div class="flex flex-wrap gap-2">
        <label
          :for="inputId"
          class="inline-flex w-fit cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 py-1.5 text-sm text-(--color-primary) ring ring-(--color-primary) transition-colors hover:bg-(--color-primary-bg)"
        >
          <UIcon name="material-symbols:upload" class="size-4" />
          {{ shownUrl ? t('items.form.photo.change') : t('items.form.photo.pick') }}
        </label>
        <button
          v-if="shownUrl"
          type="button"
          class="inline-flex w-fit cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 py-1.5 text-sm text-(--color-danger-text) transition-colors hover:bg-(--color-danger-toast-bg)"
          data-cy="item-photo-remove"
          @click="askRemove()"
        >
          <UIcon name="material-symbols:delete-outline" class="size-4" />
          {{ t('items.form.photo.remove') }}
        </button>
        </div>
        <p :id="hintId" class="text-xs text-(--color-gray)">{{ t('items.form.photo.hint') }}</p>
        <p v-if="error" class="text-xs text-(--color-danger-text)" data-cy="item-photo-error">{{ error }}</p>
      </div>
    </div>
    <ConfirmDeleteModal v-model:open="removeOpen" :body="t('items.form.photo.removeConfirm')" @confirm="confirmRemove" />
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

// Product photo: shows the saved image (`currentUrl`) until a new file is
// picked or it's removed. The parent owns the File and the removed flag.
const props = defineProps<{
  currentUrl: string | null
  error?: string
}>()
const file = defineModel<File | null>({ required: true })
const removed = defineModel<boolean>('removed', { default: false })
const emit = defineEmits<{ invalid: [message: string] }>()

const { t } = useI18n()
const inputId = useId()
const hintId = useId()
const inputRef = ref<HTMLInputElement | null>(null)
const previewUrl = ref<string | null>(null)

watch(file, (f) => {
  if (previewUrl.value) URL.revokeObjectURL(previewUrl.value)
  previewUrl.value = f ? URL.createObjectURL(f) : null
}, { immediate: true })
onBeforeUnmount(() => {
  if (previewUrl.value) URL.revokeObjectURL(previewUrl.value)
})

const shownUrl = computed(() => previewUrl.value ?? (removed.value ? null : props.currentUrl))

const onPick = (event: Event) => {
  const picked = (event.target as HTMLInputElement).files?.[0]
  if (inputRef.value) inputRef.value.value = ''
  if (!picked) return
  const problem = slipFileProblem(picked)
  if (problem) {
    emit('invalid', t(`items.form.photo.errors.${problem}`))
    return
  }
  file.value = picked
  removed.value = false
}

const { open: removeOpen, request: askRemove, confirm: confirmRemove } = useConfirmRemove({
  remove: () => {
    file.value = null
    removed.value = true
  },
})
</script>
