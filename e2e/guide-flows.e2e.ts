import { test, expect, type Page } from '@playwright/test'
import { SLIP_PNG, useEnglish } from './support'

// The สารบัญ (demo contents) promises a set of flows. These tests play them
// the way the client would: enter through the role picker, open the guide,
// press a flow's button, then follow the steps it lists, and check that the
// data really moves between roles (stock, status, counts, the customer's
// list). Flows already covered end to end in smoke.e2e.ts are not repeated.

test.beforeEach(async ({ page }) => {
  await useEnglish(page)
})

const enter = async (page: Page, role: 'role-customer-mobile' | 'role-customer-desktop' | 'role-staff' | 'role-admin') => {
  await page.goto('/')
  await page.getByTestId(role).click()
  await expect(page).toHaveURL(/\/guide/)
}

// Back to the role picker and in again as someone else.
const switchTo = async (page: Page, role: 'role-customer-mobile' | 'role-customer-desktop' | 'role-staff' | 'role-admin') => {
  await page.evaluate(() => window.localStorage.removeItem('access_token'))
  await enter(page, role)
}

const stock = async (page: Page, productId: number, branchId: number) => {
  await page.goto('/items')
  const cell = page.getByTestId(`item-stock-${productId}-${branchId}`).filter({ visible: true })
  return Number(((await cell.first().textContent()) ?? '').replace(/\D/g, ''))
}

test.describe('customer on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 } })

  test('track orders from the seeded data: pay, rejected slip, receipt, order again', async ({ page }) => {
    await enter(page, 'role-customer-mobile')
    await expect(page.getByTestId('guide-role')).toContainText('Customer')

    // Track > An order to pay: the "Needs you" group, a blue button, the pay card.
    await page.getByTestId('guide-go-track-pay').click()
    await expect(page).toHaveURL(/\/orders$/)
    const needs = page.getByTestId('orders-group-action')
    await expect(needs).toBeVisible()
    await expect(page.getByTestId('orders-group-action-count')).not.toHaveText('0')
    await expect(page.getByTestId('orders-group-progress')).toBeVisible()
    await expect(page.getByTestId('orders-group-done')).toBeVisible()
    await needs.locator('[data-cy^="my-order-next-"]').first().click()
    await expect(page).toHaveURL(/\/orders\/\d+$/)
    await expect(page.getByTestId('reupload-panel')).toBeVisible()

    // Slip rejected: the reason and what is still missing.
    await page.goto('/orders')
    await page.getByTestId('orders-group-action').locator('[data-cy^="my-order-"]').filter({ hasText: 'Payment not accepted' }).first().click()
    await expect(page.getByTestId('order-rejected-alert')).toBeVisible()
    await expect(page.getByTestId('reupload-panel')).toBeVisible()

    // Receipt and Order again on a finished order.
    await page.goto('/orders')
    await page.getByTestId('orders-group-done').locator('[data-cy^="my-order-"]').first().click()
    await expect(page.getByTestId('order-reorder')).toBeVisible()
    await page.getByTestId('order-reorder').click()
    await expect(page).toHaveURL(/\/shop|\/checkout|\/home$/)
  })

  test('the regular branch is saved on the account and a new phone starts there', async ({ page }) => {
    await enter(page, 'role-customer-mobile')
    await page.getByTestId('guide-go-account-branch').click()
    await expect(page).toHaveURL(/\/account$/)
    await page.getByTestId('account-regular-branch').click()
    await page.getByTestId('regular-branch-2').click()
    await expect(page.getByTestId('account-regular-branch-name')).toContainText('หนองนกเขียน')

    // Home lists it first, under "Your branch".
    await page.goto('/home')
    await expect(page.getByTestId('branch-group-mine').getByTestId('branch-card-2')).toBeVisible()

    // A new phone (nothing remembered locally) still starts at it.
    await page.evaluate(() => window.localStorage.removeItem('selected_branch_id'))
    await page.goto('/home')
    await expect(page.getByTestId('branch-group-mine').getByTestId('branch-card-2')).toBeVisible()
    await page.goto('/shop')
    await expect(page).toHaveURL(/\/shop/)

    // Clearing it works too.
    await page.goto('/account')
    await page.getByTestId('account-regular-branch').click()
    await page.getByTestId('regular-branch-clear').click()
    await expect(page.getByTestId('account-regular-branch-name')).not.toContainText('หนองนกเขียน')
  })
})

