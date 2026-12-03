// Thai tax ID (เลขประจำตัวผู้เสียภาษี): 13 digits, mod-11 check digit — the
// same scheme for juristic and personal IDs. Used by the `tax_id` Vee-Validate
// rule (plugins/vee-validate.ts) and any form that captures a tax-invoice buyer.

// Tax IDs are often written grouped ("0-1055-12345-67-8"); spaces and any
// dash (pasted values carry en dashes / non-breaking spaces) are dropped.
export const normalizeTaxId = (value: string) => value.replace(/[\s\p{Pd}]/gu, '')

export const isValidThaiTaxId = (value: string) => {
  const digits = normalizeTaxId(value)
  if (!/^\d{13}$/.test(digits)) return false
  let sum = 0
  for (let i = 0; i < 12; i++) sum += Number(digits[i]) * (13 - i)
  return (11 - (sum % 11)) % 10 === Number(digits[12])
}

// Branch code / postal code — 5 digits each (branch "00000" = head office).
export const HEAD_OFFICE_BRANCH_CODE = '00000'
export const isFiveDigitCode = (value: string) => /^\d{5}$/.test(value)
