import { expect, test } from '@playwright/test';

const collection = (id: number, title: string) => ({
  id,
  title,
  status: 3,
  built_at: '2026-01-01T00:00:00.000Z',
  type: { name: 'Gunpla', scale: '1/144', grade: { short_name: 'HG' } },
  release_type: { name: 'Standard' },
  cover: '/favicon.png',
});

test.beforeEach(async ({ page }) => {
  await page.route('**/collection/filter*', async (route) => {
    await route.fulfill({
      json: {
        data: {
          collection_types: [{ id: 1, name: 'Gunpla' }],
          gunpla_grades: [],
          figures_scales: [],
          release_types: [],
        },
      },
    });
  });
  await page.route('**/collection/statistics*', async (route) => {
    await route.fulfill({
      json: { data: { total_count: 2, completed_count: 2, backlog_count: 0, limited_count: 0 } },
    });
  });
});

test('Shelves serves Plus Jakarta Sans locally while Classic and admin retain Geist', async ({
  page,
}) => {
  await page.route('**/collection?*', (route) =>
    route.fulfill({ json: { data: { collections: [collection(1, 'First item')] } } }),
  );
  await page.route('**/collection/shelves*', (route) => route.fulfill({ json: { data: {} } }));
  const fontResponse = page.waitForResponse((response) =>
    /\/plus-jakarta-sans-latin-wght-normal(?:-[^/]+)?\.woff2$/.test(
      new URL(response.url()).pathname,
    ),
  );
  await page.setViewportSize({ width: 390, height: 900 });
  await page.goto('/');
  const homeTitle = page.getByRole('heading', { name: 'My Collection' });
  await expect(homeTitle).toHaveCSS('font-size', '30px');
  await expect(homeTitle).toHaveCSS('font-weight', '600');
  await expect(homeTitle).toHaveCSS('font-family', /Plus Jakarta Sans Variable/);
  const font = await fontResponse;
  expect(font.ok()).toBe(true);
  expect(new URL(font.url()).origin).toBe(new URL(page.url()).origin);
  const jakartaLoaded = await page.evaluate(async () => {
    const faces = await document.fonts.load(
      '600 30px "Plus Jakarta Sans Variable"',
      'My Collection',
    );
    return faces.some((face) => face.status === 'loaded');
  });
  expect(jakartaLoaded).toBe(true);

  await page.goto('/classic');
  const itemTitle = page.getByRole('heading', { name: 'First item' });
  await expect(itemTitle).toHaveCSS('font-family', /Geist Variable/);
  await expect(itemTitle).toHaveCSS('font-size', '16px');
  await expect(itemTitle).toHaveCSS('font-weight', '600');
  const geistLoaded = await page.evaluate(async () => {
    const faces = await document.fonts.load('600 16px "Geist Variable"', 'First item');
    return faces.some((face) => face.status === 'loaded');
  });
  expect(geistLoaded).toBe(true);

  await page.goto('/admin/login');
  const adminTitle = page.getByRole('heading', { name: 'Admin sign in' });
  await expect(adminTitle).toHaveCSS('font-family', /Geist Variable/);
  await expect(adminTitle).toHaveCSS('font-size', '24px');
  await expect(adminTitle).toHaveCSS('font-weight', '600');
  await page.setViewportSize({ width: 1280, height: 900 });
  await expect(adminTitle).toHaveCSS('font-size', '30px');
});

