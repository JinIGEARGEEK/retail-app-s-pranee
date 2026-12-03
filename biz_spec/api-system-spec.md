# S-Pranee Ordering App — API Contract

The backend this frontend expects. The in-browser demo API (`mocks/handlers.ts`) implements exactly this contract, so it doubles as an executable reference.

## Conventions
- Base `${API_URL}/api/v1`; `Authorization: Bearer <token>` on every call except login/register.
- Success: `ApiResponse<T>` = `{ data, page, per_page, total, total_page, next, prev }`. Lists accept `page`, `per_page` (≤ 200).
- Errors: `{ error: { code, message, fields? } }`. 401 = not signed in, 403 = wrong role, 404 = not found **or not yours**, 409 = invalid state change, 422 = validation (`fields: { name: [code] }`, codes: `required`, `invalid`, `duplicate`, `not_found`, `not_an_option`, `too_short`, `past_date`, `out_of_stock`, `invalid_file`).
- Dates: ISO 8601 timestamps; `preferred_date` is date-only `YYYY-MM-DD`. Money: baht, 2 decimals, VAT-inclusive.
- Types: `interfaces/auth.d.ts`, `interfaces/shop.d.ts`.

## Auth
| Method | Path | Body → Response |
|---|---|---|
| POST | `/auth/login` | `{ email, password }` → `AuthResponse { access_token, user }`; 401 `INVALID_CREDENTIALS` |
| POST | `/auth/register` | `RegisterPayload` → 201 `AuthResponse` (role Customer); 422 `email: duplicate` |
| GET | `/auth/me` | → `User` |
| POST | `/auth/logout` | → 204 |
| POST | `/auth/change-password` | `{ current_password, new_password, confirm_password }` → `User & { access_token }` |

## Catalog
| Method | Path | Notes |
|---|---|---|
| GET | `/branches` | `Branch[]` incl. `payment` (bank / PromptPay to transfer to) and `opening_hours`. Customers get open branches only (`is_active`); Staff get all |
| GET | `/branches/:id` | Staff only. `Branch` |
| POST | `/branches` | Staff only. JSON `BranchSavePayload`: `code` (2–10 of A–Z 0–9 -, upper-cased, unique), `name` (unique, ≤ 80), `address` (≤ 300), `tel` (9–10 digits), `map_url` (http(s) or empty), `is_active`, `payment { bank_name, account_name, account_number, promptpay_id? }` (errors as `payment.bank_name` …), `opening_hours` — exactly 7 days Monday→Sunday `{ day, is_open, open, close, breaks: [{ start, end }] }` ('HH:MM'; close after open; up to 4 breaks, each inside the hours, not overlapping; stored earliest first). Day errors come back as `opening_hours.<index>`: `time` / `order` / `break` / `overlap` / `too_many`. → 201 |
| PUT | `/branches/:id` | Staff only. Same body. Closing the last open branch → 422 `is_active: last_active`. Past orders keep their `branch_name` |
| GET | `/categories` | `Category[]` |
| GET | `/branches/:id/products` | `search` (name/SKU), `category_id`; `Product[]` (active items only) with this branch's `stock` and `in_stock` (`stock > 0`) |

## Items & stock (Staff only — 403 for customers)
| Method | Path | Notes |
|---|---|---|
| GET | `/products` | Paged `ManagedProduct[]` (`stock: [{branch_id, quantity}]` for every branch). `search` (name/SKU), `category_id`, `status` (`active`\|`inactive`), `stock_status` (`out`\|`low` ≤ 10, in any branch; narrow with `branch_id`), `sort` (`name` default, `price`, `-…`) |
| GET | `/products/:id` | `ManagedProduct`, 404 if unknown |
| POST | `/products` | **multipart**: `sku` (unique, upper-cased, ≤ 30), `name` (≤ 120), `category_id`, `unit`, `description` (≤ 300), `price` (> 0, VAT-incl.), `is_active`, `stock` (JSON `[{branch_id, quantity ≥ 0}]`), `image` (optional, JPG/PNG/WEBP ≤ 5 MB). 422 per field (`sku: duplicate` …) → 201 |
| PUT | `/products/:id` | Same body; `remove_image=1` clears the photo |
| PATCH | `/products/:id/stock` | `{ branch_id, quantity }` — sets one branch's on-hand count (stock take / delivery) |

## Orders
| Method | Path | Who | Notes |
|---|---|---|---|
| GET | `/orders` | both | Customer: own only. `status`, `branch_id`, `search` (number / contact name), `sort` (`-created_at` default, `total`) |
| GET | `/orders/:id` | both | 404 if not the customer's |
| POST | `/orders` | Customer | **multipart/form-data**: `branch_id`, `contact_name`, `contact_tel`, `fulfillment` (`pickup`\|`delivery`), `delivery_address` (required for delivery), `preferred_date` (≥ today), `note`, `items` (JSON `[{product_id, quantity}]`), `slip` (file, JPG/PNG/WEBP ≤ 5 MB). Server prices items from the branch catalog; 422 `branch_id: closed` (branch not taking orders), `items: out_of_stock` / `insufficient_stock` (more than the branch has). Placing the order deducts the stock; cancelling (by the customer or Staff) returns it. → 201 `Order` in `pending_review` |
| POST | `/orders/:id/slip` | Customer | multipart `slip`; only from `payment_rejected` → `pending_review` (else 409) |
| POST | `/orders/:id/cancel` | Customer | `{ note }`; only from `pending_review` / `payment_rejected` (else 409) |
| PATCH | `/orders/:id/status` | Staff | `{ status, note, shipment? }`; only allowed moves (feature-spec §4), else 409; `note` required for `payment_rejected` / `cancelled` (422). `out_for_delivery` requires `shipment`: `{ method: 'store', driver_name? }` or `{ method: 'courier', carrier: thailand_post\|kex\|flash\|jt\|best\|other, carrier_name (when other), tracking_number (6–40 of A–Z 0–9 -, upper-cased) }` → stored as `order.shipment` (+ `shipped_at`), shown to the customer |
| GET | `/orders/:id/internal` | Staff | `{ note: { body, updated_at, updated_by_name } \| null, comments: [{ id, body, created_at, author_id, author_name }] }` — never on the `Order`, 403 for customers |
| PUT | `/orders/:id/internal/note` | Staff | `{ body }` (≤ 1000; empty clears) → the internal object |
| POST | `/orders/:id/comments` | Staff | `{ body }` (required, ≤ 1000) → 201 internal object |
| DELETE | `/orders/:id/comments/:cid` | Staff | Author only (else 403) → internal object |

Every status change appends `{ status, note, created_at, created_by_name }` to `status_history`.
