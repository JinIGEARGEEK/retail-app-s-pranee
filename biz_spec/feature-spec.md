# S-Pranee Ordering App — Feature Spec

> Status: ✅ built · 🚧 partial · ⬜ not started. Keep in sync with what is built.
> Requirements (2026-12-03): authentication, branch selection, items selection, checkout (attach slip + key in information), order status tracking.

## 1. Overview
Customers of ส.ปราณี (อ.บ้านผือ) order building materials online from a chosen branch, pay by bank transfer / PromptPay, attach the transfer slip, and follow the order until it is picked up or delivered. Staff verify slips and move orders through their statuses.

Nuxt 4 SPA. The backend contract is `api-system-spec.md`; until it exists, the app runs on the in-browser demo API in `mocks/`.

## 2. Roles
| Role | Can |
|---|---|
| Customer | Register/sign in, pick a branch, shop, check out, track/cancel own orders, re-send a slip |
| Staff | See all orders (filter by branch/status), view slips, change order status |

## 3. Requirements
| ID | Requirement | Route | Status |
|---|---|---|---|
| FR-AUTH-1 | Sign in with email + password; session restored on reload; session expiry returns to login with redirect | `/login` | ✅ |
| FR-AUTH-2 | Customer self-registration (name, phone, email, password) | `/register` | ✅ |
| FR-AUTH-3 | Change password; forced change when `must_change_password` | `/account/change-password`, `/change-password` | ✅ |
| FR-AUTH-4 | Sign up / sign in with LINE (LINE Login): a new LINE user finishes with name, phone, email (no password); any account links or unlinks LINE on its profile | `/login`, `/register`, `/auth/line/callback`, `/account` | ✅ |
| FR-BR-1 | Choose the branch to order from (address, hours, phone); remembered across visits | `/home` | ✅ |
| FR-BR-2 | Switching branch with a non-empty cart asks first and empties the cart (prices/stock are per branch) | `/home` | ✅ |
| FR-SHOP-1 | Browse the branch's products: search (name/SKU), category filter, price/unit, out-of-stock state | `/shop` | ✅ |
| FR-SHOP-2 | Cart: add with quantity, change quantity, remove, total (VAT-inclusive); persists across reloads | header, `/shop` | ✅ |
| FR-CO-1 | Key in contact name + phone (prefilled), pickup or delivery, delivery address (required for delivery), preferred date (not past), note | `/checkout` | ✅ |
| FR-CO-2 | Show the branch's bank account / PromptPay and the amount; attach the slip (JPG/PNG/WEBP ≤ 5 MB, preview) — required | `/checkout` | ✅ |
| FR-CO-3 | Place order; server re-prices items and rejects out-of-stock lines | `/checkout` | ✅ |
| FR-TRK-1 | Customer order list with status filter and search | `/orders` | ✅ |
| FR-TRK-2 | Order page: status tracker (pickup/delivery path), timestamps, history with notes, items, details, slip; auto-refresh every 20 s until completed/cancelled | `/orders/:id` | ✅ |
| FR-TRK-3 | Rejected payment: show the reason, let the customer attach a new slip → back to review | `/orders/:id` | ✅ |
| FR-TRK-4 | Customer cancels while the order is under review / payment rejected | `/orders/:id` | ✅ |
| FR-STF-1 | Staff order list: all branches, branch/status filters, search by number or customer | `/orders` | ✅ |
| FR-STF-2 | Staff status change limited to allowed moves; reason required for reject/cancel | `/orders/:id` | ✅ |
| FR-STF-3 | Staff/Admin edit an open order's contact, delivery address, preferred date, note and tax-invoice details (not items/prices/fulfillment) | `/orders/:id` | ✅ |
| FR-STF-4 | Staff/Admin edit a customer's name, phone and sign-in email | `/customers/:id` | ✅ |
| FR-NTF-1 | Notify the customer (LINE/SMS) when the status changes | — | ⬜ |

## 4. Order statuses
| Status | TH | Meaning | Next (staff) |
|---|---|---|---|
| `pending_approval` | รอร้านอนุมัติ | A **special order**: a Customer's order over its branch's limits (`approval.min_total` on the order total, `approval.min_quantity` on any single line; `approval.item_rules` on particular items added up, e.g. rebar of any size from 1,000 pieces; any one triggers, empty = no limit). Held, no payment yet (a slip sent with it is ignored); stock is held. Only an **Admin** decides | awaiting_payment (approved; the customer can then pay), cancelled (declined, reason required). Staff see it but have no move. The customer can also cancel |
| `awaiting_payment` | รอชำระเงิน | Placed without a slip (pay later); stock is held, no auto-cancel | confirmed (paid at the counter), cancelled; customer sends slip → pending_review |
| `pending_review` | รอตรวจสอบการชำระเงิน | Placed, slip waiting for staff | confirmed, payment_rejected, cancelled |
| `payment_rejected` | การชำระเงินไม่ผ่าน | Slip not accepted (reason required; optional `amount_due` when the slip was short, so the customer tops up just that) | cancelled; customer re-sends slip → pending_review |
| `confirmed` | ยืนยันคำสั่งซื้อแล้ว | Payment OK | preparing, cancelled |
| `preparing` | กำลังจัดเตรียมสินค้า | Picking goods | ready_for_pickup (pickup) / out_for_delivery (delivery) |
| `ready_for_pickup` | พร้อมให้รับสินค้า | Waiting at branch | completed |
| `out_for_delivery` | กำลังจัดส่ง | On the way | completed |
| `completed` | เสร็จสิ้น | Done | — |
| `cancelled` | ยกเลิกแล้ว | Cancelled (reason required from staff) | — |

Rules live in `composables/utils/useOrderStatus.ts` (UI) and must match the backend (`mocks/handlers.ts` enforces them in demo mode).

## 5. Open questions
- ~~Delivery fee and delivery area?~~ Decided 2026-12-14: each branch lists its delivery areas (name + fee); the customer picks one at checkout and pays that area's fee, free from the branch's `free_over`.
- ~~Delivery by distance (own truck)?~~ Decided 2026-12-15 (system owner): the shop delivers with its own truck at ฿20 per km, and the owner changes the promotion whenever they like (e.g. this month: spend ฿10,000, the first 30 km are free, the rest ฿20/km). A branch prices delivery either per km (`delivery.rate_per_km`, × the picked area's `distance_km`) or, when that is empty, by the picked area's flat fee. `free_over` is replaced by `delivery.promotions`, a list (`id`, `min_subtotal`, `free_km` or empty = all free, optional `starts_on` / `ends_on`); a branch can set up several, and they may share days: the customer gets the best one earned, the most km free (updated 2026-12-17). Orders record `distance_km` (the km the fee was based on).
- Minimum order / bulk pricing for contractors?
- Real product catalog, images, per-branch prices and stock source (POS/ERP sync?).
- Customer notifications channel (LINE OA, SMS)?
- Slip verification: manual only, or a slip-verification API?
- Tax invoice (ใบกำกับภาษีเต็มรูป) requests at checkout?
- Refund process for cancelled-after-payment orders.


## Made-to-order items (สินค้าสั่งผลิต) - added 2026-12-17

Items cut or built to the customer's size (glass, angle iron, tarpaulin, doors). Kept in the item menu on their own tab. No stock. The customer enters the sizes (cm) and picks options (thickness, colour, finish); the price follows: rate per piece, per metre or per m² x the size, plus what each choice adds (flat, or per m / m²). Contractors use their own rate. Each size/option combination is its own cart and order line; the order keeps what was picked. Open: deposit before production, production status steps, and a minimum charge per piece are not built.
