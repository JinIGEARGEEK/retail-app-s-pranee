<template>
  <UCard :ui="{ body: 'p-0 sm:p-0' }" data-cy="order-internal">
    <template #header>
      <div class="flex items-center gap-2">
        <UIcon name="material-symbols:groups-outline" class="size-5 text-(--color-primary)" aria-hidden="true" />
        <p class="flex-1 font-medium">{{ t('orders.internal.heading') }}</p>
        <span class="inline-flex items-center gap-1 rounded bg-(--color-light-gray-1) px-1.5 py-0.5 text-[11px] leading-none text-(--color-dark-gray) ring ring-(--color-light-gray-2)">
          <UIcon name="material-symbols:lock-outline" class="size-3" aria-hidden="true" />
          {{ t('orders.internal.staffOnly') }}
        </span>
      </div>
    </template>

    <div v-if="loading" class="flex flex-col gap-3 p-4">
      <USkeleton class="h-16 rounded-lg" />
      <USkeleton class="h-10 rounded-lg" />
    </div>

    <p v-else-if="loadFailed" class="p-4 text-sm text-(--color-gray)">
      {{ t('orders.internal.loadFailed') }}
      <button type="button" class="cursor-pointer text-(--color-primary) underline" @click="load()">{{ t('orders.internal.retry') }}</button>
    </p>

    <template v-else>
      <!-- Pinned internal note -->
      <section class="border-b border-(--color-light-gray-2) p-4" :aria-label="t('orders.internal.note')">
        <div v-if="editingNote" class="flex flex-col gap-2">
          <UTextarea
            ref="noteInput"
            v-model="noteDraft"
            :rows="3"
            autoresize
            :maxlength="NOTE_MAX"
            :placeholder="t('orders.internal.notePlaceholder')"
            :aria-label="t('orders.internal.note')"
            class="w-full"
            data-cy="internal-note-input"
            @keydown.meta.enter.prevent="saveNote"
            @keydown.ctrl.enter.prevent="saveNote"
            @keydown.esc="cancelNote"
          />
          <div class="flex justify-end gap-2">
            <UButton variant="outline" color="neutral" size="sm" :label="t('orders.internal.cancel')" @click="cancelNote" />
            <UButton size="sm" :label="t('orders.internal.saveNote')" :loading="savingNote" data-cy="internal-note-save" @click="saveNote" />
          </div>
        </div>

        <div
          v-else-if="internal?.note"
          class="group relative rounded-lg bg-(--color-warning-bg) px-3 py-2.5 ring ring-(--color-brand-yellow)/60"
          data-cy="internal-note"
        >
          <p class="mb-1 flex items-center gap-1 text-xs font-medium text-(--color-dark-gray)">
            <UIcon name="material-symbols:push-pin-outline" class="size-3.5" aria-hidden="true" />
            {{ t('orders.internal.note') }}
          </p>
          <p class="text-sm whitespace-pre-line" data-cy="internal-note-body">{{ internal.note.body }}</p>
          <p class="mt-1.5 text-[11px] text-(--color-gray)">
            {{ t('orders.internal.editedBy', { name: internal.note.updated_by_name, time: dateTimeFormat(internal.note.updated_at) }) }}
          </p>
          <UButton
            icon="material-symbols:edit-outline"
            variant="ghost"
            color="primary"
            size="xs"
            class="absolute top-1.5 right-1.5"
            :aria-label="t('orders.internal.editNote')"
            data-cy="internal-note-edit"
            @click="editNote"
          />
        </div>

        <button
          v-else
          type="button"
          class="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-dashed border-(--color-light-gray-2) px-3 py-2.5 text-sm text-(--color-gray) transition-colors hover:border-(--color-primary) hover:text-(--color-primary)"
          data-cy="internal-note-add"
          @click="editNote"
        >
          <UIcon name="material-symbols:push-pin-outline" class="size-4" />
          {{ t('orders.internal.addNote') }}
        </button>
      </section>

      <!-- Team comments -->
      <section class="p-4" :aria-label="t('orders.internal.comments')">
        <p class="mb-3 text-xs text-(--color-gray)">
          {{ t('orders.internal.comments') }} · {{ internal?.comments.length ?? 0 }}
        </p>

        <ol v-if="internal?.comments.length" class="mb-3 flex flex-col gap-3" data-cy="internal-comments">
          <li v-for="comment in internal.comments" :key="comment.id" class="group flex gap-2.5" :data-cy="`internal-comment-${comment.id}`">
            <span
              class="flex size-7 shrink-0 items-center justify-center rounded-full text-[11px] font-medium"
              :class="comment.author_id === userStore.id ? 'bg-(--color-primary) text-white' : 'bg-(--color-secondary-bg) text-(--color-brand-ink)'"
              aria-hidden="true"
            >{{ initialsOf(comment.author_name) }}</span>
            <div class="min-w-0 flex-1">
              <p class="flex items-baseline gap-1.5 text-xs">
                <span class="truncate font-medium">{{ comment.author_name }}</span>
                <span class="shrink-0 text-(--color-gray)">{{ dateTimeFormat(comment.created_at) }}</span>
              </p>
              <p class="mt-0.5 text-sm break-words whitespace-pre-line">{{ comment.body }}</p>
            </div>
            <UButton
              v-if="comment.author_id === userStore.id"
              icon="material-symbols:delete-outline"
              variant="ghost"
              color="error"
              size="xs"
              class="shrink-0 self-start opacity-60 group-hover:opacity-100 focus-visible:opacity-100"
              :aria-label="t('orders.internal.deleteComment')"
              :data-cy="`internal-comment-delete-${comment.id}`"
              @click="() => { deleting = comment }"
            />
          </li>
        </ol>

        <div class="flex flex-col gap-2">
          <UTextarea
            v-model="commentDraft"
            :rows="2"
            autoresize
            :maxrows="6"
            :maxlength="NOTE_MAX"
            :placeholder="t('orders.internal.commentPlaceholder')"
            :aria-label="t('orders.internal.commentLabel')"
            class="w-full"
            data-cy="internal-comment-input"
            @keydown.meta.enter.prevent="sendComment"
            @keydown.ctrl.enter.prevent="sendComment"
          />
          <div class="flex items-center justify-between gap-2">
            <span class="text-[11px] text-(--color-gray)">{{ t('orders.internal.sendHint') }}</span>
            <UButton
              size="sm"
              icon="material-symbols:send-outline"
              :label="t('orders.internal.send')"
              :disabled="!commentDraft.trim()"
              :loading="sending"
              data-cy="internal-comment-send"
              @click="sendComment"
            />
          </div>
        </div>
      </section>
    </template>

    <ConfirmDeleteModal
      :open="!!deleting"
      :title="t('orders.internal.deleteTitle')"
      :body="t('orders.internal.deleteBody')"
      :confirm-label="t('orders.internal.deleteComment')"
      @update:open="(open: boolean) => { if (!open) deleting = null }"
      @confirm="removeComment"
    />
  </UCard>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

