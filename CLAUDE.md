# CLAUDE.md - Project Instructions for Claude Code

## Project Overview

**S-Pranee Ordering App** (ส.ปราณี อ.บ้านผือ) — a Nuxt 4 SPA where customers sign in, choose a branch, pick items, check out by bank transfer with an attached slip, and track the order's status; Staff verify slips and move orders along. Built with **Nuxt UI 3**, **Tailwind CSS v4**, **Pinia**, **Vee-Validate**, and **i18n (TH/EN)**.

The foundation (config, plugins, auth, layout shell, inputs, table, shared composables, tests setup) was carried over from the I GEAR GEEK Sales System (`../sales-system-ref`) and its conventions apply here unchanged. When in doubt about a pattern, look at how the reference project does it.

## Read These First

- **`biz_spec/`** — `feature-spec.md` (requirements, roles, order status table, open questions), `user-story.md`, `api-system-spec.md` (backend contract), `design-system.md` + `ux-ui-guidelines/` (UI conventions inherited from the Sales System).
- **Demo API (`mocks/`)** — no backend exists yet. When `runtimeConfig.public.MOCK_API` is on (default when `API_URL` is unset), `plugins/axios.ts` swaps in `mocks/adapter.ts`, which answers every call in the browser from `mocks/db.ts` (seeded, persisted in localStorage). `mocks/handlers.ts` implements `api-system-spec.md` exactly — change both together. Demo logins: `customer@spranee.demo` / `staff@spranee.demo`, password `demo1234`. The seed has 4 orders in every status (one of each for the demo customer, the rest for fictional customers ids 10–12), built in `seed()` from `PLAN`; bump `VERSION` in `mocks/db.ts` when the seed changes (browsers reseed), or add a migration in `db()` to keep their data. All seed data (bank accounts, people, prices) is fictional.
- **Tests** — read `tests/<Path>/<Name>.nuxt.spec.ts` before changing covered code. Specs boot the real Nuxt app (`@nuxt/test-utils` 4); mock `$api` by wrapping `useNuxtApp` in a Proxy, never replacing it. Builders: `tests/factories.ts`. The mock API has its own spec (`tests/mocks/handlers.nuxt.spec.ts`). E2E (`e2e/*.e2e.ts`) drives the production build in demo mode through the whole flow (customer orders → staff confirms → customer sees it); locate by `data-cy` or label.

## Tech Stack

- Nuxt 4, `ssr: false`, no `app/` srcDir — top-level `components/`, `pages/`, `stores/` …
- Nuxt UI 3 (Reka UI + Tailwind v4), light mode only (`ui.colorMode: false`)
- Pinia (`stores/`), Vee-Validate `<Field>` pattern, Axios (`plugins/axios.ts`, `useNuxtApp().$api`)
- Sentry (`plugins/sentry.ts`), `@nuxtjs/i18n` (`th` default, `no_prefix`)
- Icons: Material Symbols via Iconify (`material-symbols:icon-name`), served locally
- pnpm

## Project Structure

```
pages/
├── login.vue, register.vue, change-password.vue
├── account/index.vue, account/change-password.vue   # Profile tab
├── index.vue               # 1. Branch selection (Customer home)
├── shop.vue                # 2. Items selection + cart
├── checkout/index.vue      # 3. Key in info, transfer, attach slip, place order
├── checkout/success.vue    #    Order placed → track / order more
├── items/index.vue, new.vue, [id].vue   # Staff: items, prices, per-branch stock
├── branches/index.vue, new.vue, [id].vue   # Staff: branches, weekly hours, payment account, open/closed
└── orders/index.vue, [id].vue   # 4. Tracking (Customer) / order management (Staff)
components/
├── Layout/                 # BranchBar (switch branch under the header), LangMenu
├── Shop/                   # ProductCard, ProductImage, QuantityStepper, CartPanel, CartSlideover
├── Item/                   # Form (create/edit item), PhotoUpload
├── Branch/                 # Form (create/edit branch), HoursEditor (per-day open/close/breaks)
├── FormStickyHeader.vue    # edit-page header: back, title, Cancel/Save (sticky on desktop, bottom bar on phones)
├── Order/                  # StatusTracker, StatusBadge, ItemsList, PaymentAccount, SlipUpload, SlipView
└── Auth/ Button/ Container/ Input/ Table/ …   # shared building blocks (from Sales System)
stores/                     # user, branch (selected branch, persisted), catalog, cart (persisted), orders, items (staff)
composables/utils/          # useOrderStatus (status rules/labels/colours), useSlipFile, useAPI, useNotify,
                            # useFormatter, useDateOnly, useServerListPage, useQuerySynced*, …
interfaces/                 # auth.d.ts (User, Role), shop.d.ts (Branch, Product, CartLine, Order, …)
mocks/                      # demo API: adapter.ts, handlers.ts, db.ts — delete once the real API is live
constants/roles.ts          # CUSTOMER_ONLY_PATHS (Staff → /orders), STAFF_ONLY_PREFIXES /items, /branches (Customers → /shop)
middleware/auth.global.ts   # auth guard, forced password change, staff redirect
locales/                    # en.ts / th.ts + global, layout, branches, shop, cart, checkout, orders
```

