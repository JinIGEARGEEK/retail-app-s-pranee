# CLAUDE.md - Project Instructions for Claude Code

## Project Overview

**S-Pranee Ordering App** (ส.ปราณี อ.บ้านผือ) — a Nuxt 4 SPA where customers sign in, choose a branch, pick items, check out by bank transfer with an attached slip, and track the order's status; Staff verify slips and move orders along. Built with **Nuxt UI 3**, **Tailwind CSS v4**, **Pinia**, **Vee-Validate**, and **i18n (TH/EN)**.

The foundation (config, plugins, auth, layout shell, inputs, table, shared composables, tests setup) was carried over from the I GEAR GEEK Sales System (`../sales-system-ref`) and its conventions apply here unchanged. When in doubt about a pattern, look at how the reference project does it.

## Read These First

- **`biz_spec/`** — `feature-spec.md` (requirements, roles, order status table, open questions), `user-story.md`, `api-system-spec.md` (backend contract), `design-system.md` + `ux-ui-guidelines/` (UI conventions inherited from the Sales System).
- **Demo API (`mocks/`)** — no backend exists yet. When `runtimeConfig.public.MOCK_API` is on (default when `API_URL` is unset), `plugins/axios.ts` swaps in `mocks/adapter.ts`, which answers every call in the browser from `mocks/db.ts` (seeded, persisted in localStorage). `mocks/handlers.ts` implements `api-system-spec.md` exactly — change both together. Demo logins (password `demo1234`): `customer@spranee.demo` (Customer), `admin@spranee.demo` (Admin, shown as ผู้ดูแลระบบ; the sidebar badge shows the signed-in role), `bpl@spranee.demo` (Staff at สาขาบ้านพลับ only). The seed has 4 orders in every open status (one of each for the demo customer, the rest for fictional customers ids 10–12), built in `seed()` from `PLAN`, plus 120 days of finished (completed/cancelled) sales history from a fixed-seed generator (`BUYERS`: customers 10–19, one per CRM segment; 18 has never ordered; 13 is a second contractor) so the dashboard and the customer report have something to show; bump `VERSION` in `mocks/db.ts` when the seed changes (browsers reseed), or add a migration in `db()` to keep their data. All seed data (bank accounts, people, prices) is fictional.
- **Tests** — read `tests/<Path>/<Name>.nuxt.spec.ts` before changing covered code. Specs boot the real Nuxt app (`@nuxt/test-utils` 4); mock `$api` by wrapping `useNuxtApp` in a Proxy, never replacing it. Builders: `tests/factories.ts`. The mock API has its own spec (`tests/mocks/handlers.nuxt.spec.ts`). E2E (`e2e/*.e2e.ts`) drives the production build in demo mode through the whole flow (customer orders → staff confirms → customer sees it); locate by `data-cy` or label.

## Tech Stack

- Nuxt 4, `ssr: false`, no `app/` srcDir — top-level `components/`, `pages/`, `stores/` …
- Nuxt UI 3 (Reka UI + Tailwind v4), light mode only (`ui.colorMode: false`)
- Pinia (`stores/`), Vee-Validate `<Field>` pattern, Axios (`plugins/axios.ts`, `useNuxtApp().$api`)
- Sentry (`plugins/sentry.ts`), `@nuxtjs/i18n` (`no_prefix`, `detectBrowserLanguage: false`). The app is **Thai only**: no language switcher. English locale files stay (keep writing both) because the e2e suite runs in English via the test-only `e2e-lang` localStorage key (`useEnglish` in `e2e/support.ts`, read by `plugins/locale.client.ts` and `plugins/vee-validate.ts`)
- Icons: Material Symbols via Iconify (`material-symbols:icon-name`), served locally
- pnpm

## Project Structure

