import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'
import type { Download } from '@playwright/test'
import { CUSTOMER_EMAIL, SLIP_PNG, STAFF_EMAIL, login, logout, useEnglish } from './support'

test.beforeEach(async ({ page }) => {
  await useEnglish(page)
})

test('customer orders with a slip, staff confirms, customer sees the new status', async ({ page }) => {
  // Authentication → branch selection
  await login(page, CUSTOMER_EMAIL)
  await expect(page.getByRole('heading', { name: 'Choose a branch' })).toBeVisible()
  await page.getByTestId('branch-select-1').click()

  // Items selection
  await expect(page).toHaveURL(/\/shop/)
  // "Add" puts 1 in; the card then becomes the cart's stepper.
  await page.getByTestId('product-add-1').click()
  await page.getByTestId('product-qty-1').getByRole('button', { name: 'Increase quantity' }).click()
  await page.getByTestId('product-add-5').click()
  await expect(page.getByTestId('cart-total')).toHaveText('฿405.00')

  // Checkout: key information + slip
  await page.getByTestId('cart-checkout').click()
  await expect(page).toHaveURL(/\/checkout/)
  await expect(page.getByTestId('checkout-amount')).toHaveText('฿405.00')
  await page.getByText('Delivery', { exact: true }).click()
  await page.getByTestId('checkout-zone').first().click()
  await page.getByRole('option', { name: /ต\.บ้านผือ/ }).click()
  await page.getByLabel('Delivery address').fill('1 Moo 1, Ban Phue, Udon Thani')
  await page.getByLabel('Note to the store (optional)').fill('Call before delivery')
  await page.getByTestId('slip-input').setInputFiles(SLIP_PNG)
  await expect(page.getByTestId('slip-preview')).toBeVisible()
  await page.getByTestId('checkout-submit').click()

  // Order placed → tracking
  await expect(page).toHaveURL(/\/checkout\/success/)
  await expect(page.getByTestId('order-placed')).toBeVisible()
  await expect(page.getByTestId('order-placed-number')).toHaveText(/^SP/)
  await page.getByTestId('order-placed-track').click()
  await expect(page).toHaveURL(/\/orders\/\d+$/)
  await expect(page.getByTestId('order-status-pending_review')).toBeVisible()
  await expect(page.getByTestId('tracker-step-out_for_delivery')).toHaveAttribute('data-state', 'todo')
  const orderUrl = page.url()
  const orderNumber = (await page.getByRole('heading', { level: 2 }).textContent())!.trim()

  // Staff confirms the payment (the demo admin: the sidebar says so)
  await logout(page)
  await login(page, STAFF_EMAIL)
  await expect(page).toHaveURL(/\/orders$/)
  await expect(page.getByTestId('role-badge')).toHaveText(/^(Admin|ผู้ดูแลระบบ)$/)
  await page.getByRole('link', { name: orderNumber }).first().click()
  await page.getByTestId('staff-status-confirmed').click()
  await expect(page.getByTestId('order-status-confirmed')).toBeVisible()

  // Customer sees it
  await logout(page)
  await login(page, CUSTOMER_EMAIL)
  await page.goto(orderUrl)
  await expect(page.getByTestId('order-status-confirmed')).toBeVisible()
  await expect(page.getByTestId('tracker-step-confirmed')).toHaveAttribute('data-state', 'current')
})

test('a rejected payment shows the reason and accepts a new slip', async ({ page }) => {
  // Seeded order SP-DEMO-0002 is preparing; place a fresh one to reject.
  await login(page, CUSTOMER_EMAIL)
  await page.getByTestId('branch-select-1').click()
  await page.getByTestId('product-add-2').click()
  await page.getByTestId('cart-checkout').click()
  await page.getByTestId('slip-input').setInputFiles(SLIP_PNG)
  await page.getByTestId('checkout-submit').click()
  await page.getByTestId('order-placed-track').click()
  await expect(page).toHaveURL(/\/orders\/\d+$/)
  const orderUrl = page.url()

  await logout(page)
  await login(page, STAFF_EMAIL)
  await page.goto(orderUrl)
  await page.getByTestId('staff-status-payment_rejected').click()
  await page.getByLabel('Reason (shown to the customer)').fill('Amount does not match')
  await page.getByTestId('staff-status-save').click()
  await expect(page.getByTestId('order-status-payment_rejected')).toBeVisible()

  await logout(page)
  await login(page, CUSTOMER_EMAIL)
  await page.goto(orderUrl)
  await expect(page.getByTestId('order-rejected-alert')).toContainText('Amount does not match')
  await page.getByTestId('reupload-panel').getByTestId('slip-input').setInputFiles(SLIP_PNG)
  await page.getByTestId('reupload-submit').click()
  await expect(page.getByTestId('order-status-pending_review')).toBeVisible()
})

test('the branch bar switches branch and asks before emptying the cart', async ({ page }) => {
  await login(page, CUSTOMER_EMAIL)
  await page.getByTestId('branch-select-1').click()
  await page.getByTestId('product-add-1').click()

  await page.getByTestId('branch-bar-toggle').click()
  await page.getByTestId('branch-bar-option-2').click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.getByTestId('confirm-delete-confirm').click()

  await expect(page.getByTestId('branch-bar-toggle')).toContainText('สาขาหนองนกเขียน')
  await expect(page.getByTestId('header-cart')).toHaveAccessibleName(/0/)
})

