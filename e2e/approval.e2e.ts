import { expect, test } from '@playwright/test'
import { CUSTOMER_EMAIL, STAFF_EMAIL, login, logout, useEnglish } from './support'

// Special orders: over a branch's limits (the demo seeds 20,000 baht / 100 of
// one item), a customer's order waits for an Admin before any payment.

test.beforeEach(async ({ page }) => {
  await useEnglish(page)
})

test('a big order is held for approval: staff only watch, the admin decides, then the customer pays', async ({ page }) => {
  // Customer: 100 bags of cement reaches the quantity limit.
  await login(page, CUSTOMER_EMAIL)
  await page.getByTestId('branch-select-1').click()
  await expect(page).toHaveURL(/\/shop/)
  await page.getByTestId('product-add-1').click()
  await page.getByTestId('product-qty-1').locator('input').fill('100')
  await page.keyboard.press('Enter')
  await page.getByTestId('cart-checkout').click()
  await expect(page).toHaveURL(/\/checkout/)

  // Checkout says so, takes no payment, and the button names what it does.
  await expect(page.getByTestId('checkout-approval-notice')).toBeVisible()
  await expect(page.getByTestId('checkout-amount')).toHaveCount(0)
  await expect(page.getByTestId('checkout-submit')).toContainText('Send for approval')
  await page.getByTestId('checkout-submit').click()

  await expect(page).toHaveURL(/\/checkout\/success/)
  await expect(page.getByTestId('order-placed-message')).toContainText('special order')
  await page.getByTestId('order-placed-track').click()
  await expect(page).toHaveURL(/\/orders\/\d+$/)
  await expect(page.getByTestId('order-status-pending_approval')).toBeVisible()
  await expect(page.getByTestId('order-approval-alert')).toBeVisible()
  // Nothing to pay yet.
  await expect(page.getByTestId('reupload-panel')).toHaveCount(0)
  const orderUrl = page.url()

  // Staff at the branch see it, with the reason, but have no move.
  await logout(page)
  await login(page, 'bpl@spranee.demo')
  await page.goto(orderUrl)
  await expect(page.getByTestId('order-approval-alert')).toContainText('Admin')
  await expect(page.getByTestId('staff-status-panel')).toHaveCount(0)

  // The admin is told and decides.
  await logout(page)
  await login(page, STAFF_EMAIL)
  await page.goto('/dashboard')
  await expect(page.getByTestId('tile-approval')).toBeVisible()
  await page.goto(orderUrl)
  await expect(page.getByTestId('staff-status-cancelled')).toBeVisible()
  await page.getByTestId('staff-status-awaiting_payment').click()
  await expect(page.getByTestId('order-approval-alert')).toHaveCount(0)

  // Approved: the customer can pay as usual.
  await logout(page)
  await login(page, CUSTOMER_EMAIL)
  await page.goto(orderUrl)
  await expect(page.getByTestId('order-status-awaiting_payment')).toBeVisible()
  await expect(page.getByTestId('reupload-panel')).toBeVisible()
})

test('admin sets a rule for particular items (rebar, 1,000 together) and it is kept', async ({ page }) => {
  await login(page, STAFF_EMAIL)
  await page.goto('/branches/1')
  await page.getByRole('tab', { name: 'Special orders' }).click()
  // The demo seeds one rule (rebar of two sizes, 1,000 together): change its quantity and add another.
  await expect(page.getByTestId('branch-rule-0')).toBeVisible()
  await page.locator('input[data-cy="branch-rule-quantity-0"]').fill('1200')
  await page.getByTestId('branch-rule-add').click()
  await expect(page.getByTestId('branch-rule-1')).toBeVisible()
  // A rule without items is not saved.
  await page.locator('input[data-cy="branch-rule-name-1"]').fill('Cement')
  await page.locator('input[data-cy="branch-rule-quantity-1"]').fill('300')
  await page.getByTestId('branch-save').click()
  await expect(page.getByTestId('branch-rule-items-error-1')).toBeVisible()
  await expect(page).toHaveURL(/\/branches\/1/)
  // Remove it (asks first), then save.
  await page.getByTestId('branch-rule-remove-1').click()
  await page.getByTestId('confirm-delete-confirm').click()
  await expect(page.getByTestId('branch-rule-1')).toHaveCount(0)
  await page.getByTestId('branch-save').click()
  await expect(page).toHaveURL(/\/branches$/)
  await page.goto('/branches/1')
  await page.getByRole('tab', { name: 'Special orders' }).click()
  await expect(page.locator('input[data-cy="branch-rule-quantity-0"]')).toHaveValue('1200')
})