```
pages/
├── login.vue, register.vue, change-password.vue
├── account/index.vue, account/change-password.vue   # Profile tab
├── index.vue               # 1. Branch selection (Customer home)
├── dashboard.vue           # Staff (their branches) + Admin: sales, orders, branches, best sellers, customers for a period
├── shop.vue                # 2. Items selection + cart
├── checkout/index.vue      # 3. Key in info, transfer, attach slip, place order
├── checkout/success.vue    #    Order placed → track / order more
├── items/index.vue, new.vue, [id].vue   # Staff: items, prices, per-branch stock
├── branches/index.vue, new.vue, [id].vue   # Staff: branches, weekly hours, payment account, open/closed
├── customers/index.vue, [id].vue   # Staff: customers, their figures, orders and a team note; Admin disables accounts
├── orders/index.vue, [id]/index.vue   # 4. Tracking (Customer) / order management (Staff)
├── orders/[id]/receipt.vue  #    Printable receipt / tax invoice (confirmed onward)
└── staff/index.vue          # Admin: staff accounts (role, branches, one-time password)
components/
├── Dashboard/              # StatTile (figure + trend vs previous period), SalesChart (area + previous-period line, crosshair tooltip, table view), SplitBar (two-part share bar + figures)
├── Customer/               # NotePanel, EditModal, SegmentBadge, SegmentBreakdown, TopCustomers, Insights (customer page mini dashboard) + TrendChart, Rhythm, ProductTable
├── Layout/                 # BranchBar (switch branch under the header), NotificationBell (customer)
├── Shop/                   # ProductCard, ProductImage, QuantityStepper, CartPanel, CartSlideover
├── Item/                   # Form (create/edit item), PhotoUpload, StockAdjustModal (receive/count), StockHistory
├── Branch/                 # Form (create/edit branch), HoursEditor (per-day open/close/breaks)
├── FormStickyHeader.vue    # edit-page header: back, title, Cancel/Save (sticky on desktop, bottom bar on phones)
├── Order/                  # StatusTracker, StatusBadge, ItemsList, PaymentAccount, PromptPayQr, SlipUpload, SlipView, InternalPanel
└── Auth/ Button/ Container/ Input/ Table/ …   # shared building blocks (from Sales System)
stores/                     # user, branch (selected branch, persisted), catalog, cart (persisted), orders, items (staff),
                            # alerts (nav badges / bell, polled by the layout), staff (admin), reports (dashboard + customer overview), customers (staff)
composables/utils/          # useOrderStatus (status rules/labels/colours), useDeliveryFee, promptpay, useReorder,
                            # useOpeningHours, useShipment, useSlipFile, useAPI, useNotify,
                            # useFormatter, useDateOnly, useServerListPage, useQuerySynced*, …
interfaces/                 # auth.d.ts (User, Role), shop.d.ts (Branch, Product, CartLine, Order, …)
mocks/                      # demo API: adapter.ts, handlers.ts, db.ts — delete once the real API is live
constants/roles.ts          # isStaffRole, CUSTOMER_ONLY_PATHS (Staff → /orders), STAFF_ONLY_PREFIXES (Customers → /shop)
constants/company.ts        # seller details printed on receipts (FICTIONAL placeholders)
middleware/auth.global.ts   # auth guard, forced password change, staff redirect, `adminOnly` page meta
locales/                    # en.ts / th.ts + global, layout, branches, shop, cart, checkout, orders
```

## Domain Rules