test('an order flows customer to staff and back: stock, counts, status, and cancelling returns the stock', async ({ page }) => {
  // Staff first: remember the stock and how many orders wait for payment.
  await enter(page, 'role-staff')
  const before = await stock(page, 1, 1)
  await page.goto('/orders')
  // The counts load a moment after the page: wait for them.
  await expect(page.getByTestId('orders-chip-awaiting_payment-count')).not.toHaveText('0')
  const waitingBefore = Number(await page.getByTestId('orders-chip-awaiting_payment-count').textContent())

  // Customer: order now, pay later (the "Order now, pay later" sub-flow).
  await switchTo(page, 'role-customer-desktop')
  await page.getByTestId('guide-go-order-later').click()
  await page.getByTestId('branch-select-1').click()
  await page.getByTestId('product-add-1').click()
  await page.getByTestId('cart-checkout').click()
  await page.getByTestId('checkout-submit').click()
  await expect(page.getByTestId('order-placed')).toContainText('waiting for payment')
  await page.getByTestId('order-placed-track').click()
  await expect(page).toHaveURL(/\/orders\/\d+$/)
  const orderUrl = page.url()
  const orderNumber = (await page.getByRole('heading', { level: 2 }).textContent())!.trim()
  await page.goto('/orders')
  await expect(page.getByTestId('orders-group-action').getByText(orderNumber).filter({ visible: true }).first()).toBeVisible()

  // Staff: the order is there, the count went up and the stock went down.
  await switchTo(page, 'role-staff')
  await page.goto('/orders')
  await expect(page.getByTestId('orders-chip-awaiting_payment-count')).toHaveText(String(waitingBefore + 1))
  expect(await stock(page, 1, 1)).toBe(before - 1)

  // Staff confirm it as paid at the counter; the customer is told.
  await page.goto(orderUrl)
  await page.getByTestId('staff-status-confirmed').click()
  await expect(page.getByTestId('order-status-confirmed')).toBeVisible()
  await switchTo(page, 'role-customer-desktop')
  await page.goto('/orders')
  await expect(page.getByTestId('orders-group-progress').getByText(orderNumber).filter({ visible: true }).first()).toBeVisible()
  await expect(page.getByTestId('header-bell-count')).toBeVisible()

  // Staff cancel it with a reason: the stock comes back, the customer sees it finished.
  await switchTo(page, 'role-staff')
  await page.goto(orderUrl)
  await page.getByTestId('staff-status-cancelled').click()
  await page.getByLabel('Reason (shown to the customer)').fill('Customer asked to cancel')
  await page.getByTestId('staff-status-save').click()
  await expect(page.getByTestId('order-status-cancelled')).toBeVisible()
  expect(await stock(page, 1, 1)).toBe(before)
  await switchTo(page, 'role-customer-desktop')
  await page.goto('/orders')
  await expect(page.getByTestId('orders-group-done').getByText(orderNumber).filter({ visible: true }).first()).toBeVisible()
})

test('the dashboard follows the orders: a paid order raises the sales for the day', async ({ page }) => {
  await enter(page, 'role-customer-desktop')
  await page.getByTestId('guide-go-order-pickup').click()
  await page.getByTestId('branch-select-1').click()
  await page.getByTestId('product-add-1').click()
  await page.getByTestId('cart-checkout').click()
  await page.getByTestId('slip-input').setInputFiles(SLIP_PNG)
  await page.getByTestId('checkout-submit').click()
  await expect(page.getByTestId('order-placed')).toBeVisible()
  await page.getByTestId('order-placed-track').click()
  await expect(page).toHaveURL(/\/orders\/\d+$/)
  const orderUrl = page.url()

  await switchTo(page, 'role-staff')
  await page.goto('/dashboard?range=today')
  await expect(page.getByTestId('tile-sales-value')).toBeVisible()
  const salesBefore = (await page.getByTestId('tile-sales-value').textContent())!
  await page.goto(orderUrl)
  await page.getByTestId('staff-status-confirmed').click()
  await expect(page.getByTestId('order-status-confirmed')).toBeVisible()
  await page.goto('/dashboard?range=today')
  await expect(page.getByTestId('tile-sales-value')).not.toHaveText(salesBefore)
})

