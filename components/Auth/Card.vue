<template>
  <div class="relative min-h-screen w-full overflow-hidden flex items-center justify-center bg-[linear-gradient(135deg,#15164a_0%,#2E3192_45%,#5257c4_75%,#F07F3C_130%)] p-4">
    <div class="pointer-events-none absolute inset-0">
      <div class="absolute -top-24 -left-16 h-72 w-72 rounded-full bg-linear-to-br from-orange-400/45 to-orange-600/10 blur-3xl" />
      <div class="absolute top-1/3 -right-20 h-96 w-96 rounded-full bg-linear-to-br from-blue-400/40 to-indigo-700/15 blur-3xl" />
      <div class="absolute bottom-0 left-1/4 h-80 w-80 rounded-full bg-linear-to-tr from-cyan-400/30 to-blue-500/10 blur-3xl" />
      <slot name="background" />
    </div>

    <div class="auth-card relative z-10 w-full max-w-sm overflow-hidden rounded-2xl border border-white/25 bg-white/5 p-8 shadow-[0_8px_40px_rgba(2,8,31,0.45)] backdrop-blur-sm backdrop-saturate-50 backdrop-brightness-110" :class="cardClass">
      <!-- glass sheen -->
      <div class="pointer-events-none absolute inset-0 bg-linear-to-br from-white/15 via-white/3 to-transparent" />
      <!-- laser edge highlights: top + left only -->
      <div class="pointer-events-none absolute inset-x-6 top-0 h-px rounded-full bg-linear-to-r from-transparent via-white to-transparent shadow-[0_0_10px_1px_rgba(190,225,255,0.9)]" />
      <div class="pointer-events-none absolute inset-y-6 left-0 w-px rounded-full bg-linear-to-b from-transparent via-white to-transparent shadow-[0_0_10px_1px_rgba(190,225,255,0.9)]" />

      <!-- `logo`: the brand logo on a white plate replaces the icon and title
      (the title stays for screen readers). -->
      <h1 v-if="logo" class="relative z-10 flex justify-center" :class="subtitle ? 'mb-4' : 'mb-8'">
        <span class="rounded-xl bg-white px-4 py-3 shadow-[0_4px_20px_rgba(2,8,31,0.35)]">
          <img src="/images/brand/logo-horizontal.png" :alt="title" class="h-12 w-auto">
        </span>
      </h1>
      <div v-else class="relative z-10 flex items-center justify-center gap-2.5 text-center text-xl font-medium text-white" :class="subtitle ? 'mb-2' : 'mb-8'">
        <UIcon :name="icon" class="size-7" />
        {{ title }}
      </div>
      <p v-if="subtitle" class="relative z-10 mb-6 whitespace-pre-line text-center text-sm text-white">
        {{ subtitle }}
      </p>

      <slot />
    </div>
  </div>
</template>

<script setup lang="ts">
defineProps({
  title: {
    type: String,
    required: true,
  },
  subtitle: {
    type: String,
    default: '',
  },
  icon: {
    type: String,
    default: 'material-symbols:storefront-outline',
  },
  logo: {
    type: Boolean,
    default: false,
  },
  cardClass: {
    type: String,
    default: '',
  },
})
</script>

<style scoped>
.auth-card {
  --color-black: #ffffff;
  --color-gray: #cbd5e1;
}
</style>