test('order now, pay later; a short slip asks for just the missing amount', async ({ page }) => {
  await login(page, CUSTOMER_EMAIL)
  await page.getByTestId('branch-select-1').click()
  await page.getByTestId('product-add-1').click()
  await page.getByTestId('cart-checkout').click()
  await expect(page.getByTestId('checkout-pay-later')).toBeVisible()
  await page.getByTestId('checkout-submit').click()
  await expect(page.getByTestId('order-placed')).toContainText('Order placed: waiting for payment')
  await page.getByTestId('order-placed-track').click()
  await expect(page.getByTestId('order-status-awaiting_payment')).toBeVisible()
  await expect(page.getByTestId('order-reorder')).toHaveCount(0)
  await page.getByTestId('reupload-panel').getByTestId('slip-input').setInputFiles(SLIP_PNG)
  await page.getByTestId('reupload-submit').click()
  await expect(page.getByTestId('order-status-pending_review')).toBeVisible()
  const orderUrl = page.url()

  // Staff see the slip beside the amount and reject it as 40 baht short.
  await logout(page)
  await login(page, STAFF_EMAIL)
  await page.goto(orderUrl)
  await expect(page.getByTestId('staff-slip-check').getByTestId('slip-thumbnail')).toBeVisible()
  await expect(page.getByTestId('staff-slip-expected')).toHaveText('฿145.00')
  await page.getByTestId('staff-status-payment_rejected').click()
  await page.getByLabel('Reason (shown to the customer)').fill('40 baht short')
  await page.locator('input[data-cy="staff-status-amount-due"]').fill('40')
  await page.getByTestId('staff-status-save').click()
  await expect(page.getByTestId('order-status-payment_rejected')).toBeVisible()

  // The customer tops up just that; staff then check 40 against the new slip.
  await logout(page)
  await login(page, CUSTOMER_EMAIL)
  await page.goto(orderUrl)
  await expect(page.getByTestId('reupload-panel')).toContainText('Transfer ฿40.00 more')
  await page.getByTestId('reupload-panel').getByTestId('slip-input').setInputFiles(SLIP_PNG)
  await page.getByTestId('reupload-submit').click()
  await expect(page.getByTestId('order-status-pending_review')).toBeVisible()

  await logout(page)
  await login(page, STAFF_EMAIL)
  await page.goto(orderUrl)
  await expect(page.getByTestId('staff-slip-expected')).toHaveText('฿40.00')
  await expect(page.getByTestId('slip-thumbnail-earlier')).toHaveCount(1)
})

test('a new customer can register', async ({ page }) => {
  await page.goto('/register')
  await page.getByLabel('First name').fill('Test')
  await page.getByLabel('Last name').fill('Buyer')
  await page.getByLabel('Phone number').fill('0891234567')
  await page.getByLabel('Email', { exact: true }).fill('buyer@example.com')
  await page.getByLabel('Password', { exact: true }).fill('password123')
  await page.getByLabel('Confirm New Password').fill('password123')
  await page.getByTestId('register-submit').click()
  await expect(page.getByRole('heading', { name: 'Choose a branch' })).toBeVisible()
})

test('a new customer signs up with LINE, then signs back in with LINE', async ({ page }) => {
  await page.goto('/register')
  await page.getByTestId('register-line').click()
  // Demo mode: the simulated consent page stands in for LINE.
  await page.getByTestId('line-demo-manee').click()
  await page.getByTestId('line-demo-allow').click()
  await expect(page.getByTestId('register-line-profile')).toBeVisible()
  await expect(page.getByLabel('Email', { exact: true })).toHaveValue('manee@example.com')
  await expect(page.getByLabel('Password', { exact: true })).toHaveCount(0)
  await page.getByLabel('First name').fill('Manee')
  await page.getByLabel('Last name').fill('Meena')
  await page.getByLabel('Phone number').fill('0891112222')
  await page.getByTestId('register-submit').click()
  await expect(page.getByRole('heading', { name: 'Choose a branch' })).toBeVisible()

  await page.goto('/account')
  await expect(page.getByTestId('account-line-status')).toContainText('Manee')
  await page.getByTestId('account-logout').click()
  // Signing out lands on the demo's role chooser; the LINE button is on the sign-in page.
  await expect(page).not.toHaveURL(/\/account/)
  await page.goto('/login')
  await page.getByTestId('line-login').click()
  await page.getByTestId('line-demo-manee').click()
  await page.getByTestId('line-demo-allow').click()
  await expect(page.getByRole('heading', { name: 'Choose a branch' })).toBeVisible()
})

