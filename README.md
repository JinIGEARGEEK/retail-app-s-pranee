# **S-Pranee Ordering App** (ส.ปราณี อ.บ้านผือ)

Customers order building materials online: **sign in → choose a branch → pick items → check out by bank transfer with the slip attached → track the order**. Staff check the slips and move each order through its statuses.

Built with **Nuxt 4 (SPA) + Nuxt UI 3 + Tailwind CSS v4 + Pinia + Vee-Validate + i18n (TH/EN)**, on the same foundation as the I GEAR GEEK Sales System.

## Try it (no backend needed)

```bash
pnpm install
pnpm dev        # http://localhost:3000
```

With no `API_URL` set, the app runs on a built-in **demo API** that lives in the browser (`mocks/`, data kept in localStorage):

| Account | Email | Password |
|---|---|---|
| Customer | `customer@spranee.demo` | `demo1234` |
| Admin (all branches) | `admin@spranee.demo` | `demo1234` |
| Staff (สาขาบ้านพลับ only) | `bpl@spranee.demo` | `demo1234` |

Or register a new customer. "Reset demo data" on the login page restores the sample data. All demo data (bank accounts, people, prices) is fictional.

## Features

| Step | Page | |
|---|---|---|
| Authentication | `/login`, `/register` | Email + password, self-registration, change password |
| Branch selection | `/home` | Remembered; switching with a full cart asks first |
| Items selection | `/shop` | Search, categories, quantities, per-branch price & stock, cart |
| Checkout | `/checkout` | Contact, pickup/delivery + address, date, note, bank/PromptPay details, slip upload |
| Order tracking | `/orders`, `/orders/:id` | Status tracker + history, auto-refresh, re-send slip after rejection, cancel |
| Staff | `/orders`, `/orders/:id` | All orders, filters, slip view, status updates with reasons |

## Connecting a real backend

Implement `biz_spec/api-system-spec.md`, set `API_URL` (without `/api/v1`), and the demo API switches off. Then delete `mocks/`.

## Commands

| Command | Purpose |
|---|---|
| `pnpm build` / `pnpm preview` | Production build / preview |
| `pnpm test` | Unit tests (Vitest) |
| `pnpm test:e2e` | E2E: full ordering flow in a browser (after `pnpm build`) |
| `pnpm lint` / `pnpm typecheck` | Lint / type-check |

## Documentation

`CLAUDE.md` (conventions and structure) · `biz_spec/feature-spec.md` (requirements, statuses, open questions) · `biz_spec/api-system-spec.md` (backend contract) · `biz_spec/user-story.md` · `biz_spec/design-system.md`.

## Deployment

`bitbucket-pipelines.yml` (S3 + CloudFront) and `.github/workflows/ci.yml` (lint, typecheck, test, build, e2e) are carried over from the Sales System. Note the Bitbucket pipeline still calls `yarn`; switch it to pnpm before use.
