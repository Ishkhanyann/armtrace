import { expect, test, type Page } from '@playwright/test';

async function connect(page: Page) {
  await page.getByRole('button', { name: 'Connect Wallet', exact: true }).click();
  await page.getByRole('button', { name: /Միացնել փորձնական դրամապանակը/ }).click();
}
async function sign(page: Page, fail = false) {
  const dialog = page.getByRole('dialog', { name: 'Գործարքի հաստատում' });
  if (fail) {
    await dialog.getByText('Ցուցադրության կարգավորում').click();
    await dialog.getByRole('checkbox').check();
  }
  await dialog.getByRole('button', { name: 'Ստորագրել և հաստատել' }).click();
  await expect(dialog.getByText('Mining Transaction…')).toBeVisible();
  await expect(
    dialog.getByText(fail ? 'Գործարքը չի կատարվել' : 'Գործարքը հաստատված է', { exact: true }),
  ).toBeVisible();
  await dialog
    .getByRole('button', { name: fail ? 'Վերադառնալ' : 'Պատրաստ է', exact: true })
    .click();
}
async function documentsAsAdmin(page: Page, id: string) {
  await page.getByLabel('Ցուցադրական դեր', { exact: true }).selectOption('admin');
  await connect(page);
  await page.getByRole('link', { name: 'Փաստաթղթեր', exact: true }).click();
  await page.getByRole('combobox', { name: 'Խմբաքանակ', exact: true }).selectOption(id);
}
test.beforeEach(async ({ page }) => {
  await page.route('**/tile.openstreetmap.org/**', (route) => route.abort());
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Ընդհանուր պատկեր', exact: true })).toBeVisible();
});

test('failed signing has no custody effect, then two parties successfully complete the handover', async ({
  page,
}) => {
  await connect(page);
  await page.getByRole('link', { name: 'Փոխանցումներ', exact: true }).click();
  await page.getByRole('button', { name: 'Ստորագրել և փոխանցել' }).click();
  await sign(page, true);
  await expect(page.getByRole('button', { name: 'Ստորագրել և փոխանցել' })).toBeVisible();
  await page.getByRole('button', { name: 'Ստորագրել և փոխանցել' }).click();
  await sign(page);
  await page.getByRole('button', { name: /Անցնել ստացողին և հաստատել/ }).click();
  await expect(page.getByRole('button', { name: 'Connect Wallet', exact: true })).toBeVisible();
  await connect(page);
  await page.getByRole('button', { name: 'Confirm Custody', exact: true }).click();
  await sign(page);
  await expect(page.locator('.transfer-parties > div').first()).toContainText('Արարատ Լոգիստիկ');
  await expect(page.getByText('Ճանապարհին', { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.locator('.transfer-parties > div').first()).toContainText('Արարատ Լոգիստիկ');
});

test('customs requires the matching original before controller release', async ({ page }) => {
  await documentsAsAdmin(page, 'AT-2026-002');
  await expect(page.getByRole('button', { name: 'Թույլատրել շարունակել երթուղին' })).toBeDisabled();
  await page.getByLabel('Վերբեռնել փաստաթուղթ').setInputFiles({
    name: 'original.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from(
      'ArmTrace educational packing list\nBatch: AT-2026-002\nDocument: original\n',
    ),
  });
  await sign(page);
  await page
    .getByLabel('Լուծման նկարագրություն')
    .fill('Փաստաթուղթը ստուգվել է, առաքումը կարող է շարունակվել։');
  await page.getByRole('button', { name: 'Թույլատրել շարունակել երթուղին' }).click();
  await sign(page);
  await expect(page.getByText('Բաց խնդիրներ չկան', { exact: true })).toBeVisible();
});

test('changing identity while a file is hashing cancels the old signer request', async ({
  page,
}) => {
  await documentsAsAdmin(page, 'AT-2026-002');
  await page.evaluate(() => {
    const digest = crypto.subtle.digest.bind(crypto.subtle);
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    (window as typeof window & { releaseDigest: () => void }).releaseDigest = release;
    crypto.subtle.digest = async (...args: Parameters<SubtleCrypto['digest']>) => {
      await gate;
      return digest(...args);
    };
  });
  await page.getByLabel('Վերբեռնել փաստաթուղթ').setInputFiles({
    name: 'original.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from(
      'ArmTrace educational packing list\nBatch: AT-2026-002\nDocument: original\n',
    ),
  });
  await expect(page.getByText('Հաշվարկվում է SHA-256…')).toBeVisible();
  await page.getByLabel('Ցուցադրական դեր', { exact: true }).selectOption('manufacturer');
  await page.evaluate(() =>
    (window as typeof window & { releaseDigest: () => void }).releaseDigest(),
  );
  await expect(page.locator('.toast')).toContainText('փոխվեց');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await documentsAsAdmin(page, 'AT-2026-002');
  await expect(page.getByRole('heading', { name: 'Փաստաթուղթ դեռ չի ավելացվել' })).toBeVisible();
});