test('admin sign-in stays readable when Geist is unavailable', async ({ page }) => {
  await page.route(/geist-.*\.woff2$/, (route) => route.abort());
  await page.setViewportSize({ width: 390, height: 900 });
  await page.goto('/admin/login');
  const title = page.getByRole('heading', { name: 'Admin sign in' });
  await expect(title).toBeVisible();
  await expect(title).toHaveCSS('font-family', /system-ui/);
  await expect(page.getByLabel('Password')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  const fontFailed = await page.evaluate(async () => {
    const faces = await document.fonts.ready;
    return Array.from(faces).some(
      (face) => face.family.includes('Geist Variable') && face.status === 'error',
    );
  });
  expect(fontFailed).toBe(true);
});

test('admin collection actions and table fit narrow viewports with Geist', async ({ page }) => {
  const title = 'RX-78-2 Gundam first edition mechanical clear display model';
  await page.addInitScript(() => {
    const payload = btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 }));
    document.cookie = `jwt=header.${payload}.signature; Path=/`;
  });
  await page.route('**/collection?*', (route) =>
    route.fulfill({ json: { data: { collections: [collection(1, title)] } } }),
  );
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto('/admin/collections');
  const itemTitle = page.getByText(title, { exact: true });
  await expect(itemTitle).toHaveCSS('font-weight', '600');
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  const actions = [
    page.getByRole('link', { name: 'Manage catalog' }),
    page.getByRole('button', { name: 'Logout' }),
    page.getByRole('link', { name: 'Add new' }),
  ];
  for (const width of [320, 390, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    for (const action of actions) {
      await expect(action).toBeVisible();
      const bounds = (await action.boundingBox())!;
      expect(bounds.width).toBeGreaterThanOrEqual(44);
      expect(bounds.height).toBeGreaterThanOrEqual(44);
      expect(bounds.x).toBeGreaterThanOrEqual(0);
      expect(bounds.x + bounds.width).toBeLessThanOrEqual(width);
    }
  }
  await page.setViewportSize({ width: 320, height: 900 });
  await actions[0].click();
  const catalogTitle = page.getByRole('heading', { name: 'Manage catalog' });
  const back = page.getByRole('link', { name: 'Back to collections' });
  await expect(catalogTitle).toBeVisible();
  const backBounds = (await back.boundingBox())!;
  const titleBounds = (await catalogTitle.boundingBox())!;
  expect(backBounds.height).toBeGreaterThanOrEqual(44);
  expect(backBounds.x).toBe(titleBounds.x);
  expect(backBounds.y + backBounds.height).toBeLessThan(titleBounds.y);
  await back.click();
  await expect(page).toHaveURL(/\/admin\/collections$/);
});

test('uses page length as the current pagination fallback', async ({ page }) => {
  await page.route('**/collection?*', async (route) => {
    const url = new URL(route.request().url());
    const offset = Number(url.searchParams.get('offset') ?? 0);
    await route.fulfill({
      json: {
        data: { collections: offset === 0 ? [collection(1, 'First item')] : [] },
      },
    });
  });

  await page.goto('/classic');
  await expect(page.getByText('First item')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Next' })).toBeDisabled();
});

test('persists filter changes in the URL', async ({ page }) => {
  await page.route('**/collection?*', async (route) => {
    await route.fulfill({ json: { data: { collections: [] } } });
  });

  await page.goto('/classic');
  await page.getByRole('tab', { name: 'Gunpla' }).click();
  await expect(page).toHaveURL(/collection=Gunpla/);
});

for (const [width, columns] of [
  [320, 2],
  [390, 2],
  [1440, 4],
]) {
  test(`fits the Classic summary at ${width}px while loading and after it loads`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.route('**/collection?*', (route) =>
      route.fulfill({ json: { data: { collections: [] } } }),
    );
    let releaseStatistics!: () => void;
    const pendingStatistics = new Promise<void>((resolve) => {
      releaseStatistics = resolve;
    });
    await page.route('**/collection/statistics*', async (route) => {
      await pendingStatistics;
      await route.fulfill({
        json: {
          data: { total_count: 1234, completed_count: 1000, backlog_count: 234, limited_count: 25 },
        },
      });
    });

    await page.goto('/classic');
    const summary = page.getByTestId('collection-statistics');
    const checkLayout = async () => {
      const layout = await summary.evaluate((section) => {
        const cells = Array.from(section.firstElementChild!.children);
        return {
          metrics: cells.length,
          rows: getComputedStyle(section.firstElementChild!).gridTemplateRows.split(' ').length,
          fits: section.scrollWidth <= section.clientWidth,
          contentFits: cells.every((cell) => {
            const icon = cell.firstElementChild!.getBoundingClientRect();
            const text = cell.lastElementChild!;
            const bounds = text.getBoundingClientRect();
            return (
              icon.right < bounds.left && bounds.width > 0 && text.scrollWidth <= text.clientWidth
            );
          }),
        };
      });
      expect(layout).toEqual({ metrics: 4, rows: 4 / columns, fits: true, contentFits: true });
    };

    try {
      await expect(summary).toBeVisible();
      await expect(summary.getByText('Total Items', { exact: true })).toHaveCount(0);
      await checkLayout();
    } finally {
      releaseStatistics();
    }
    await expect(summary.getByText('P-Bandai / Limited', { exact: true })).toBeVisible();
    await checkLayout();
  });
}

