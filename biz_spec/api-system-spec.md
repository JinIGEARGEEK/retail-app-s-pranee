# S-Pranee Ordering App — API Contract

The backend this frontend expects. The in-browser demo API (`mocks/handlers.ts`) implements exactly this contract, so it doubles as an executable reference.

## Conventions
- Base `${API_URL}/api/v1`; `Authorization: Bearer <token>` on every call except login/register and `/auth/line`, `/auth/line/register`.
- Success: `ApiResponse<T>` = `{ data, page, per_page, total, total_page, next, prev }`. Lists accept `page`, `per_page` (≤ 200).
- Errors: `{ error: { code, message, fields? } }`. 401 = not signed in, 403 = wrong role, 404 = not found **or not yours**, 409 = invalid state change, 422 = validation (`fields: { name: [code] }`, codes: `required`, `invalid`, `duplicate`, `not_found`, `not_an_option`, `too_short`, `past_date`, `out_of_stock`, `invalid_file`).
- Dates: ISO 8601 timestamps; `preferred_date` is date-only `YYYY-MM-DD`. Money: baht, 2 decimals, VAT-inclusive.
- Types: `interfaces/auth.d.ts`, `interfaces/shop.d.ts`.
- **Roles**: `Customer`; `Staff` (works the orders and stock of the branches in `user.branch_ids`); `Admin` (every branch, plus the catalog, branches and staff accounts). "Staff" below means Staff or Admin; out-of-scope orders answer 404, out-of-scope stock 403.

## Auth
| Method | Path | Body → Response |
|---|---|---|
| POST | `/auth/login` | `{ email, password }` → `AuthResponse { access_token, user }` (`user.branch_ids`); 401 `INVALID_CREDENTIALS`; 403 `ACCOUNT_DISABLED` when `is_active` is false |
| POST | `/auth/register` | `RegisterPayload` → 201 `AuthResponse` (role Customer); 422 `email: duplicate` |
| GET | `/auth/me` | → `User` |

A disabled account's existing tokens stop working (401) as soon as it is disabled.
| POST | `/auth/logout` | → 204 |
| POST | `/auth/change-password` | `{ current_password, new_password, confirm_password }` → `User & { access_token }`; clears `must_change_password`. When `user.has_password` is false (LINE-only account) `current_password` is ignored: this sets the first password |
| POST | `/auth/line` | `{ code, redirect_uri }` (LINE Login authorization code) → `LineAuthResponse`: `{ status: 'signed_in', access_token, user }` when that LINE account is linked, else `{ status: 'needs_registration', line_token, profile: { display_name, picture_url, email } }` (`line_token` valid 30 min); 401 `LINE_AUTH_FAILED` (bad or used code); 403 `ACCOUNT_DISABLED` |
| POST | `/auth/line/register` | `LineRegisterPayload { line_token, first_name, last_name, tel, email }` → 201 `AuthResponse` (role Customer, `has_password: false`, LINE linked); 401 `LINE_TOKEN_EXPIRED`; 422 `email: duplicate` (that person signs in with email and links LINE from their profile) |
| POST | `/auth/line/link` | Signed in. `{ code, redirect_uri }` → `User` with `line` set; 409 `LINE_ALREADY_LINKED` when that LINE account belongs to another account; 401 `LINE_AUTH_FAILED` |
| DELETE | `/auth/line/link` | Signed in → `User` with `line: null`; 409 `PASSWORD_REQUIRED` when `has_password` is false (they could no longer sign in) |

