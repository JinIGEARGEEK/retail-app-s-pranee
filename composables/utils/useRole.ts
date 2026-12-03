import { useI18n } from 'vue-i18n'

// Mirrors the backend's role allow-list checks so the frontend can hide or
// disable actions the backend would 403 anyway, instead of letting the user
// hit a dead end. Never a security boundary on its own.
export const useRole = () => {
  const { t } = useI18n()
  const userStore = useUserStore()

  const hasRole = (...roles: Role[]): boolean => roles.includes(userStore.role)

  const roleLabel = (role: Role): string => t(`global.roles.${role}`)

  return { hasRole, roleLabel }
}
