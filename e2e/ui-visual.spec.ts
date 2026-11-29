import { expect, test } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const widths = [360, 390, 768, 1280, 1440];
const pages = [
  'overview',
  'batches',
  'routes',
  'transfers',
  'documents',
  'activity',
  'participants',
];
const titles: Record<string, string> = {
  overview: 'Ընդհանուր պատկեր',
  batches: 'Խմբաքանակներ',
  routes: 'Երթուղիներ',
  transfers: 'Փոխանցումներ',
  documents: 'Փաստաթղթեր',
  activity: 'Իրադարձություններ',
  participants: 'Մասնակիցներ',
};
const output = resolve('.artifacts/ui-redesign');
test.use({ reducedMotion: 'reduce' });

for (const role of ['manufacturer', 'logistics', 'admin']) {
  test(`visual matrix: ${role}`, async ({ page }) => {
    test.setTimeout(180000);
    await mkdir(output, { recursive: true });
    await page.route('**/tile.openstreetmap.org/**', (route) => route.abort());
    await page.goto('/');
    await page.getByLabel('Ցուցադրական դեր', { exact: true }).selectOption(role);
    const results = [];
    for (const width of widths) {
      await page.setViewportSize({ width, height: width < 768 ? 844 : 1000 });
      for (const name of pages) {
        await page.evaluate((target) => {
          location.hash = `/${target}`;
        }, name);
        await expect(page.locator('main h1')).toHaveText(titles[name]);
        await page.evaluate(() => document.fonts.ready);
        await expect
          .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
          .toBe(true);
        const clipped = await page
          .locator(
            'main button:visible, main input:visible, main select:visible, main textarea:visible',
          )
          .evaluateAll((nodes) =>
            nodes
              .filter((node) => {
                const rect = node.getBoundingClientRect();
                return rect.width > 0 && (rect.left < -1 || rect.right > innerWidth + 1);
              })
              .map((node) => node.getAttribute('aria-label') || node.textContent),
          );
        expect(clipped, `${role}/${name}/${width}: clipped controls`).toEqual([]);
        await page.screenshot({
          path: `${output}/${role}-${name}-${width}.png`,
          fullPage: true,
          animations: 'disabled',
        });
        results.push({ role, page: name, width, overflow: false, clippedControls: clipped.length });
      }
    }
    await writeFile(`${output}/${role}-checks.json`, JSON.stringify(results, null, 2));
  });
}

test('visual matrix: public and dialogs', async ({ page }) => {
  test.setTimeout(180000);
  await mkdir(output, { recursive: true });
  await page.route('**/tile.openstreetmap.org/**', (route) => route.abort());
  for (const width of widths) {
    await page.setViewportSize({ width, height: width < 768 ? 844 : 1000 });
    for (const id of ['AT-2026-003', 'AT-2026-999']) {
      await page.goto(`/#/passport/${id}`);
      await expect(page.locator('main h1')).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
      await page.screenshot({ path: `${output}/public-${id}-${width}.png`, fullPage: true });
    }
    await page.goto('/#/batches');
    await page.getByRole('button', { name: 'Նոր խմբաքանակ', exact: true }).click();
    await expect(page.getByLabel('Ապրանքի անվանում', { exact: true })).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const dialogOverflow = await page
      .getByRole('dialog')
      .evaluate((dialog) => dialog.scrollWidth > dialog.clientWidth);
    expect(dialogOverflow).toBe(false);
    await page.screenshot({ path: `${output}/register-${width}.png`, fullPage: true });
    await page
      .getByRole('dialog')
      .getByRole('combobox', { name: 'Երթուղի', exact: true })
      .scrollIntoViewIfNeeded();
    await expect(
      page.getByRole('dialog').getByRole('combobox', { name: 'Երթուղի', exact: true }),
    ).toBeInViewport();
    const routeField = await page
      .getByRole('dialog')
      .getByRole('combobox', { name: 'Երթուղի', exact: true })
      .boundingBox();
    const formActions = await page.locator('.modal-actions').boundingBox();
    expect(routeField!.y + routeField!.height).toBeLessThanOrEqual(formActions!.y);
    await page.screenshot({ path: `${output}/register-bottom-${width}.png`, fullPage: true });
    await page.getByRole('button', { name: 'Փակել', exact: true }).click();
    await page.getByRole('button', { name: 'AT-2026-001 մանրամասներ', exact: true }).click();
    await page.screenshot({ path: `${output}/details-${width}.png`, fullPage: true });
    await page.getByRole('button', { name: 'Փակել', exact: true }).click();
    await page.getByRole('button', { name: 'Ծանուցումներ' }).click();
    const panel = await page.locator('.notification-panel').boundingBox();
    expect(panel!.x).toBeGreaterThanOrEqual(0);
    expect(panel!.x + panel!.width).toBeLessThanOrEqual(width);
    await page.screenshot({ path: `${output}/notifications-${width}.png`, fullPage: true });
    await page.getByRole('button', { name: 'Ծանուցումներ' }).click();
  }
});

