// Shared glass-panel look for filter bars and form cards across list pages —
// centralized so call sites can't drift out of sync.
// Border tint matches the sidebar nav item's active/focus blue glow
// (layouts/default.vue's `.sidebar-nav-link.is-active`/`:focus-visible` ring,
// a brand-indigo tint) so glass panels read as part of the same visual system.
export const GLASS_PANEL_UI = { root: 'bg-white/65 backdrop-blur-2xl border border-[rgba(46,49,146,0.3)] ring-0 shadow-xl' }

// List-page search/filter panel: the glass look with tight padding, so the
// list starts higher on the first screen.
export const FILTER_PANEL_UI = { ...GLASS_PANEL_UI, body: 'p-2.5 sm:p-3' }

// Customer app cards: rounder (rounded-3xl), borderless white lifted by a
// soft shadow, with a plain header instead of the staff gray band.
export const CUSTOMER_CARD_UI = {
  root: 'rounded-3xl bg-white/90 ring-0 shadow-soft backdrop-blur divide-y-0',
  header: 'bg-transparent px-4 pt-4 pb-1 sm:px-5 sm:pt-5',
  body: 'px-4 pb-4 pt-3 sm:px-5 sm:pb-5',
}

// Fixed categorical color order for chart bars / stat-card icon chips that
// need to distinguish several same-shaped items (categories, branches,
// payment methods) — validated together (light mode, all 6 checks pass)
// via the dataviz skill's validate_palette.js. Never cycle past this list; a
// 5th+ item should fall back to CHART_FALLBACK_COLOR rather than reusing a hue.
export const CHART_CATEGORICAL_COLORS = [
  { bar: 'bg-(--color-accent-green)', iconClass: 'text-(--color-accent-green)', iconBgClass: 'bg-(--color-accent-green)/25' },
  { bar: 'bg-(--color-info-toast)', iconClass: 'text-(--color-info-toast)', iconBgClass: 'bg-(--color-info-toast)/25' },
  { bar: 'bg-(--color-warning-hover)', iconClass: 'text-(--color-warning-hover)', iconBgClass: 'bg-(--color-warning-hover)/25' },
  { bar: 'bg-(--color-chart-violet)', iconClass: 'text-(--color-chart-violet)', iconBgClass: 'bg-(--color-chart-violet)/25' },
]
export const CHART_FALLBACK_COLOR = { bar: 'bg-(--color-gray)/50', iconClass: 'text-(--color-gray)', iconBgClass: 'bg-(--color-gray)/15' }

// Raw CSS-var equivalents of the palette above, for contexts that need a
// literal color value (e.g. inside `color-mix()`) rather than a Tailwind
// utility class — same order, so picking "index i" gives the same hue
// either way.
export const CHART_CATEGORICAL_COLOR_VARS = [
  'var(--color-accent-green)',
  'var(--color-info-toast)',
  'var(--color-warning-hover)',
  'var(--color-chart-violet)',
]


// For a UTooltip carrying a sentence or two rather than a short label. Nuxt
// UI's default tooltip is a fixed-height (h-6), single-line, `truncate`d
// chip, so longer text gets cut off; this lets it wrap within a readable
// width instead.
export const MULTILINE_TOOLTIP_UI = {
  content: 'h-auto max-w-xs py-1.5 leading-relaxed',
  text: 'whitespace-normal overflow-visible',
}