test('staff adds an item with stock, and the customer can buy only what is in stock', async ({ page }) => {
  const input = (cy: string) => page.locator(`input[data-cy="${cy}"]`)
  const visible = (cy: string) => page.getByTestId(cy).filter({ visible: true })
  await login(page, STAFF_EMAIL)
  await page.getByTestId('nav-items').click()
  await page.getByTestId('items-add').click()
  await expect(page).toHaveURL(/\/items\/new$/)

  await input('item-name').fill('E2E work lamp')
  await input('item-sku').fill('e2e-lamp')
  await page.getByTestId('item-category').first().click()
  await page.getByRole('option').first().click()
  await input('item-unit').fill('pc')
  await input('item-price').fill('250')
  await input('item-stock-1').fill('2')
  // Each branch has its own alert level; one click copies it to all.
  await input('item-low-stock-1').fill('3')
  await page.getByTestId('item-low-stock-apply-all').click()
  await expect(input('item-low-stock-2')).toHaveValue('3')
  await page.getByTestId('item-save').click()

  await expect(page).toHaveURL(/\/items$/)
  await input('items-search').fill('E2E-LAMP')
  await expect(visible('item-link-19')).toBeVisible()
  await expect(visible('item-stock-19-2')).toContainText('Out')

  // Receive stock at branch 2 through the quick adjust.
  await visible('item-stock-19-2').click()
  await input('stock-adjust-quantity').fill('4')
  await page.getByTestId('stock-adjust-save').click()
  await expect(visible('item-stock-19-2')).toHaveText('4')

  // On the item page: receive more, then correct the quantity after a count.
  // Editing the item's details never touches stock.
  await visible('item-link-19').click()
  await expect(page).toHaveURL(/\/items\/19$/)
  await expect(input('item-stock-1')).toHaveCount(0)
  await page.getByTestId('item-adjust-1').click()
  await input('stock-adjust-quantity').fill('3')
  await expect(page.getByTestId('stock-adjust-after')).toContainText('5')
  await page.getByTestId('stock-adjust-save').click()
  await expect(page.getByTestId('item-onhand-1')).toContainText('5')
  await page.getByTestId('item-count-1').click()
  await expect(input('stock-adjust-quantity')).toHaveValue('5')
  await input('stock-adjust-quantity').fill('2')
  await input('stock-adjust-note').fill('Two broken in storage')
  await page.getByTestId('stock-adjust-save').click()
  await expect(page.getByTestId('item-onhand-1')).toContainText('2')
  await expect(page.getByTestId('item-level-1')).toContainText('Running low')
  await expect(page.getByTestId('stock-history')).toContainText('Two broken in storage')
  // Branch 2 (4 on hand) stops being "in stock" once its own alert is raised.
  await expect(page.getByTestId('item-level-2')).toContainText('In stock')
  await input('item-low-stock-2').fill('5')
  await input('item-price').fill('260')
  await page.getByTestId('item-save').click()
  await expect(page).toHaveURL(/\/items$/)
  await input('items-search').fill('E2E-LAMP')
  await expect(visible('item-stock-19-1')).toHaveText('2')
  await visible('item-link-19').click()
  await expect(page.getByTestId('item-level-2')).toContainText('Running low')
  await expect(input('item-low-stock-2')).toHaveValue('5')

  // Customer at branch 1 sees 2 left and can't add a third.
  await logout(page)
  await login(page, CUSTOMER_EMAIL)
  await page.getByTestId('branch-select-1').click()
  await expect(page).toHaveURL(/\/shop/)
  await expect(page.getByTestId('product-remaining-19')).toHaveText('2 pc left')
  await page.getByTestId('product-add-19').click()
  await page.getByTestId('product-qty-19').getByRole('button', { name: 'Increase quantity' }).click()
  await expect(page.getByTestId('product-qty-19').getByRole('button', { name: 'Increase quantity' })).toBeDisabled()
  await expect(page.getByTestId('product-remaining-19')).toHaveText('All in your cart')
  await expect(page.getByTestId('product-qty-19').getByRole('spinbutton')).toHaveValue('2')
  // The badge counts items, not units.
  await expect(page.getByTestId('header-cart-count')).toHaveText('1')
})

test('staff adds a branch with weekly hours; customers see it until it is closed', async ({ page }) => {
  const input = (cy: string) => page.locator(`input[data-cy="${cy}"], textarea[data-cy="${cy}"]`)
  await login(page, STAFF_EMAIL)
  await page.getByTestId('nav-branches').click()
  await page.getByTestId('branches-add').click()
  await expect(page).toHaveURL(/\/branches\/new$/)

  await input('branch-name').fill('E2E Udon branch')
  await input('branch-code').fill('udn')
  await input('branch-tel').fill('042111222')
  await input('branch-address').fill('1 Udon Thani')
  // Monday: 07:30-17:30 with a lunch break, copied to every day; Sunday closed.
  await page.getByRole('tab', { name: 'Opening hours' }).click()
  await page.getByTestId('hours-from-1').fill('07:30')
  await page.getByTestId('hours-to-1').fill('17:30')
  // Two breaks: lunch, then a suggested 15-minute one an hour later.
  await page.getByTestId('hours-break-add-1').click()
  await page.getByTestId('hours-break-add-1').click()
  await expect(page.locator('input[data-cy="hours-break-from-1-1"]')).toHaveValue('14:00')
  await page.getByTestId('hours-copy-all').click()
  await page.getByTestId('hours-open-7').click()
  // Overlapping breaks are caught before saving.
  await page.getByTestId('hours-break-from-6-1').fill('12:30')
  await expect(page.getByTestId('hours-error-6')).toBeVisible()
  await page.getByTestId('hours-break-remove-6-1').click()
  await page.getByTestId('confirm-delete-confirm').click()
  await page.getByTestId('hours-break-remove-6-0').click()
  await page.getByTestId('confirm-delete-confirm').click()
  await expect(page.getByTestId('hours-error-6')).toHaveCount(0)

  await page.getByRole('tab', { name: 'Payment' }).click()
  await input('branch-bank-0').fill('Demo Bank')
  await input('branch-account-number-0').fill('0000000003')
  await input('branch-account-name-0').fill('S-Pranee Udon')
  await page.getByTestId('branch-save').click()

  await expect(page).toHaveURL(/\/branches$/)
  // One row per group of days, breaks under the hours.
  const hours = page.getByTestId('branch-hours-3')
  await expect(hours.locator('dt')).toHaveText(['Mon-Fri', 'Sat', 'Sun'])
  await expect(hours.locator('dd')).toHaveText(['07:30-17:30Break 12:00-13:00Break 14:00-14:15', '07:30-17:30', 'Closed'])

  // The customer can pick it.
  await logout(page)
  await login(page, CUSTOMER_EMAIL)
  await expect(page.getByTestId('branch-select-3')).toBeVisible()

  // Staff closes it; it disappears for customers.
  await logout(page)
  await login(page, STAFF_EMAIL)
  await page.goto('/branches/3')
  await page.getByTestId('branch-active').click()
  await page.getByTestId('branch-save').click()
  await expect(page.getByTestId('branch-status-3')).toHaveText('Closed for orders')
  await logout(page)
  await login(page, CUSTOMER_EMAIL)
  await expect(page.getByTestId('branch-select-1')).toBeVisible()
  await expect(page.getByTestId('branch-select-3')).toHaveCount(0)
})

