// Made-to-order items (สินค้าสั่งผลิต): sized by the customer, priced by size
// and options. Pure functions, used by the shop (preview), the staff order
// form and the mock API (the one that decides), so they never disagree.
//
//   measure = 1 (each) | length in m | width × height in m² (area)
//   unit price = measure × rate + Σ picked choices
//   a choice adds a flat amount per piece, or per m / m² when `per_basis`
//   (the rate is the item's price, or its contractor price for contractors)
export const MAX_CUSTOM_OPTIONS = 6
export const MAX_CUSTOM_CHOICES = 12
export const MAX_CUSTOM_SIZE_CM = 100000

export const SIZE_KEYS: CustomSizeKey[] = ['width', 'height', 'length']
export const SIZE_LABEL: Record<CustomSizeKey, string> = { width: 'กว้าง', height: 'สูง', length: 'ยาว' }
export const BASIS_UNIT: Record<Exclude<CustomBasis, 'each'>, string> = { area: 'ตร.ม.', length: 'ม.' }

const round2 = (n: number) => Math.round(n * 100) / 100

export const isMadeToOrder = (p: { kind?: string } | null | undefined): boolean => p?.kind === 'custom'

// Which sizes a basis needs: area = width and height, length = length, each = none.
export const requiredSizes = (basis: CustomBasis): CustomSizeKey[] =>
  basis === 'area' ? ['width', 'height'] : basis === 'length' ? ['length'] : []

// What the price is "per" for the customer: "ตร.ม.", "ม." or the item's unit.
export const rateUnit = (spec: MadeToOrderSpec, unit: string): string => (spec.basis === 'each' ? unit : BASIS_UNIT[spec.basis])

export type ConfigProblem = 'size_required' | 'size_out_of_range' | 'option_required' | 'option_invalid'

// Checks a pick against the item's setup; null when it is fine.
export const configProblem = (spec: MadeToOrderSpec, config: LineConfig | null | undefined): ConfigProblem | null => {
  for (const size of spec.sizes) {
    const value = config?.sizes?.[size.key]
    if (value == null || !Number.isFinite(value)) return 'size_required'
    if (value < size.min || value > size.max) return 'size_out_of_range'
  }
  for (const option of spec.options) {
    const choiceId = config?.options?.[option.id]
    if (choiceId == null) {
      if (option.required) return 'option_required'
      continue
    }
    if (!option.choices.some(c => c.id === choiceId)) return 'option_invalid'
  }
  return null
}

// How many m, m² or pieces one piece measures.
export const measureOf = (spec: MadeToOrderSpec, config: LineConfig): number => {
  const m = (key: CustomSizeKey) => (config.sizes[key] ?? 0) / 100
  if (spec.basis === 'area') return m('width') * m('height')
  if (spec.basis === 'length') return m('length')
  return 1
}

// The price of one piece, or null when the pick is not valid.
export const customUnitPrice = (spec: MadeToOrderSpec, rate: number, config: LineConfig | null | undefined): number | null => {
  if (!config || configProblem(spec, config)) return null
  const measure = measureOf(spec, config)
  let price = measure * rate
  for (const option of spec.options) {
    const choice = option.choices.find(c => c.id === config.options[option.id])
    if (choice) price += choice.per_basis ? choice.add * measure : choice.add
  }
  return round2(price)
}

const sizeText = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 2 })

// "กว้าง 120 ซม.", "ความหนา: 5 มม." rows for a cart line or an order line.
export const specRows = (spec: MadeToOrderSpec, config: LineConfig): SpecRow[] => [
  ...spec.sizes.map(s => ({ label: SIZE_LABEL[s.key], value: `${sizeText(config.sizes[s.key] ?? 0)} ซม.` })),
  ...spec.options.flatMap((o) => {
    const choice = o.choices.find(c => c.id === config.options[o.id])
    return choice ? [{ label: o.name, value: choice.label }] : []
  }),
]

// Same pick = same cart line; a different size or option is its own line.
export const configKey = (config: LineConfig | null | undefined): string => {
  if (!config) return ''
  const sizes = SIZE_KEYS.filter(k => config.sizes[k] != null).map(k => `${k}=${config.sizes[k]}`).join(',')
  const options = Object.keys(config.options).map(Number).sort((a, b) => a - b).map(id => `${id}=${config.options[id]}`).join(',')
  return `${sizes}|${options}`
}

// The price a customer sees before picking: the rate, "from" when options add on.
export const hasPricedOptions = (spec: MadeToOrderSpec): boolean => spec.options.some(o => o.choices.some(c => c.add > 0))

export const emptySpec = (): MadeToOrderSpec => ({ basis: 'area', sizes: [{ key: 'width', min: 10, max: 300 }, { key: 'height', min: 10, max: 300 }], options: [], lead_days: null })
