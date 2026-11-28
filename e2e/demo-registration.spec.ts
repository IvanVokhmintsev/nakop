import { expect, test } from '@playwright/test'

test('demo registration opens groups and preserves the session on reload', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Регистрация' })).toBeVisible()

  await page.getByLabel('Email').fill('demo-e2e@example.test')
  await page.getByLabel('Пароль').fill('demo-e2e-password')
  await page.getByRole('button', { name: 'Зарегистрироваться' }).click()

  const createGroupHeading = page.getByRole('heading', { name: 'Создать группу', exact: true })
  await expect(createGroupHeading).toBeVisible()

  await page.reload()
  await expect(createGroupHeading).toBeVisible()
})
