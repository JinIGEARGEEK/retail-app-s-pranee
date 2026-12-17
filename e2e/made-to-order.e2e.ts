import { expect, test } from '@playwright/test'
import { CUSTOMER_EMAIL, STAFF_EMAIL, login, useEnglish } from './support'

// Made-to-order items (สินค้าสั่งผลิต): a customer picks size and options and
// pays by the size; the admin sets them up on their own tab of the items list.

test.beforeEach(async ({ page }) => {
  await useEnglish(page)
})

const field = (page: import('@playwright/test').Page, cy: string) => page.locator(`[data-cy="${cy}"] input, input[data-cy="${cy}"]`).first()

test('a customer orders tempered glass by size and sees the priced pick all the way', async ({ page }) => {
  await login(page, CUSTOMER_EMAIL)
  await page.getByTestId('branch-select-1').click()
  await expect(page).toHaveURL(/\/shop/)

  // The dialog asks for the size and a thickness; the price follows.
  await page.getByTestId('product-add-19').click()
  await expect(page.getByTestId('customize-price-hint')).toBeVisible()
  await field(page, 'customize-size-width').fill('100')
  await field(page, 'customize-size-height').fill('200')
  await page.getByTestId('customize-choice-1-3').click() // 8 mm: 650 + 300 per m² x 2 m²
  await expect(page.getByTestId('customize-price')).toContainText('1,900')
  await page.getByTestId('customize-choice-2-1').click() // polished edge, +60
  await expect(page.getByTestId('customize-price')).toContainText('1,960')
  await page.getByTestId('customize-confirm').click()
  await expect(page.getByTestId('product-picks-19')).toBeVisible()

  // A second pick of the same item is its own line.
  await page.getByTestId('product-add-19').click()
  await field(page, 'customize-size-width').fill('50')
  await field(page, 'customize-size-height').fill('50')
  await page.getByTestId('customize-choice-1-1').click()
  await page.getByTestId('customize-confirm').click()
  await expect(page.getByTestId('product-picks-19')).toContainText('2')

  await page.getByTestId('cart-checkout').click()
  await expect(page).toHaveURL(/\/checkout/)
  await expect(page.getByTestId('checkout-items')).toContainText('8 มม.')
  await expect(page.getByTestId('checkout-items')).toContainText('1,960')
  await page.getByTestId('checkout-submit').click()
  await expect(page).toHaveURL(/\/checkout\/success/)
  await page.getByTestId('order-placed-track').click()
  await expect(page).toHaveURL(/\/orders\/\d+$/)
  // The order keeps what was picked, and what each piece cost.
  await expect(page.getByTestId('order-items')).toContainText('8 มม.')
  await expect(page.getByTestId('order-items')).toContainText('1,960')
})

test('admin finds made-to-order items on their own tab and opens the setup', async ({ page }) => {
  await login(page, STAFF_EMAIL)
  await page.goto('/items')
  await page.getByRole('tab', { name: 'Made to order' }).click()
  await expect(page).toHaveURL(/kind=custom/)
  await expect(page.getByTestId('item-setup-19').filter({ visible: true }).first()).toBeVisible()
  // No stock columns for them.
  await expect(page.getByTestId('item-stock-19-1')).toHaveCount(0)
  await page.getByTestId('item-link-19').filter({ visible: true }).first().click()
  await expect(page.getByTestId('custom-spec')).toBeVisible()
  await expect(page.getByTestId('item-load-card')).toHaveCount(0)
  // Try it as a customer: the price uses the rate above.
  await field(page, 'customize-size-width').fill('100')
  await field(page, 'customize-size-height').fill('100')
  await page.getByTestId('customize-choice-1-1').click()
  await expect(page.getByTestId('customize-price')).toContainText('650')
})