test('staff keep team notes, ship by carrier; the customer sees tracking but not the notes', async ({ page }) => {
  const input = (cy: string) => page.locator(`input[data-cy="${cy}"]`)
  await login(page, STAFF_EMAIL)
  // Seed order 2: a delivery being prepared, with a pinned note already.
  await page.goto('/orders/2')
  await expect(page.getByTestId('order-internal')).toBeVisible()
  await expect(page.getByTestId('internal-note-body')).toBeVisible()

  await page.getByTestId('internal-note-edit').click()
  await page.getByTestId('internal-note-input').fill('Regular customer: deliver to the back gate')
  await page.getByTestId('internal-note-save').click()
  await expect(page.getByTestId('internal-note-body')).toHaveText('Regular customer: deliver to the back gate')

  await page.getByTestId('internal-comment-input').fill('Loaded on the Flash pickup')
  await page.getByTestId('internal-comment-send').click()
  await expect(page.getByTestId('internal-comments')).toContainText('Loaded on the Flash pickup')
  await expect(page.getByTestId('internal-comment-input')).toHaveValue('')

  // Dispatch through a carrier: the tracking number is required.
  await page.getByTestId('staff-status-out_for_delivery').click()
  await page.getByText('Parcel carrier', { exact: true }).click()
  await page.getByTestId('dispatch-carrier').first().click()
  await page.getByRole('option', { name: 'Flash Express' }).click()
  await expect(page.getByTestId('dispatch-save')).toBeDisabled()
  await input('dispatch-tracking').fill('TH0123456789')
  await page.getByTestId('dispatch-save').click()
  await expect(page.getByTestId('order-status-out_for_delivery')).toBeVisible()
  await expect(page.getByTestId('order-tracking-number')).toHaveText('TH0123456789')

  // The LINE message the customer gets (always in Thai), newest at the bottom.
  await page.getByTestId('order-line-preview').click()
  const latestBubble = page.getByTestId('line-flex-bubble').last()
  await expect(latestBubble.getByTestId('line-flex-status')).toHaveText('กำลังส่งของให้คุณ')
  await expect(latestBubble).toContainText('TH0123456789')
  await expect(latestBubble.getByTestId('line-flex-button')).toHaveText('ดูสถานะคำสั่งซื้อ')
  await expect(page.getByTestId('line-preview-alt')).toContainText('กำลังส่งของให้คุณ')
  await page.keyboard.press('Escape')

  await logout(page)
  await login(page, CUSTOMER_EMAIL)
  await page.goto('/orders/2')
  await expect(page.getByTestId('order-shipment')).toContainText('Flash Express')
  await expect(page.getByTestId('order-tracking-number')).toHaveText('TH0123456789')
  await expect(page.getByTestId('order-internal')).toHaveCount(0)
  await expect(page.getByText('back gate')).toHaveCount(0)
})

test('delivery fee, PromptPay QR and a tax invoice carry through to the receipt; the customer can order again once it is done', async ({ page }) => {
  const input = (cy: string) => page.locator(`input[data-cy="${cy}"]`)
  await login(page, CUSTOMER_EMAIL)
  await page.getByTestId('branch-select-1').click()
  await page.getByTestId('product-add-1').click()
  await page.getByTestId('product-qty-1').getByRole('button', { name: 'Increase quantity' }).click()
  await page.getByTestId('cart-checkout').click()

  await page.getByText('Delivery', { exact: true }).click()
  // Branch 1 delivers by distance at ฿20 per km: ต.หนองแวง is 25 km away.
  await expect(page.getByTestId('checkout-delivery-fee')).toContainText('Pick your area')
  await page.getByTestId('checkout-zone').first().click()
  await page.getByRole('option', { name: /ต\.หนองแวง/ }).click()
  await expect(page.getByTestId('checkout-delivery-fee')).toContainText('฿500.00')
  await expect(page.getByTestId('checkout-distance')).toContainText('25 km')
  await expect(page.getByTestId('checkout-until-free')).toBeVisible()
  await expect(page.getByTestId('checkout-total')).toHaveText('฿790.00')
  await expect(page.getByTestId('checkout-amount')).toHaveText('฿790.00')
  await expect(page.getByTestId('promptpay-qr')).toBeVisible()
  await page.getByLabel('Delivery address').fill('1 Moo 1, Ban Phue, Udon Thani')

  await page.getByTestId('checkout-tax-invoice').click()
  await input('checkout-tax-name').fill('ACME Construction Co., Ltd.')
  await input('checkout-tax-id').fill('0105550001232')
  await page.getByLabel('Address on invoice').fill('99 Road, Udon Thani')
  await page.getByTestId('slip-input').setInputFiles(SLIP_PNG)
  await page.getByTestId('checkout-submit').click()
  await page.getByTestId('order-placed-track').click()
  await expect(page.getByTestId('order-delivery-fee')).toContainText('฿500.00')
  await expect(page.getByTestId('order-distance')).toContainText('25 km')
  await expect(page.getByTestId('order-tax-invoice')).toContainText('ACME Construction')
  await expect(page.getByTestId('order-receipt')).toHaveCount(0)
  // Order again waits until the order is finished.
  await expect(page.getByTestId('order-reorder')).toHaveCount(0)
  const orderUrl = page.url()
  const orderNumber = (await page.getByRole('heading', { level: 2 }).textContent())!.trim()

  // Staff accept the payment → the receipt becomes available.
  await logout(page)
  await login(page, STAFF_EMAIL)
  await page.getByRole('link', { name: orderNumber }).first().click()
  await page.getByTestId('staff-status-confirmed').click()
  await expect(page.getByTestId('order-status-confirmed')).toBeVisible()
  // Deliver it, so the customer can order it again.
  await page.getByTestId('staff-status-preparing').click()
  await page.getByTestId('staff-status-out_for_delivery').click()
  await page.getByTestId('dispatch-save').click()
  await page.getByTestId('staff-status-completed').click()
  await expect(page.getByTestId('order-status-completed')).toBeVisible()

  await logout(page)
  await login(page, CUSTOMER_EMAIL)
  await page.goto(orderUrl)
  await page.getByTestId('order-receipt').click()
  await expect(page.getByTestId('receipt-title')).toHaveText('Receipt / Tax invoice')
  await expect(page.getByTestId('receipt-buyer')).toHaveText('ACME Construction Co., Ltd.')
  await expect(page.getByTestId('receipt-total')).toHaveText('790.00')
  await expect(page.getByTestId('receipt-vat')).toHaveText('51.68')

  // The bell has the update; order again refills the cart.
  await expect(page.getByTestId('header-bell-count')).toBeVisible()
  await page.goto(orderUrl)
  await page.getByTestId('order-reorder').click()
  await expect(page).toHaveURL(/\/shop/)
  await expect(page.getByRole('dialog', { name: 'Cart' }).getByTestId('cart-total')).toHaveText('฿290.00')
})