- **Roles**: Customer; Staff (orders + stock of `user.branch_ids` only); Admin (all branches + catalog create/edit, branches, staff accounts). `userStore.isStaff` is true for both back-office roles, `isAdmin` for Admin, `canAccessBranch(id)` for scope. Admin pages set `definePageMeta({ adminOnly: true })`. The server scopes everything; the UI only hides.
- **Order status** moves only through `composables/utils/useOrderStatus.ts` (`staffNextStatuses`, `statusRequiresNote`, `customerCanCancel`, `customerCanReuploadSlip`, `orderTrackerSteps`). Labels come from `global.status.order.*` via `orderStatusLabel`; never print the raw value.
- **Cart belongs to one branch** (`cartStore.branchId`). Adding from another branch starts a new cart; the branch picker confirms before switching with items in the cart. Checkout uses the cart's branch, not the header's.
- **Stock is per branch** (`/products` staff API, `stores/items.ts`). The shop only sells active items; a customer can't put more in the cart than the branch has (`lineLimit` in `stores/cart.ts`, the stepper's `max`), and the shop refreshes cart snapshots via `cartStore.syncProducts`. Placing an order deducts stock (422 `items: ['insufficient_stock']` if short); a cancelled order gives it back. Every change is a `StockMovement` (history on the item page); staff change stock on the item page's stock panel (`Item/StockPanel.vue`, both roles, their branches only) as *Receive* (add) or *Edit quantity* (a count, set) through `PATCH /products/:id/stock` — never through the item form: it sets opening stock on create only, and an edit sends `stock` rows without `quantity`. Each branch has its own alert level (`stock[].low_stock_at`, set per branch on the item form); low stock = some left, at or below that branch's level. `/products/stock-alerts` feeds the nav badge.
- **Two price lists**: items have `price` (general) and optional `contractor_price` (≤ general; empty = contractors pay general). Each user has `price_tier` (`general`|`contractor`, Admin sets it on the customer page). The server prices the shop (`Product.price` = what this customer pays, `general_price` = list price) and orders (`order.price_tier`) — the client never picks a price. Demo contractor: `prasert@example.com`.
- **Branches** can be closed (`is_active: false`): customers don't see them and can't order there (422 `branch_id: ['closed']`); Staff still do, and at least one must stay open. The `/branches` table shows weekly hours with `BranchHoursList` (`summaryRows` in `useOpeningHours`: one row per group of days, days | hours, each break on its own gray line, closed days gray); the phone sits under the branch name so the account column (the only long one, one fact per line) has room on a laptop. Opening hours are `opening_hours`: 7 days, Monday (1) first, each `{ is_open, open, close, breaks: [{ start, end }] }` (up to `MAX_BREAKS` = 4, inside opening hours, not overlapping) — validate with `openingDayProblem` and display with `useOpeningHours().summaryLines` (`composables/utils/useOpeningHours.ts`), never hand-format. Logout clears the cached branch list (staff see closed ones).
- **Prices are VAT-inclusive** shelf prices. The server re-prices the order; the client total is a preview. Delivery costs the branch's `delivery.fee`, free from `delivery.free_over` — always via `deliveryFeeFor()` (the mock uses the same function); orders carry `subtotal`, `delivery_fee`, `total`.
- **Checkout** shows a PromptPay QR with the amount (`promptPayPayload` + `uqr`) when the branch has a PromptPay ID, greys out the branch's closed days (422 `preferred_date: ['branch_closed']`), and can request a full tax invoice (`order.tax_invoice`). The receipt page backs VAT out of the total (7/107).
- **Notifications**: every staff status change notifies the customer (bell in the header, `/notifications`); a real backend also sends it to LINE. The LINE message is a Flex Message built in `composables/utils/useLineFlex.ts`: `useLineFlex().view(order, origin)` → `OrderFlexView` (always Thai, `LINE_LOCALE`), rendered by `Line/FlexBubble.vue` / `Line/ChatPreview.vue` (staff order page → *LINE preview*, `Order/LinePreviewModal.vue`) and turned into Messaging API JSON by `orderFlexMessage()` — change the view model, not the two renderers separately. Text lives in `locales/line/`. Staff get a nav badge for orders waiting on payment check plus a toast when new ones arrive (30 s poll).
- **Dashboard** (`/dashboard`; Staff see their branches only, Admin sees all; `/reports/sales` + `/reports/customers`): sales = paid orders (confirmed onward, not cancelled) by the day placed, VAT and delivery included; compares with the same number of days before. The period is a preset (`?range=today|7d|30d|thisMonth|lastMonth`) or any start/end day from the date-range picker (`InputDateRangePicker`, `?range=custom&from=&to=`, up to 366 days, nothing after today). A Customers section shows who bought, new customers, repeat rate, spend per customer, top customers, segments and customers by branch. Each chart's form follows its data: the sales trend is an SVG area for this period plus a gray line for the period before (legend, crosshair + tooltip on hover or arrow keys, table view; weekly totals from 63 days); two-part splits (pickup/delivery, general/contractor price, new/returning customers) are thin `SplitBar`s with figures beside them in a Sales mix card — no donuts; rankings (branches, best sellers, top customers, segments) are horizontal bars; headline numbers are stat tiles. Chart colors are the validated tokens `--color-chart-1` / `--color-chart-2` / `--color-chart-context` in `global.css` (check changes with the dataviz palette validator).
- **Slip files**: `useSlipFile.ts` (JPG/PNG/WEBP ≤ 5 MB) must match the API. POST `/orders` and `/orders/:id/slip` are multipart (`ordersStore.create` / `uploadSlip`).
- Order detail polls every 20 s while the order isn't completed/cancelled. Customers can *order again* (`useReorder`: today's prices, capped to stock, unavailable items skipped).
- **Customers** (`/customers`, Staff + Admin): Staff see only customers who ordered at their branches, and every figure (`orders`, `open_orders`, `total_spent` = paid orders only, `last_order_at`) counts only the orders the viewer can see; Admin sees every customer account. The customer page lists their orders via `GET /orders?customer_id=`, has a staff-only pinned note (`Customer/NotePanel.vue`, `PUT /customers/:id/note`, empty removes it), and Admin can disable the account (`PATCH /customers/:id`), which also ends the customer's open sessions. Staff order pages link the contact name to the customer. **CRM**: every customer has a server-assigned `segment` (vip / loyal / new / occasional / at_risk / lapsed / prospect). The rules and thresholds live in `composables/utils/useCustomerSegment.ts`; icons and colours live in `constants/customerSegments.ts` so their icons are bundled. Show a segment with `Customer/SegmentBadge.vue` and `Customer/SegmentBreakdown.vue`. The list filters by `segment` and `branch_id` (a branch filter makes every figure that branch's only) and has a 30-day overview from `/reports/customers`. The customer page has all-time tiles, a per-branch breakdown and a **Customer insights** mini dashboard (`Customer/Insights.vue`, `GET /customers/:id/insights`, `?period=30d|90d|180d|365d` or `custom&from=&to=`, plus `?branch=`): revenue/orders/average tiles against the previous period, revenue and order lines over time (`TrendChart`, two small multiples on one time axis, never a dual axis), buying rhythm (`Rhythm`: order timeline, gaps, next expected order, weekdays), category and pickup/delivery mix, and every item bought (`ProductTable`: sortable, searchable, CSV). In plural messages never name a placeholder `n` or `count` unless it is the whole-number plural count: vue-i18n reads those as the count, and a decimal throws.
- **Editing (Staff + Admin, within their scope)**: *Edit* on the staff order page (`Order/EditModal.vue`, `PUT /orders/:id`) fixes contact, delivery address, preferred date, customer note and tax-invoice details until the order is completed/cancelled (`staffCanEditOrder`); items, prices, totals and fulfillment never change (cancel and re-order). *Edit* on the customer page (`Customer/EditModal.vue`, `PUT /customers/:id`) changes name, phone and sign-in email (unique); past orders keep their own contact.
- **Staff order page**: one action row (`staff-status-panel`) — the normal next step is one click; reject/cancel ask for a reason; *out for delivery* asks how it ships (`useShipment.ts`: store vehicle, or carrier + tracking number → `order.shipment`, visible to the customer). The **Team** panel (`Order/InternalPanel.vue`) holds a pinned internal note and team comments from `/orders/:id/internal` — staff-only data that is never part of `Order`.