for (const [width, columns] of [
  [390, 2],
  [820, 4],
  [1440, 5],
]) {
  test(`prioritizes only the first card row at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.route('**/collection?*', (route) =>
      route.fulfill({
        json: {
          data: {
            collections: Array.from({ length: 20 }, (_, index) =>
              collection(index + 1, `Item ${index + 1}`),
            ),
          },
        },
      }),
    );
    await page.goto('/classic');
    const images = page.getByRole('img', { name: /^Item \d+ cover$/ });
    await expect(images).toHaveCount(20);
    await expect
      .poll(() =>
        images.evaluateAll((nodes) =>
          nodes.map((node) => ({
            loading: (node as HTMLImageElement).loading,
            decoding: (node as HTMLImageElement).decoding,
          })),
        ),
      )
      .toEqual(
        Array.from({ length: 20 }, (_, index) => ({
          loading: index < columns ? 'eager' : 'lazy',
          decoding: 'async',
        })),
      );
  });
}

test('Classic detail returns to the filtered list or to Classic on direct entry', async ({
  page,
}) => {
  const record = collection(1, 'First item');
  await page.route('**/collection?*', (route) =>
    route.fulfill({ json: { data: { collections: [record] } } }),
  );
  await page.route(/\/collection\/1$/, (route) => route.fulfill({ json: { data: record } }));
  await page.goto('/classic?collection=Gunpla&sort=name');
  await page.getByRole('link', { name: /First item/i }).click();
  await expect(page.getByRole('heading', { name: 'First item', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Back to Collection' }).click();
  await expect(page).toHaveURL(/\/classic\?collection=Gunpla&sort=name$/);
  await page.goto('/collection/1/first-item');
  await page.getByRole('button', { name: 'Back to Collection' }).click();
  await expect(page).toHaveURL(/\/classic$/);
});

test('management forms require login', async ({ page }) => {
  for (const path of ['/collection/new', '/collection/1/edit']) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/admin\/login$/);
  }
});

test('Classic preserves list filters after a failed detail request', async ({ page }) => {
  let release = () => {};
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/collection?*', (route) =>
    route.fulfill({ json: { data: { collections: [collection(1, 'First item')] } } }),
  );
  await page.route(/\/collection\/1$/, async (route) => {
    await pending;
    await route.fulfill({ status: 503, json: {} });
  });
  await page.goto('/classic?sort=name');
  try {
    await page.getByRole('link', { name: /First item/i }).click();
    const back = page.getByRole('button', { name: 'Back to Collection' });
    await expect(page.getByLabel('Loading collection detail')).toBeVisible();
    await back.focus();
    const loadingBounds = (await back.boundingBox())!;
    expect(loadingBounds.height).toBeGreaterThanOrEqual(44);
    release();
    await expect(page.getByRole('alert')).toHaveText('Failed to load collection detail.');
    await expect(back).toBeFocused();
    expect(await back.boundingBox()).toEqual(loadingBounds);
    await back.click();
    await expect(page).toHaveURL(/\/classic\?sort=name$/);
  } finally {
    release();
  }
});

for (const [type, filterKey] of [
  ['Gunpla', 'grade_id'],
  ['Figure', 'scale_id'],
]) {
  test(`legacy ${type} bookmark keeps its filter, page and fragment as metadata loads`, async ({
    page,
  }) => {
    let release!: () => void;
    const pending = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route('**/collection/filter*', async (route) => {
      await pending;
      await route.fulfill({
        json: {
          data: {
            collection_types: [{ id: 1, name: type }],
            gunpla_grades: [{ id: 3, short_name: 'HG' }],
            figures_scales: [{ id: 3, name: '1/8' }],
            release_types: [],
          },
        },
      });
    });
    await page.route('**/collection?*', (route) =>
      route.fulfill({
        json: { data: { collections: [collection(21, 'Page two item')], total_count: 90 } },
      }),
    );
    await page.goto('/?collection_type_id=1&grade_id=3&offset=20#saved', {
      waitUntil: 'domcontentloaded',
    });
    try {
      await expect(page).toHaveURL(/\/classic\?collection_type_id=1&grade_id=3&offset=20#saved$/);
    } finally {
      release();
    }
    await expect
      .poll(() => {
        const url = new URL(page.url());
        return [
          url.pathname,
          url.searchParams.get('collection'),
          url.searchParams.get(filterKey),
          url.searchParams.get('offset'),
          url.hash,
        ];
      })
      .toEqual(['/classic', type, '3', '20', '#saved']);
  });
}