test('branch staff only see their branch; admin-only areas stay closed', async ({ page }) => {
  await login(page, 'bpl@spranee.demo')
  await expect(page).toHaveURL(/\/orders$/)
  await expect(page.getByTestId('nav-items')).toBeVisible()
  await expect(page.getByTestId('nav-branches')).toHaveCount(0)
  await expect(page.getByTestId('nav-staff')).toHaveCount(0)
  await expect(page.getByTestId('orders-chip-pending_review')).toBeVisible()

  await page.goto('/staff')
  await expect(page).toHaveURL(/\/orders$/)
  await page.goto('/branches')
  await expect(page).toHaveURL(/\/orders$/)

  // Stock: their branch only, with history.
  await page.goto('/items/1')
  await expect(page.getByTestId('item-readonly')).toBeVisible()
  await expect(page.getByTestId('item-adjust-2')).toHaveCount(0)
  await page.getByTestId('item-adjust-1').click()
  await page.locator('input[data-cy="stock-adjust-quantity"]').fill('12')
  await expect(page.getByTestId('stock-adjust-after')).toContainText('132')
  await page.getByTestId('stock-adjust-save').click()
  await expect(page.getByTestId('item-onhand-1')).toContainText('132')
  await expect(page.getByTestId('stock-history')).toContainText('Goods received')
})

test('an admin adds a staff account and hands over a one-time password', async ({ page }) => {
  const input = (cy: string) => page.locator(`input[data-cy="${cy}"]`)
  await login(page, STAFF_EMAIL)
  await page.getByTestId('nav-staff').click()
  await page.getByTestId('staff-add').click()
  await input('staff-first-name').fill('Nok')
  await input('staff-last-name').fill('Test')
  await input('staff-email').fill('nok@example.com')
  await input('staff-tel').fill('0811111111')
  await page.getByTestId('staff-save').click()
  await expect(page.getByTestId('staff-branches-error')).toBeVisible()
  await page.getByTestId('staff-branch-2').click()
  await page.getByTestId('staff-save').click()
  const password = (await page.getByTestId('staff-temp-password').textContent())!.trim()
  expect(password).toMatch(/^SP-/)
  await page.getByTestId('staff-password-done').click()

  // First sign-in forces a new password.
  await logout(page)
  await page.goto('/login')
  await page.getByLabel('Email', { exact: true }).fill('nok@example.com')
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByTestId('login-submit').click()
  await expect(page).toHaveURL(/change-password/)
})