test('document mismatch keeps old evidence when a corrected version is registered', async ({
  page,
}) => {
  await documentsAsAdmin(page, 'AT-2026-003');
  await page.getByLabel('Վերբեռնել փաստաթուղթ').setInputFiles({
    name: 'corrected-original.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from(
      'ArmTrace educational packing list\nBatch: AT-2026-003\nDocument: original\n',
    ),
  });
  await sign(page);
  await expect(
    page.getByRole('cell', { name: 'packing-list-edited.txt', exact: false }),
  ).toBeVisible();
  await expect(page.getByRole('cell', { name: /corrected-original.txt/ })).toBeVisible();
  await page
    .getByLabel('Լուծման նկարագրություն')
    .fill('Բնօրինակը ստուգված է, նախորդ տարբերակը պահպանված է։');
  await page.getByRole('button', { name: 'Փակել խնդիրը', exact: true }).click();
  await sign(page);
  await expect(page.getByText('Բաց խնդիրներ չկան', { exact: true })).toBeVisible();
});

test('packaging incident resolution permits a fresh transfer and receiver can decline it', async ({
  page,
}) => {
  await documentsAsAdmin(page, 'AT-2026-004');
  await page.getByLabel('Լուծման նկարագրություն').fill('Վերափաթեթավորվել է և ստուգվել պահեստում։');
  await page.getByRole('button', { name: 'Փակել խնդիրը', exact: true }).click();
  await sign(page);
  await page.getByLabel('Ցուցադրական դեր', { exact: true }).selectOption('logistics');
  await page.getByLabel('Կազմակերպություն', { exact: true }).selectOption('eu-cargo');
  await connect(page);
  await page.getByRole('link', { name: 'Փոխանցումներ', exact: true }).click();
  await page.getByRole('button', { name: 'Ստորագրել և փոխանցել' }).click();
  await sign(page);
  await page.getByRole('button', { name: /Անցնել ստացողին և հաստատել/ }).click();
  await connect(page);
  await page.getByRole('button', { name: 'Մերժել ընդունումը', exact: true }).click();
  await page.getByLabel('Պատճառ', { exact: true }).fill('Փաթեթավորման վնասվածքը դեռ չի վերացվել։');
  await page.getByRole('button', { name: 'Գրանցել մերժումը' }).click();
  await sign(page);
  await expect(page.locator('.transfer-parties > div').first()).toContainText('EuroLine Logistics');
  await expect(page.getByText('Բաց խնդիր', { exact: true })).toBeVisible();
});

test('manufacturer creates a batch and a real QR PNG can be scanned back into the app', async ({
  page,
}, testInfo) => {
  // Exercise the public QR payload even when the app runs on localhost.
  const appOrigin = new URL(testInfo.project.use.baseURL!).origin;
  const publicOrigin = 'https://armtrace.vercel.app';
  if (appOrigin !== publicOrigin) {
    await page.route(`${publicOrigin}/**`, async (route) => {
      const response = await route.fetch({
        url: route.request().url().replace(publicOrigin, appOrigin),
      });
      await route.fulfill({ response });
    });
    await page.goto(publicOrigin);
  }
  await connect(page);
  await page.getByRole('link', { name: 'Խմբաքանակներ', exact: true }).click();
  await page.getByRole('button', { name: 'Նոր խմբաքանակ', exact: true }).click();
  await page.getByLabel('Ապրանքի անվանում', { exact: true }).fill('Ամառային շապիկ');
  await page.getByLabel('Արտիկուլ / SKU', { exact: true }).fill('AR-TS-099');
  await page.getByRole('button', { name: 'Գրանցել և ստեղծել QR' }).click();
  await sign(page);
  await expect(page.getByRole('dialog', { name: 'Խմբաքանակի QR կոդ' })).toBeVisible();
  const download = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Ներբեռնել PNG' }).click();
  const file = testInfo.outputPath('batch-qr.png');
  await (await download).saveAs(file);
  await page.getByRole('button', { name: 'Փակել', exact: true }).click();
  await page.getByRole('button', { name: 'Սկանավորել QR', exact: true }).click();
  await page.getByRole('dialog').locator('input[type="file"]').setInputFiles(file);
  await expect(page.getByRole('combobox', { name: 'Խմբաքանակ', exact: true })).toHaveValue(
    'AT-2026-005',
  );
});