test('visual matrix: operation states and mobile drawer', async ({ page }) => {
  test.setTimeout(180000);
  await mkdir(output, { recursive: true });
  await page.route('**/tile.openstreetmap.org/**', (route) => route.abort());
  await page.goto('/');
  await page.getByLabel('Ցուցադրական դեր', { exact: true }).selectOption('admin');
  await page.getByRole('button', { name: 'Connect Wallet', exact: true }).click();
  await page.getByRole('button', { name: /Միացնել փորձնական դրամապանակը/ }).click();
  for (const width of widths) {
    await page.setViewportSize({ width, height: width < 768 ? 844 : 1000 });
    await page.evaluate(() => {
      location.hash = '/documents';
    });
    await expect(page.locator('main h1')).toHaveText('Փաստաթղթեր');
    for (const id of ['AT-2026-002', 'AT-2026-003', 'AT-2026-004']) {
      await page.getByRole('combobox', { name: 'Խմբաքանակ', exact: true }).selectOption(id);
      await page.screenshot({ path: `${output}/issue-${id}-${width}.png`, fullPage: true });
    }
    await page.evaluate(() => {
      location.hash = '/batches';
    });
    await expect(page.locator('main h1')).toHaveText('Խմբաքանակներ');
    await page.getByLabel('Որոնել խմբաքանակ', { exact: true }).fill('missing');
    await expect(page.getByRole('heading', { name: 'Խմբաքանակ չի գտնվել' })).toBeVisible();
    await page.screenshot({ path: `${output}/empty-batches-${width}.png`, fullPage: true });
    await page.getByRole('button', { name: 'Մաքրել զտիչները' }).click();
    if (width < 1024) {
      await page.getByRole('button', { name: 'Բացել ընտրացանկը' }).click();
      await page.getByRole('button', { name: 'Դիտել որպես սպառող' }).scrollIntoViewIfNeeded();
      await expect(page.getByRole('button', { name: 'Դիտել որպես սպառող' })).toBeInViewport();
      await page.screenshot({ path: `${output}/drawer-${width}.png`, fullPage: true });
      await page.keyboard.press('Escape');
    }
  }
});

test('visual states: review, pending, success and failure', async ({ page }) => {
  await mkdir(output, { recursive: true });
  await page.route('**/tile.openstreetmap.org/**', (route) => route.abort());
  await page.goto('/#/transfers');
  await page.getByRole('button', { name: 'Connect Wallet', exact: true }).click();
  await page.getByRole('button', { name: /Միացնել փորձնական դրամապանակը/ }).click();
  for (const width of widths) {
    await page.setViewportSize({ width, height: 844 });
    await page.locator('.wallet-button').click();
    await expect(page.getByRole('dialog', { name: 'Ձեր դրամապանակը' })).toBeVisible();
    await page.screenshot({ path: `${output}/wallet-${width}.png`, fullPage: true });
    await page.getByRole('button', { name: 'Փակել', exact: true }).click();
  }
  for (const fail of [true, false]) {
    await page.getByRole('button', { name: 'Ստորագրել և փոխանցել' }).click();
    const dialog = page.getByRole('dialog', { name: 'Գործարքի հաստատում' });
    if (fail) {
      await dialog.getByText('Ցուցադրության կարգավորում').click();
      await dialog.getByRole('checkbox').check();
    }
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 844 });
      await page.screenshot({
        path: `${output}/transaction-review-${fail}-${width}.png`,
        fullPage: true,
      });
    }
    await dialog.getByRole('button', { name: 'Ստորագրել և հաստատել' }).click();
    await expect(dialog.getByText('Pending', { exact: true })).toBeVisible();
    await page.screenshot({
      path: `${output}/transaction-pending-${fail}-1440.png`,
      fullPage: true,
    });
    await expect(
      dialog.getByText(fail ? 'Fail / Reverted' : 'Success', { exact: true }),
    ).toBeVisible();
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 844 });
      await page.screenshot({
        path: `${output}/transaction-${fail ? 'failed' : 'success'}-${width}.png`,
        fullPage: true,
      });
    }
    await dialog
      .getByRole('button', { name: fail ? 'Վերադառնալ' : 'Պատրաստ է', exact: true })
      .click();
  }
  for (const width of widths) {
    await page.setViewportSize({ width, height: 844 });
    await page.screenshot({ path: `${output}/awaiting-transfer-${width}.png`, fullPage: true });
  }
});