test('the dashboard shows sales and customers by period and branch; branch staff see their own', async ({ page }) => {
  await login(page, STAFF_EMAIL)
  await page.getByTestId('nav-dashboard').click()
  await expect(page).toHaveURL(/\/dashboard/)
  await expect(page.getByTestId('tile-sales-value')).toHaveText(/^฿[\d,]+\.\d{2}$/)
  await expect(page.getByTestId('tile-awaiting-value')).toHaveText('4')
  await expect(page.getByTestId('sales-chart')).toBeVisible()
  await expect(page.getByTestId('dashboard-products').locator('li')).toHaveCount(5)

  const week = await page.getByTestId('tile-orders-value').textContent()
  await page.getByTestId('dashboard-range-30d').click()
  await expect(page).toHaveURL(/range=30d/)
  await expect(page.getByTestId('tile-orders-value')).not.toHaveText(week!)

  await page.getByTestId('sales-chart-toggle').click()
  await expect(page.getByTestId('sales-table').locator('tbody tr')).toHaveCount(30)
  await page.getByTestId('sales-chart-toggle').click()

  // Any period: pick the 10th to the 20th of the month on screen.
  await page.locator('input[data-cy="dashboard-period"]').click()
  const days = page.getByRole('dialog').locator('[data-reka-calendar-cell-trigger]:not([data-outside-view])')
  await days.nth(9).click()
  await days.nth(19).click()
  await expect(page).toHaveURL(/range=custom/)
  await expect(page).toHaveURL(/from=\d{4}-\d{2}-10&to=\d{4}-\d{2}-20|to=\d{4}-\d{2}-20.*from=\d{4}-\d{2}-10/)
  await expect(page.locator('input[data-cy="dashboard-period"]')).toHaveValue(/^10\/\d{2}\/\d{4} - 20\/\d{2}\/\d{4}$/)
  await page.getByTestId('sales-chart-toggle').click()
  await expect(page.getByTestId('sales-table').locator('tbody tr')).toHaveCount(11)
  await page.getByTestId('sales-chart-toggle').click()
  // A preset clears it again.
  await page.getByTestId('dashboard-range-7d').click()
  await expect(page).not.toHaveURL(/from=/)
  await expect(page.getByTestId('sales-line')).toBeVisible()
  await expect(page.getByTestId('sales-chart-legend')).toContainText('Previous 7 days')
  await expect(page.getByTestId('dashboard-mix')).toBeVisible()

  // The awaiting tile goes straight to the slips to check.
  await page.getByTestId('tile-awaiting').click()
  await expect(page).toHaveURL(/\/payments\?state=to_check/)

  // Customers: who bought, top buyers, segments that open the customer list.
  await page.goto('/dashboard?range=30d')
  await page.getByTestId('dashboard-tab-customers').click()
  await expect(page.getByTestId('tile-buyers-value')).toHaveText(/^\d+$/)
  await expect(page.getByTestId('top-customers').locator('li').first()).toBeVisible()
  await expect(page.getByTestId('dashboard-customer-branches').locator('tbody tr')).toHaveCount(2)
  await page.getByTestId('segment-3').click()
  await expect(page).toHaveURL(/\/customers\?segment=3/)
  await expect(page.getByRole('link', { name: 'มาลี ทองดี', exact: true })).toBeVisible()
  await expect(page.getByRole('link', { name: 'วิภา ศรีสุข', exact: true })).toHaveCount(0)

  // Branch staff get the same dashboard for their own branch only.
  await logout(page)
  await login(page, 'bpl@spranee.demo')
  await expect(page.getByTestId('role-badge')).toHaveText(/^(Staff|พนักงาน)$/)
  await page.getByTestId('nav-dashboard').click()
  await expect(page).toHaveURL(/\/dashboard/)
  // One branch: no per-branch card, no branch filter.
  await expect(page.getByTestId('dashboard-branches')).toHaveCount(0)
  await expect(page.getByTestId('dashboard-branch')).toHaveCount(0)
  await page.getByTestId('dashboard-tab-customers').click()
  await expect(page.getByTestId('dashboard-customer-branches')).toHaveCount(0)
})

test('the customer page shows how a customer buys, per branch', async ({ page }) => {
  await login(page, STAFF_EMAIL)
  await page.goto('/customers?branch=2')
  await expect(page.getByTestId('overview-buyers-value')).toHaveText(/^\d+$/)
  // ธนพล buys only at สาขาบ้านพลับ.
  await expect(page.getByRole('link', { name: 'ชัยวัฒน์ ใจงาม', exact: true })).toBeVisible()
  await expect(page.getByRole('link', { name: 'ธนพล ก่อสร้างดี', exact: true })).toHaveCount(0)

  // Segment pills filter the list in one tap.
  await page.goto('/customers')
  await page.getByTestId('segment-3').click()
  await expect(page).toHaveURL(/segment=3/)
  await expect(page.getByTestId('segment-3')).toHaveAttribute('aria-checked', 'true')
  await expect(page.getByRole('link', { name: 'สุรชัย พานิช', exact: true })).toBeVisible()
  await expect(page.getByRole('link', { name: 'วิภา ศรีสุข', exact: true })).toHaveCount(0)

  await page.goto('/customers/10')
  await expect(page.getByTestId('customer-segment')).toHaveAttribute('data-segment', '1')
  await expect(page.getByTestId('customer-branches').locator('li')).toHaveCount(2)
  // Insights: 90 days by default; switching the period refetches.
  await expect(page.getByTestId('customer-trend')).toBeVisible()
  await expect(page.getByTestId('customer-products-table').locator('tbody tr').first()).toBeVisible()
  await expect(page.getByTestId('customer-timeline').locator('a').first()).toBeVisible()
  await page.getByTestId('customer-insights-range-30d').click()
  await expect(page).toHaveURL(/period=30d/)
  await expect(page.getByTestId('customer-insights-range-30d')).toHaveAttribute('aria-checked', 'true')
})

test('an admin creates a segment and tags a customer with it', async ({ page }) => {
  await login(page, STAFF_EMAIL)
  await page.goto('/customers')
  await page.getByTestId('customers-segment-manage').click()
  await page.getByTestId('segment-name').fill('Gold buyers')
  await page.getByTestId('segment-description').fill('Spend a lot')
  await page.getByTestId('segment-save').click()
  await expect(page.getByTestId('segment-manage-list')).toContainText('Gold buyers')
  await page.getByTestId('segment-manage-close').click()

  // Tag customer 10 with it (they already carry ลูกค้าประจำ).
  await page.goto('/customers/10')
  await page.getByTestId('customer-edit').click()
  await page.getByTestId('customer-edit-segment-select').click()
  await page.getByRole('option', { name: 'Gold buyers' }).click()
  await page.keyboard.press('Escape')
  await page.getByTestId('customer-edit-save').click()
  await expect(page.getByTestId('customer-segments')).toContainText('Gold buyers')
  await expect(page.getByTestId('customer-segments')).toContainText('ลูกค้าประจำ')
})