test('consumer sees essentials on mobile and can return to the staff interface', async ({
  page,
}, testInfo) => {
  await page.screenshot({ path: testInfo.outputPath('overview-desktop.png'), fullPage: true });
  await page.goto('/#/passport/AT-2026-003');
  await expect(page.getByRole('heading', { name: 'Դասական ջինս', exact: true })).toBeVisible();
  await expect(page.getByText(/SHA-256|Multisig|Gas fee|packing-list/)).toHaveCount(0);
  await expect(page.getByLabel('Ցուցադրական դեր', { exact: true })).toHaveCount(0);
  await page.screenshot({ path: testInfo.outputPath('passport-desktop.png'), fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole('heading', { name: 'Դասական ջինս', exact: true })).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
    .toBe(true);
  await page.screenshot({ path: testInfo.outputPath('passport-mobile.png'), fullPage: true });
  await page.getByRole('button', { name: 'Աշխատանքային միջավայր', exact: true }).click();
  await expect(page.getByLabel('Ցուցադրական դեր', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Բացել ընտրացանկը' }).click();
  await page.getByRole('link', { name: 'Խմբաքանակներ', exact: false }).click();
  await expect(page.getByRole('heading', { name: 'Խմբաքանակներ', exact: true })).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
    .toBe(true);
});

test('registration draft survives review cancellation and a failed signature', async ({ page }) => {
  await page.getByRole('link', { name: 'Խմբաքանակներ', exact: true }).click();
  await page.getByRole('button', { name: 'Նոր խմբաքանակ', exact: true }).click();
  await page.getByLabel('Ապրանքի անվանում', { exact: true }).fill('Պահպանված սևագիր');
  await page.getByLabel('Արտիկուլ / SKU', { exact: true }).fill('DRAFT-001');
  await page.getByRole('button', { name: 'Միացնել դրամապանակը', exact: true }).click();
  await page.getByRole('button', { name: 'Գրանցել և ստեղծել QR' }).click();
  await page
    .getByRole('dialog', { name: 'Գործարքի հաստատում' })
    .getByRole('button', { name: 'Չեղարկել', exact: true })
    .click();
  await expect(page.getByLabel('Ապրանքի անվանում', { exact: true })).toHaveValue(
    'Պահպանված սևագիր',
  );
  await page.getByRole('button', { name: 'Գրանցել և ստեղծել QR' }).click();
  await sign(page, true);
  await expect(page.getByLabel('Ապրանքի անվանում', { exact: true })).toHaveValue(
    'Պահպանված սևագիր',
  );
  await expect(page.getByLabel('Արտիկուլ / SKU', { exact: true })).toHaveValue('DRAFT-001');
});

test('changing batch during SHA-256 cannot open a transaction for the old batch', async ({
  page,
}) => {
  await documentsAsAdmin(page, 'AT-2026-002');
  await page.evaluate(() => {
    const digest = crypto.subtle.digest.bind(crypto.subtle);
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    (window as typeof window & { releaseDigest: () => void }).releaseDigest = release;
    crypto.subtle.digest = async (...args: Parameters<SubtleCrypto['digest']>) => {
      await gate;
      return digest(...args);
    };
  });
  await page.getByLabel('Վերբեռնել փաստաթուղթ').setInputFiles({
    name: 'original.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('original'),
  });
  await expect(page.getByText('Հաշվարկվում է SHA-256…')).toBeVisible();
  await page.getByRole('combobox', { name: 'Խմբաքանակ', exact: true }).selectOption('AT-2026-003');
  await page.evaluate(() =>
    (window as typeof window & { releaseDigest: () => void }).releaseDigest(),
  );
  await expect(page.locator('.toast')).toContainText('Խմբաքանակը փոխվեց');
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('simultaneous writes from two tabs preserve both balance updates', async ({
  page,
  context,
}) => {
  await connect(page);
  const other = await context.newPage();
  await other.goto('/');
  await connect(other);
  const initial = await page.evaluate(
    () => JSON.parse(localStorage.getItem('armtrace-demo-v1')!).balances['am-factory'],
  );
  await page.locator('.wallet-button').click();
  await other.locator('.wallet-button').click();
  await Promise.all([
    page.getByRole('button', { name: /Faucet/ }).click(),
    other.getByRole('button', { name: /Faucet/ }).click(),
  ]);
  await expect
    .poll(() =>
      page.evaluate(
        () => JSON.parse(localStorage.getItem('armtrace-demo-v1')!).balances['am-factory'],
      ),
    )
    .toBe(initial + 2);
  await expect(page.locator('.balance-card')).toContainText((initial + 2).toFixed(3));
  await expect(other.locator('.balance-card')).toContainText((initial + 2).toFixed(3));
});

test('a stale tab cannot restore revoked access when it tries to write', async ({
  page,
  context,
}) => {
  const stale = await context.newPage();
  // A suspended tab may not process storage events before its next user action.
  await stale.addInitScript(() =>
    window.addEventListener('storage', (event) => event.stopImmediatePropagation(), true),
  );
  await stale.goto('/');
  await stale.getByLabel('Կազմակերպություն', { exact: true }).selectOption('ge-factory');
  await connect(stale);
  await stale.locator('.wallet-button').click();
  await page.getByLabel('Ցուցադրական դեր', { exact: true }).selectOption('admin');
  await connect(page);
  await page.getByRole('link', { name: 'Մասնակիցներ', exact: true }).click();
  await expect(page.getByRole('switch', { name: 'Արեգ Տեքստիլ մուտք' })).toBeDisabled();
  await page.getByRole('switch', { name: 'Kartli Wear մուտք' }).click();
  await expect(page.getByRole('dialog')).toContainText('այլևս չի կարող ստորագրել');
  await page.getByRole('button', { name: 'Շարունակել ստորագրմանը' }).click();
  await sign(page);
  await stale.getByRole('button', { name: /Faucet/ }).click();
  await expect(stale.locator('.toast')).toContainText('մուտքն անջատված է');
  expect(
    await page.evaluate(
      () => JSON.parse(localStorage.getItem('armtrace-demo-v1')!).access['ge-factory'],
    ),
  ).toBe(false);
});

test('activity export matches the visible filter and notifications become read', async ({
  page,
}) => {
  await expect(page.locator('.notification-button > i')).toBeVisible();
  await page.getByRole('button', { name: 'Ծանուցումներ' }).click();
  await expect(page.locator('.notification-button > i')).toHaveCount(0);
  await page.getByRole('button', { name: 'Ծանուցումներ' }).click();
  await page.reload();
  await expect(page.locator('.notification-button > i')).toHaveCount(0);
  await page.getByRole('link', { name: 'Իրադարձություններ', exact: true }).click();
  await page.getByLabel('Որոնել իրադարձություն').fill('AT-2026-001');
  const count = await page.locator('tbody tr').count();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Արտահանել JSON' }).click();
  const stream = await (await download).createReadStream();
  const chunks = [];
  for await (const chunk of stream!) chunks.push(chunk);
  const events = JSON.parse(Buffer.concat(chunks).toString());
  expect(events).toHaveLength(count);
  expect(events.every((event: { batchId: string }) => event.batchId === 'AT-2026-001')).toBe(true);
});

test('overview and notification dot follow the current role and designated receiver', async ({
  page,
}) => {
  await expect(page.locator('.task-row')).toHaveCount(1);
  await expect(page.locator('.task-row')).toContainText('AT-2026-001');
  await expect(page.locator('.task-row')).not.toContainText('AT-2026-002');
  await page.getByLabel('Ցուցադրական դեր', { exact: true }).selectOption('logistics');
  await expect(page.locator('.task-row')).toHaveCount(0);
  await expect(page.locator('.notification-button > i')).toHaveCount(0);
  await page.getByLabel('Ցուցադրական դեր', { exact: true }).selectOption('admin');
  await expect(page.locator('.task-row')).toHaveCount(3);
  await page.getByLabel('Ցուցադրական դեր', { exact: true }).selectOption('manufacturer');
  await connect(page);
  await page.locator('.task-row').click();
  await page.getByRole('button', { name: 'Ստորագրել և փոխանցել' }).click();
  await sign(page);
  await page.getByLabel('Ցուցադրական դեր', { exact: true }).selectOption('logistics');
  await expect(page.locator('.task-row')).toHaveCount(1);
  await expect(page.locator('.task-row')).toContainText('Սպասում է ձեր ընդունմանը');
  await expect(page.locator('.notification-button > i')).toBeVisible();
  await page.getByRole('button', { name: 'Ծանուցումներ' }).click();
  await expect(page.locator('.notification-panel')).toContainText('AT-2026-001');
  await expect(page.locator('.notification-button > i')).toHaveCount(0);
  await page.getByRole('button', { name: 'Ծանուցումներ' }).click();
  await page.getByLabel('Ցուցադրական դեր', { exact: true }).selectOption('manufacturer');
  await page.getByRole('link', { name: 'Իրադարձություններ', exact: true }).click();
  await page.reload();
  await expect(page.locator('.notification-button > i')).toHaveCount(0);
});