// Staff-only workspace on an order: one pinned internal note and the team's
// comment thread. Neither is ever shown to (or served to) the customer.
const props = defineProps<{ orderId: number }>()

const NOTE_MAX = 1000
const POLL_MS = 20_000

const { t } = useI18n()
const { dateTimeFormat } = useFormatter()
const { success } = useNotify()
const { notifyApiError } = useApiErrorNotifier()
const ordersStore = useOrdersStore()
const userStore = useUserStore()

const internal = ref<OrderInternal | null>(null)
const loading = ref(true)
const loadFailed = ref(false)

// "สมศรี (คลังสินค้า)" → initials of the name words only, not the role.
const initialsOf = (name: string) => {
  const words = name.replace(/\(.*?\)/g, ' ').split(/\s+/).filter(w => /^\p{L}/u.test(w))
  return nameInitials(words[0] ?? '', words[1] ?? '')
}

const load = async (silent = false) => {
  if (!silent) loading.value = true
  try {
    internal.value = await ordersStore.fetchInternal(props.orderId)
    loadFailed.value = false
  } catch (err) {
    if (!silent) {
      loadFailed.value = true
      notifyApiError(err)
    }
  } finally {
    loading.value = false
  }
}

// --- Pinned note ---
const editingNote = ref(false)
const noteDraft = ref('')
const savingNote = ref(false)
const noteInput = ref<{ textareaRef?: HTMLTextAreaElement } | null>(null)

const editNote = async () => {
  noteDraft.value = internal.value?.note?.body ?? ''
  editingNote.value = true
  await nextTick()
  noteInput.value?.textareaRef?.focus()
}
const cancelNote = () => {
  editingNote.value = false
}
const saveNote = async () => {
  if (savingNote.value) return
  savingNote.value = true
  try {
    internal.value = await ordersStore.saveInternalNote(props.orderId, noteDraft.value.trim())
    editingNote.value = false
    success(t('orders.internal.noteSaved'))
  } catch (err) {
    notifyApiError(err)
  } finally {
    savingNote.value = false
  }
}

// --- Comments ---
const commentDraft = ref('')
const sending = ref(false)
const deleting = ref<OrderComment | null>(null)

const sendComment = async () => {
  const body = commentDraft.value.trim()
  if (!body || sending.value) return
  sending.value = true
  try {
    internal.value = await ordersStore.addComment(props.orderId, body)
    commentDraft.value = ''
  } catch (err) {
    notifyApiError(err)
  } finally {
    sending.value = false
  }
}

const removeComment = async () => {
  const comment = deleting.value
  deleting.value = null
  if (!comment) return
  try {
    internal.value = await ordersStore.deleteComment(props.orderId, comment.id)
    success(t('orders.internal.commentDeleted'))
  } catch (err) {
    notifyApiError(err)
  }
}

// Teammates' new comments show up without a reload (not while typing a note).
onMounted(() => load())
const poll = setInterval(() => {
  if (document.visibilityState === 'visible' && !editingNote.value && !sending.value) load(true)
}, POLL_MS)
onBeforeUnmount(() => clearInterval(poll))
watch(() => props.orderId, () => load())
</script>
