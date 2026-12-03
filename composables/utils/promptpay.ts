// Thai QR Payment (PromptPay) payload — the EMVCo text a banking app reads.
// A dynamic QR with the amount filled in, so the customer can't key in the
// wrong total. `id`: a mobile number (10 digits, 0xxxxxxxxx) or a national
// ID / tax ID (13 digits); dashes and spaces are ignored.
const tlv = (tag: string, value: string) => `${tag}${String(value.length).padStart(2, '0')}${value}`

// CRC-16/CCITT-FALSE over the payload, as EMVCo requires (tag 63).
export const crc16 = (text: string) => {
  let crc = 0xFFFF
  for (let i = 0; i < text.length; i++) {
    crc ^= text.charCodeAt(i) << 8
    for (let b = 0; b < 8; b++) crc = (crc & 0x8000) ? ((crc << 1) ^ 0x1021) & 0xFFFF : (crc << 1) & 0xFFFF
  }
  return crc.toString(16).toUpperCase().padStart(4, '0')
}

export const promptPayPayload = (id: string, amount?: number | null): string | null => {
  const digits = id.replace(/\D/g, '')
  let account: string
  if (digits.length === 10 && digits.startsWith('0')) account = tlv('01', `0066${digits.slice(1)}`)
  else if (digits.length === 13) account = tlv('02', digits)
  else return null
  const withAmount = amount != null && amount > 0
  const body = [
    tlv('00', '01'),
    tlv('01', withAmount ? '12' : '11'), // 12 = one-time (dynamic), 11 = reusable
    tlv('29', tlv('00', 'A000000677010111') + account),
    tlv('53', '764'), // THB
    ...(withAmount ? [tlv('54', amount.toFixed(2))] : []),
    tlv('58', 'TH'),
  ].join('')
  const toSign = `${body}6304`
  return toSign + crc16(toSign)
}
