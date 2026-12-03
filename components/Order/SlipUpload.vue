<template>
  <div>
    <input
      :id="inputId"
      ref="inputRef"
      type="file"
      :accept="SLIP_ACCEPT"
      class="sr-only"
      data-cy="slip-input"
      :aria-invalid="!!error"
      :aria-describedby="error ? `${errorId} ${hintId}` : hintId"
      @change="onPick"
    >

    <div
      class="grid gap-3 rounded-xl border-2 border-dashed p-3 transition-colors"
      :class="[
        modelValue ? 'grid-cols-2' : 'grid-cols-1',
        error ? 'border-(--color-danger-toast) bg-(--color-danger-toast-bg)' : dragging ? 'border-(--color-primary) bg-(--color-primary-bg)' : 'border-(--color-light-gray-2)',
      ]"
      data-cy="slip-dropzone"
      @dragover.prevent="dragging = true"
      @dragleave.prevent="dragging = false"
      @drop.prevent="onDrop"
    >
      <!-- The chosen slip, with a remove button. -->
      <div v-if="modelValue && previewUrl" class="relative h-44 overflow-hidden rounded-lg bg-(--color-light-gray-1) ring ring-(--color-card-border)">
        <img :src="previewUrl" :alt="t('checkout.slip.previewAlt')" class="size-full object-contain" data-cy="slip-preview">
        <button
          type="button"
          class="absolute top-2 right-2 flex size-8 cursor-pointer items-center justify-center rounded-lg bg-black/55 text-white transition-colors hover:bg-black/75"
          :aria-label="t('checkout.slip.remove')"
          data-cy="slip-remove"
          @click="clear"
        >
          <UIcon name="material-symbols:delete-outline" class="size-5" />
        </button>
        <p class="absolute inset-x-0 bottom-0 truncate bg-black/45 px-2 py-1 text-xs text-white">
          {{ modelValue.name }} · {{ fileSize(modelValue.size) }}
        </p>
      </div>

      <!-- Upload tile (a "change" tile once a slip is chosen). -->
      <label
        :for="inputId"
        class="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg bg-white p-4 text-center ring ring-(--color-card-border) transition-colors hover:ring-(--color-primary)"
        :class="modelValue ? 'h-44' : 'h-40'"
      >
        <span class="flex size-11 items-center justify-center rounded-full bg-(--color-primary-bg)">
          <UIcon name="material-symbols:upload" class="size-6 text-(--color-primary)" />
        </span>
        <span class="text-sm">{{ modelValue ? t('checkout.slip.change') : t('checkout.slip.upload') }}</span>
        <span v-if="!modelValue" class="text-xs text-(--color-gray)">{{ t('checkout.slip.pick') }}</span>
      </label>
    </div>

    <p :id="hintId" class="mt-2 text-xs text-(--color-gray)">{{ t('checkout.slip.hint') }}</p>
    <p v-if="error" :id="errorId" class="mt-1 text-xs text-(--color-danger-text)" data-cy="slip-error">{{ error }}</p>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

// Payment-slip picker with preview. Validates type/size on pick (the API
// validates again); the parent owns the File and any API error message.
const props = defineProps<{
  modelValue: File | null
  error?: string
}>()

const emit = defineEmits<{
  'update:modelValue': [file: File | null]
  'invalid': [message: string]
}>()

const { t } = useI18n()
const inputId = useId()
const errorId = useId()
const hintId = useId()
const inputRef = ref<HTMLInputElement | null>(null)
const dragging = ref(false)
const previewUrl = ref<string | null>(null)

watch(() => props.modelValue, (file) => {
  if (previewUrl.value) URL.revokeObjectURL(previewUrl.value)
  previewUrl.value = file ? URL.createObjectURL(file) : null
}, { immediate: true })
onBeforeUnmount(() => {
  if (previewUrl.value) URL.revokeObjectURL(previewUrl.value)
})

const fileSize = (bytes: number) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.ceil(bytes / 1024)} KB`)

const resetInput = () => {
  if (inputRef.value) inputRef.value.value = ''
}

const accept = (file: File | undefined) => {
  if (!file) return
  const problem = slipFileProblem(file)
  resetInput()
  if (problem) {
    emit('invalid', t(`checkout.slip.errors.${problem}`))
    return
  }
  emit('update:modelValue', file)
}

const clear = () => {
  resetInput()
  emit('update:modelValue', null)
}

const onPick = (event: Event) => accept((event.target as HTMLInputElement).files?.[0])
const onDrop = (event: DragEvent) => {
  dragging.value = false
  accept(event.dataTransfer?.files?.[0])
}
</script>