`User.line` = `{ display_name, picture_url, linked_at } | null`. The backend keeps the LINE user id (never sent to the client) and uses it for LINE OA messages. LINE Login uses the channel in `LINE_CHANNEL_ID` with scope `profile openid email` and `bot_prompt=aggressive` (offers to add the shop's LINE OA as a friend); the redirect URI is `<app origin>/auth/line/callback`.

## Staff accounts (Admin only)
| Method | Path | Notes |
|---|---|---|
| GET | `/staff` | `StaffMember[]` (Staff and Admin users) |
| GET | `/staff/:id` | `StaffMember` |
| POST | `/staff` | `StaffSavePayload { first_name, last_name, email (unique), tel, role: Staff\|Admin, branch_ids (required for Staff, ignored for Admin), is_active }` → 201 `StaffCreated { staff, temporary_password }`; the account has `must_change_password: true` |
| PUT | `/staff/:id` | Same body. 422 `is_active: self` (turning off your own account), `role: last_admin` (no active Admin would be left) |
| DELETE | `/staff/:id` | → 204. 422 `id: delete_self` (your own account; so an Admin always remains). Their sessions end; comments and status history keep the name they were written under |
| POST | `/staff/:id/reset-password` | → `StaffCreated` with a new temporary password; `must_change_password: true` |

## Customers (Staff; enabling/disabling Admin only)

**Price tiers.** Every user has `price_tier: general | contractor` (default `general`, shown in `User`). Staff (customers in their scope) and Admin change it: `PATCH /customers/:id { price_tier }` (422 `price_tier: not_an_option`). `POST /orders` prices items server-side from the customer's tier and stores it as `order.price_tier`.
Staff see customers who have ordered at their branches; Admin sees every customer account. Figures count only the orders the viewer can see; `total_spent` counts paid orders (confirmed onwards).

**Segments (CRM).** Hand-made customer tags: a `CustomerSegment { id, name, description }` that Admin creates (name required, up to 40 characters, unique ignoring case; description optional, up to 200) and Staff put on customers. A customer can carry several; they come back as `segments: { id, name }[]` (in creation order). Deleting a segment removes it from every customer.

| Method | Path | Notes |
|---|---|---|
| GET | `/customer-segments` | Staff. → `CustomerSegment[] { id, name, description, customers }` (`customers` = those in the viewer's scope) |
| POST | `/customer-segments` | Admin only. `{ name, description }`; 422 `name: required\|too_long\|duplicate`, `description: too_long`. → 201 `CustomerSegment` |
| PUT | `/customer-segments/:id` | Admin only. Same body and errors; 404 if missing |
| DELETE | `/customer-segments/:id` | Admin only. 204; the segment leaves every customer |
| PUT | `/customers/:id/segments` | Staff (customers in their scope) + Admin. `{ segment_ids: number[] }` replaces the customer's segments (duplicates ignored; 422 `segment_ids: required\|not_an_option`). → `{ id, name }[]` |
| GET | `/customers/lookup` | Staff. `search` (≥ 2 characters: name, email or ≥ 3 phone digits) → up to 20 active Customer accounts `{ id, first_name, last_name, tel, email, price_tier }`, any branch (the order picker) |
| GET | `/customers` | Paged `CustomerSummary[] { id, first_name, last_name, email, tel, is_active, price_tier, created_at, orders, open_orders, total_spent, last_order_at, paid_orders, segments }`. `search` (name, email, or ≥ 3 phone digits), `status` (`active`\|`inactive`), `sort` (`-last_order_at` default, `total_spent`, `orders`, `paid_orders`, `created_at`, `first_name`; customers who never ordered come last); 422 `sort: not_an_option`; filter `price_tier` (`general`\|`contractor`), `segment_id` (a segment id; 422 `not_an_option`), `branch_id` (only customers who ordered there, and every figure counts that branch only; 403 outside a Staff member's branches). The envelope also carries `segment_counts { all, general, contractor, by_segment: { <segment id>: n } }`: customers per segment and per price list after every filter except `segment_id` (the list page's tiles) |
| GET | `/customers/:id` | `CustomerDetail` = summary + `average_order`, `cancelled_orders`, `favourite_branch`, `delivery_share` (%), `addresses` (up to 3 recent delivery addresses), `note` (`OrderInternalNote \| null`, staff-only), `first_order_at`, `days_between_orders` (average gap between paid orders; null with fewer than two), `orders_90d`, `by_branch[] { branch_id, branch_name, orders, paid_orders, total_spent, average_order, last_order_at, share }` (only branches the viewer can see; `share` = % of spend), `by_month[] { month: 'YYYY-MM', sales, orders }` (last 6 months), `top_products[]` (5, by amount). 404 outside the viewer's scope |
| GET | `/customers/:id/insights` | `from`, `to` (`YYYY-MM-DD`, ≤ 366 days; 422 `invalid`\|`too_long`), optional `branch_id` (403 outside a Staff member's branches) → `CustomerInsights`: paid orders in the period (`sales`, `orders`, `average`, `products_bought`, `delivery_fees`, `cancelled { orders, amount }`), `previous { sales, orders, average }` (same number of days before), `by_day[]` + `previous_by_day[]` (aligned), `by_fulfillment`, `by_weekday[]` (1 = Mon … 7 = Sun), `timeline[]` (each paid order: `order_id, number, created_at, total, branch_name`), `rhythm { average_days, median_days, shortest_days, longest_days, last_order_at, days_since_last, next_expected_at }` (gaps between paid orders in the period; next = last paid order + median gap), `by_category[] { category_id, name, sales, orders, share }`, `products[]` (every item: `sku, name, unit, category_name, quantity, sales, orders, share, last_bought_at, previous_sales, every_days`). 404 outside the viewer's scope |
| PUT | `/customers/:id/note` | `{ body }` (≤ 1000) → the note, or `null` when `body` is empty (removes it); 422 `body: too_long` |
| PUT | `/customers/:id` | Staff (customers in their scope; Admin all). `CustomerProfilePayload { first_name, last_name (≤ 60), tel (9–10 digits), email (unique — the sign-in email) }` → `CustomerDetail`; 422 `email: invalid\|duplicate`, `tel: invalid`. Past orders keep their `contact_name` / `contact_tel` |
| PATCH | `/customers/:id` | `is_active` Admin only; `price_tier` Staff (customers in their scope, else 404) and Admin. `{ is_active?: boolean, price_tier?: 'general'\|'contractor' }` (at least one) → `CustomerDetail`; 422 `is_active: required` (neither sent) / `invalid`, `price_tier: not_an_option`. Disabling blocks sign-in (403 `ACCOUNT_DISABLED`) and ends open sessions |
| POST | `/customers/import` | Admin. `{ rows: [{ row, email, first_name?, last_name?, tel?, price_tier?, is_active? }] }` (≤ 5000). Matched by email: a new one opens a Customer account (first/last name and tel required) with `must_change_password: true` and a one-time password, returned once in `accounts: [{ row, email, name, temporary_password }]`; a known customer is updated with the fields sent; a Staff/Admin email → `email: duplicate`. → `ImportResult` |

## Catalog
| Method | Path | Notes |
|---|---|---|
| GET | `/branches` | `Branch[]` incl. `payment` (the **active** transfer account: bank / PromptPay customers pay to), `payment_accounts` (every account `{ id, bank_name, account_name, account_number, promptpay_id, is_active }`; customers get only the active one) and `opening_hours`. Customers get open branches only (`is_active`); Staff get all |
| GET | `/branches/:id` | Staff only. `Branch` |
| POST | `/branches` | Admin only. JSON `BranchSavePayload`: `code` (2–10 of A–Z 0–9 -, upper-cased, unique), `name` (unique, ≤ 80), `address` (≤ 300), `tel` (9–10 digits), `map_url` (http(s) or empty), `is_active`, `payment_accounts: [{ id (positive, unique in the branch), bank_name, account_name, account_number, promptpay_id?, is_active }]` (1–10, **exactly one `is_active`**; errors `payment_accounts: required\|too_many\|one_active\|invalid`, `payment_accounts.<i>.bank_name\|account_name\|account_number: required`; `payment` is derived from the active one; a lone `payment { … }` is still accepted as the branch's only account, errors `payment.bank_name` …), `delivery { enabled (default false), zones: [{ id (positive, unique in the branch), name (≤ 60, unique case-insensitive), fee ≥ 0 (flat price, used when `rate_per_km` is null), distance_km 0–1000, ≤ 2 decimals (km from the branch; > 0 when `rate_per_km` is set) }] (at least one while enabled, ≤ 30), rate_per_km ≥ 0 \| null (฿ per km; null = flat fee per area), min_days \| max_days whole days 0–60 \| null (delivery period after the order; both or neither while enabled, errors `delivery.min_days\|max_days: invalid\|required`, `delivery.max_days: before_min`), promotions: [{ id (positive, unique in the branch), name (≤ 60), min_subtotal ≥ 0, free_km > 0 \| null (km free; null = all free), starts_on \| ends_on 'YYYY-MM-DD' \| null (inclusive, ends not before starts) }] (≤ 10; no two may share a day, an empty start or end is open ended; at most one runs on any day) }` (errors `delivery.zones: required\|too_many\|invalid`, `delivery.zones.<i>.name: required\|too_long\|duplicate`, `delivery.zones.<i>.fee: invalid`, `delivery.zones.<i>.distance_km: invalid\|required`, `delivery.zones.<i>.distance_km: invalid\|required`, `delivery.rate_per_km: invalid`, `delivery.promotions: too_many`, `delivery.promotions.<i>.<id\|name\|min_subtotal\|free_km\|starts_on\|ends_on>: too_long\|invalid\|before_start\|overlap` (`overlap` on `starts_on` of the later promotion)), `opening_hours` — exactly 7 days Monday→Sunday `{ day, is_open, open, close, breaks: [{ start, end }] }` ('HH:MM'; close after open; up to 4 breaks, each inside the hours, not overlapping; stored earliest first). Day errors come back as `opening_hours.<index>`: `time` / `order` / `break` / `overlap` / `too_many`. → 201 |
| PUT | `/branches/:id` | Admin only. Same body. Closing the last open branch → 422 `is_active: last_active`. Past orders keep their `branch_name` |
| DELETE | `/branches/:id` | Admin only. → 204. 422 `id: branch_has_orders` (it has taken orders: close it instead), `id: last_active` (the last open branch). Its stock rows and movements go; Staff lose it from `branch_ids` |
| GET | `/categories` | `Category[]` |
| GET | `/branches/:id/products` | `search` (name/SKU), `category_id`; `Product[]` (active items only) with this branch's `stock` and `in_stock` (`stock > 0`). **Priced for the caller's `price_tier`**: `price` = what they pay (the item's `contractor_price` for contractor accounts when set, else the general price), `general_price` = the general price |

## Items & stock (Staff — 403 for customers; create/edit Admin only)
| Method | Path | Notes |
|---|---|---|
| GET | `/products` | Paged `ManagedProduct[]` (`stock: [{branch_id, quantity, low_stock_at}]` for every branch — each branch has its own alert level). `search` (name/SKU), `category_id`, `status` (`active`\|`inactive`), `stock_status` (`out` = 0, `low` = 1…that branch's `low_stock_at`, in any of the user's branches; narrow with `branch_id`), `sort` (`name` default, `price`, `-…`) |
| GET | `/products/:id` | `ManagedProduct`, 404 if unknown |
| GET | `/products/stock-alerts` | `StockAlerts { out, low }` — active items out / at or below a branch's own `low_stock_at` in the user's branches (nav badge) |
| GET | `/products/:id/stock-movements` | Paged `StockMovement[]`, newest first, user's branches only; `branch_id` to narrow. Reasons: `opening`, `receive`, `count`, `order`, `cancel`, `item_form` — each with `change`, `quantity_after`, `note`, `order_id/order_number`, `by_name` |
| POST | `/products` | Admin. **multipart**: `sku` (unique, upper-cased, ≤ 30), `name` (≤ 120), `category_id`, `unit`, `description` (≤ 300), `price` (> 0, VAT-incl. — the general price), `contractor_price` (optional, empty = none; > 0 and ≤ `price`, else 422 `contractor_price: invalid / above_price`), `is_active`, `stock` (JSON `[{branch_id, quantity ≥ 0, low_stock_at ≥ 0 (default 10)}]`; 422 `stock: invalid`), `image` (optional, JPG/PNG/WEBP ≤ 5 MB). 422 per field (`sku: duplicate` …) → 201 |
| PUT | `/products/:id` | Admin. Same body; `remove_image=1` clears the photo. `stock` rows may leave out `quantity` (the app does: quantities change with `PATCH …/stock`) to update only `low_stock_at`; a sent `quantity` is logged as `item_form` |
| PATCH | `/products/:id/stock` | `{ branch_id, mode: 'add'\|'set', quantity, note? (≤ 200) }` — `add` = goods received (quantity > 0), `set` = stock count (new on-hand). Own branches only (403) |
| DELETE | `/products/:id` | Admin. → 204. 422 `id: product_has_orders` (it has been ordered: hide it instead). Its stock rows and movements go |
| POST | `/products/import` | Admin. CSV/Excel import: `{ rows: [{ row, sku, name?, description?, category_id?, unit?, price?, contractor_price?, is_active?, stock?: [{ branch_id, quantity }] }] }` (≤ 5000; 422 `rows: required \| too_many`). Matched by SKU: a new SKU is created (name, category, unit, price required; stock = opening stock, movement `opening`), a known one updated with only the fields sent (stock = a count, movement `count`, note `นำเข้าจากไฟล์`). Same field rules as POST. → `ImportResult { created, updated, skipped, errors: [{ row, field, code }] }`; `field` is the import's own key (`sku`, `category`, `stock_<branch_id>` …). Bad rows are skipped, the rest saved |

Every stock change (orders, cancellations, receipts, counts, item form) writes a `StockMovement`, so an item's history always adds up to its on-hand count.

## Orders
| Method | Path | Who | Notes |
|---|---|---|---|
| GET | `/orders` | both | Customer: own only. `status`, `branch_id`, `customer_id` (Staff), `search` (number / contact name), `from` / `to` (`YYYY-MM-DD`, the local day placed, inclusive; either optional; 422 `invalid`), `sort` (`-created_at` default, `total`) |
| GET | `/orders/summary` | Staff | `OrderStatusCounts` — orders per status in the user's branches (status chips, nav badge) |
| GET | `/orders/:id` | both | 404 if not the customer's, or outside a Staff member's branches |
| POST | `/orders` | Customer, Staff | **multipart/form-data**: `branch_id`, `contact_name`, `contact_tel`, `fulfillment` (`pickup`\|`delivery`), `delivery_address` (required for delivery), `delivery_zone_id` (required for delivery: one of the branch's `delivery.zones`; 422 `required` / `not_an_option`), `preferred_date` (≥ today, on a day the branch is open — else `branch_closed`; a Customer's delivery with a branch `min_days`/`max_days` must fall from today + min_days to today + max_days — else `outside_period`; Staff are exempt), `note`, `items` (JSON `[{product_id, quantity}]`), `tax_invoice` (optional JSON `{ name, tax_id (13 digits), branch_label (default สำนักงานใหญ่), address }`, errors `tax_invoice.tax_id` …), `slip` (optional file, JPG/PNG/WEBP ≤ 5 MB: order now, pay later). Server prices items from the branch catalog and sets `subtotal`, `distance_km` (the picked zone's km when charged per km, else null), `delivery_fee` (0 for pickup; per km: chargeable km × `rate_per_km`, the zone's `distance_km` less the promotion's free km; else the zone's flat `fee`; while one of the branch's `promotions` is within its dates and `subtotal ≥ min_subtotal`, the first `free_km` km are free, or all of it when `free_km` is null), `delivery_zone` (the zone's name, null for pickup) and `total = subtotal + delivery_fee`; 422 `fulfillment: delivery_unavailable` (branch doesn't deliver), `branch_id: closed` (branch not taking orders), `items: out_of_stock` / `insufficient_stock` (more than the branch has). Placing the order deducts the stock (an unpaid order holds it too; there is no auto-cancel); cancelling (by the customer or Staff) returns it. → 201 `Order` in `pending_review` with a slip, `awaiting_payment` without one; `earlier_slips: []`, `amount_due: null` | **Staff / Admin** place an order for a customer: also `customer_id` (an active Customer account; 422 `customer_id: required\|not_found\|inactive`) and `paid` (`true` = paid at the counter, the order starts `confirmed` with the note *ชำระที่ร้านแล้ว* and no slip). Staff must cover the branch (403). Items are priced for that customer's price list; Staff may override a line's `unit_price` or add manual lines (see `PUT /orders/:id`). A customer's own `paid` / `customer_id` is ignored.
| PUT | `/orders/:id` | Staff | `OrderUpdatePayload { contact_name (≤ 120), contact_tel (9–10 digits), delivery_address (required for delivery orders, ignored for pickup), preferred_date (a *changed* date must be ≥ today and a day the branch is open — `past_date` / `branch_closed`; an unchanged past date may stay), note (≤ 500), tax_invoice (object or null, errors as on POST) }` → `Order`. Items, prices, totals and fulfillment never change. 409 once `completed` / `cancelled` | Also optional `items: [{ product_id, quantity }]` (replaces the lines; only while `awaiting_payment` / `pending_review` / `payment_rejected`, else 409; 422 `items: required\|invalid\|insufficient_stock`). Lines may also be typed in by hand (Staff only; no `product_id`: `name` ≤ 120, `unit` ≤ 20, `unit_price` ≥ 0; no stock is held; stored with `product_id` 0, left out of item reports), and Staff may set any line's `unit_price`; without one an existing line keeps its price and a new one uses the order's price list; stock moves by the difference, subtotal / delivery fee (the order's area) / total are recalculated.
| POST | `/orders/:id/slip` | Customer | multipart `slip`; only from `awaiting_payment` or `payment_rejected` → `pending_review` (else 409). The slip it replaces moves to `earlier_slips` (oldest first) so Staff check a top-up against it |
| GET | `/payments` | Staff | Payments menu: one row per order with a payment (a cancelled order nobody paid is left out), in the user's branches. Filters `search` (order number, customer, slip reference), `state` (`to_check` = `pending_review`, `awaiting` = `awaiting_payment`, `rejected` = `payment_rejected`, `paid` = confirmed onward, `cancelled`), `branch_id`, `from`/`to` (day placed, 422 `invalid`), `sort` (`created_at`, `amount_due`; `-` = descending), `page`, `per_page`. Row: `PaymentRow` `{ id (the order's), order_number, customer_id, contact_name, branch_id, branch_name, order_status, state, method (transfer \| counter = paid without a slip \| null), order_total, amount_due (the order total, or the top-up after a short transfer), paid_at (paid rows), created_at, updated_at, slip (with `verification`) }`. Slips waiting for review are checked before the list is answered if they were not already |
| GET | `/payments/summary` | Staff | `PaymentSummary`: `to_check`, `awaiting`, `rejected`, `paid`, `cancelled` (rows per state, every filter off), `flagged` (slips to check whose result is not `verified`), `paid_today_count`, `paid_today_amount`, `slips_checked` (slips with an EasySlip result), `slips_verified` (of those, status `verified`) |
| POST | `/payments/:orderId/verify` | Staff | Runs the order's current slip through EasySlip again and keeps the result on the slip → `Order` (`slip.verification`, `checked_by_name` = the staff member). 409 `NO_SLIP` without a slip. Never changes the order status: confirming or rejecting is `PATCH /orders/:id/status` |
| POST | `/orders/:id/cancel` | Customer | `{ note }`; only from `awaiting_payment` / `pending_review` / `payment_rejected` (else 409) |
| PATCH | `/orders/:id/status` | Staff | `{ status, note, shipment? }`; only allowed moves (feature-spec §4), else 409; `note` required for `payment_rejected` / `cancelled` (422). `payment_rejected` takes an optional `amount_due` (the amount still short, > 0, 2 decimals, less than `total`; 422 `amount_due: invalid` / `not_less_than_total`) stored as `order.amount_due`: the customer transfers just that (null = the whole `total` again); `confirmed` clears it. `awaiting_payment` → `confirmed` (paid at the counter) or `cancelled`. `out_for_delivery` requires `shipment`: `{ method: 'store', driver_name? }` or `{ method: 'courier', carrier: thailand_post\|kex\|flash\|jt\|best\|other, carrier_name (when other), tracking_number (6–40 of A–Z 0–9 -, upper-cased) }` → stored as `order.shipment` (+ `shipped_at`), shown to the customer |
| POST | `/orders/import` | Admin | Past orders from another system: `{ orders: [{ row, number, created_at (ISO, not future), customer_email \| customer_tel (an existing Customer account), branch_id, status: completed\|cancelled, fulfillment, delivery_address (delivery), delivery_fee, contact_name?, contact_tel?, note, items: [{ row, sku, quantity ≥ 1, unit_price \| null (null = the customer's price today) }] }] }` (≤ 5000). An order whose `number` already exists is skipped (`number: duplicate`), so a file can be imported twice; an empty number gets `SP<yymmdd>-nnnn` from its date. Saved with `price_tier` of the customer, no slip, history `pending_review` → its status (note `นำเข้าจากไฟล์`), both at `created_at`. **No stock moves, no notifications.** Item errors point at the item's `row`. → `ImportResult` (counts are orders) |
| GET | `/orders/:id/internal` | Staff | `{ note: { body, updated_at, updated_by_name } \| null, comments: [{ id, body, created_at, author_id, author_name }] }` — never on the `Order`, 403 for customers |
| PUT | `/orders/:id/internal/note` | Staff | `{ body }` (≤ 1000; empty clears) → the internal object |
| POST | `/orders/:id/comments` | Staff | `{ body }` (required, ≤ 1000) → 201 internal object |
| DELETE | `/orders/:id/comments/:cid` | Staff | Author only (else 403) → internal object |

Every status change appends `{ status, note, created_at, created_by_name }` to `status_history`.

## Notifications (customer)
| Method | Path | Notes |
|---|---|---|
| GET | `/notifications` | `NotificationList { items (newest 30), unread }` — one per Staff status change on the customer's orders |
| POST | `/notifications/read-all` | → 204 |
| POST | `/notifications/:id/read` | → 204 |

The real backend should also push the same update to the customer's LINE (LINE Messaging API, after the customer links their account) — the frontend only shows the in-app bell.

## Reports (Staff: their branches; Admin: all)
Both reports take the same `from`, `to` (`YYYY-MM-DD`, default the last 7 days, ≤ 366 days; 422 `to: invalid` / `too_long`) and `branch_id` (422 `not_found`; 403 when it is outside a Staff member's branches). Without `branch_id`, Staff get every branch they work at.

| Method | Path | Notes |
|---|---|---|
| GET | `/reports/sales` |  → `SalesReport`: `sales`, `orders`, `average`, `delivery_fees`, `cancelled`, `previous { sales, orders }` (the same number of days just before), `awaiting { orders, amount }` (pending_review now), `by_day[]` (every day, zeros included), `previous_by_day[]` (the same for the days before, same length), `by_branch[]`, `by_fulfillment { pickup, delivery }`, `by_tier { general, contractor }` (by the order's price list), `top_products[]` (5, by sales). Sales = paid orders (confirmed onward, not cancelled) by the local day they were placed, VAT and delivery included |
| GET | `/reports/customers` | → `CustomerReport`: `customers` (distinct customers with a paid order in the period), `new_customers` (first paid order ever, in scope, falls in the period), `repeat_rate` (% of those customers with 2 or more paid orders in the period), `sales`, `orders`, `per_customer`, `orders_per_customer`, `previous { customers, sales }`, `by_customer_type { new, returning }` (each `{ customers, sales }`; new = first paid order in scope falls in the period), `segments[] { id, name, customers, sales }` (one per segment: customers in scope carrying it, with `sales` = their spend in the period; a customer in two segments counts in both), `top_customers[]` (10, by spend: `customer_id, name, price_tier, segments, orders, sales, share, last_order_at`), `by_branch[]` (`customers, new_customers, repeat_rate, orders, sales, per_customer`) |

## Receipts
`/orders/:id/receipt` is a frontend page: a printable receipt / tax invoice for `confirmed` onward (not cancelled), built from the `Order` (VAT = total × 7/107) and the seller details in `constants/company.ts` (fictional; serve them from the backend and number documents server-side before go-live).

## Slip verification (EasySlip)

The **backend** calls EasySlip; the API key never reaches the browser. A slip is checked automatically the moment it arrives (`POST /orders` with a slip, `POST /orders/:id/slip`) and again on `POST /payments/:orderId/verify`. The result is stored on the slip as `verification` (null = never checked) and travels inside every `Order` / `PaymentRow` the slip is part of:

```
SlipVerification {
  status: verified | amount_mismatch | wrong_receiver | duplicate | not_genuine | unavailable
  checked_at (ISO), checked_by_name (null = automatic on arrival)
  trans_ref, paid_at, amount, sender_name, sender_bank, receiver_name, receiver_bank   // null when not genuine / unavailable
  expected_amount        // order.amount_due ?? order.total at check time
  duplicate_order_number // the order that used this slip first (status duplicate)
  checks { genuine, unique, receiver, amount }   // true / false / null (could not be checked)
}
```

Status is the worst finding: `not_genuine` > `duplicate` > `wrong_receiver` > `amount_mismatch` > `verified`; `unavailable` when EasySlip could not be reached (staff check the slip by eye; the order flow is never blocked). A failed or unavailable check never changes the order by itself: staff decide.

EasySlip API v2 (https://document.easyslip.com/en/v2), `POST https://api.easyslip.com/v2/verify/bank`, `Authorization: Bearer <key>`, JSON body `{ base64, matchAccount: true, matchAmount: <expected_amount>, checkDuplicate: true }` (image up to 4 MB; the slip's stored file is sent, downscaled if larger). Map the response `{ success, data: { isDuplicate, rawSlip: { transRef, date, amount.amount, sender, receiver }, matchedAccount, amountInSlip, isAmountMatched } }` onto `SlipVerification`; keep `transRef` unique across orders yourself as well (EasySlip's `isDuplicate` only knows slips sent through the same key). Errors: `SLIP_NOT_FOUND` (404) = `not_genuine`; `SLIP_PENDING` (Bangkok Bank slips from the last minutes) and `QUOTA_EXCEEDED`, `API_SERVER_ERROR`, key / network errors = `unavailable`. Confirm the field names against the current EasySlip documentation when wiring it up.

The demo API (`mocks/easyslip.ts`) cannot read a slip image, so it simulates the service: the same image sent for a second order is a duplicate; a file name containing `fake` is `not_genuine`, `wrong` pays another account, `short` pays 100 baht less; any other upload is `verified`; the seeded slips print their own amount.