## Domain Rules

- **Order status** moves only through `composables/utils/useOrderStatus.ts` (`staffNextStatuses`, `statusRequiresNote`, `customerCanCancel`, `customerCanReuploadSlip`, `orderTrackerSteps`). Labels come from `global.status.order.*` via `orderStatusLabel`; never print the raw value.
- **Cart belongs to one branch** (`cartStore.branchId`). Adding from another branch starts a new cart; the branch picker confirms before switching with items in the cart. Checkout uses the cart's branch, not the header's.
- **Stock is per branch** (`/products` staff API, `stores/items.ts`). The shop only sells active items; a customer can't put more in the cart than the branch has (`lineLimit` in `stores/cart.ts`, the stepper's `max`), and the shop refreshes cart snapshots via `cartStore.syncProducts`. Placing an order deducts stock (422 `items: ['insufficient_stock']` if short); a cancelled order gives it back. Low stock = ≤ 10.
- **Branches** can be closed (`is_active: false`): customers don't see them and can't order there (422 `branch_id: ['closed']`); Staff still do, and at least one must stay open. Opening hours are `opening_hours`: 7 days, Monday (1) first, each `{ is_open, open, close, breaks: [{ start, end }] }` (up to `MAX_BREAKS` = 4, inside opening hours, not overlapping) — validate with `openingDayProblem` and display with `useOpeningHours().summaryLines` (`composables/utils/useOpeningHours.ts`), never hand-format. Logout clears the cached branch list (staff see closed ones).
- **Prices are VAT-inclusive** shelf prices. The server re-prices the order; the client total is a preview.
- **Slip files**: `useSlipFile.ts` (JPG/PNG/WEBP ≤ 5 MB) must match the API. POST `/orders` and `/orders/:id/slip` are multipart (`ordersStore.create` / `uploadSlip`).
- Order detail polls every 20 s while the order isn't completed/cancelled.
- **Staff order page**: one action row (`staff-status-panel`) — the normal next step is one click; reject/cancel ask for a reason; *out for delivery* asks how it ships (`useShipment.ts`: store vehicle, or carrier + tracking number → `order.shipment`, visible to the customer). The **Team** panel (`Order/InternalPanel.vue`) holds a pinned internal note and team comments from `/orders/:id/internal` — staff-only data that is never part of `Order`.

## Key Conventions

- Form inputs wrap Nuxt UI with Vee-Validate `<Field>`; props `v-model`, `label`, `placeholder`, `name`, `rules`. Custom rules in `plugins/vee-validate.ts` (`phone`, `tax_id`, `positive_amount`).
- `data-cy` on anything a test needs.
- Dialogs take `title`/`description` props, never a custom `#header` slot. Saving modals use `useAwaitableSubmit`; pages map 422s with `useApiFormErrors` / `useApiFieldErrors`.
- API: `useMutateApi` / `useFetchApi` or `$api`; read errors only through `useAPI.ts` helpers. A GET's 403/404 redirects, a mutation's never does; detail pages use `skipErrorRedirect: true` + `NotFoundState`.
- Notifications: `useNotify()`. English: "Product added" (no "successfully", no period); Thai ends with "สำเร็จ". Toast only after the API resolves.
- Dates: `toDateInputValue()` for inputs (never `toISOString().slice(0,10)`); date-only fields stay `'YYYY-MM-DD'` (`useDateOnly.ts`).
- Money: `currency()` from `useFormatter`, `roundSatang()` / `VAT_PERCENT` from `useMoney.ts`.
- Role checks only hide UI; the backend enforces access (and scopes a customer's orders).

## Styling & Brand

- Tokens in `assets/styles/global.css`; Tailwind v4 var shorthand: `bg-(--color-primary)`, `text-(--color-gray)`.
- **S-Pranee CI**: `--color-brand-blue` `#2E3192` = primary; `--color-brand-orange` `#F07F3C` = secondary/accent. Orange is ~2.7:1 on white — no orange body text or white-on-orange labels; orange fills take dark text (`text-[#15164a]`). `--color-brand-yellow` `#FFC20E` is a small third accent (branch-bar stripe/pin, "in cart" badge) — fills only, with `--color-brand-ink` text.
- Customer-facing layout: top bar + mobile bottom tab bar (`layouts/default.vue`), mobile-first.
- Corner radius: `rounded-lg` for controls (buttons, fields, tabs, tiles), `rounded-xl` for surfaces (cards, modals, panels); `rounded-full` only for true circles (avatars, icon discs, count badges). Icons: 16px in buttons/tabs, 20px inline, 24px mobile tab bar.
- Font weight caps at `font-medium`; no `dark:` variants.

## Commands

```bash
pnpm install
pnpm dev          # http://localhost:3000 — demo API, see logins above
pnpm build
pnpm test         # Vitest
pnpm test:e2e     # Playwright, full ordering flow (run pnpm build first)
pnpm lint
pnpm typecheck
```

## Rules

- Always pnpm. No `tw-` prefix. Nuxt UI 3 components only. Material Symbols icons only.
- Keep Vee-Validate `<Field>` for forms. Follow existing patterns in `components/`.
- Read `biz_spec/` before implementing business behavior; read matching tests before modifying covered code.
