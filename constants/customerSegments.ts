// How each customer segment looks (composables/utils/useCustomerSegment.ts
// decides who is in it). Lives in constants/ so Nuxt Icon bundles the icons.
type BadgeColor = 'primary' | 'secondary' | 'success' | 'info' | 'warning' | 'error' | 'neutral'
export const SEGMENT_STYLE: Record<CustomerSegment, { icon: string, color: BadgeColor }> = {
  vip: { icon: 'material-symbols:workspace-premium-outline', color: 'primary' },
  loyal: { icon: 'material-symbols:favorite-outline', color: 'success' },
  new: { icon: 'material-symbols:person-add-outline', color: 'info' },
  occasional: { icon: 'material-symbols:person-outline', color: 'neutral' },
  at_risk: { icon: 'material-symbols:warning-outline', color: 'warning' },
  lapsed: { icon: 'material-symbols:bedtime-outline', color: 'error' },
  prospect: { icon: 'material-symbols:hourglass-empty', color: 'neutral' },
}
