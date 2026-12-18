// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  ssr: false,
  runtimeConfig: {
    public: {
      API_URL: process.env.API_URL,
      // Demo mode: the in-browser mock API (mocks/) answers every request.
      // Defaults to on when no API_URL is configured, so `pnpm dev` works
      // with no backend; set MOCK_API=false to force the real API.
      MOCK_API: process.env.MOCK_API ? process.env.MOCK_API === 'true' : !process.env.API_URL,
      // Read by plugins/sentry.ts. Declaring them here (even with an empty
      // default) is required for Nuxt to expose them on $config.public at
      // all — an undeclared key isn't just "unset", it's absent from the
      // typed config object entirely, so Sentry.init() previously always
      // ran with `dsn: undefined` (silently disabling error reporting) no
      // matter what the deploy environment actually set.
      // LINE Login channel id (LINE Developers console). Without it, and
      // outside demo mode, the LINE buttons are hidden.
      LINE_CHANNEL_ID: process.env.LINE_CHANNEL_ID || '',
      // Automatic slip check (EasySlip result, flagged slips, "saved by the
      // system"). Off by default: staff check every slip by hand. Set
      // SLIP_AUTOCHECK=true to show it again (the mock still simulates it).
      SLIP_AUTOCHECK: process.env.SLIP_AUTOCHECK === 'true',
      SENTRY_DSN: process.env.SENTRY_DSN || '',
      APP_ENV: process.env.APP_ENV || 'development',
    },
  },

  components: {
    dirs: [
      '~/components',
    ],
  },

  imports: {
    dirs: ['stores', 'composables/**'],
  },

  app: {
    head: {
      htmlAttrs: {
        lang: 'th',
      },
      meta: [
        {
          name: 'viewport',
          content: 'width=device-width, initial-scale=1, maximum-scale=1',
        },
      ],
      link: [
        { rel: 'icon', type: 'image/png', href: '/favicon.png' },
        { rel: 'icon', href: '/favicon.ico', sizes: '48x48' },
        { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' },
      ],
    },
  },

  modules: [
    '@pinia/nuxt',
    '@nuxt/ui',
    '@nuxt/test-utils/module',
    '@nuxt/eslint',
    '@nuxtjs/i18n',
  ],

  // Icons are served from this app's own Nitro server (`/api/_nuxt_icon`)
  // out of the locally installed `@iconify-json/material-symbols` package —
  // never fetched from api.iconify.design at runtime. Icons statically
  // referenced in components are additionally inlined into the client
  // bundle (`clientBundle.scan`), so most never hit the network at all.
  // Nuxt UI's built-in icons are remapped to Material Symbols in
  // app.config.ts (`ui.icons`), so no Lucide collection is needed.
  icon: {
    provider: 'server',
    serverBundle: {
      collections: ['material-symbols'],
    },
    fallbackToApi: false,
    clientBundle: {
      scan: {
        globInclude: ['components/**/*.vue', 'pages/**/*.vue', 'layouts/**/*.vue', 'app.vue', 'app.config.ts', 'constants/**/*.ts'],
      },
      sizeLimitKb: 512,
    },
  },

  // Light-only app (the forced-contrast rules in global.css assume it). With
  // the color-mode module on, a stored 'dark'/'system' preference — or the
  // OS setting via 'system' — could still put `.dark` on <html> and flip every
  // Nuxt UI token. Turning Nuxt UI's colorMode integration off means the
  // module is never registered, so nothing can ever add `.dark`.
  ui: {
    colorMode: false,
    // Nuxt UI's six default colour aliases plus `purple` (mapped to
    // Tailwind's violet in app.config.ts) as an extra badge hue. Listing colors replaces the default set, so keep all six.
    theme: {
      colors: ['primary', 'secondary', 'success', 'info', 'warning', 'error', 'purple'],
    },
  },

  css: [
    'assets/styles/global.css',
    'assets/styles/typography.css',
  ],

  build: {
    transpile: ['@vee-validate/rules'],
  },

  vite: {
    plugins: [],
  },

  pinia: {
    storesDirs: ['./stores/**'],
  },

  i18n: {
    restructureDir: '.',
    baseUrl: process.env.NUXT_PUBLIC_SITE_URL,
    defaultLocale: 'th',
    // No route in this app is locale-prefixed (no `/en/...` links/menus
    // anywhere) — without an explicit strategy, `@nuxtjs/i18n` defaults to
    // `prefix_except_default`, whose global route middleware re-derives the
    // active locale from the (always-unprefixed) URL on every navigation,
    // silently resetting a manually-switched locale back to `defaultLocale`
    // on the very next page change. `no_prefix` skips that route-based
    // detection entirely, so the locale set via `setLocale()`  actually persists across navigation.
    strategy: 'no_prefix',
    // Thai only for people using the app: no switcher, and no cookie or
    // browser language can change it. English stays for the e2e suite only
    // (plugins/locale.client.ts).
    detectBrowserLanguage: false,
    locales: [
      {
        code: 'en',
        language: 'en-US',
      },
      {
        code: 'th',
        language: 'th-TH',
      },
    ],
  },

  future: {
    compatibilityVersion: 4,
  },

  compatibilityDate: '2025-03-05',
})