test('staff create an order for a customer, then change its items', async ({ page }) => {
  await login(page, STAFF_EMAIL)
  await page.goto('/orders')
  await page.getByTestId('orders-create').click()
  await expect(page).toHaveURL(/\/orders\/new$/)

  await page.locator('input[data-cy="create-customer-search"]').fill('wipa')
  await page.getByTestId('create-customer-10').click()
  await expect(page.getByTestId('create-customer-selected')).toContainText('วิภา')
  await page.getByTestId('create-branch').first().click()
  await page.getByRole('option').first().click()

  await page.locator('input[data-cy="item-picker-search"]').fill('PVC')
  await page.getByTestId('item-add-10').click()
  await expect(page.getByTestId('item-line-10')).toBeVisible()
  await expect(page.getByTestId('item-image-10').locator('img')).toBeVisible()
  await expect(page.getByTestId('create-subtotal')).not.toHaveText(/^฿?0(\.00)?$/)
  // A manual line: typed in by hand, priced by staff.
  await page.getByTestId('item-add-manual').click()
  await page.locator('input[data-cy="item-name-1"]').fill('Crane hire')
  await page.locator('input[data-cy="item-price-1"]').fill('500')
  await page.getByTestId('create-submit').click()
  await expect(page).toHaveURL(/\/orders\/\d+$/)
  await expect(page.getByTestId('order-items')).toContainText('Crane hire')

  // Awaiting payment: items can still change.
  await page.getByTestId('order-edit').click()
  await expect(page).toHaveURL(/\/orders\/\d+\/edit$/)
  await expect(page.getByTestId('order-edit-items')).toBeVisible()
  await page.getByTestId('item-add-10').click()
  await page.getByTestId('order-edit-save').click()
  // Saved: back on the order, now holding two of the item.
  await expect(page).toHaveURL(/\/orders\/\d+$/)
})

test('staff look up a customer, keep a team note, and an admin can disable the account', async ({ page }) => {
  await login(page, 'bpl@spranee.demo')
  await page.getByTestId('nav-customers').click()
  await expect(page).toHaveURL(/\/customers/)
  await page.locator('input[data-cy="customers-search"]').fill('wipa')
  await expect(page.getByRole('link', { name: 'วิภา ศรีสุข', exact: true }).first()).toBeVisible()
  await expect(page.getByRole('link', { name: 'สมชาย ใจดี', exact: true })).toHaveCount(0)
  await page.getByRole('link', { name: 'วิภา ศรีสุข' }).first().click()
  await expect(page).toHaveURL(/\/customers\/10$/)
  await expect(page.getByTestId('customer-tile-orders')).toBeVisible()
  // Branch staff only see orders placed at their branch.
  await expect(page.getByTestId('customer-orders')).not.toContainText('หนองนกเขียน')
  await expect(page.getByTestId('customer-disable')).toHaveCount(0)

  await page.getByTestId('customer-note-add').click()
  await page.getByTestId('customer-note-input').fill('Prefers morning delivery')
  await page.getByTestId('customer-note-save').click()
  await expect(page.getByTestId('customer-note-body')).toHaveText('Prefers morning delivery')

  // An order links back to its customer.
  await page.getByTestId('customer-orders').locator('a').first().click()
  await page.getByTestId('order-customer-link').click()
  await expect(page).toHaveURL(/\/customers\/10$/)
  await expect(page.getByTestId('customer-note-body')).toHaveText('Prefers morning delivery')

  // Admin disables the account: the customer can no longer sign in.
  await logout(page)
  await login(page, STAFF_EMAIL)
  await page.goto('/customers/1')
  await page.getByTestId('customer-disable').click()
  await page.getByTestId('confirm-delete-confirm').click()
  await expect(page.getByTestId('customer-disabled')).toBeVisible()
  await logout(page)
  await page.goto('/login')
  await page.getByLabel('Email', { exact: true }).fill(CUSTOMER_EMAIL)
  await page.getByLabel('Password', { exact: true }).fill('demo1234')
  await page.getByTestId('login-submit').click()
  await expect(page).toHaveURL(/\/login/)
})

test('an admin sets contractor prices and tiers; a contractor sees and pays the contractor price', async ({ page }) => {
  const input = (cy: string) => page.locator(`input[data-cy="${cy}"]`)
  await login(page, STAFF_EMAIL)
  // Item 2: set a contractor price; the hint says how much below general it is.
  await page.goto('/items/2')
  await input('item-contractor-price').fill('100')
  await expect(page.getByTestId('item-contractor-hint')).toContainText('(17%)')
  await input('item-contractor-price').fill('130')
  await expect(page.getByTestId('item-contractor-hint')).toContainText('higher than the general price')
  await input('item-contractor-price').fill('100')
  await page.getByTestId('item-save').click()
  await expect(page).toHaveURL(/\/items$/)

  // Move the demo customer to the contractor price list.
  await page.goto('/customers/1')
  await page.getByTestId('customer-edit').click()
  await page.getByTestId('customer-edit-tier').getByRole('radio', { name: /^Contractor/ }).check()
  await page.getByTestId('customer-edit-save').click()
  await expect(page.getByTestId('customer-tier-badge')).toBeVisible()

  await logout(page)
  await login(page, CUSTOMER_EMAIL)
  await page.getByTestId('branch-select-1').click()
  await expect(page.getByTestId('shop-contractor-banner')).toBeVisible()
  await expect(page.getByTestId('product-contractor-2')).toContainText('฿120.00')
  await expect(page.getByTestId('product-price-2')).toHaveText('฿100.00')
  await page.getByTestId('product-add-2').click()
  await page.goto('/checkout')
  await expect(page.getByTestId('checkout-contractor-savings')).toContainText('฿20.00')
})

