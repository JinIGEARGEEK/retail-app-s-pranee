// A stand-in for the slip checking service (EasySlip, POST /v2/verify/bank).
// The real call is made by the backend, which keeps the API key: the browser
// never talks to EasySlip. This module answers the same questions from the
// demo data so the Payments screens can be tried without a key:
//   - genuine?  a slip whose file name contains "fake" is "not found"
//   - used before?  the same image already sent for another order (or sent
//     earlier for this one) is a duplicate: the fingerprint is the image itself
//   - right account?  a file name containing "wrong" paid some other account
//   - right amount?  the amount printed on the seed slips; "short" in the file
//     name pays ฿100 less; any other upload pays exactly what is due
import { db } from './db'
import type { MockOrder, MockSlip } from './db'

const sha256Hex = async (text: string): Promise<string> => {
  if (globalThis.crypto?.subtle) {
    const digest = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
    return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('')
  }
  // Plain-http pages have no SubtleCrypto: a simple hash is enough for a demo.
  let h = 5381
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0
  return Math.abs(h).toString(16).padStart(16, '0').repeat(4)
}

const isSeedPlaceholder = (slip: MockSlip) => slip.url.startsWith('data:image/svg+xml')

// Seed slips are one drawing per amount, so the order joins the fingerprint;
// an uploaded image is fingerprinted by its own pixels (as a bank reference is).
const fingerprint = (slip: MockSlip, order: MockOrder) =>
  sha256Hex(isSeedPlaceholder(slip) ? `${slip.url}#${order.id}` : slip.url)

const amountDueOf = (order: MockOrder) => order.amount_due ?? order.total

const amountOnSlip = (slip: MockSlip, order: MockOrder): number => {
  if (isSeedPlaceholder(slip)) {
    try {
      const printed = decodeURIComponent(slip.url.split(',')[1] ?? '').match(/฿([\d,]+\.\d{2})/)
      if (printed) return Number(printed[1]!.replace(/,/g, ''))
    } catch { /* fall through to the order's amount */ }
  }
  const due = amountDueOf(order)
  return /short/i.test(slip.file_name) ? Math.max(1, due - 100) : due
}

const SENDER_BANK = 'ธนาคารกสิกรไทย'

export const verifySlip = async (order: MockOrder, slip: MockSlip, checkedBy: string | null): Promise<SlipVerification> => {
  const expected = amountDueOf(order)
  const base = { checked_at: new Date().toISOString(), checked_by_name: checkedBy, expected_amount: expected }

  if (/fake/i.test(slip.file_name)) {
    // EasySlip: SLIP_NOT_FOUND, no QR code the bank recognises.
    return {
      ...base,
      status: 'not_genuine',
      trans_ref: null, paid_at: null, amount: null,
      sender_name: null, sender_bank: null, receiver_name: null, receiver_bank: null,
      duplicate_order_number: null,
      checks: { genuine: false, unique: null, receiver: null, amount: null },
    }
  }

  const mine = await fingerprint(slip, order)
  let earlierUse: MockOrder | null = null
  for (const other of db().orders) {
    for (const used of [other.slip, ...(other.earlier_slips ?? [])]) {
      if (!used || used === slip) continue
      const sentFirst = used.uploaded_at < slip.uploaded_at || (used.uploaded_at === slip.uploaded_at && other.id < order.id)
      if (sentFirst && await fingerprint(used, other) === mine) { earlierUse = other; break }
    }
    if (earlierUse) break
  }

  const branch = db().branches.find(b => b.id === order.branch_id)
  const wrongAccount = /wrong/i.test(slip.file_name)
  const receiverOk = !wrongAccount
  const paid = amountOnSlip(slip, order)
  const amountOk = Math.abs(paid - expected) < 0.005

  const status: SlipCheckStatus = earlierUse ? 'duplicate' : !receiverOk ? 'wrong_receiver' : !amountOk ? 'amount_mismatch' : 'verified'
  return {
    ...base,
    status,
    trans_ref: `EZ${mine.slice(0, 18).toUpperCase()}`,
    paid_at: new Date(new Date(slip.uploaded_at).getTime() - 2 * 60_000).toISOString(),
    amount: paid,
    sender_name: order.contact_name,
    sender_bank: SENDER_BANK,
    receiver_name: wrongAccount ? 'นาย สมศักดิ์ ใจดี' : branch?.payment.account_name ?? null,
    receiver_bank: wrongAccount ? 'ธนาคารกรุงไทย' : branch?.payment.bank_name ?? null,
    duplicate_order_number: earlierUse?.number ?? null,
    checks: { genuine: true, unique: !earlierUse, receiver: receiverOk, amount: amountOk },
  }
}
