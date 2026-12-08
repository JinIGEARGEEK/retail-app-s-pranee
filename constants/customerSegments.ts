// How each customer segment looks (composables/utils/useCustomerSegment.ts
// decides who is in it). Colour carries the segment's health everywhere it
// shows — badge, dot, bar — so the list reads at a glance without icons:
// blue/green = doing well, blue = new, amber = at risk, red = lapsed,
// gray = no status. The name is always printed next to the colour.
// `icon` is kept for the few places that still pair one with a heading.
type BadgeColor = 'primary' | 'secondary' | 'success' | 'info' | 'warning' | 'error' | 'neutral'
export const SEGMENT_STYLE: Record<CustomerSegment, { icon: string, color: BadgeColor, dot: string }> = {
  vip: { icon: 'material-symbols:workspace-premium-outline', color: 'primary', dot: 'bg-(--color-segment-vip)' },
  loyal: { icon: 'material-symbols:favorite-outline', color: 'success', dot: 'bg-(--color-segment-loyal)' },
  new: { icon: 'material-symbols:person-add-outline', color: 'info', dot: 'bg-(--color-segment-new)' },
  occasional: { icon: 'material-symbols:person-outline', color: 'neutral', dot: 'bg-(--color-segment-quiet)' },
  at_risk: { icon: 'material-symbols:warning-outline', color: 'warning', dot: 'bg-(--color-segment-at-risk)' },
  lapsed: { icon: 'material-symbols:bedtime-outline', color: 'error', dot: 'bg-(--color-segment-lapsed)' },
  prospect: { icon: 'material-symbols:hourglass-empty', color: 'neutral', dot: 'bg-(--color-segment-quiet)' },
}