test('on a phone, list filters fold behind one Filters button that counts what is on', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await useEnglish(page)
  await login(page, STAFF_EMAIL)
  await page.goto('/items')
  const stock = page.locator('[data-cy="items-stock-filter"]').first()
  await expect(page.locator('input[data-cy="items-search"]')).toBeVisible()
  await expect(stock).toBeHidden()
  await expect(page.getByTestId('clear-filters')).toHaveCount(0)

  // The stock alert sets a hidden filter: the button says so.
  await page.getByTestId('stock-alerts-out').click()
  await expect(page).toHaveURL(/stock=out/)
  await expect(page.getByTestId('more-filters-toggle')).toContainText('1')
  await page.getByTestId('more-filters-toggle').click()
  await expect(stock).toBeVisible()

  // One tap clears everything.
  await page.getByTestId('clear-filters').click()
  await expect(page).not.toHaveURL(/stock=/)
  await expect(page.getByTestId('more-filters-toggle')).not.toContainText('1')
})

test('staff get a guide and a roadmap, and the dashboard shows what the slip check saved', async ({ page }) => {
  await login(page, STAFF_EMAIL)
  await page.goto('/help')
  for (const job of ['slips', 'orders', 'delivery']) await expect(page.getByTestId(`help-${job}`)).toBeVisible()
  await expect(page.getByTestId('help-slips').locator('li')).toHaveCount(5)
  await page.goto('/roadmap')
  for (const col of ['now', 'live', 'grow', 'scale']) await expect(page.getByTestId(`roadmap-${col}`)).toBeVisible()
  await page.goto('/dashboard')
  await expect(page.getByTestId('dashboard-saved')).toBeVisible()
  await expect(page.getByTestId('saved-checked-value')).not.toHaveText('0')
})

test('a customer without LINE is offered to link it from the home page', async ({ page }) => {
  await login(page, CUSTOMER_EMAIL)
  await page.goto('/')
  await expect(page.getByTestId('home-line-banner')).toBeVisible()
  await page.getByTestId('home-line-link').click()
  await page.getByTestId('line-demo-manee').click()
  await page.getByTestId('line-demo-allow').click()
  // Let the return trip finish linking before leaving the callback page.
  await expect(page).not.toHaveURL(/\/auth\/line/)
  await page.goto('/')
  await expect(page.getByTestId('home-line-banner')).toHaveCount(0)
})

test('staff export the filtered lists', async ({ page }) => {
  await login(page, STAFF_EMAIL)
  const read = async (download: Download) => (await readFile((await download.path())!, 'utf8')).replace(/^\uFEFF/, '')

  // Items: the file follows the search box.
  await page.goto('/items')
  const all = page.waitForEvent('download')
  await page.getByTestId('items-export').click()
  await page.getByTestId('items-export-csv').click()
  const allRows = (await read(await all)).trim().split('\n')
  expect(allRows.length).toBeGreaterThan(3)
  expect(allRows[0]).toContain('SKU')

  await page.goto('/items?search=CEM')
  await expect(page.getByTestId('clear-filters')).toBeVisible()
  const some = page.waitForEvent('download')
  await page.getByTestId('items-export').click()
  await page.getByTestId('items-export-csv').click()
  const download = await some
  expect(download.suggestedFilename()).toMatch(/^spranee-items-\d{4}-\d{2}-\d{2}\.csv$/)
  const someRows = (await read(download)).trim().split('\n')
  expect(someRows.length).toBeGreaterThan(1)
  expect(someRows.length).toBeLessThan(allRows.length)
  expect(someRows.slice(1).every(r => /CEM/i.test(r))).toBe(true)

  // Orders and customers export too (Excel).
  await page.goto('/orders')
  const orders = page.waitForEvent('download')
  await page.getByTestId('orders-export').click()
  await page.getByTestId('orders-export-xlsx').click()
  expect((await orders).suggestedFilename()).toMatch(/^spranee-orders-.*\.xlsx$/)
  await page.goto('/customers')
  const customers = page.waitForEvent('download')
  await page.getByTestId('customers-export').click()
  await page.getByTestId('customers-export-xlsx').click()
  expect((await customers).suggestedFilename()).toMatch(/^spranee-customers-.*\.xlsx$/)
})

test('after picking a role the contents page lists what to try, and a button leads back to it', async ({ page }) => {
  await page.addInitScript(() => window.localStorage.removeItem('e2e-hide-demo-bar'))
  await page.goto('/welcome')
  await page.getByTestId('role-staff').click()
  await expect(page).toHaveURL(/\/guide$/)
  await expect(page.getByTestId('guide-role')).toBeVisible()
  await expect(page.getByTestId('guide-item-slips')).toBeVisible()
  // Sub-flows: tap a name to read its steps, the button opens the page.
  await expect(page.getByTestId('guide-flow-orders-ship')).toBeVisible()
  await page.getByTestId('guide-flow-toggle-orders-ship').click()
  await expect(page.getByTestId('guide-flow-orders-ship').getByText('Tap LINE preview to see', { exact: false })).toBeVisible()
  await page.getByTestId('guide-go-orders-pickup').click()
  await expect(page).toHaveURL(/\/orders$/)
  await page.getByTestId('guide-button').click()
  await expect(page).toHaveURL(/\/guide$/)

  // A customer sees their own list (desktop view: no phone frame).
  await page.getByTestId('guide-change-role').click()
  await page.getByTestId('role-customer-desktop').click()
  await expect(page).toHaveURL(/\/guide$/)
  await expect(page.getByTestId('guide-item-order')).toBeVisible()
  await expect(page.getByTestId('guide-item-slips')).toHaveCount(0)
})

test('a guide sub-flow can sign in as the contractor and open the shop', async ({ page }) => {
  await page.goto('/welcome')
  await page.getByTestId('role-customer-desktop').click()
  await expect(page).toHaveURL(/\/guide$/)
  await page.getByTestId('guide-go-order-contractor').click()
  await expect(page).toHaveURL(/\/$/)
  await expect(page.getByRole('heading', { name: 'Choose a branch' })).toBeVisible()
  await page.goto('/account')
  await expect(page.getByTestId('account-contractor')).toBeVisible()
})
