<template>
  <div class="relative border-b-2 border-(--color-brand-yellow) bg-linear-to-r from-(--color-brand-ink) via-(--color-brand-blue) to-(--color-brand-blue) text-white" data-cy="branch-bar">
    <button
      type="button"
      class="mx-auto flex h-11 w-full max-w-7xl cursor-pointer items-center gap-2 px-4 text-left md:px-5"
      :aria-expanded="open"
      :aria-controls="listId"
      :aria-label="branch ? t('layout.changeBranch', { name: branch.name }) : t('layout.chooseBranch')"
      data-cy="branch-bar-toggle"
      @click="open = !open"
    >
      <UIcon name="material-symbols:location-on" class="size-5 shrink-0 text-(--color-brand-yellow)" />
      <span class="min-w-0 flex-1 truncate">
        {{ branch?.name ?? t('layout.chooseBranch') }}
        <span v-if="branch" class="ml-1.5 text-xs text-white/70" data-cy="branch-bar-open">{{ openStateText(branch.opening_hours) }}</span>
      </span>
      <UIcon
        name="material-symbols:keyboard-arrow-down"
        class="size-5 shrink-0 transition-transform duration-200"
        :class="{ 'rotate-180': open }"
      />
    </button>

    <Transition
      enter-active-class="transition duration-150 ease-out"
      enter-from-class="opacity-0 -translate-y-1"
      leave-active-class="transition duration-100 ease-in"
      leave-to-class="opacity-0 -translate-y-1"
    >
      <ul
        v-if="open"
        :id="listId"
        class="absolute inset-x-0 top-full max-h-[60vh] overflow-y-auto bg-white text-(--color-black) shadow-lg"
        data-cy="branch-bar-list"
      >
        <li v-for="item in branchStore.items" :key="item.id" class="border-b border-(--color-light-gray-2) last:border-0">
          <button
            type="button"
            class="mx-auto flex w-full max-w-7xl cursor-pointer items-center gap-3 px-4 py-3 text-left hover:bg-(--color-light-gray-1) md:px-5"
            :class="{ 'text-(--color-primary)': item.id === branch?.id }"
            :aria-current="item.id === branch?.id ? 'true' : undefined"
            :data-cy="`branch-bar-option-${item.id}`"
            @click="onPick(item)"
          >
            <span class="min-w-0 flex-1">
              <span class="block truncate">{{ item.name }}</span>
              <span class="block truncate text-xs text-(--color-gray)">{{ openStateText(item.opening_hours) }} · {{ item.tel }}</span>
            </span>
            <UIcon v-if="item.id === branch?.id" name="material-symbols:check" class="size-5 shrink-0" />
          </button>
        </li>
      </ul>
    </Transition>

    <ConfirmDeleteModal
      v-model:open="confirmOpen"
      :title="t('branches.switchTitle')"
      :body="t('branches.switchBody', { count: cartCount })"
      :confirm-label="t('branches.switchConfirm')"
      confirm-color="primary"
      @confirm="confirmSwitch"
    />
  </div>
</template>

<script setup lang="ts">
// The customer's current branch, as a full-width strip under the header.
// Opens a list to switch branch in place.
const { t } = useI18n()
const { openStateText } = useOpeningHours()
const branchStore = useBranchStore()
const listId = useId()
// Shared with layouts/default.vue, which dims the page under the open list
// (it has to sit beside the header, not inside it, to stay below it).
const open = useState('branch-bar-open', () => false)

const branch = computed(() => branchStore.selected)

const { choose, confirmOpen, confirmSwitch, cartCount } = useBranchSwitch()

const onPick = (item: Branch) => {
  open.value = false
  if (item.id !== branch.value?.id) choose(item)
}

const route = useRoute()
watch(() => route.fullPath, () => { open.value = false })
const onKeydown = (event: KeyboardEvent) => {
  if (event.key === 'Escape') open.value = false
}
onMounted(() => window.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
  open.value = false
})
</script>