## Key Conventions

- Form inputs wrap Nuxt UI with Vee-Validate `<Field>`; props `v-model`, `label`, `placeholder`, `name`, `rules`. Custom rules in `plugins/vee-validate.ts` (`phone`, `tax_id`, `positive_amount`).
- `data-cy` on anything a test needs.
- Dialogs take `title`/`description` props, never a custom `#header` slot. Saving modals use `useAwaitableSubmit`; pages map 422s with `useApiFormErrors` / `useApiFieldErrors`.
- API: `useMutateApi` / `useFetchApi` or `$api`; read errors only through `useAPI.ts` helpers. A GET's 403/404 redirects, a mutation's never does; detail pages use `skipErrorRedirect: true` + `NotFoundState`.
- No en dash (–) or em dash (—) in any text a user sees (locales, templates, generated strings, seed data): ranges and empty values use a plain hyphen (`08:00-17:00`, `Mon-Fri`, `-`); in sentences use a comma, colon or period instead.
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
- Buttons stand out from the page and section headers: `outline` and `soft`/`subtle` get a white fill (set once in `app.config.ts` `ui.button.compoundVariants`): `outline` = full colour ring, `soft` = lighter ring. Labeled actions never use `ghost` (no fill, it blends in). Each screen's main actions are `solid` in their action colour (white text): customer page Call (success) / Email (info) / Edit, staff order Edit (Receipt too when it is the only one), customer order Reorder, LINE preview (success); secondary ones stay bordered. Colour matches the action: `solid primary` main action; `success` call / LINE; `info` email / map; `primary outline` edit, receipt, export, copy; `primary soft` load more, show as table, add note, clear filters; `warning` reset password; `error` disable / delete. `neutral` only for Cancel/Back (as `outline` beside a Save) and icon-only utilities. Status colours (`--ui-success` etc.) are the darker shades set in `global.css` so their text reads on white.
- Orders list: one row on top: search (leading icon, `InputText` `icon`), then branch (staff) or status (customers) and the day placed (`InputDateRangePicker`, `?from=&to=` → `GET /orders` `from`/`to`), folding behind `MoreFilters` below md, then Clear filters. Staff pick a status from `FilterTiles` in the table's `#toolbar` slot (see Quick-filter tiles).
- Staff shell (`layouts/default.vue`): a 13rem indigo sidebar, links grouped (`navGroups`, `layout.navGroups.*`), collapsible to a 4rem icon strip (names as tooltips, badges as corner counts; `useSidebarCollapsed`, localStorage, open by default). Staff on desktop have no top bar; the app is Thai only (no language menu).
- Tables (`TableData`): the card has no inner padding on desktop (first/last cells inset 16px). Header row sticks at `--sticky-top` while the page scrolls, unless the columns overflow sideways (then it scrolls in its own box). Whole-row click: `row-to` (a route; Ctrl/Cmd opens a new tab) or `row-click` (e.g. the staff edit dialog); clicks on the row's own links/buttons/inputs and text selection are left alone. Every back-office list is a `TableData` (orders, customers, items, staff, branches); slot content that carries a `data-cy` drops it when `isMobile` (both layouts are in the DOM). Every list sets `even-gaps`: each column fits its content and the spare width is shared out equally, so the gaps between columns match. Cells stay on one line unless their column sets `wrap: true` (names, branch, date, address: these shrink, down to 5rem, when the card is short of room); cap long wrapping cells with `md:max-w-72`/`80`. Every list ends with an **actions column** (`type: TABLE_CARD_TYPE.ACTION`, label `global.table.actions`, `rowName` for screen readers): one ⋮ button per row, centred under the header, opening a menu of the row's actions, each icon + text (`global.table.rowActions.*`), built by `rowActionMenu` (`composables/utils/tableRowActions.ts`); a destructive one (`color: 'error'`) sits in its own last group; `to` makes one a link, otherwise it emits (`@edit`, `@delete`, …); `data-cy` `row-actions-<id>`. Keep it a menu, not separate icon buttons (decided 2026-12-08). **Every delete asks first**: `useDeleteConfirm({ remove, name, deletedMessage, onDeleted })` + `<ConfirmDeleteModal v-model:open :name @confirm="confirmDelete">`; a 422 `id: <code>` refusal is toasted from `global.apiFieldError`. Delete exists for items, branches (Admin; refused once on orders: hide / close instead) and staff (Admin; never yourself); orders are cancelled and customers disabled, never deleted. Pagination (`Table/Pagination.vue`) sits below the card on the page background, not inside it: "แสดง 11-20 จาก 252 รายการ" + a `10 / หน้า` size picker on the left, numbered pages on the right (always 7 slots: `1 2 3 4 5 … 26`, `1 … 12 13 14 … 26`, `1 … 22 23 24 25 26`; the current page a white box, `aria-current="page"`, `data-cy` `pagination-page-${n}`).
- Status colours: one vocabulary, `BadgeColor` (`composables/utils/useBadgeColor.ts`), for badges and anything wearing a status's colour beside it (FilterTiles tones, segment styles). Map a status to a `BadgeColor` once (`ORDER_STATUS_COLOR`, `SEGMENT_STYLE`, staff `STATUS_TONE`) and pass that name on; never a raw class or a cast.
- Quick-filter tiles (`components/FilterTiles.vue`): the one-tap filter of a list (order status, customer segment) sits at the top of the table card in `TableData`'s `#toolbar` slot as small tiles, every option at once and never scrolled: 3 across in a narrow card, two even rows (half the tiles each, no empty slot) in a tablet-wide card, one row from `oneRowAt` (`5xl` default for orders' 9, `3xl` for customers' 8). Each tile is a short name (`orders.index.tabs.*`, `customers.segmentTabs.*`) and its count in the option's badge tone, no dots; the full name (and segment rule) is the `title`; `urgent` tints a tile that needs staff (checking payment, at risk); a 0 count goes gray (`data-empty`); the picked one is filled. A radio group with roving focus: Tab lands on the picked tile, arrows / Home / End move and pick. `data-cy` `${cyPrefix}-${value}` (+ `-count`). Customer segment counts come from `GET /customers` `segment_counts` (every filter but segment), so they match the list.
- List search/filters: orders and customers use a plain row above the table (search with its icon, `md:max-w-sm`; Clear filters inside `MoreFilters` on phones), items and staff still a compact panel (`FILTER_PANEL_UI`): search first, every other dropdown inside `<MoreFilters :count="secondaryCount">` (hidden behind a *Filters (n)* button below md, inline from md; mark them `secondary: true` in `useListFilters`), and `<ClearFiltersButton v-if="hasActive">`. Period pickers (dashboard, customer insights) show the dates in words on phones with the date picker + branch behind the same button.
- Controls in one row share a height: segmented pickers beside inputs are `h-9 p-0.5` with inputs `size="lg"` (36px); buttons in a row use one `size`.
- Fewer icons, more colour: no decorative icons on stat tiles, list rows or badges (the label names the thing). Colour carries meaning where there is one, always beside its text: trend chips (green up / red down / gray flat), an amber `tone="warning"` tile when something waits for staff, customer segments by health (`--color-segment-*` dots/bars + matching badge colours in `constants/customerSegments.ts`), contractor = orange (`secondary` badge, `--color-chart-2`). Keep icons for actions and navigation.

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
