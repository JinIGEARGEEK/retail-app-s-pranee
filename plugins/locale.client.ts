import { appLanguage } from '~/composables/utils/useLanguage'

// Thai for everyone (see composables/utils/useLanguage.ts). Also drops the
// language someone picked back when the app had a switcher.
export default defineNuxtPlugin(async (nuxtApp) => {
  localStorage.removeItem('lang')
  const lang = appLanguage()
  if (lang !== 'th') await nuxtApp.$i18n.setLocale(lang)
})
