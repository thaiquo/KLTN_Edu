import { expect, test } from '@playwright/test';

test('P2 KLTN tutor card and profile show natural identity and public evidence', async ({ page }, testInfo) => {
  const searchResponse = page.waitForResponse(response => response.url().includes('/api/tutors/search-v2') && response.status() === 200);
  await page.goto('/tutors?keyword=Nguy%E1%BB%85n%20Minh%20Kha');
  const search = await searchResponse;
  const searchBody = await search.json();
  expect(searchBody.content.some(t => t.tutorId === 920032 && t.fullName === 'Nguyễn Minh Kha')).toBe(true);
  const card = page.locator('article').filter({ has: page.getByRole('heading', { name: 'Nguyễn Minh Kha' }) });
  await expect(card).toBeVisible();
  await expect(card).toContainText('Toán');
  await expect(card).toContainText('180.000');
  await page.screenshot({ path: testInfo.outputPath('01-card.png'), fullPage: true });
  const detailResponse = page.waitForResponse(response => response.url().includes('/api/tutors/920032/detail-v2'), { timeout: 45_000 });
  await card.getByRole('link', { name: 'Xem hồ sơ' }).click();
  const detail = await detailResponse;
  expect(detail.status()).toBe(200);
  expect((await detail.json()).fullName).toBe('Nguyễn Minh Kha');
  await expect(page).toHaveURL(/\/tutors\/920032/);
  await expect(page.getByRole('heading', { name: 'Nguyễn Minh Kha', exact: true })).toBeVisible();
  await expect(page.getByText(/Tôi hướng dẫn Toán lớp 12 bằng hình vẽ/)).toBeVisible();
  await expect(page.getByText(/Hình học không gian lớp 12: dựng hình chóp/)).toBeVisible();
  await expect(page.getByText('Lịch có thể giảng dạy')).toBeVisible();
  await expect(page.getByText('MK', { exact: true }).first()).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('02-profile.png'), fullPage: true });
});