test('admin: several delivery promotions can run on the same days', async ({ page }) => {
  await enter(page, 'role-admin')
  await page.getByTestId('guide-go-branches-delivery').click()
  await expect(page).toHaveURL(/\/branches$/)
  await page.goto('/branches/1')
  await page.getByRole('tab', { name: 'Delivery promotions' }).click()
  const addPromo = page.getByTestId('branch-promo-add')
  // The branch has this month's promotion; add a second one on the same days (a different spend).
  await expect(page.getByTestId('branch-promo-0')).toBeVisible()
  await addPromo.click()
  await page.locator('input[data-cy="branch-promo-min"]').fill('5000')
  // Items can be left out of the spend this promotion counts.
  await expect(page.getByTestId('branch-promo-excluded-select')).toBeVisible()
  // No dates = open ended, so it shares days with the first, and that is fine.
  await page.getByTestId('branch-promo-save').click()
  await expect(page.getByTestId('branch-promo-1')).toBeVisible()
  await page.getByTestId('branch-save').click()
  await expect(page).toHaveURL(/\/branches$/)
})

test('admin: importing past orders walks upload, column match and result', async ({ page }) => {
  await enter(page, 'role-admin')
  await page.getByTestId('guide-go-orders-import').click()
  await expect(page).toHaveURL(/\/orders$/)
  await page.getByTestId('orders-import').click()
  const download = page.waitForEvent('download')
  await page.getByTestId('import-template').click()
  expect((await download).suggestedFilename()).toMatch(/\.xlsx$/)
  const csv = 'Order number,Order date,Customer email,Branch,SKU,Quantity\nE2E-IMP-1,2026-12-01,customer@spranee.demo,BPL,CEM-50,2\n'
  await page.getByTestId('import-file').setInputFiles({ name: 'orders.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) })
  await expect(page.getByTestId('import-ready')).toBeVisible()
  await page.getByTestId('import-confirm').click()
  await expect(page.getByTestId('import-result')).toBeVisible()
  await expect(page.getByTestId('import-result-created')).toContainText('1')
})

test.describe('result buttons on the contents page', () => {
  test('promotion: the example cart opens at checkout, and the flow is marked tried', async ({ page }) => {
    await enter(page, 'role-customer-desktop')
    await expect(page.getByTestId('guide-progress')).toContainText('Tried 0 of')
    await page.getByTestId('guide-see-order-promo').click()
    await expect(page).toHaveURL(/\/checkout/)
    await page.goto('/guide')
    await expect(page.getByTestId('guide-visited-order-promo')).toBeVisible()
    await expect(page.getByTestId('guide-progress')).toContainText('Tried 1 of')
  })

  test('regular branch and LINE: the finished example is another account, with a way back', async ({ page }) => {
    await enter(page, 'role-customer-desktop')
    await page.getByTestId('guide-see-account-line').click()
    await expect(page).toHaveURL(/\/account/)
    await page.goto('/guide')
    await expect(page.getByTestId('guide-back-to-demo')).toBeVisible()
    await page.getByTestId('guide-back-to-demo').click()
    await expect(page.getByTestId('guide-back-to-demo')).toHaveCount(0)
  })

  test('reset: confirms, then the progress is cleared', async ({ page }) => {
    await enter(page, 'role-staff')
    await page.getByTestId('guide-go-orders-pickup').click()
    await page.goto('/guide')
    await expect(page.getByTestId('guide-visited-orders-pickup')).toBeVisible()
    await page.getByTestId('guide-reset').click()
    await page.getByTestId('confirm-delete-confirm').click()
    await expect(page.getByTestId('guide-progress')).toContainText('Tried 0 of')
  })

  test('a result after the contractor example runs as the demo customer again', async ({ page }) => {
    await enter(page, 'role-customer-desktop')
    await page.getByTestId('guide-see-account-line').click()
    await expect(page).toHaveURL(/\/account/)
    await page.goto('/guide')
    await expect(page.getByTestId('guide-back-to-demo')).toBeVisible()
    await page.getByTestId('guide-see-order-pickup').click()
    await expect(page).toHaveURL(/\/orders\/\d+/)
    await page.goto('/guide')
    await expect(page.getByTestId('guide-back-to-demo')).toHaveCount(0)
  })
})
