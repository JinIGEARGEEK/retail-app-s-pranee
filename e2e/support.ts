import { expect } from '@playwright/test'
import type { Page } from '@playwright/test'

// E2E runs against the production build in demo mode (no API_URL), so every
// call is answered by the in-browser mock API (mocks/) — no backend needed.
// Each Playwright context has its own localStorage, i.e. its own demo DB.

export const CUSTOMER_EMAIL = 'customer@spranee.demo'
export const STAFF_EMAIL = 'admin@spranee.demo'
export const DEMO_PASSWORD = 'demo1234'

// A valid 1×1 PNG, as a stand-in transfer slip.
export const SLIP_PNG = {
  name: 'slip.png',
  mimeType: 'image/png',
  buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64'),
}

// English UI (the app defaults to Thai).
export async function useEnglish (page: Page) {
  await page.context().addCookies([{ name: 'i18n_redirected', value: 'en', url: 'http://localhost' }])
  await page.addInitScript(() => window.localStorage.setItem('lang', 'en'))
}

export async function login (page: Page, email: string) {
  await page.goto('/login')
  await page.getByLabel('Email', { exact: true }).fill(email)
  await page.getByLabel('Password', { exact: true }).fill(DEMO_PASSWORD)
  await page.getByTestId('login-submit').click()
  await expect(page).not.toHaveURL(/\/login/)
}

export async function logout (page: Page) {
  await page.evaluate(() => window.localStorage.removeItem('access_token'))
}
