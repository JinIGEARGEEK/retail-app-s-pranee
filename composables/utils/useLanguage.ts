import { setLocale as setVeeValidateLocale } from '@vee-validate/i18n'

export const APP_LANGUAGES = [
  { code: 'th', label: 'ไทย', short: 'TH' },
  { code: 'en', label: 'English', short: 'EN' },
] as const

export type AppLanguage = typeof APP_LANGUAGES[number]['code']

// Relies on Nuxt's auto-imported `useI18n` (not vue-i18n's): only the
// module-augmented composable exposes `setLocale`, which persists the choice
// (cookie) so @nuxtjs/i18n doesn't revert it on the next navigation.
export const useLanguage = () => {
  const { locale, setLocale } = useI18n()

  const switchLang = (lang: AppLanguage) => {
    setLocale(lang)
    // Read by plugins/vee-validate.ts on the next boot; set live here so
    // validation messages switch without a reload.
    localStorage.setItem('lang', lang)
    setVeeValidateLocale(lang)
  }

  return { locale, switchLang }
}
