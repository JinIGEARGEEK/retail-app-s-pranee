// The app is Thai only. English is kept (locales/**/en.ts) so the e2e suite,
// written in English, can still run: it sets `e2e-lang` in localStorage
// (e2e/support.ts `useEnglish`). Nothing in the app sets that key.
export const E2E_LANG_KEY = 'e2e-lang'
export type AppLanguage = 'th' | 'en'
export const appLanguage = (): AppLanguage =>
  (import.meta.client && localStorage.getItem(E2E_LANG_KEY) === 'en' ? 'en' : 'th')
