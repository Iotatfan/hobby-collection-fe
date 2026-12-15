import { expect, test, type Page } from '@playwright/test';

test('motion preparation measures resting positions while interrupted translations remain painted', async ({
  page,
}) => {
  await mock(page);
  await page.goto('/');
  await settledWorkspace(page);
  const bounds = await page.evaluate(async () => {
    const modulePath = '/src/layouts/shelves/sceneMotionBatch.ts';
    const { SceneMotionBatch } = await import(modulePath);
    const root = document.createElement('div');
    root.setAttribute('data-shelf-scene', 'measurement-fixture');
    root.style.cssText = 'position:fixed;left:100px;top:100px;width:100px;height:100px';
    const parent = document.createElement('div');
    parent.setAttribute('data-scene-part', 'shelf');
    parent.style.transform = 'translateY(-48px)';
    const child = document.createElement('div');
    child.setAttribute('data-scene-part', 'box');
    child.style.cssText = 'transform:translateX(32px);width:20px;height:20px';
    parent.append(child);
    root.append(parent);
    document.body.append(root);
    let resting: { left: number; top: number } | undefined;
    const painted = child.getBoundingClientRect();
    const batch = new SceneMotionBatch();
    batch.prepare(
      () => {},
      (measurements: { bounds: (node: HTMLElement) => DOMRect }) => {
        const rect = measurements.bounds(child);
        resting = { left: rect.left, top: rect.top };
        return () => {};
      },
    );
    batch.flushPreparation();
    root.remove();
    return { painted: { left: painted.left, top: painted.top }, resting };
  });
  expect(bounds.painted).toEqual({ left: 132, top: 52 });
  expect(bounds.resting).toEqual({ left: 100, top: 100 });
});

const item = (id: number) => ({
  id,
  title: `Kit ${id}`,
  cover: `https://example.com/kit-${id}.png`,
  display_size: 'medium_wide',
  status: 3,
  type: { id: 2, name: 'Gunpla', scale: '1/144', grade: { id: 1, name: 'HG', short_name: 'HG' } },
  release_type: { id: 1, name: 'Standard' },
});
const shelf = (items = Array.from({ length: 6 }, (_, i) => item(i + 1)), count = 30) => ({
  id: 2,
  name: 'Gunpla',
  items,
  count,
});
const envelope = (items?: ReturnType<typeof item>[], count?: number) => ({
  data: {
    gunpla_shelf: shelf(items, count),
    figure_shelf: { id: 1, name: 'Figure', count: 0, items: [] },
    other_model_kit_shelf: { id: 0, name: 'Other Model Kit', count: 0, items: [] },
    backlog_shelf: { id: 1, name: 'Backlog', count: 0, items: [] },
  },
});
async function mock(
  page: Page,
  mode: 'normal' | 'retry' | 'empty' | 'duplicate' = 'normal',
  automatic = false,
  categoryName = 'Gunpla',
) {
  if (!automatic)
    await page.addInitScript(() => {
      Object.defineProperty(window, 'IntersectionObserver', {
        value: undefined,
        configurable: true,
      });
    });
  const offsets: number[] = [];
  let failed = false;
  await page.route('https://example.com/**', (route) =>
    route.fulfill({ path: 'public/favicon.png' }),
  );
  await page.route('**/collection/statistics*', (route) =>
    route.fulfill({
      json: { data: { total_count: 30, completed_count: 30, backlog_count: 0, limited_count: 0 } },
    }),
  );
  await page.route('**/collection/shelves*', async (route) => {
    const url = new URL(route.request().url());
    if (!url.searchParams.has('category')) {
      await route.fulfill({ json: envelope() });
      return;
    }
    expect(url.searchParams.get('category')).toBe('gunpla');
    expect(url.searchParams.get('limit')).toBe('12');
    const offset = Number(url.searchParams.get('offset'));
    offsets.push(offset);
    if (mode === 'retry' && offset === 12 && !failed) {
      failed = true;
      await route.fulfill({ status: 500, json: {} });
      return;
    }
    const start = mode === 'duplicate' ? 0 : offset;
    const items =
      mode === 'empty'
        ? []
        : Array.from({ length: Math.min(12, 30 - start) }, (_, i) => item(start + i + 1));
    const response = envelope(items, mode === 'empty' ? 0 : 30);
    response.data.gunpla_shelf.name = categoryName;
    await route.fulfill({ json: response });
  });
  await page.route(/\/collection\/\d+$/, (route) => {
    const id = Number(new URL(route.request().url()).pathname.split('/').pop());
    return route.fulfill({
      json: {
        data: {
          ...item(id),
          pictures: ['https://example.com/build.png'],
          description: 'Collection notes',
          manufacturer: { id: 1, name: 'Bandai' },
        },
      },
    });
  });
  return offsets;
}

async function mockBoxArtOnly(page: Page) {
  await page.route(/\/collection\/\d+$/, (route) => {
    const id = Number(new URL(route.request().url()).pathname.split('/').pop());
    return route.fulfill({
      json: { data: { ...item(id), pictures: [], description: 'Collection notes' } },
    });
  });
}

async function loadAll(page: Page) {
  for (let i = 0; i < 4; i++) {
    if (await page.getByRole('link', { name: 'Kit 30', exact: true }).count()) return;
    await page.getByRole('button', { name: 'Load more' }).click();
    await expect(page.getByText('Loading shelf items...')).toHaveCount(0);
  }
}

test('category pagination retains later rows, focus and position on detail return', async ({
  page,
}) => {
  const offsets = await mock(page);
  await page.goto('/');
  await page.getByRole('link', { name: /View all \d+ Gunpla items/ }).click();
  await expect(page).toHaveURL(/\/shelf\/gunpla$/);
  await loadAll(page);
  await expect(page.getByText('All 30 items shown.')).toBeVisible();
  await settledWorkspace(page);
  const target = page.getByRole('link', { name: 'Kit 25', exact: true });
  await target.evaluate((node) => node.scrollIntoView({ block: 'center' }));
  await target.locator('img').evaluate((node) => (node as HTMLImageElement).decode());
  await target.click({ trial: true });
  const top = await target.evaluate(
    (el) => el.parentElement!.getBoundingClientRect().bottom - (el as HTMLElement).offsetHeight,
  );
  await target.click();
  await expect(page).toHaveURL(/\/item\/25\/kit-25$/);
  await expect(page.getByRole('heading', { name: 'Kit 25' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Show photo 1' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.getByRole('button', { name: 'Show photo 1' }).click();
  await expect(page.getByRole('img', { name: 'Kit 25 - Photo 1' })).toBeVisible();
  await page.getByRole('link', { name: 'Back to Gunpla' }).click();
  await expect(target).toBeFocused();
  await settledWorkspace(page);
  expect(
    Math.abs((await target.evaluate((el) => el.getBoundingClientRect().top)) - top),
  ).toBeLessThan(5);
  expect(offsets.filter((offset) => offset > 0)).toEqual([12, 24]);
  await page.reload();
  await expect(page.getByRole('link', { name: 'Kit 30', exact: true })).toBeAttached();
  expect(offsets.filter((offset) => offset > 0)).toEqual([12, 24]);
});

test('failed page retries at the same offset and preserves existing boxes', async ({ page }) => {
  const offsets = await mock(page, 'retry');
  await page.goto('/shelf/gunpla');
  await page.getByRole('button', { name: 'Load more' }).click();
  await expect(page.getByRole('link', { name: 'Kit 1', exact: true })).toBeAttached();
  await page.getByRole('button', { name: 'Retry' }).click();
  await expect(page.getByRole('link', { name: 'Kit 24', exact: true })).toBeAttached();
  expect(offsets.filter((offset) => offset > 0).slice(0, 2)).toEqual([12, 12]);
});

test('empty category and invalid category retain safe navigation', async ({ page }) => {
  await mock(page, 'empty');
  await page.goto('/shelf/gunpla');
  await expect(page.getByText('No items in this category.')).toBeVisible();
  const back = page.getByRole('link', { name: 'Back to shelves' });
  const heading = page.getByRole('heading', { name: 'Gunpla', level: 1, exact: true });
  await expect(back).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Breadcrumb' })).toHaveCount(0);
  const backBounds = (await back.boundingBox())!;
  const headingBounds = (await heading.boundingBox())!;
  expect(backBounds.x).toBe(headingBounds.x);
  expect(backBounds.y + backBounds.height).toBeLessThan(headingBounds.y);
  await page.goto('/shelf/unknown');
  await expect(page.getByRole('heading', { name: 'Category unavailable' })).toBeVisible();
});

test('non-advancing API stops automatic requests without duplicating boxes', async ({ page }) => {
  const offsets = await mock(page, 'duplicate');
  await page.goto('/shelf/gunpla');
  await page.getByRole('button', { name: 'Load more' }).click();
  await expect(page.getByText(/More items could not be loaded/)).toBeVisible();
  await expect(page.getByRole('link', { name: 'Kit 1', exact: true })).toHaveCount(1);
  expect(offsets.filter((offset) => offset > 0)).toEqual([12]);
});

test('mobile direct detail, reduced motion and classic detail isolation', async ({ page }) => {
  await mock(page);
  await page.setViewportSize({ width: 320, height: 740 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/item/1/kit-1');
  await expect(page.getByRole('heading', { name: 'Kit 1' })).toBeVisible();
  await page.getByRole('link', { name: 'Back to shelves' }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.getByRole('link', { name: /View all \d+ Gunpla items/ }).click();
  await expect(page.getByRole('heading', { name: 'Gunpla', exact: true, level: 1 })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.goto('/collection/1/kit-1');
  await expect(page.getByRole('button', { name: 'Back to Collection' })).toBeVisible();
});

test('observer appends ordered pages and ends without duplicate successful requests', async ({
  page,
}) => {
  const offsets = await mock(page, 'normal', true);
  await page.goto('/shelf/gunpla');
  await expect(page.getByRole('link', { name: 'Kit 12', exact: true })).toBeAttached();
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await expect(page.getByRole('link', { name: 'Kit 24', exact: true })).toBeAttached();
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await expect(page.getByText('All 30 items shown.')).toBeVisible();
  expect(offsets.filter((offset) => offset > 0)).toEqual([12, 24]);
});

test('overview returns to its trigger and browser forward keeps shelf context', async ({
  page,
}) => {
  await mock(page);
  await page.goto('/');
  const trigger = page.getByRole('link', { name: /View all \d+ Gunpla items/ });
  await trigger.click();
  await expect(page.getByRole('heading', { name: 'Gunpla', exact: true, level: 1 })).toBeVisible();
  await page.getByRole('link', { name: 'Back to shelves' }).click();
  await expect(trigger).toBeFocused();
  await page.goForward();
  await expect(page).toHaveURL(/\/shelf\/gunpla$/);
  await page.getByRole('link', { name: 'Kit 1', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Kit 1' })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('link', { name: 'Kit 1', exact: true })).toBeFocused();
  await page.goForward();
  await expect(page.getByRole('link', { name: 'Back to Gunpla' })).toBeVisible();
});

test('expired context uses a safe category fallback without restoring old pages', async ({
  page,
}) => {
  await mock(page);
  await page.goto('/shelf/gunpla');
  await loadAll(page);
  await page.getByRole('link', { name: 'Kit 25', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Kit 25' })).toBeVisible();
  await page.evaluate(() => {
    for (const key of Object.keys(sessionStorage)) {
      if (!key.startsWith('shelves:')) continue;
      const entry = JSON.parse(sessionStorage.getItem(key)!);
      entry.time = 0;
      sessionStorage.setItem(key, JSON.stringify(entry));
    }
  });
  await page.getByRole('link', { name: 'Back to Gunpla' }).click();
  await expect(page).toHaveURL(/\/shelf\/gunpla$/);
  await expect(page.getByRole('link', { name: 'Kit 12', exact: true })).toBeAttached();
  await expect(page.getByRole('link', { name: 'Kit 25', exact: true })).toHaveCount(0);
  expect(await page.evaluate(() => scrollY)).toBe(0);
});

test('a rejected successful response is evicted so retry can recover', async ({ page }) => {
  await mock(page);
  let invalid = true;
  await page.route('**/collection/shelves?*', async (route) => {
    const offset = Number(new URL(route.request().url()).searchParams.get('offset'));
    if (offset !== 12) {
      await route.fallback();
      return;
    }
    await route.fulfill({
      json: invalid
        ? { data: {} }
        : envelope(
            Array.from({ length: 12 }, (_, i) => item(i + 13)),
            30,
          ),
    });
  });
  await page.goto('/shelf/gunpla');
  await page.getByRole('button', { name: 'Load more' }).click();
  await expect(page.getByText('Invalid shelf response.')).toBeVisible();
  invalid = false;
  await page.getByRole('button', { name: 'Retry' }).click();
  await expect(page.getByRole('link', { name: 'Kit 24', exact: true })).toBeAttached();
});

test('late category responses do not leak into the next category', async ({ page }) => {
  await mock(page);
  const waiting: Array<() => void> = [];
  await page.route('**/collection/shelves*', async (route) => {
    const category = new URL(route.request().url()).searchParams.get('category');
    if (category === 'gunpla') {
      await new Promise<void>((resolve) => waiting.push(resolve));
      await route.fulfill({ json: envelope() }).catch(() => undefined);
    } else {
      const response = envelope();
      response.data.figure_shelf = { id: 1, name: 'Figure', count: 1, items: [item(101)] };
      if (!category) response.data.figure_shelf.count = 7;
      await route.fulfill({ json: response });
    }
  });
  try {
    await page.goto('/');
    await page.getByRole('link', { name: /View all \d+ Gunpla items/ }).click();
    await expect.poll(() => waiting.length).toBeGreaterThan(0);
    await page.goBack();
    await page.getByRole('link', { name: /View all \d+ Figures items/ }).click();
    await expect(page.getByRole('link', { name: 'Kit 101', exact: true })).toBeAttached();
    waiting.forEach((resolve) => resolve());
    await expect(
      page.getByRole('heading', { name: 'Figures', exact: true, level: 1 }),
    ).toBeVisible();
    await expect(page.getByRole('link', { name: 'Kit 1', exact: true })).toHaveCount(0);
  } finally {
    waiting.forEach((resolve) => resolve());
  }
});

test('overview item return restores the original box and horizontal position', async ({ page }) => {
  await mock(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const box = page.getByRole('link', { name: 'Kit 5', exact: true });
  await box.scrollIntoViewIfNeeded();
  const left = await box.evaluate((el) => el.getBoundingClientRect().left);
  await box.click();
  await expect(page.getByRole('heading', { name: 'Kit 5' })).toBeVisible();
  await page.getByRole('link', { name: 'Back to shelves' }).click();
  await expect(box).toBeFocused();
  expect(
    Math.abs((await box.evaluate((el) => el.getBoundingClientRect().left)) - left),
  ).toBeLessThan(5);
});

test('opens the destination skeleton with preview assets before category code loads', async ({
  page,
}) => {
  await mock(page);
  let release = () => {};
  let requested = false;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(
    /(?:\/src\/pages\/collection_shelf\/category\.tsx|\/assets\/category-[^/]+\.js)(?:\?.*)?$/,
    async (route) => {
      requested = true;
      await gate;
      await route.continue();
    },
  );
  await page.goto('/');
  const workspace = page.locator('[data-shelves-workspace]');
  await expect(workspace).toHaveAttribute('data-transition-phase', 'settled');
  await workspace.evaluate((el) => {
    (window as unknown as { savedWorkspace: Element }).savedWorkspace = el;
  });
  const documentRequests: string[] = [];
  page.on('request', (request) => {
    if (request.isNavigationRequest() && request.frame() === page.mainFrame())
      documentRequests.push(request.url());
  });
  try {
    await page.getByRole('link', { name: /View all \d+ Gunpla items/ }).click();
    await expect.poll(() => requested).toBe(true);
    await expect(
      page.getByRole('heading', { name: 'Gunpla', exact: true, level: 1 }),
    ).toBeVisible();
    await expect(page.getByRole('link', { name: 'Kit 1', exact: true })).toBeVisible();
    // Prefetched data may already fill all rows while route code is still delayed.
    await expect
      .poll(
        async () =>
          (await page.locator('[data-scene-active="true"] [data-shelf-skeleton]').count()) +
          (await page.getByRole('link', { name: 'Kit 12', exact: true }).count()),
      )
      .toBeGreaterThan(0);
    await expect(workspace).toHaveAttribute('data-transition-phase', 'settled');
    await page.screenshot({ path: test.info().outputPath('category-loading.png'), fullPage: true });
    await page.getByRole('link', { name: 'Back to shelves' }).focus();
    release();
    await expect(
      page.getByRole('heading', { name: 'Gunpla', exact: true, level: 1 }),
    ).toBeVisible();
    await expect(workspace).toHaveAttribute('data-transition-phase', 'settled');
    expect(
      await workspace.evaluate(
        (el) => el === (window as unknown as { savedWorkspace: Element }).savedWorkspace,
      ),
    ).toBe(true);
    await expect(page.getByRole('link', { name: 'Back to shelves' })).toBeFocused();
    expect(documentRequests).toEqual([]);
  } finally {
    release();
  }
});

test('slow category data shows preview assets and skeletons then keeps previews on failure', async ({
  page,
}) => {
  await mock(page);
  let release = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/collection/shelves?*', async (route) => {
    await gate;
    await route.fulfill({ status: 500, json: {} });
  });
  await page.goto('/');
  try {
    await page.getByRole('link', { name: /View all \d+ Gunpla items/ }).click();
    await expect(
      page.getByRole('heading', { name: 'Gunpla', exact: true, level: 1 }),
    ).toBeVisible();
    await expect(page.getByRole('link', { name: 'Kit 1', exact: true })).toBeVisible();
    await expect(page.locator('[data-scene-active="true"] [data-shelf-skeleton]')).not.toHaveCount(
      0,
    );
    await expect(page.locator('[data-shelves-workspace]')).toHaveAttribute(
      'data-transition-phase',
      'settled',
    );
    release();
    await expect(page.getByRole('button', { name: 'Retry' })).toBeVisible();
    await expect(
      page.locator('[data-scene-active="true"]').getByText('30 items', { exact: true }),
    ).toBeVisible();
    await expect(page.getByRole('link', { name: 'Kit 1', exact: true })).toBeVisible();
    await expect(page.locator('[data-shelves-workspace]')).toHaveAttribute(
      'data-transition-phase',
      'settled',
    );
    await page.getByRole('link', { name: 'Back to shelves' }).click();
    await expect(page.getByRole('link', { name: /View all \d+ Gunpla items/ })).toBeFocused();
  } finally {
    release();
  }
});

test('pending detail image shows its background and reduced motion settles without a morph', async ({
  page,
}) => {
  await mock(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const cover = 'https://res.cloudinary.com/test/image/upload/kit-1.png';
  await page.route(/\/collection\/1$/, (route) =>
    route.fulfill({ json: { data: { ...item(1), cover, pictures: [] } } }),
  );
  let release = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('https://res.cloudinary.com/**', async (route) => {
    if (route.request().url().includes('w_1280')) await gate;
    await route.fulfill({ path: 'public/favicon.png' });
  });
  await page.goto('/');
  try {
    await page.getByRole('link', { name: 'Kit 1', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Kit 1' })).toBeVisible();
    await expect(page.locator('[data-shelves-workspace]')).toHaveAttribute(
      'data-transition-phase',
      'settled',
    );
    const hero = page.locator('[data-scene-active="true"] [data-shelf-morph="cover-1"]');
    await expect(hero.locator('img')).toHaveAttribute('src', /w_1280/);
    await expect(hero.locator('img')).toHaveCSS('visibility', 'hidden');
    release();
    await expect(page.getByRole('img', { name: 'Kit 1 - Box art' })).toBeVisible();
    await expect(page.locator('[data-shelf-morph-overlay]')).toHaveCount(0);
  } finally {
    release();
  }
});

test('failed category code stays inside the workspace with safe return navigation', async ({
  page,
}) => {
  await mock(page);
  await page.route(
    /(?:\/src\/pages\/collection_shelf\/category\.tsx|\/assets\/category-[^/]+\.js)(?:\?.*)?$/,
    (route) => route.abort(),
  );
  await page.goto('/');
  const workspace = page.locator('[data-shelves-workspace]');
  await expect(workspace).toHaveAttribute('data-transition-phase', 'settled');
  await page.getByRole('link', { name: /View all \d+ Gunpla items/ }).click();
  const unavailable = page.getByRole('heading', { name: 'This view could not be opened.' });
  await expect(unavailable).toBeFocused();
  await expect(unavailable).toHaveCSS('outline-style', 'none');
  await expect(workspace).toHaveAttribute('data-transition-phase', 'settled');
  const back = page.getByRole('link', { name: 'Back to shelves' });
  await page.keyboard.press('Tab');
  await expect(back).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('link', { name: /View all \d+ Gunpla items/ })).toBeFocused();
});

test('slow direct entry cannot cancel into external history', async ({ page }) => {
  await mock(page);
  let release = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/collection/shelves?*', async (route) => {
    await gate;
    await route.fallback();
  });
  try {
    await page.goto('/shelf/gunpla');
    await expect(page.locator('[data-scene-active="true"] [data-shelf-skeleton]')).not.toHaveCount(
      0,
    );
    await expect(page.getByRole('button', { name: 'Cancel' })).toHaveCount(0);
    release();
    await expect(
      page.getByRole('heading', { name: 'Gunpla', exact: true, level: 1 }),
    ).toBeVisible();
  } finally {
    release();
  }
});

test('captures desktop expansion and mobile detail for visual verification', async ({ page }) => {
  await mock(page);
  await mockBoxArtOnly(page);
  await page.goto('/');
  await page.getByRole('link', { name: /View all \d+ Gunpla items/ }).click();
  await expect(page.locator('[data-shelves-workspace]')).toHaveAttribute(
    'data-transition-phase',
    'animating',
  );
  await expect(page.locator('[data-shelves-workspace]')).toHaveAttribute(
    'data-transition-phase',
    'settled',
  );
  await page.locator('[data-scene-active="true"] img').evaluateAll((images) =>
    Promise.all(
      images.map((image) => {
        const img = image as HTMLImageElement;
        img.loading = 'eager';
        return img.decode().catch(() => undefined);
      }),
    ),
  );
  await page.screenshot({ path: test.info().outputPath('desktop-category.png'), fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('link', { name: 'Kit 1', exact: true }).click();
  await expect(page.locator('[data-shelf-morph-overlay]')).toBeAttached();
  await expect(page.locator('[data-shelves-workspace]')).toHaveAttribute(
    'data-transition-phase',
    'settled',
  );
  await expect(page.getByRole('img', { name: 'Kit 1 - Box art' })).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('mobile-detail.png'), fullPage: true });
});

test('slow browser Back offers no backward cancel that could leave the application', async ({
  page,
}) => {
  await mock(page);
  await page.goto('/');
  await page.getByRole('link', { name: 'Kit 1', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Kit 1' })).toBeVisible();
  await expect(page.locator('[data-shelves-workspace]')).toHaveAttribute(
    'data-transition-phase',
    'settled',
  );
  await page.evaluate(() => {
    localStorage.clear();
    sessionStorage.clear();
  });
  let release = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/collection/shelves', async (route) => {
    await gate;
    await route.fallback();
  });
  try {
    await page.goBack();
    await expect(page.locator('[data-scene-active="true"] [data-shelf-skeleton]')).not.toHaveCount(
      0,
    );
    await expect(page.getByRole('button', { name: 'Cancel' })).toHaveCount(0);
    release();
    await expect(page.getByRole('heading', { name: 'My Collection' })).toBeVisible();
    await expect(page).toHaveURL(/\/$/);
  } finally {
    release();
  }
});

test('detail opens its source cover and metadata skeleton before data, then hydrates once', async ({
  page,
}) => {
  await mock(page);
  await page.setViewportSize({ width: 390, height: 844 });
  let release = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(/\/collection\/1$/, async (route) => {
    await gate;
    await route.fallback();
  });
  await page.goto('/');
  try {
    await page.getByRole('link', { name: 'Kit 1', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Kit 1', exact: true })).toBeVisible();
    await expect(page.getByRole('img', { name: 'Kit 1 - Box art', exact: true })).toBeVisible();
    await expect(
      page.locator('[data-scene-active="true"] [data-shelf-skeleton="metadata"]'),
    ).toBeVisible();
    const workspace = page.locator('[data-shelves-workspace]');
    await expect(workspace).toHaveAttribute('data-transition-phase', 'settled');
    await page.screenshot({ path: test.info().outputPath('detail-loading.png'), fullPage: true });
    await page.evaluate(() => {
      const phases: string[] = [];
      (window as unknown as { hydrationPhases: string[] }).hydrationPhases = phases;
      const root = document.querySelector('[data-shelves-workspace]')!;
      new MutationObserver(() =>
        phases.push(root.getAttribute('data-transition-phase') || ''),
      ).observe(root, { attributes: true, attributeFilter: ['data-transition-phase'] });
    });
    const heading = page.getByRole('heading', { name: 'Kit 1', exact: true });
    await heading.focus();
    await expect(heading).toHaveCSS('outline-style', 'none');
    const scroll = await page.evaluate(() => scrollY);
    release();
    await expect(page.getByText('Collection notes')).toBeVisible();
    expect(
      await page.getByRole('img', { name: 'Kit 1 - Photo 1', exact: true }).evaluate((node) => {
        let element: Element | null = node;
        while (element) {
          if (Number(getComputedStyle(element).opacity) < 0.99) return false;
          element = element.parentElement;
        }
        return true;
      }),
    ).toBe(true);
    await expect(page.locator('[data-scene-active="true"] [data-shelf-skeleton]')).toHaveCount(0);
    expect(
      await page.evaluate(
        () => (window as unknown as { hydrationPhases: string[] }).hydrationPhases,
      ),
    ).not.toContain('animating');
    expect(await page.evaluate(() => scrollY)).toBe(scroll);
    await expect(heading).toBeFocused();
    await expect(heading).toHaveCSS('outline-style', 'none');
  } finally {
    release();
  }
});

async function mockMixedArtwork(page: Page) {
  await page.route('https://example.com/kit-*.png', (route) => {
    const portrait = route.request().url().includes('kit-2.png');
    const width = portrait ? 100 : 300;
    const height = portrait ? 300 : 100;
    return route.fulfill({
      contentType: 'image/svg+xml',
      body: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="#945145"/></svg>`,
    });
  });
}

test('wide and portrait shelf artwork keeps natural proportions without a padded frame', async ({
  page,
}) => {
  await mock(page);
  await mockMixedArtwork(page);
  await page.goto('/');
  for (const id of [1, 2]) {
    const box = page.getByRole('link', { name: `Kit ${id}`, exact: true });
    const image = box.locator('img');
    await image.evaluate((img) => (img as HTMLImageElement).decode());
    const dimensions = await image.evaluate((node) => {
      const img = node as HTMLImageElement;
      const image = img.getBoundingClientRect();
      const card = img.parentElement!.getBoundingClientRect();
      return {
        ratio: image.width / image.height,
        natural: img.naturalWidth / img.naturalHeight,
        paddingX: card.width - image.width,
        paddingY: card.height - image.height,
      };
    });
    expect(dimensions.ratio).toBeCloseTo(dimensions.natural, 2);
    expect(dimensions.paddingX).toBeLessThanOrEqual(2.1);
    expect(dimensions.paddingY).toBeLessThanOrEqual(2.1);
  }
  await page.setViewportSize({ width: 320, height: 740 });
  await page.getByRole('link', { name: /View all \d+ Gunpla items/ }).click();
  await expect(page.getByRole('button', { name: 'Load more' })).toBeVisible();
  const dimensions = await page
    .getByRole('link', { name: 'Kit 2', exact: true })
    .locator('img')
    .evaluate((node) => {
      const img = node as HTMLImageElement;
      const rect = img.getBoundingClientRect();
      return { ratio: rect.width / rect.height, natural: img.naturalWidth / img.naturalHeight };
    });
  expect(dimensions.ratio).toBeCloseTo(dimensions.natural, 2);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('Back focus survives detail data hydration without moving scroll', async ({ page }) => {
  await mock(page);
  let release = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(/\/collection\/1$/, async (route) => {
    await gate;
    await route.fallback();
  });
  await page.goto('/');
  try {
    await page.getByRole('link', { name: 'Kit 1', exact: true }).click();
    const back = page.getByRole('link', { name: 'Back to shelves' });
    await settledWorkspace(page);
    await expect(page.locator('[data-destination-loading="detail"]')).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Breadcrumb' })).toHaveCount(0);
    const loadingBounds = (await back.boundingBox())!;
    expect(loadingBounds.height).toBeGreaterThanOrEqual(44);
    await back.focus();
    const scroll = await page.evaluate(() => scrollY);
    release();
    await expect(page.getByText('Collection notes')).toBeVisible();
    await expect(back).toBeFocused();
    expect(await back.boundingBox()).toEqual(loadingBounds);
    expect(await page.evaluate(() => scrollY)).toBe(scroll);
    await expect(page.getByRole('navigation', { name: 'Breadcrumb' })).toHaveCount(0);
  } finally {
    release();
  }
});

async function mockClassic(page: Page) {
  await page.route('**/collection/filter*', (route) =>
    route.fulfill({
      json: {
        data: { collection_types: [], gunpla_grades: [], figures_scales: [], release_types: [] },
      },
    }),
  );
  await page.route('**/collection?*', (route) =>
    route.fulfill({ json: { data: { collections: [], total_count: 0 } } }),
  );
}
const statisticsData = { total_count: 30, completed_count: 30, backlog_count: 0, limited_count: 0 };

for (const width of [320, 768, 1280]) {
  test(`Home statistics keep one stable glass panel and aligned metrics at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await mock(page);
    let release = () => {};
    const pending = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route(
      '**/collection/statistics*',
      async (route) => {
        await pending;
        await route.fulfill({ status: 500, json: {} });
      },
      { times: 1 },
    );

    const panel = page.getByTestId('collection-statistics');
    const bounds = async () => {
      await page.evaluate(() => document.fonts.ready);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
      return panel.boundingBox();
    };
    try {
      await page.goto('/');
      await settledWorkspace(page);
      await expect(panel).toHaveAttribute('aria-busy', 'true');
      const loading = await bounds();
      release();
      await expect(panel.getByRole('status')).toContainText(/statistics unavailable/i);
      await expect(panel.locator('dd:visible')).toHaveCount(0);
      expect(await bounds()).toEqual(loading);

      await page.reload();
      await settledWorkspace(page);
      await expect(panel).toHaveCount(1);
      await expect(panel).toHaveCSS('backdrop-filter', /blur\(/);
      await expect(panel.locator('dt')).toHaveText([
        'Total Items',
        'Completed',
        'Backlog',
        'P-Bandai / Limited',
      ]);
      await expect(panel.locator('dd')).toHaveText(['30', '30', '0', '0']);
      expect(await bounds()).toEqual(loading);
      const metrics = await panel.locator('dl').evaluateAll((stacks) =>
        stacks.map((stack) => {
          const icon = stack.parentElement!.querySelector('svg')!.getBoundingClientRect();
          const text = stack.getBoundingClientRect();
          return {
            x: icon.left,
            y: icon.top + icon.height / 2,
            valueTop: stack.querySelector('dd')!.getBoundingClientRect().top,
            textCenter: text.top + text.height / 2,
            gap: text.left - icon.right,
          };
        }),
      );
      for (const metric of metrics) {
        expect(metric.gap).toBeGreaterThan(0);
        expect(Math.abs(metric.y - metric.textCenter)).toBeLessThan(1);
      }
      const columns = width === 320 ? 2 : 4;
      expect(new Set(metrics.map((m) => m.x)).size).toBe(columns);
      for (const [index, metric] of metrics.entries()) {
        const rowStart = index - (index % columns);
        expect(Math.abs(metric.y - metrics[rowStart].y)).toBeLessThan(1);
        if (width >= 768) expect(Math.abs(metric.valueTop - metrics[0].valueTop)).toBeLessThan(1);
      }
      if (width === 320) expect(metrics[2].y).toBeGreaterThan(metrics[0].y);
    } finally {
      release();
    }
  });
}

async function expectHomeStatistics(page: Page, total = 30) {
  const panel = page.getByTestId('collection-statistics');
  await expect(panel.getByText('Total Items', { exact: true })).toBeVisible();
  await expect(panel.locator('dd').first()).toHaveText(String(total));
}

test('fresh statistics are reused across shelves, detail, classic and reload', async ({ page }) => {
  await mock(page);
  await mockClassic(page);
  let requests = 0;
  await page.route('**/collection/statistics*', async (route) => {
    requests++;
    await route.fulfill({ json: { data: statisticsData } });
  });
  await page.goto('/');
  await expectHomeStatistics(page);
  await page.getByRole('link', { name: /View all \d+ Gunpla items/ }).click();
  await page.getByRole('link', { name: 'Kit 1', exact: true }).click();
  await page.getByRole('link', { name: 'Back to Gunpla' }).click();
  await page.getByRole('link', { name: 'Back to shelves' }).click();
  await expectHomeStatistics(page);
  await page.reload();
  await expectHomeStatistics(page);
  const switchView = page.getByRole('button', { name: 'Switch to Classic View' });
  await switchView.press('Enter');
  await expect(page).toHaveURL(/\/classic(?:\?|$)/);
  await expect(page.getByRole('button', { name: 'Switch to Shelves View' })).toBeVisible();
  await expect(page.getByText('Total Items', { exact: true })).toBeVisible();
  expect(requests).toBe(1);
});

test('statistics refresh once when the five-minute cache expires', async ({ page }) => {
  await mock(page);
  let requests = 0;
  await page.route('**/collection/statistics*', async (route) => {
    requests++;
    await route.fulfill({ json: { data: statisticsData } });
  });
  await page.goto('/');
  await expectHomeStatistics(page);
  await page.evaluate(() => {
    const key = 'v2:collection_statistics';
    const entry = JSON.parse(localStorage.getItem(key)!);
    entry.timestamp = Date.now() - 5 * 60 * 1000;
    localStorage.setItem(key, JSON.stringify(entry));
  });
  await page.reload();
  await expectHomeStatistics(page);
  expect(requests).toBe(2);
});

test('failed statistics responses are not cached', async ({ page }) => {
  await mock(page);
  let requests = 0;
  await page.route('**/collection/statistics*', async (route) => {
    requests++;
    await route.fulfill(
      requests === 1 ? { status: 500, json: {} } : { json: { data: statisticsData } },
    );
  });
  await page.goto('/');
  await expect.poll(() => requests).toBe(1);
  expect(await page.evaluate(() => localStorage.getItem('v2:collection_statistics'))).toBeNull();
  await page.reload();
  await expectHomeStatistics(page);
  expect(requests).toBe(2);
});

test('unavailable storage still shares statistics across loading and mounted summaries', async ({
  page,
}) => {
  await mock(page);
  await page.addInitScript(() =>
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new DOMException('Storage unavailable', 'SecurityError');
      },
    }),
  );
  let requests = 0;
  let release = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/collection/statistics*', async (route) => {
    requests++;
    await gate;
    await route.fulfill({ json: { data: statisticsData } });
  });
  try {
    await page.goto('/');
    await expect(page.getByRole('link', { name: /View all \d+ Gunpla items/ })).toBeVisible();
    await expect.poll(() => requests).toBe(1);
    release();
    await expectHomeStatistics(page);
    expect(requests).toBe(1);
  } finally {
    release();
  }
});

test('item hover and keyboard focus do not fetch detail data', async ({ page }) => {
  await mock(page);
  const ids: number[] = [];
  await page.route(/\/collection\/\d+$/, async (route) => {
    ids.push(Number(new URL(route.request().url()).pathname.split('/').pop()));
    await route.fallback();
  });
  await page.goto('/');
  for (const id of [1, 2, 3]) {
    const link = page.getByRole('link', { name: `Kit ${id}`, exact: true });
    await link.hover();
    await link.focus();
  }
  expect(ids).toEqual([]);
  await page.getByRole('link', { name: 'Kit 3', exact: true }).click();
  await expect(page.getByText('Collection notes')).toBeVisible();
  expect(ids).toEqual([3]);
});

for (const reducedMotion of ['no-preference', 'reduce'] as const) {
  test(`shelf spotlight follows hover and keyboard focus without shifting the row (${reducedMotion})`, async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion });
    await mock(page);
    await page.goto('/');
    await settledWorkspace(page);
    const links = page.getByRole('link', { name: /^Kit [12]$/ });
    await expect(links).toHaveCount(2);
    await links.evaluateAll(async (nodes) => {
      await Promise.all(nodes.map((node) => node.querySelector('img')!.decode()));
      await document.fonts.ready;
    });
    const row = page.locator('[data-shelf-scroll]').first();
    const layout = () =>
      row.evaluate((node) =>
        Array.from(
          node.parentElement!.querySelectorAll('[data-scene-ledge], [data-scene-part="caption"]'),
          (part) => part.getBoundingClientRect().toJSON(),
        ),
      );
    const resting = await layout();
    const lighting = () =>
      links.evaluateAll((nodes) =>
        nodes.map((node) => {
          const cone = getComputedStyle(node, '::before');
          const reflection = getComputedStyle(node, '::after');
          return {
            cone: Number(cone.opacity),
            reflection: Number(reflection.opacity),
            lift:
              node.parentElement!.getBoundingClientRect().bottom -
              node.getBoundingClientRect().bottom,
          };
        }),
      );
    const unlit = { cone: 0, reflection: 0, lift: 0 };
    const lit = { cone: 1, reflection: 1, lift: reducedMotion === 'reduce' ? 0 : 2 };
    await expect.poll(lighting).toEqual([unlit, unlit]);
    await links.first().hover();
    await expect.poll(lighting).toEqual([lit, unlit]);
    expect(await layout()).toEqual(resting);
    await page.mouse.move(0, 0);
    await links.first().focus();
    await page.keyboard.press('Tab');
    await expect(links.last()).toBeFocused();
    await expect.poll(lighting).toEqual([unlit, lit]);
    expect(await layout()).toEqual(resting);
  });
}

async function mockEditing(page: Page) {
  await mock(page);
  await mockClassic(page);
  await page.addInitScript(() => {
    const payload = btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 }));
    document.cookie = `jwt=header.${payload}.signature; Path=/`;
  });
  const record = {
    ...item(1),
    built_at: '2026-01-01T00:00:00Z',
    description: 'Collection notes',
    manufacturer: { id: 1, name: 'Bandai' },
    series: { id: 1, name: 'Gundam' },
    pictures: [],
    addons: [],
  };
  await page.route('**/collection/drawer*', (route) =>
    route.fulfill({
      json: {
        data: {
          collection_types: [{ id: 2, name: 'Gunpla' }],
          grades: [{ grade_id: 1, collection_type_name: 'Gunpla', grade_short_name: 'HG' }],
          scales: [{ id: 1, name: '1/144' }],
          release_types: [{ id: 1, name: 'Standard' }],
          manufacturers: [{ id: 1, name: 'Bandai' }],
          series: [{ id: 1, name: 'Gundam' }],
          features: [],
          modifications: [],
        },
      },
    }),
  );
  await page.route(/\/collection\/1$/, (route) => route.fulfill({ json: { data: record } }));
}

test('successful collection mutation invalidates statistics before the next visit', async ({
  page,
}) => {
  await mockEditing(page);
  let requests = 0;
  await page.route('**/collection/statistics*', async (route) => {
    requests++;
    await route.fulfill({ json: { data: statisticsData } });
  });
  await page.goto('/');
  await expectHomeStatistics(page);
  await page.goto('/collection/1/edit');
  await page.getByPlaceholder('Collection title').fill('Updated Kit');
  await page.getByRole('button', { name: 'Save Changes', exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/collections$/);
  expect(await page.evaluate(() => localStorage.getItem('v2:collection_statistics'))).toBeNull();
  await page.goto('/');
  await expectHomeStatistics(page);
  expect(requests).toBe(2);
});

test('wide and portrait covers keep their proportions throughout navigation motion', async ({
  page,
}) => {
  await mock(page);
  await mockBoxArtOnly(page);
  await page.route('https://example.com/kit-*.png', (route) => {
    const portrait = route.request().url().includes('kit-2.png');
    return route.fulfill({
      contentType: 'image/svg+xml',
      body: `<svg xmlns="http://www.w3.org/2000/svg" width="${portrait ? 100 : 300}" height="${portrait ? 300 : 100}"><rect width="100%" height="100%" fill="#945145"/></svg>`,
    });
  });
  await page.goto('/');
  for (const id of [1, 2]) {
    const link = page.getByRole('link', { name: `Kit ${id}`, exact: true });
    await link.locator('img').evaluate((node) => (node as HTMLImageElement).decode());
    await link.click();
    const overlay = page.locator('[data-shelf-morph-overlay]');
    await expect(overlay).toBeAttached();
    const ratios = await overlay.evaluate(async (node) => {
      const ratios: number[] = [];
      for (let frame = 0; frame < 5; frame++) {
        await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
        if (node.isConnected) {
          const bounds = node.getBoundingClientRect();
          ratios.push(bounds.width / bounds.height);
        }
      }
      return ratios;
    });
    expect(ratios.length).toBeGreaterThan(0);
    for (const ratio of ratios) expect(ratio).toBeCloseTo(id === 2 ? 1 / 3 : 3, 2);
    await expect(page.locator('[data-shelves-workspace]')).toHaveAttribute(
      'data-transition-phase',
      'settled',
    );
    await expect(overlay).toHaveCount(0);
    await page.getByRole('link', { name: 'Back to shelves' }).click();
    await expect(link).toBeFocused();
    await expect(page.locator('[data-shelves-workspace]')).toHaveAttribute(
      'data-transition-phase',
      'settled',
    );
  }
});

test('statistics started before a mutation cannot overwrite the refreshed cache', async ({
  page,
}) => {
  await mockEditing(page);
  let requests = 0;
  let release = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/collection/statistics*', async (route) => {
    const request = ++requests;
    if (request === 1) await gate;
    await route.fulfill({
      json: { data: { ...statisticsData, total_count: request === 1 ? 30 : 31 } },
    });
  });
  try {
    await page.goto('/');
    await expect.poll(() => requests).toBe(1);
    await page.evaluate(() => {
      history.pushState(
        { idx: (history.state?.idx || 0) + 1, key: 'pending-stat-edit', usr: null },
        '',
        '/collection/1/edit',
      );
      dispatchEvent(new PopStateEvent('popstate', { state: history.state }));
    });
    await page.getByPlaceholder('Collection title').fill('Updated Kit');
    await page.getByRole('button', { name: 'Save Changes', exact: true }).click();
    await expect(page).toHaveURL(/\/admin\/collections$/);
    await page.getByRole('link', { name: 'Go to Hobby Collection home page' }).click();
    await expectHomeStatistics(page, 31);
    await expect
      .poll(() =>
        page.evaluate(
          () => JSON.parse(localStorage.getItem('v2:collection_statistics')!).data.total_count,
        ),
      )
      .toBe(31);
    const oldResponse = page.waitForResponse((response) =>
      response.url().includes('/collection/statistics'),
    );
    release();
    const response = await oldResponse;
    await response.finished();
    await page.evaluate(
      () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())),
    );
    expect(
      await page.evaluate(
        () => JSON.parse(localStorage.getItem('v2:collection_statistics')!).data.total_count,
      ),
    ).toBe(31);
    expect(requests).toBe(2);
  } finally {
    release();
  }
});

test('interrupted cover Back and Forward settles only the latest scene', async ({ page }) => {
  await mock(page);
  await mockBoxArtOnly(page);
  await page.goto('/');
  const item = page.getByRole('link', { name: 'Kit 1', exact: true });
  await item.locator('img').evaluate((node) => (node as HTMLImageElement).decode());
  await recordCoverOwnership(page);
  await item.click();
  await expect(page.locator('[data-shelf-morph-overlay]')).toBeAttached();
  for (let index = 0; index < 2; index++) {
    await page.goBack();
    await expect(page).toHaveURL(/\/$/);
    await page.goForward();
    await expect(page).toHaveURL(/\/item\/1\/kit-1$/);
  }
  await expect(page.locator('[data-shelves-workspace]')).toHaveAttribute(
    'data-transition-phase',
    'settled',
  );
  await expect(page.locator('[data-scene-active="true"]')).toHaveCount(1);
  await expect(page.locator('[data-shelf-morph-overlay]')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Kit 1', exact: true })).toBeVisible();
  await expect(page.getByRole('img', { name: 'Kit 1 - Box art', exact: true })).toBeVisible();
  await assertCoverOwnership(page, false);
});

for (const origin of ['overview', 'category'] as const) {
  for (const method of ['link', 'browser'] as const) {
    test(`selected photo blends back to ${origin} with ${method} Back`, async ({ page }) => {
      await mock(page);
      await page.route('https://example.com/**', (route) => {
        const photo = route.request().url().endsWith('/build.png');
        return route.fulfill({
          contentType: 'image/svg+xml',
          body: `<svg xmlns="http://www.w3.org/2000/svg" width="${photo ? 100 : 300}" height="${photo ? 300 : 100}"><rect width="100%" height="100%" fill="${photo ? '#295779' : '#a84935'}"/></svg>`,
        });
      });
      const id = origin === 'category' ? 25 : 1;
      await page.goto(origin === 'category' ? '/shelf/gunpla' : '/');
      if (origin === 'category') await loadAll(page);
      const item = page.getByRole('link', { name: `Kit ${id}`, exact: true });
      await item.scrollIntoViewIfNeeded();
      await item.locator('img').evaluate((node) => (node as HTMLImageElement).decode());
      await item.click();
      await page.getByRole('button', { name: 'Show photo 1' }).click();
      await page
        .getByRole('img', { name: `Kit ${id} - Photo 1`, exact: true })
        .evaluate((node) => (node as HTMLImageElement).decode());
      await settledWorkspace(page);
      await recordCoverOwnership(page, id);
      if (method === 'browser') await page.goBack();
      else
        await page
          .getByRole('link', { name: origin === 'category' ? 'Back to Gunpla' : 'Back to shelves' })
          .click();
      const source = page.locator('[data-shelf-morph-overlay]');
      const destination = page.locator('[data-shelf-morph-blend]');
      await expect(source).toBeAttached();
      await expect(destination).toBeAttached();
      await expect(source.locator('img')).toHaveAttribute('src', /build\.png/);
      await expect(destination.locator('img')).toHaveAttribute(
        'src',
        new RegExp(`kit-${id}\\.png`),
      );
      const ratios = await page.evaluate(() =>
        ['[data-shelf-morph-overlay]', '[data-shelf-morph-blend]'].map((selector) => {
          const rect = document.querySelector(selector)!.getBoundingClientRect();
          return rect.width / rect.height;
        }),
      );
      expect(ratios[0]).toBeCloseTo(1 / 3, 2);
      expect(ratios[1]).toBeCloseTo(3, 2);
      await expect(page.locator('[data-shelves-workspace]')).toHaveAttribute(
        'data-transition-phase',
        'settled',
      );
      await expect(source).toHaveCount(0);
      await assertCoverOwnership(page);
      await expect(destination).toHaveCount(0);
      await expect(item).toBeFocused();
      await expect(item.locator('img')).toBeVisible();
    });
  }
}

test('shelves detail follows v1 gallery layout and removes duplicate visible labels', async ({
  page,
}) => {
  await mock(page);
  const description = 'A detailed collection note with paintwork and assembly information. '.repeat(
    70,
  );
  await page.route(/\/collection\/1$/, (route) =>
    route.fulfill({
      json: {
        data: {
          ...item(1),
          description,
          pictures: ['https://example.com/build.png'],
          manufacturer: { id: 1, name: 'Bandai' },
          series: { id: 1, name: 'Gundam' },
          release_type: { id: 1, name: 'P-Bandai' },
          addons: [{ name: 'Stand', manufacturer: { name: 'Bandai' } }],
          features: [{ id: 1, name: 'Articulated' }],
          modifications: [
            { id: 2, name: 'Painted' },
            { id: 3, name: 'PanelLining'.repeat(8) },
          ],
        },
      },
    }),
  );
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/item/1/kit-1');
  await expect(page.getByRole('button', { name: 'Show photo 1' })).toBeVisible();
  await expect(page.getByText('2 / 2', { exact: true })).toBeVisible();
  await expect(page.getByText('Grade', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Release', { exact: true })).toHaveCount(0);
  await expect(page.getByText('HG', { exact: true })).toHaveCount(1);
  await expect(page.getByText('P-Bandai', { exact: true })).toHaveCount(1);
  await expect(page.getByText('Box art - 1 of 2', { exact: true })).toHaveCount(0);
  await settledWorkspace(page);
  await page.evaluate(() => document.fonts.ready);
  const stage = page.locator('[data-gallery-item]');
  const grade = page.getByText('HG', { exact: true });
  expect((await grade.boundingBox())!.y).toBeCloseTo((await stage.boundingBox())!.y, 0);
  const rem = await page.evaluate(() =>
    parseFloat(getComputedStyle(document.documentElement).fontSize),
  );
  const scale = page.getByText('Scale', { exact: true });
  expect((await scale.boundingBox())!.width).toBeCloseTo(9 * rem, 0);
  const info = page.locator('[data-detail-information]');
  const fits = () => info.evaluate((node) => node.scrollWidth <= node.clientWidth);
  expect(await fits()).toBe(true);

  const cover = page.getByRole('button', { name: 'Show box art' });
  const photo = page.getByRole('button', { name: 'Show photo 1' });
  await cover.press('Enter');
  await expect(cover).toHaveAttribute('aria-pressed', 'true');
  await expect(stage).toHaveAttribute('data-gallery-kind', 'cover');
  await page.keyboard.press('Tab');
  await expect(photo).toBeFocused();
  await expect(cover).not.toHaveCSS('box-shadow', 'none');
  await page.keyboard.press('Space');
  await expect(stage).toHaveAttribute('data-gallery-kind', 'photo');
  await expect(cover).toHaveAttribute('aria-pressed', 'false');
  await expect(cover).toHaveCSS('box-shadow', 'none');
  await expect(photo).toHaveAttribute('aria-pressed', 'true');
  await expect(photo).not.toHaveCSS('box-shadow', 'none');
  await page.getByRole('button', { name: 'View more', exact: true }).click();
  await expect(page.getByRole('button', { name: 'View less', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'View less', exact: true }).click();
  const desktop = await page.evaluate(() => {
    const gallery = document.querySelector('[data-detail-gallery]')!.getBoundingClientRect();
    const info = document.querySelector('[data-detail-information]')!.getBoundingClientRect();
    return { galleryRight: gallery.right, infoLeft: info.left };
  });
  expect(desktop.galleryRight).toBeLessThanOrEqual(desktop.infoLeft + 1);
  await page.screenshot({ path: test.info().outputPath('v1-detail-desktop.png'), fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  const mobile = await page.evaluate(() => ({
    galleryBottom: document.querySelector('[data-detail-gallery]')!.getBoundingClientRect().bottom,
    titleTop: document.querySelector('h1')!.getBoundingClientRect().top,
    heroHeight: document.querySelector('[data-gallery-item]')!.getBoundingClientRect().height,
    viewport: innerHeight,
  }));
  expect(mobile.titleTop).toBeGreaterThanOrEqual(mobile.galleryBottom);
  expect(mobile.heroHeight).toBeCloseTo(mobile.viewport * 0.55, 0);
  expect(await fits()).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: test.info().outputPath('v1-detail-mobile.png'), fullPage: true });
});

test('photo exit with reduced motion returns without overlay or stale scene', async ({ page }) => {
  await mock(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.getByRole('link', { name: 'Kit 1', exact: true }).click();
  await page.getByRole('button', { name: 'Show photo 1' }).click();
  await page.getByRole('link', { name: 'Back to shelves' }).click();
  await expect(page.locator('[data-shelves-workspace]')).toHaveAttribute(
    'data-transition-phase',
    'settled',
  );
  await expect(page.locator('[data-shelf-morph-overlay], [data-shelf-morph-blend]')).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Kit 1', exact: true })).toBeFocused();
});

test('an unavailable selected photo uses a safe exit fallback', async ({ page }) => {
  await mock(page);
  await page.route('https://example.com/build.png', (route) => route.abort());
  await page.goto('/');
  await page.getByRole('link', { name: 'Kit 1', exact: true }).click();
  await page.getByRole('button', { name: 'Show photo 1' }).click();
  await expect(page.getByText('Image unavailable', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Back to shelves' }).click();
  await expect(page.locator('[data-shelves-workspace]')).toHaveAttribute(
    'data-transition-phase',
    'settled',
  );
  await expect(page.getByRole('link', { name: 'Kit 1', exact: true })).toBeFocused();
});

test('long thumbnail strips keep the selected photo visible and support dragging', async ({
  page,
}) => {
  await mock(page);
  await page.route(/\/collection\/1$/, (route) =>
    route.fulfill({
      json: {
        data: {
          ...item(1),
          pictures: Array.from(
            { length: 15 },
            (_, index) => `https://example.com/photo-${index}.png`,
          ),
        },
      },
    }),
  );
  await page.goto('/item/1/kit-1');
  for (let index = 0; index < 14; index++)
    await page.getByRole('button', { name: 'Next image', exact: true }).click();
  await expect(page.getByText('16 / 16', { exact: true })).toBeVisible();
  const strip = page.locator('[data-gallery-thumbnails]');
  const position = await page
    .getByRole('button', { name: 'Show photo 15', exact: true })
    .evaluate((node) => {
      const bounds = node.getBoundingClientRect();
      const viewport = node.closest('[data-gallery-thumbnails]')!.getBoundingClientRect();
      return { left: bounds.left, right: bounds.right, start: viewport.left, end: viewport.right };
    });
  expect(position.left).toBeGreaterThanOrEqual(position.start - 1);
  expect(position.right).toBeLessThanOrEqual(position.end + 1);
  const before = await strip.evaluate((node) => node.scrollLeft);
  const bounds = await strip.boundingBox();
  await page.mouse.move(bounds!.x + 40, bounds!.y + 20);
  await page.mouse.down();
  await page.mouse.move(bounds!.x + 180, bounds!.y + 20, { steps: 8 });
  await page.mouse.up();
  expect(await strip.evaluate((node) => node.scrollLeft)).toBeLessThan(before - 80);
  await expect(page.getByText('16 / 16', { exact: true })).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'Previous image', exact: true }).click();
  await page.getByRole('button', { name: 'Next image', exact: true }).click();
  const last = page.getByRole('button', { name: 'Show photo 15', exact: true });
  await expect(last).toHaveAttribute('aria-pressed', 'true');
  await expect(last).toBeInViewport({ ratio: 1 });
  await page.setViewportSize({ width: 320, height: 844 });
  await expect(last).toBeInViewport({ ratio: 1 });
  await expect(last).toHaveAttribute('aria-pressed', 'true');
});

test('Back and Forward interruption during a photo blend cleans up both image layers', async ({
  page,
}) => {
  await mock(page);
  await page.goto('/');
  await page.getByRole('link', { name: 'Kit 1', exact: true }).click();
  await page.getByRole('button', { name: 'Show photo 1' }).click();
  await page
    .getByRole('img', { name: 'Kit 1 - Photo 1', exact: true })
    .evaluate((node) => (node as HTMLImageElement).decode());
  await page.goBack();
  await expect(page.locator('[data-shelf-morph-blend]')).toBeAttached();
  await page.goForward();
  await expect(page).toHaveURL(/\/item\/1\/kit-1$/);
  await expect(page.locator('[data-shelves-workspace]')).toHaveAttribute(
    'data-transition-phase',
    'settled',
  );
  await expect(page.locator('[data-scene-active="true"]')).toHaveCount(1);
  await expect(page.locator('[data-shelf-morph-overlay], [data-shelf-morph-blend]')).toHaveCount(0);
  await page.getByRole('link', { name: 'Back to shelves' }).click();
  await expect(page.locator('[data-shelves-workspace]')).toHaveAttribute(
    'data-transition-phase',
    'settled',
  );
  await expect(page.getByRole('link', { name: 'Kit 1', exact: true })).toBeFocused();
});

test('retains overview and category instances and loaded rows through detail', async ({ page }) => {
  await mock(page);
  await page.goto('/');
  const workspace = page.locator('[data-shelves-workspace]');
  await expect(workspace).toHaveAttribute('data-transition-phase', 'settled');
  await page.locator('[data-shelf-scene="/"]').evaluate((node) => {
    (window as unknown as { savedOverview: Element }).savedOverview = node;
  });
  await page.getByRole('link', { name: /View all \d+ Gunpla items/ }).click();
  await loadAll(page);
  await expect(workspace).toHaveAttribute('data-transition-phase', 'settled');
  const item = page.getByRole('link', { name: 'Kit 25', exact: true });
  await item.scrollIntoViewIfNeeded();
  await item.evaluate((node) => {
    (window as unknown as { savedItem: Element }).savedItem = node;
  });
  await item.click();
  await expect(page.getByText('Collection notes')).toBeVisible();
  await expect(workspace).toHaveAttribute('data-transition-phase', 'settled');
  await expect(page.locator('[data-shelf-scene]')).toHaveCount(3);
  await expect(page.locator('[data-shelf-scene="/shelf/gunpla"]')).toHaveAttribute('inert', '');
  await expect(page.locator('[data-shelf-scene="/shelf/gunpla"]')).toBeHidden();
  await page.getByRole('link', { name: 'Back to Gunpla' }).click();
  await expect(item).toBeFocused();
  expect(
    await item.evaluate((node) => node === (window as unknown as { savedItem: Element }).savedItem),
  ).toBe(true);
  await expect(page.getByRole('link', { name: 'Kit 30', exact: true })).toBeAttached();
  await page.getByRole('link', { name: 'Back to shelves' }).click();
  await expect(workspace).toHaveAttribute('data-transition-phase', 'settled');
  expect(
    await page
      .locator('[data-shelf-scene="/"]')
      .evaluate((node) => node === (window as unknown as { savedOverview: Element }).savedOverview),
  ).toBe(true);
  await expect(page.locator('[data-shelf-scene]')).toHaveCount(2);
});

test('evicts an older category after departure while keeping a bounded workspace', async ({
  page,
}) => {
  await mock(page);
  await page.route('**/collection/shelves*', async (route) => {
    const category = new URL(route.request().url()).searchParams.get('category');
    const data = envelope();
    data.data.figure_shelf = { id: 1, name: 'Figure', count: 7, items: [item(101)] };
    if (category === 'figure') data.data.figure_shelf.count = 1;
    await route.fulfill({ json: data });
  });
  await page.goto('/');
  await page.getByRole('link', { name: /View all \d+ Gunpla items/ }).click();
  await page.getByRole('link', { name: 'Back to shelves' }).click();
  await page.getByRole('link', { name: /View all \d+ Figures items/ }).click();
  await expect(page.locator('[data-shelves-workspace]')).toHaveAttribute(
    'data-transition-phase',
    'settled',
  );
  await expect(page.locator('[data-shelf-scene="/shelf/gunpla"]')).toHaveCount(0);
  await expect(page.locator('[data-shelf-scene]')).toHaveCount(2);
  await page.getByRole('link', { name: 'Kit 101', exact: true }).click();
  await expect(page.locator('[data-shelves-workspace]')).toHaveAttribute(
    'data-transition-phase',
    'settled',
  );
  await expect(page.locator('[data-shelf-scene]')).toHaveCount(3);
});

test('lazy page modules are requested only when entering or warming their route', async ({
  page,
}) => {
  await mock(page);
  await mockClassic(page);
  const modules: string[] = [];
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname;
    if (
      /\/src\/layouts\/shelves\/index\.tsx$/.test(path) ||
      /\/src\/pages\/(collection_shelf|collection_shelf_detail)(?:\/index\.tsx|\/category\.tsx)$/.test(
        path,
      )
    )
      modules.push(path);
  });
  await page.goto('/classic');
  await expect(page.getByText('Total Items', { exact: true })).toBeVisible();
  expect(modules).toEqual([]);
  await page.getByRole('button', { name: 'Switch to Shelves View' }).click();
  await expect(page.getByRole('link', { name: /View all \d+ Gunpla items/ })).toBeVisible();
  expect(modules).toContain('/src/pages/collection_shelf/index.tsx');
  expect(modules).toContain('/src/layouts/shelves/index.tsx');
  expect(modules).not.toContain('/src/pages/collection_shelf_detail/index.tsx');
});

test('content groups depart and return around the selected box', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await mock(page);
  await page.goto('/');
  await expect(page.locator('[data-shelves-workspace]')).toHaveAttribute(
    'data-transition-phase',
    'settled',
  );
  await page.evaluate(() => {
    const frames: { opacity: number; transform: string; headerOpacity: number }[] = [];
    let stopped = false;
    Reflect.set(window, '__contentFrames', {
      frames,
      stop: () => {
        stopped = true;
      },
    });
    const tick = () => {
      const root = document.querySelector('[data-shelf-scene="/"]')!;
      const node = root.querySelector('[data-scene-part="summary"]')!;
      const header = root.querySelector(
        '[data-part-category="gunpla"] [data-scene-part="information"]',
      )!;
      frames.push({
        opacity: Number(getComputedStyle(node).opacity),
        transform: getComputedStyle(node).transform,
        headerOpacity: Number(getComputedStyle(header).opacity),
      });
      if (!stopped) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  await page.getByRole('link', { name: 'Kit 1', exact: true }).click();
  const outgoing = page.locator('[data-shelf-scene="/"]');
  await settledWorkspace(page);
  const frames = await page.evaluate(() => {
    const capture = Reflect.get(window, '__contentFrames');
    capture.stop();
    return capture.frames as { opacity: number; transform: string; headerOpacity: number }[];
  });
  expect(frames.some((frame) => frame.opacity < 0.99)).toBe(true);
  expect(frames.some((frame) => frame.transform !== 'none')).toBe(true);
  expect(frames.some((frame) => frame.headerOpacity < 0.99)).toBe(true);
  await expect(page.locator('[data-shelves-workspace]')).toHaveAttribute(
    'data-transition-phase',
    'settled',
  );
  await page.getByRole('link', { name: 'Back to shelves' }).click();
  await expect(page.locator('[data-shelves-workspace]')).toHaveAttribute(
    'data-transition-phase',
    'settled',
  );
  const returned = await outgoing
    .locator('[data-scene-part="summary"]')
    .evaluate((node) => Number(getComputedStyle(node).opacity));
  expect(returned).toBe(1);
  await expect(page.getByRole('link', { name: 'Kit 1', exact: true })).toBeFocused();
});

test('retained category rechecks stale pages once without replaying deep pagination', async ({
  page,
}) => {
  const offsets = await mock(page);
  await page.goto('/shelf/gunpla');
  await loadAll(page);
  await page.getByRole('link', { name: 'Kit 25', exact: true }).click();
  await expect(page.getByText('Collection notes')).toBeVisible();
  await page.evaluate(() => {
    for (const key of Object.keys(sessionStorage))
      if (key.startsWith('shelves:pages:')) {
        const entry = JSON.parse(sessionStorage.getItem(key)!);
        entry.time = 0;
        sessionStorage.setItem(key, JSON.stringify(entry));
      }
    for (const key of Object.keys(localStorage))
      if (key.startsWith('v2:collection_shelves_')) {
        const entry = JSON.parse(localStorage.getItem(key)!);
        entry.timestamp = 0;
        localStorage.setItem(key, JSON.stringify(entry));
      }
  });
  await page.getByRole('link', { name: 'Back to Gunpla' }).click();
  await expect(page.getByRole('link', { name: 'Kit 12', exact: true })).toBeAttached();
  await expect(page.getByRole('link', { name: 'Kit 25', exact: true })).toHaveCount(0);
  expect(offsets.filter((offset) => offset > 0)).toEqual([12, 24]);
  expect(offsets.filter((offset) => offset === 0).length).toBe(2);
});

test('dormant category disconnects observers and ignores later observer notifications', async ({
  page,
}) => {
  await mock(page, 'normal', true);
  await page.addInitScript(() => {
    const callbacks = new Map<object, IntersectionObserverCallback>();
    (
      window as unknown as { categoryCallbacks: Map<object, IntersectionObserverCallback> }
    ).categoryCallbacks = callbacks;
    class Observer {
      constructor(private callback: IntersectionObserverCallback) {}
      observe() {
        callbacks.set(this, this.callback);
      }
      disconnect() {
        callbacks.delete(this);
      }
      unobserve() {
        callbacks.delete(this);
      }
      takeRecords() {
        return [];
      }
      readonly root = null;
      readonly rootMargin = '';
      readonly thresholds = [];
    }
    Object.defineProperty(window, 'IntersectionObserver', { value: Observer, configurable: true });
  });
  let requests = 0;
  await page.route('**/collection/shelves?*', async (route) => {
    requests++;
    await route.fallback();
  });
  await page.goto('/shelf/gunpla');
  await expect(page.getByRole('link', { name: 'Kit 12', exact: true })).toBeAttached();
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          (window as unknown as { categoryCallbacks: Map<object, unknown> }).categoryCallbacks.size,
      ),
    )
    .toBe(1);
  await page.getByRole('link', { name: 'Kit 1', exact: true }).click();
  await expect(page.getByText('Collection notes')).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          (window as unknown as { categoryCallbacks: Map<object, unknown> }).categoryCallbacks.size,
      ),
    )
    .toBe(0);
  expect(requests).toBe(1);
});

test('a retained overview clears its old error when warmup supplies fresh data', async ({
  page,
}) => {
  await mock(page);
  let fail = true;
  await page.route('**/collection/shelves', (route) =>
    fail ? route.fulfill({ status: 500, json: {} }) : route.fallback(),
  );
  await page.goto('/shelf/gunpla');
  await page.getByRole('link', { name: 'Back to shelves' }).click();
  await expect(page.getByText('Failed to load collection shelves.')).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Gunpla', exact: true, level: 1 })).toBeVisible();
  fail = false;
  await page.getByRole('link', { name: 'Back to shelves' }).focus();
  await expect
    .poll(() => page.evaluate(() => Boolean(localStorage.getItem('v2:collection_shelves'))))
    .toBe(true);
  await page.getByRole('link', { name: 'Back to shelves' }).click();
  await expect(page.getByRole('link', { name: /View all \d+ Gunpla items/ })).toBeVisible();
  await expect(page.getByText('Failed to load collection shelves.')).toHaveCount(0);
});

test('browser departures remember a newly scrolled overview viewport', async ({ page }) => {
  await mock(page);
  await page.setViewportSize({ width: 390, height: 500 });
  await page.goto('/');
  await page.getByRole('link', { name: /View all \d+ Gunpla items/ }).click();
  await page.getByRole('link', { name: 'Back to shelves' }).click();
  await expect(page.locator('[data-shelves-workspace]')).toHaveAttribute(
    'data-transition-phase',
    'settled',
  );
  const position = await page.evaluate(() => {
    scrollTo(0, 120);
    return scrollY;
  });
  expect(position).toBeGreaterThan(0);
  await page.goForward();
  await expect(page.getByRole('heading', { name: 'Gunpla', exact: true, level: 1 })).toBeVisible();
  await page.goBack();
  await expect(page.locator('[data-shelves-workspace]')).toHaveAttribute(
    'data-transition-phase',
    'settled',
  );
  expect(await page.evaluate(() => scrollY)).toBeCloseTo(position, 0);
});

test('the floating view switch stays near its viewport corner during departure and return', async ({
  page,
}) => {
  await mock(page);
  await page.setViewportSize({ width: 390, height: 500 });
  await page.goto('/');
  const toggle = page.getByRole('button', { name: 'Switch to Classic View' });
  await expect(page.locator('[data-shelves-workspace]')).toHaveAttribute(
    'data-transition-phase',
    'settled',
  );
  const original = await toggle.boundingBox();
  await page.getByRole('link', { name: /View all \d+ Gunpla items/ }).click();
  const departing = await page.locator('[data-shelf-scene="/"] #view-toggle-btn').boundingBox();
  if (departing) {
    expect(Math.abs(departing.x - original!.x)).toBeLessThan(25);
    expect(Math.abs(departing.y - original!.y)).toBeLessThan(25);
  }
  await page.getByRole('link', { name: 'Back to shelves' }).click();
  await expect(page.locator('[data-shelves-workspace]')).toHaveAttribute(
    'data-transition-phase',
    'settled',
  );
  const returned = await toggle.boundingBox();
  expect(returned!.x).toBeCloseTo(original!.x, 0);
  expect(returned!.y).toBeCloseTo(original!.y, 0);
});

for (const width of [1280, 390]) {
  test(`category uses its standard display name and count once at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await mock(page, 'normal', false, 'Backend shelf name');
    await page.goto('/shelf/gunpla');
    await loadAll(page);
    const category = page.locator('[data-shelf-scene="/shelf/gunpla"]');
    await expect(category.getByRole('heading', { level: 2 })).toHaveCount(0);
    await expect(category.getByText('30 items', { exact: true })).toHaveCount(1);
    await expect(category.getByRole('heading', { level: 1 })).toHaveText('Gunpla');
    await expect(category.getByRole('link', { name: 'Kit 30', exact: true })).toBeVisible();
    await page.reload();
    await expect(category.getByRole('heading', { level: 1 })).toHaveText('Gunpla');
  });
}

async function motionSample(page: Page, selectors: string[], navigate: () => Promise<unknown>) {
  await page.evaluate((selectors) => {
    const peaks = selectors.map(() => ({ x: 0, y: 0 }));
    let stopped = false;
    Reflect.set(window, '__motionPeaks', {
      peaks,
      stop: () => {
        stopped = true;
      },
    });
    const sample = () => {
      const root = document.querySelector('[data-shelf-scene="/"]')!;
      selectors.forEach((selector, index) => {
        const node = root.querySelector(selector)!;
        const matrix = new DOMMatrixReadOnly(getComputedStyle(node).transform);
        if (Math.abs(matrix.m41) > Math.abs(peaks[index].x)) peaks[index].x = matrix.m41;
        if (Math.abs(matrix.m42) > Math.abs(peaks[index].y)) peaks[index].y = matrix.m42;
      });
      if (!stopped) requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
  }, selectors);
  await navigate();
  await settledWorkspace(page);
  return page.evaluate(() => {
    const capture = Reflect.get(window, '__motionPeaks');
    capture.stop();
    return capture.peaks as { x: number; y: number }[];
  });
}

async function settledWorkspace(page: Page) {
  await expect(page.locator('[data-shelves-workspace]')).toHaveAttribute(
    'data-transition-phase',
    'settled',
  );
}

async function recordCoverMovement(page: Page) {
  await page.evaluate(() => {
    const frames: { x: number; y: number; width: number }[] = [];
    let stopped = false;
    Reflect.set(window, '__coverMovement', { frames, stop: () => (stopped = true) });
    const tick = () => {
      const node = document.querySelector('[data-shelf-morph-overlay]');
      if (node && getComputedStyle(node).visibility === 'visible') {
        const rect = node.getBoundingClientRect();
        frames.push({ x: rect.x, y: rect.y, width: rect.width });
      }
      if (!stopped) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}

async function recordCoverOwnership(page: Page, id = 1) {
  await page.evaluate((id) => {
    const frames: { scene: number; overlay: number }[] = [];
    let stopped = false;
    Reflect.set(window, '__coverOwnership', { frames, stop: () => (stopped = true) });
    const tick = () => {
      const frame = { scene: 0, overlay: 0 };
      for (const image of document.querySelectorAll<HTMLImageElement>(
        `img[data-shelf-morph="cover-${id}"], [data-gallery-item="${id}"] [data-gallery-current-image], [data-shelf-morph-overlay] img, [data-shelf-morph-blend] img`,
      )) {
        if (!image.complete || !image.naturalWidth) continue;
        const rect = image.getBoundingClientRect();
        if (!rect.width || !rect.height || rect.bottom <= 0 || rect.top >= innerHeight) continue;
        let opacity = 1;
        for (let node: HTMLElement | null = image; node; node = node.parentElement) {
          const style = getComputedStyle(node);
          if (style.visibility === 'hidden' || style.display === 'none') {
            opacity = 0;
            break;
          }
          opacity *= Number(style.opacity);
        }
        if (opacity > 0.01) {
          // The two crossfading images belong to the same moving artwork.
          if (image.closest('[data-shelf-morph-overlay], [data-shelf-morph-blend]'))
            frame.overlay = 1;
          else frame.scene++;
        }
      }
      frames.push(frame);
      if (!stopped) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }, id);
}

async function assertCoverOwnership(page: Page, animated = true) {
  const frames = await page.evaluate(async () => {
    // Include painted frames after settlement, when the destination owns the art again.
    for (let i = 0; i < 3; i++)
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    const capture = Reflect.get(window, '__coverOwnership');
    capture.stop();
    return capture.frames as { scene: number; overlay: number }[];
  });
  expect(frames.length).toBeGreaterThan(3);
  expect(
    frames.filter((frame) => frame.scene + frame.overlay > 1),
    'duplicate artwork',
  ).toEqual([]);
  if (animated) {
    expect(frames.filter((frame) => frame.overlay === 1).length).toBeGreaterThan(2);
    expect(
      frames.filter((frame) => frame.scene + frame.overlay === 0),
      'missing artwork',
    ).toEqual([]);
  }
  expect(frames.at(-1)).toEqual({ scene: 1, overlay: 0 });
}

for (const width of [1280, 390]) {
  for (const back of ['button', 'browser'] as const) {
    test(`cover has a single visible owner through delayed decode and cached ${back} returns at ${width}px`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      await mock(page);
      await mockBoxArtOnly(page);
      await page.goto('/shelf/gunpla');
      await settledWorkspace(page);
      const link = page.getByRole('link', { name: 'Kit 1', exact: true });
      await link.locator('img').evaluate((node) => (node as HTMLImageElement).decode());
      await page.evaluate(() => {
        const decode = HTMLImageElement.prototype.decode;
        HTMLImageElement.prototype.decode = async function () {
          await decode.call(this);
          if (this.closest('[data-shelf-morph-overlay]'))
            await new Promise((resolve) => setTimeout(resolve, 120));
        };
      });
      for (let cycle = 0; cycle < 2; cycle++) {
        await recordCoverOwnership(page);
        await link.click();
        await settledWorkspace(page);
        await assertCoverOwnership(page);
        await recordCoverOwnership(page);
        if (back === 'browser') await page.goBack();
        else await page.getByRole('link', { name: 'Back to Gunpla' }).click();
        await settledWorkspace(page);
        await assertCoverOwnership(page);
      }
    });
  }
}

for (const failure of ['reject', 'timeout'] as const) {
  test(`cover decode ${failure} restores the destination without duplicate artwork`, async ({
    page,
  }) => {
    await mock(page);
    await mockBoxArtOnly(page);
    await page.goto('/');
    await settledWorkspace(page);
    const link = page.getByRole('link', { name: 'Kit 1', exact: true });
    await link.locator('img').evaluate((node) => (node as HTMLImageElement).decode());
    await page.evaluate((failure) => {
      const decode = HTMLImageElement.prototype.decode;
      HTMLImageElement.prototype.decode = function () {
        if (this.closest('[data-shelf-morph-overlay]'))
          return failure === 'reject'
            ? Promise.reject(new Error('Bridge decode failed'))
            : new Promise<void>(() => {});
        return decode.call(this);
      };
    }, failure);
    await recordCoverOwnership(page);
    await link.click();
    await settledWorkspace(page);
    await assertCoverOwnership(page, false);
    await expect(page.locator('[data-shelf-morph-overlay]')).toHaveCount(0);
    await expect(page.getByRole('img', { name: 'Kit 1 - Box art', exact: true })).toBeVisible();
  });
}

for (const width of [1280, 390]) {
  for (const back of ['button', 'browser'] as const) {
    test(`fresh View All after two ${back} returns replays category and cover at ${width}px`, async ({
      page,
    }) => {
      test.setTimeout(60_000);
      await page.setViewportSize({ width, height: 700 });
      await mockThreeShelves(page, true);
      await mockBoxArtOnly(page);
      await page.goto('/');
      await settledWorkspace(page);
      for (let cycle = 0; cycle < 3; cycle++) {
        await test.step(`navigation cycle ${cycle + 1}`, async () => {
          await page
            .locator('[data-shelf-scene="/"] [data-part-category="figure"]')
            .evaluate((node) => scrollTo(0, scrollY + node.getBoundingClientRect().top - 80));
          await startNeighborFrames(page);
          await page.getByRole('link', { name: /View all \d+ Figures items/ }).click();
          await settledWorkspace(page);
          await assertNeighborSpread(page, true);
          await recordCoverMovement(page);
          await page.getByRole('link', { name: `Kit ${101 + cycle}`, exact: true }).click();
          await settledWorkspace(page);
          await assertCoverMovement(page);
          if (back === 'browser') {
            await page.goBack();
            await page.goBack();
          } else {
            await page.getByRole('link', { name: 'Back to Figures' }).click();
            await page.getByRole('link', { name: 'Back to shelves' }).click();
          }
          await settledWorkspace(page);
          await expect(page).toHaveURL(/\/$/);
        });
      }
    });
  }
}
async function assertCoverMovement(page: Page) {
  const frames = await page.evaluate(() => {
    const capture = Reflect.get(window, '__coverMovement');
    capture.stop();
    return capture.frames as { x: number; y: number; width: number }[];
  });
  expect(
    frames.length,
    'cover must remain painted through multiple animation frames',
  ).toBeGreaterThan(2);
  expect(
    frames.some((frame) => Math.abs(frame.width - frames[0].width) > 10),
    'cover must move into the gallery and back',
  ).toBe(true);
}

test('cover handoff retries a gallery frame that has not acquired layout yet', async ({ page }) => {
  await mock(page);
  await mockBoxArtOnly(page);
  await page.goto('/shelf/gunpla');
  await settledWorkspace(page);
  await page.evaluate(() => {
    const original = Element.prototype.getBoundingClientRect;
    let started = 0;
    Element.prototype.getBoundingClientRect = function () {
      if (this.hasAttribute('data-gallery-item')) {
        started ||= performance.now();
        if (performance.now() - started < 120) return new DOMRect();
      }
      return original.call(this);
    };
  });
  await recordCoverMovement(page);
  await page.getByRole('link', { name: 'Kit 2', exact: true }).click();
  await settledWorkspace(page);
  await assertCoverMovement(page);
  await expect(page.locator('[data-shelf-morph-overlay]')).toHaveCount(0);
});

test('switching to reduced motion during category entry releases pending bridges', async ({
  page,
}) => {
  await mock(page);
  await page.goto('/');
  await settledWorkspace(page);
  await page
    .getByRole('link', { name: /View all \d+ Gunpla items/ })
    .evaluate((node) => (node as HTMLAnchorElement).click());
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await settledWorkspace(page);
  await expect(page.locator('[data-category-bridge], [data-shelf-morph-overlay]')).toHaveCount(0);
  await page.getByRole('link', { name: 'Back to shelves' }).click();
  await settledWorkspace(page);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.getByRole('link', { name: /View all \d+ Gunpla items/ }).click();
  await settledWorkspace(page);
});

for (const width of [1280, 390]) {
  for (const back of ['button', 'browser'] as const) {
    test(`cover handoff and tab titles replay across five category visits with ${back} at ${width}px`, async ({
      page,
    }) => {
      test.setTimeout(60_000);
      await page.setViewportSize({ width, height: 700 });
      const offsets = await mock(page);
      await page.goto('/');
      await settledWorkspace(page);
      for (let cycle = 0; cycle < 5; cycle++) {
        if (back === 'browser' && cycle > 0) await page.goForward();
        else await page.getByRole('link', { name: /View all \d+ Gunpla items/ }).click();
        await settledWorkspace(page);
        await expect(page).toHaveTitle('Hobby Collection Showcase');
        const selected = cycle % 2 ? 21 : 2;
        if (selected === 21) await loadAll(page);
        const link = page.getByRole('link', { name: `Kit ${selected}`, exact: true });
        await link.scrollIntoViewIfNeeded();
        await recordCoverMovement(page);
        await link.click();
        await expect(page).toHaveTitle(`Kit ${selected} | Hobby Collection`);
        await settledWorkspace(page);
        await assertCoverMovement(page);
        await expect(page.locator('[data-shelf-morph-overlay]')).toHaveCount(0);
        if (cycle % 2) {
          await page.getByRole('button', { name: 'Show photo 1' }).click();
          const photo = page.getByRole('img', { name: `Kit ${selected} - Photo 1` });
          await expect
            .poll(() => photo.evaluate((node) => (node as HTMLImageElement).naturalWidth))
            .toBeGreaterThan(0);
          await photo.evaluate((node) => (node as HTMLImageElement).decode());
        }
        await recordCoverMovement(page);
        if (back === 'browser') await page.goBack();
        else await page.getByRole('link', { name: 'Back to Gunpla' }).click();
        await expect(page).toHaveTitle('Hobby Collection Showcase');
        await settledWorkspace(page);
        await assertCoverMovement(page);
        if (back === 'browser') await page.goBack();
        else await page.getByRole('link', { name: 'Back to shelves' }).click();
        await settledWorkspace(page);
        await expect(page).toHaveTitle('Hobby Collection Showcase');
        await expect(
          page.locator('[data-category-bridge], [data-shelf-morph-overlay]'),
        ).toHaveCount(0);
      }
      expect(offsets.filter((offset) => offset > 0)).toEqual([12, 24]);
    });
  }
}

for (const width of [1280, 390]) {
  for (const origin of ['/', '/shelf/gunpla']) {
    test(`box-art entry replays with a restored photograph from ${origin} at ${width}px`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 800 });
      await mock(page);
      let detailRequests = 0;
      await page.route(/\/collection\/1$/, (route) => {
        detailRequests++;
        return route.fulfill({
          json: {
            data: {
              ...item(1),
              pictures: ['https://example.com/photo-one.png', 'https://example.com/photo-two.png'],
            },
          },
        });
      });
      await page.goto(origin);
      await settledWorkspace(page);
      for (let visit = 0; visit < 3; visit++) {
        const link = page.getByRole('link', { name: 'Kit 1', exact: true });
        await link.scrollIntoViewIfNeeded();
        await link.locator('img').evaluate((node) => (node as HTMLImageElement).decode());
        await recordCoverMovement(page);
        await link.click();
        await settledWorkspace(page);
        await assertCoverMovement(page);
        await expect(page.getByText(visit ? '3 / 3' : '2 / 3', { exact: true })).toBeVisible();
        if (!visit) {
          await page.getByRole('button', { name: 'Show photo 2', exact: true }).click();
        }
        await expect(page.getByRole('img', { name: 'Kit 1 - Photo 2', exact: true })).toBeVisible();
        if (visit % 2) {
          await page
            .getByRole('link', {
              name: origin === '/' ? 'Back to shelves' : 'Back to Gunpla',
              exact: true,
            })
            .click();
        } else await page.goBack();
        await settledWorkspace(page);
        await expect(page).toHaveURL(new RegExp(`${origin}$`));
        await expect(page.locator('[data-shelf-morph-overlay]')).toHaveCount(0);
      }
      expect(detailRequests).toBe(1);
    });
  }
}

for (const stage of ['zoom', 'handoff'] as const) {
  test(`browser Back during entry ${stage} releases artwork and allows cached replay`, async ({
    page,
  }) => {
    await mock(page);
    await page.goto('/shelf/gunpla');
    await settledWorkspace(page);
    await page
      .getByRole('link', { name: 'Kit 1', exact: true })
      .locator('img')
      .evaluate((node) => (node as HTMLImageElement).decode());
    await page.evaluate((stage) => {
      const tick = () => {
        const overlay = document.querySelector<HTMLElement>('[data-shelf-morph-overlay]');
        if (
          overlay &&
          getComputedStyle(overlay).visibility === 'visible' &&
          (stage === 'zoom' || Number(getComputedStyle(overlay).opacity) < 0.99)
        ) {
          history.back();
          return;
        }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }, stage);
    await page.getByRole('link', { name: 'Kit 1', exact: true }).click();
    await expect(page).toHaveURL(/\/shelf\/gunpla$/);
    await settledWorkspace(page);
    await expect(page.locator('[data-shelf-morph-overlay], [data-shelf-morph-blend]')).toHaveCount(
      0,
    );
    await recordCoverMovement(page);
    await page.goForward();
    await expect(page).toHaveURL(/\/item\/1\//);
    await settledWorkspace(page);
    await assertCoverMovement(page);
    await expect(page.getByText('2 / 2', { exact: true })).toBeVisible();
    await expect(page.locator('[data-gallery-current-image]')).toBeVisible();
    await expect(page.locator('[data-scene-active="true"]')).toHaveCount(1);
  });
}

test('direct detail title follows loaded item while category owns the title after navigation', async ({
  page,
}) => {
  await mock(page);
  let release = () => {};
  const response = new Promise<void>((resolve) => (release = resolve));
  await page.route(/\/collection\/9$/, async (route) => {
    await response;
    await route.fulfill({ json: { data: { ...item(9), title: 'Named model', pictures: [] } } });
  });
  await page.goto('/item/9/named-model');
  await expect(page).toHaveTitle('Collection Detail | Hobby Collection');
  release();
  await expect(page).toHaveTitle('Named model | Hobby Collection');
  await page.getByRole('link', { name: 'Back to shelves' }).click();
  await expect(page).toHaveTitle('Hobby Collection Showcase');
  await page.getByRole('link', { name: /View all \d+ Gunpla items/ }).click();
  await settledWorkspace(page);
  await expect(page).toHaveTitle('Hobby Collection Showcase');
});

test('category shelves depart vertically away from the selected shelf and return along the same paths', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 1500 });
  await mock(page);
  await page.route('**/collection/shelves*', (route) => {
    const data = envelope();
    data.data.figure_shelf = { id: 1, name: 'Figure', count: 30, items: [item(101), item(102)] };
    data.data.other_model_kit_shelf = {
      id: 0,
      name: 'Other Model Kit',
      count: 2,
      items: [item(201)],
    };
    return route.fulfill({ json: data });
  });
  await page.goto('/');
  await settledWorkspace(page);
  const selectors = [
    '[data-scene-part="shelf"][data-part-category="gunpla"]',
    '[data-scene-part="shelf"][data-part-category="other-model-kit"]',
  ];
  const departing = await motionSample(page, selectors, () =>
    page.getByRole('link', { name: /View all \d+ Figures items/ }).click(),
  );
  expect(departing[0].y).toBeLessThan(-1);
  expect(departing[1].y).toBeGreaterThan(1);
  expect(departing.every((part) => part.x === 0)).toBe(true);
  await settledWorkspace(page);
  const returning = await motionSample(page, selectors, () =>
    page.getByRole('link', { name: 'Back to shelves' }).click(),
  );
  expect(returning[0].y).toBeLessThan(0);
  expect(returning[1].y).toBeGreaterThan(0);
  await settledWorkspace(page);
});

test('mixed-height boxes on the selected row spread sideways and return from the same sides', async ({
  page,
}) => {
  await mock(page);
  await page.route('https://example.com/kit-2.png', (route) =>
    route.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="400"><rect width="80" height="400" fill="red"/></svg>',
    }),
  );
  await page.route('https://example.com/kit-3.png', (route) =>
    route.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="80"><rect width="400" height="80" fill="blue"/></svg>',
    }),
  );
  await page.goto('/');
  await expect(page.getByRole('img', { name: 'Kit 2', exact: true })).toBeVisible();
  await settledWorkspace(page);
  const selectors = ['[data-part-item="2"]', '[data-part-item="4"]'];
  const departing = await motionSample(page, selectors, () =>
    page.getByRole('link', { name: 'Kit 3', exact: true }).click(),
  );
  expect(departing[0].x).toBeLessThan(-1);
  expect(departing[1].x).toBeGreaterThan(1);
  expect(departing.every((part) => part.y === 0)).toBe(true);
  await settledWorkspace(page);
  const returning = await motionSample(page, selectors, () =>
    page.getByRole('link', { name: 'Back to shelves' }).click(),
  );
  expect(returning[0].x).toBeLessThan(0);
  expect(returning[1].x).toBeGreaterThan(0);
  expect(returning.every((part) => part.y === 0)).toBe(true);
  await settledWorkspace(page);
});

for (const path of ['/collection/1/kit-1', '/item/1/kit-1']) {
  for (const width of [1280, 390]) {
    test(`description preserves whitespace as inert plain text on ${path} at ${width}px`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      await mock(page);
      const description =
        '  Whitespace description  with  spaces\n\n    Indented line\n\tTabbed line\n<script>window.__descriptionExecuted = true</script>\n<img src="/injected-description-image" onerror="window.__descriptionExecuted = true">\n<svg onload="window.__descriptionExecuted = true"></svg>\n<a href="javascript:window.__descriptionExecuted = true">Unsafe link</a>\n' +
        'Unbroken'.repeat(70) +
        '\n  ';
      let injectedRequests = 0;
      await page.route('**/injected-description-image', (route) => {
        injectedRequests++;
        return route.fulfill({ status: 404, body: '' });
      });
      await page.route(/\/collection\/1$/, (route) =>
        route.fulfill({
          json: {
            data: {
              ...item(1),
              description,
              pictures: ['https://example.com/build.png'],
              manufacturer: { id: 1, name: 'Bandai' },
            },
          },
        }),
      );
      await page.goto(path);
      const text = page.locator('p').filter({ hasText: 'Whitespace description' });
      await expect(text).toBeVisible();
      expect(await text.textContent()).toBe(description);
      await expect(text).toHaveCSS('white-space', 'pre-wrap');
      await expect(text).toHaveCSS('overflow-wrap', 'anywhere');
      await expect(page.getByRole('button', { name: 'View more', exact: true })).toBeVisible();
      await page.getByRole('button', { name: 'View more', exact: true }).click();
      expect(await text.textContent()).toBe(description);
      expect(await text.evaluate((node) => node.childElementCount)).toBe(0);
      expect(
        await page.evaluate(() => Reflect.get(window, '__descriptionExecuted')),
      ).toBeUndefined();
      expect(injectedRequests).toBe(0);
      expect(await text.evaluate((node) => node.scrollWidth <= node.clientWidth + 1)).toBe(true);
      await page.getByRole('button', { name: 'View less', exact: true }).click();
      expect(await text.textContent()).toBe(description);
    });
  }
}

async function startArtworkFrames(page: Page, id = 1) {
  await page.evaluate((itemId) => {
    const frames: { opacity: number; bridge: boolean; phase: string | null }[] = [];
    let stopped = false;
    Reflect.set(window, '__shelfArtworkFrames', {
      frames,
      stop: () => {
        stopped = true;
      },
    });
    const tick = () => {
      let opacity = 0;
      for (const image of document.querySelectorAll<HTMLImageElement>(
        `img[data-shelf-morph="cover-${itemId}"], [data-category-bridge-item="cover-${itemId}"] img`,
      )) {
        if (!image.complete || !image.naturalWidth) continue;
        const rect = image.getBoundingClientRect();
        if (!rect.width || !rect.height || rect.bottom <= 0 || rect.top >= innerHeight) continue;
        let alpha = 1;
        for (let node: HTMLElement | null = image; node; node = node.parentElement) {
          const style = getComputedStyle(node);
          if (style.display === 'none' || style.visibility === 'hidden') {
            alpha = 0;
            break;
          }
          alpha *= Number(style.opacity);
        }
        opacity = Math.max(opacity, alpha);
      }
      frames.push({
        opacity,
        bridge: Boolean(document.querySelector('[data-category-bridge]')),
        phase:
          document
            .querySelector('[data-shelves-workspace]')
            ?.getAttribute('data-transition-phase') || null,
      });
      if (!stopped) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }, id);
}
async function stopArtworkFrames(page: Page) {
  return page.evaluate(() => {
    const capture = Reflect.get(window, '__shelfArtworkFrames') as {
      frames: { opacity: number; bridge: boolean; phase: string | null }[];
      stop: () => void;
    };
    capture.stop();
    return capture.frames;
  });
}

for (const width of [1280, 390]) {
  test(`selected shelf artwork stays painted across lazy category handoff and return at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await mock(page);
    await page.route('https://example.com/kit-1.png', (route) =>
      route.fulfill({
        contentType: 'image/svg+xml',
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="200"><rect width="400" height="200" fill="orange"/></svg>',
      }),
    );
    let releaseCode = () => {};
    let releaseData = () => {};
    const codeGate = new Promise<void>((resolve) => {
      releaseCode = resolve;
    });
    const dataGate = new Promise<void>((resolve) => {
      releaseData = resolve;
    });
    await page.route(
      /(?:\/src\/pages\/collection_shelf\/category\.tsx|\/assets\/category-[^/]+\.js)(?:\?.*)?$/,
      async (route) => {
        await codeGate;
        await route.continue();
      },
    );
    await page.route('**/collection/shelves*', async (route) => {
      if (new URL(route.request().url()).searchParams.has('category')) await dataGate;
      await route.fallback();
    });
    try {
      await page.goto('/');
      await settledWorkspace(page);
      await expect
        .poll(() =>
          page
            .getByRole('img', { name: 'Kit 1', exact: true })
            .evaluate((img) => (img as HTMLImageElement).naturalWidth),
        )
        .toBe(400);
      await startArtworkFrames(page);
      await page.getByRole('link', { name: /View all \d+ Gunpla items/ }).click();
      await expect(page.locator('[data-category-bridge-item="cover-1"]')).toBeVisible();
      const ratio = await page.locator('[data-category-bridge-item="cover-1"]').evaluate((node) => {
        const rect = node.getBoundingClientRect();
        return rect.width / rect.height;
      });
      expect(ratio).toBeCloseTo(2, 1);
      await expect(
        page.locator('[data-scene-active="true"] [data-part-item="1"] [role="group"]'),
      ).toHaveCSS('visibility', 'hidden');
      await page.screenshot({ path: test.info().outputPath('category-moving.png') });
      await expect(
        page.locator('[data-scene-active="true"] [data-shelf-skeleton]'),
      ).not.toHaveCount(0);
      releaseCode();
      await settledWorkspace(page);
      await expect(page.locator('[data-category-bridge]')).toHaveCount(0);
      releaseData();
      await expect(page.getByRole('link', { name: 'Kit 12', exact: true })).toBeVisible();
      await page.evaluate(async () => {
        for (let i = 0; i < 3; i++)
          await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      });
      const entry = await stopArtworkFrames(page);
      expect(entry.some((frame) => frame.bridge)).toBe(true);
      expect(entry.filter((frame) => frame.opacity < 0.99)).toEqual([]);
      await startArtworkFrames(page);
      await page.getByRole('link', { name: 'Back to shelves' }).click();
      await settledWorkspace(page);
      const exit = await stopArtworkFrames(page);
      expect(exit.some((frame) => frame.bridge)).toBe(true);
      expect(exit.filter((frame) => frame.opacity < 0.99)).toEqual([]);
    } finally {
      releaseCode();
      releaseData();
    }
  });
}

test('stationary shared artwork completes the bridge and interrupted category navigation cleans up', async ({
  page,
}) => {
  await mock(page);
  await page.goto('/');
  await settledWorkspace(page);
  await page.evaluate(() => {
    const original = Element.prototype.getBoundingClientRect;
    const source = document
      .querySelector('img[data-shelf-morph="cover-1"]')!
      .getBoundingClientRect();
    Element.prototype.getBoundingClientRect = function () {
      if (
        this.matches('img[data-shelf-morph="cover-1"]') &&
        this.closest('[data-shelf-scene="/shelf/gunpla"]')
      )
        return new DOMRect(source.x, source.y, source.width, source.height);
      return original.call(this);
    };
    Reflect.set(window, '__restoreShelfBounds', () => {
      Element.prototype.getBoundingClientRect = original;
    });
  });
  await page.getByRole('link', { name: /View all \d+ Gunpla items/ }).click();
  await settledWorkspace(page);
  await expect(page.locator('[data-category-bridge]')).toHaveCount(0);
  await page.evaluate(() => Reflect.get(window, '__restoreShelfBounds')());
  await page.goBack();
  await page.goForward();
  await page.goBack();
  await settledWorkspace(page);
  await expect(page.locator('[data-category-bridge]')).toHaveCount(0);
  await expect(page.locator('[data-scene-active="true"]')).toHaveAttribute('data-shelf-scene', '/');
});

test('wrapped overview rows keep unclipped artwork and unbridged ledges on return', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await mock(page);
  await page.goto('/');
  await settledWorkspace(page);
  await page
    .locator('[data-shelf-scroll]')
    .first()
    .evaluate((row) => {
      if (row.scrollWidth > row.clientWidth)
        throw new Error('Unexpected horizontal shelf overflow');
    });
  await page.getByRole('link', { name: /View all \d+ Gunpla items/ }).click();
  const bridge = page.locator('[data-category-bridge-item="cover-1"]');
  await expect(bridge).toBeVisible();
  const clip = await bridge.evaluate((node) => getComputedStyle(node).clipPath);
  expect(clip).toMatch(/^inset/);
  expect(parseFloat(clip.match(/[\d.]+%/g)!.at(-1)!)).toBe(0);
  await settledWorkspace(page);
  await page.getByRole('link', { name: 'Back to shelves' }).click();
  await settledWorkspace(page);
  expect(
    await page
      .locator('[data-scene-active="true"] [data-shelf-scroll]')
      .first()
      .evaluate((row) => row.scrollLeft),
  ).toBe(0);
});

for (const width of [390, 1280]) {
  test(`Shelves headings receive focus without outlines at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await mock(page);
    await page.goto('/');
    const overview = page.getByRole('heading', { name: 'My Collection', exact: true });
    await expect(overview).toBeFocused();
    await expect(overview).toHaveCSS('outline-style', 'none');
    await page.reload();
    await expect(overview).toBeFocused();
    await expect(overview).toHaveCSS('outline-style', 'none');

    const viewAll = page.getByRole('link', { name: /View all \d+ Gunpla items/ });
    await page.keyboard.press('Tab');
    await viewAll.focus();
    await expect(viewAll).toHaveCSS('outline-style', 'solid');
    await page.keyboard.press('Enter');
    const category = page.getByRole('heading', { name: 'Gunpla', exact: true });
    await expect(category).toBeFocused();
    await expect(category).toHaveCSS('outline-style', 'none');
    const item = page.getByRole('link', { name: 'Kit 1', exact: true });
    await item.focus();
    await expect(item).toHaveCSS('outline-style', 'solid');
    await page.keyboard.press('Enter');
    await expect(page.getByText('Collection notes')).toBeVisible();
    const detail = page.getByRole('heading', { name: 'Kit 1', exact: true });
    await expect(detail).toBeFocused();
    await expect(detail).toHaveCSS('outline-style', 'none');
    await page.getByRole('link', { name: 'Back to Gunpla' }).press('Enter');
    await expect(item).toBeFocused();
    await expect(item).toHaveCSS('outline-style', 'solid');
  });
}

test('shelves links keep keyboard focus visible without leaving pointer outlines', async ({
  page,
}) => {
  await mock(page);
  await page.goto('/');
  await settledWorkspace(page);
  const viewAll = page.getByRole('link', { name: /View all \d+ Gunpla items/ });
  await page.keyboard.press('Tab');
  await viewAll.focus();
  await expect(viewAll).toHaveCSS('outline-style', 'solid');
  await expect(viewAll).toHaveCSS('outline-width', '2px');
  await page.keyboard.press('Enter');
  await settledWorkspace(page);
  const back = page.getByRole('link', { name: 'Back to shelves' });
  await back.focus();
  await expect(back).toHaveCSS('outline-style', 'solid');
  await page.keyboard.press('Enter');
  await settledWorkspace(page);
  await expect(viewAll).toBeFocused();
  await expect(viewAll).toHaveCSS('outline-style', 'solid');
  await viewAll.click();
  await settledWorkspace(page);
  await back.click();
  await settledWorkspace(page);
  await expect(viewAll).toBeFocused();
  await expect(viewAll).toHaveCSS('outline-style', 'none');
  const item = page.getByRole('link', { name: 'Kit 1', exact: true });
  await page.keyboard.press('Tab');
  await item.focus();
  await expect(item).toHaveCSS('outline-style', 'solid');
  await item.click();
  const outgoingItem = page.locator('[data-scene-departing="true"] [data-shelf-anchor="item-1"]');
  await expect(outgoingItem).toHaveCSS('outline-style', 'none');
  await settledWorkspace(page);
  await page.getByRole('link', { name: 'Back to shelves' }).click();
  await settledWorkspace(page);
  await expect(item).toBeFocused();
  await expect(item).toHaveCSS('outline-style', 'none');
});

async function mockThreeShelves(page: Page, withBacklog = false) {
  await mock(page);
  let figureRequests = 0;
  await page.route('**/collection/shelves*', (route) => {
    const category = new URL(route.request().url()).searchParams.get('category');
    if (category === 'figure') figureRequests++;
    const count = category ? 12 : 2;
    const data = envelope(
      Array.from({ length: count }, (_, index) => item(index + 1)),
      12,
    );
    data.data.figure_shelf = {
      id: 1,
      name: 'Figure',
      count: 12,
      items: Array.from({ length: count }, (_, index) => item(index + 101)),
    };
    data.data.other_model_kit_shelf = {
      id: 0,
      name: 'Other Model Kit',
      count: 12,
      items: Array.from({ length: count }, (_, index) => item(index + 201)),
    };
    if (withBacklog)
      data.data.backlog_shelf = {
        id: 3,
        name: 'Backlog',
        count: 1,
        items: [{ ...item(301), status: 1 }],
      };
    return route.fulfill({ json: data });
  });
  return () => figureRequests;
}
interface NeighborFrame {
  above: number;
  below: number;
  aboveOpacity: number;
  belowOpacity: number;
  artwork: { x: number; y: number; width: number; height: number } | null;
  summaryY: number;
}
async function startNeighborFrames(page: Page) {
  await page.evaluate(() => {
    const frames: NeighborFrame[] = [];
    let stopped = false;
    Reflect.set(window, '__neighborFrames', {
      frames,
      stop: () => {
        stopped = true;
      },
    });
    const tick = () => {
      const root = document.querySelector('[data-shelf-scene="/"]');
      const above = root?.querySelector('[data-scene-part="shelf"][data-part-category="gunpla"]');
      const below = root?.querySelector(
        '[data-scene-part="shelf"][data-part-category="other-model-kit"]',
      );
      const summary = root?.querySelector('[data-scene-part="summary"]');
      const art = document
        .querySelector('[data-category-bridge-item="cover-101"]')
        ?.getBoundingClientRect();
      if (above && below && summary) {
        const a = getComputedStyle(above),
          b = getComputedStyle(below);
        frames.push({
          above: new DOMMatrixReadOnly(a.transform).m42,
          below: new DOMMatrixReadOnly(b.transform).m42,
          aboveOpacity: Number(a.opacity),
          belowOpacity: Number(b.opacity),
          artwork: art ? { x: art.x, y: art.y, width: art.width, height: art.height } : null,
          summaryY: new DOMMatrixReadOnly(getComputedStyle(summary).transform).m42,
        });
      }
      if (!stopped) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}
async function assertNeighborSpread(page: Page, artwork = false, summary = false) {
  const frames = await page.evaluate(() => {
    const sample = Reflect.get(window, '__neighborFrames') as {
      frames: NeighborFrame[];
      stop: () => void;
    };
    sample.stop();
    return sample.frames;
  });
  if (
    !frames.some(
      (frame) => frame.above < -2 && frame.aboveOpacity > 0.01 && frame.aboveOpacity < 0.99,
    ) ||
    !frames.some(
      (frame) => frame.below > 2 && frame.belowOpacity > 0.01 && frame.belowOpacity < 0.99,
    )
  )
    await test.info().attach('neighbor-motion-frames', {
      body: JSON.stringify(frames),
      contentType: 'application/json',
    });
  expect(
    frames.some(
      (frame) => frame.above < -2 && frame.aboveOpacity > 0.01 && frame.aboveOpacity < 0.99,
    ),
    'shelf above the selected shelf must move upward while fading',
  ).toBe(true);
  expect(
    frames.some(
      (frame) => frame.below > 2 && frame.belowOpacity > 0.01 && frame.belowOpacity < 0.99,
    ),
    'shelf below the selected shelf must move downward while fading',
  ).toBe(true);
  if (artwork) {
    const positions = frames.flatMap((frame) => (frame.artwork ? [frame.artwork] : []));
    expect(positions.length).toBeGreaterThan(3);
    const changes = (['x', 'y', 'width', 'height'] as const).map(
      (dimension) =>
        Math.max(...positions.map((rect) => rect[dimension])) -
        Math.min(...positions.map((rect) => rect[dimension])),
    );
    expect(Math.max(...changes)).toBeGreaterThan(2);
  }
  if (summary)
    expect(
      Math.max(...frames.map((frame) => frame.summaryY)) -
        Math.min(...frames.map((frame) => frame.summaryY)),
    ).toBeGreaterThan(2);
}

for (const width of [1280, 390]) {
  for (const back of ['button', 'browser'] as const) {
    test(`scrolled neighboring shelves spread on five cached ${back} cycles at ${width}px`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 700 });
      const figureRequests = await mockThreeShelves(page, true);
      await page.goto('/');
      await settledWorkspace(page);
      await expect
        .poll(() =>
          page
            .locator('[data-scene-active="true"] img')
            .evaluateAll((images) =>
              images.every(
                (image) =>
                  (image as HTMLImageElement).complete &&
                  (image as HTMLImageElement).naturalWidth > 0,
              ),
            ),
        )
        .toBe(true);
      await page
        .locator('[data-scene-active="true"] section')
        .first()
        .evaluate((node) => Reflect.set(window, '__retainedReplayShelf', node));
      let generation = Number(
        await page.locator('[data-shelves-workspace]').getAttribute('data-transition-generation'),
      );
      for (let cycle = 0; cycle < 5; cycle++) {
        await page
          .locator('[data-shelf-scene="/"] [data-part-category="figure"]')
          .evaluate((node) => scrollTo(0, scrollY + node.getBoundingClientRect().top - 80));
        const position = await page.evaluate(() => scrollY);
        const below = page.locator(
          '[data-scene-active="true"] [data-scene-part="shelf"][data-part-category="other-model-kit"]',
        );
        expect(await below.evaluate((node) => node.getBoundingClientRect().top)).toBeLessThan(700);
        await startNeighborFrames(page);
        if (back === 'browser' && cycle > 0) await page.goForward();
        else await page.getByRole('link', { name: /View all \d+ Figures items/ }).click();
        await settledWorkspace(page);
        await assertNeighborSpread(page, true);
        const nextGeneration = Number(
          await page.locator('[data-shelves-workspace]').getAttribute('data-transition-generation'),
        );
        expect(nextGeneration).toBeGreaterThan(generation);
        generation = nextGeneration;
        await startNeighborFrames(page);
        if (back === 'browser') await page.goBack();
        else await page.getByRole('link', { name: 'Back to shelves' }).click();
        await settledWorkspace(page);
        await assertNeighborSpread(page, true);
        const returnedGeneration = Number(
          await page.locator('[data-shelves-workspace]').getAttribute('data-transition-generation'),
        );
        expect(returnedGeneration).toBeGreaterThan(generation);
        generation = returnedGeneration;
        expect(await page.evaluate(() => scrollY)).toBeCloseTo(position, 0);
        await expect(below).toHaveCSS('opacity', '1');
        await expect(page.locator('[data-category-bridge]')).toHaveCount(0);
      }
      // Unscrolled navigation may scroll the summary out of view before departure.
      await page.evaluate(() => scrollTo(0, 0));
      await startNeighborFrames(page);
      await page.getByRole('link', { name: /View all \d+ Figures items/ }).click();
      await settledWorkspace(page);
      await assertNeighborSpread(page);
      await page.getByRole('link', { name: 'Back to shelves' }).click();
      await settledWorkspace(page);
      expect(
        await page
          .locator('[data-scene-active="true"] section')
          .first()
          .evaluate((node) => node === Reflect.get(window, '__retainedReplayShelf')),
      ).toBe(true);
      expect(figureRequests()).toBe(1);
      await expect(page.locator('[data-category-bridge]')).toHaveCount(0);
    });
  }
}

test('quick scrolled Back and View All still spreads neighboring shelf groups', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 700 });
  await mockThreeShelves(page);
  await page.goto('/');
  await settledWorkspace(page);
  await page
    .locator('[data-shelf-scene="/"] [data-part-category="figure"]')
    .evaluate((node) => scrollTo(0, scrollY + node.getBoundingClientRect().top - 80));
  await page.getByRole('link', { name: /View all \d+ Figures items/ }).click();
  await settledWorkspace(page);
  // Dispatch within the browser so Playwright's stability waiting cannot finish the animation first.
  await page
    .locator('[data-scene-active="true"] [data-shelf-back]')
    .evaluate((node) => (node as HTMLAnchorElement).click());
  await expect(page.locator('[data-scene-active="true"]')).toHaveAttribute('data-shelf-scene', '/');
  await startNeighborFrames(page);
  await page
    .locator('[data-scene-active="true"] [data-shelf-anchor="category-figure"]')
    .evaluate((node) => (node as HTMLAnchorElement).click());
  await settledWorkspace(page);
  await assertNeighborSpread(page);
  await page.goBack();
  await settledWorkspace(page);
  await expect(page.locator('[data-category-bridge]')).toHaveCount(0);
});

test('an interrupted switch between categories keeps each ledge tied to its own shelf', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 1400 });
  await mockThreeShelves(page);
  await page.goto('/');
  await settledWorkspace(page);
  await page.getByRole('link', { name: /View all \d+ Gunpla items/ }).click();
  await settledWorkspace(page);
  await page
    .locator('[data-scene-active="true"] [data-shelf-back]')
    .evaluate((node) => (node as HTMLAnchorElement).click());
  await expect(page.locator('[data-scene-active="true"]')).toHaveAttribute('data-shelf-scene', '/');
  const expected = await page.evaluate(() => {
    const root = document.querySelector('[data-shelf-scene="/"]')!;
    const ledge = root.querySelector('[data-part-category="figure"] [data-scene-ledge]')!;
    const previous = document.querySelector(
      '[data-category-bridge="gunpla"] [data-category-bridge-item="ledge"]',
    )!;
    const expectedTop = ledge.getBoundingClientRect().top;
    const previousTop = previous.getBoundingClientRect().top;
    (root.querySelector('[data-shelf-anchor="category-figure"]') as HTMLAnchorElement).click();
    return { expectedTop, previousTop };
  });
  expect(Math.abs(expected.expectedTop - expected.previousTop)).toBeGreaterThan(50);
  const ledge = page.locator('[data-category-bridge="figure"] [data-category-bridge-item="ledge"]');
  await expect(ledge).toBeAttached();
  expect(await ledge.evaluate((node) => parseFloat(getComputedStyle(node).top))).toBeCloseTo(
    expected.expectedTop,
    0,
  );
  await settledWorkspace(page);
  await expect(page.locator('[data-category-bridge]')).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 1, name: 'Figures', exact: true })).toBeVisible();
});

async function recordCategorySpread(page: Page, selected: number, columns: number) {
  await page.evaluate(
    ({ selected, columns }) => {
      const column = (selected - 1) % columns;
      const neighbors = [
        ...(column > 0 ? [{ id: selected - 1, direction: 'left' }] : []),
        ...(column < columns - 1 ? [{ id: selected + 1, direction: 'right' }] : []),
        {
          id: selected > columns ? selected - columns : selected + columns,
          direction: selected > columns ? 'above' : 'below',
        },
      ];
      const frames: { direction: string; x: number; y: number; opacity: number }[][] = [];
      let stopped = false;
      Reflect.set(window, '__categorySpread', {
        frames,
        stop: () => {
          stopped = true;
        },
      });
      const tick = () => {
        const root = document.querySelector('[data-shelf-scene="/shelf/gunpla"]');
        frames.push(
          neighbors.map(({ id, direction }) => {
            const node = root!.querySelector(`[data-part-item="${id}"]`)!;
            const style = getComputedStyle(node),
              matrix = new DOMMatrixReadOnly(style.transform);
            return { direction, x: matrix.m41, y: matrix.m42, opacity: Number(style.opacity) };
          }),
        );
        if (!stopped) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    },
    { selected, columns },
  );
}
async function assertCategorySpread(page: Page) {
  const frames = await page.evaluate(() => {
    const capture = Reflect.get(window, '__categorySpread');
    capture.stop();
    return capture.frames as { direction: string; x: number; y: number; opacity: number }[][];
  });
  expect(frames.length).toBeGreaterThan(0);
  for (const [index, part] of frames[0].entries()) {
    expect(
      frames.some((parts) => {
        const frame = parts[index];
        const moving = frame.opacity > 0.01 && frame.opacity < 0.99;
        return (
          moving &&
          (part.direction === 'left'
            ? frame.x < -2
            : part.direction === 'right'
              ? frame.x > 2
              : part.direction === 'above'
                ? frame.y < -2
                : frame.y > 2)
        );
      }),
      `${part.direction} category neighbor must spread/regroup`,
    ).toBe(true);
  }
}

for (const width of [1280, 390]) {
  for (const back of ['button', 'browser'] as const) {
    test(`category items spread and regroup on first and deep cached rows with ${back} at ${width}px`, async ({
      page,
    }) => {
      test.setTimeout(60_000);
      await page.setViewportSize({ width, height: 1100 });
      await mock(page);
      await page.goto('/shelf/gunpla');
      await loadAll(page);
      await settledWorkspace(page);
      const columns = width === 390 ? 2 : 6;
      for (const selected of width === 390 ? [1, 23] : [3, 21]) {
        for (let cycle = 0; cycle < 2; cycle++) {
          const link = page.getByRole('link', { name: `Kit ${selected}`, exact: true });
          await link.evaluate((node) => node.scrollIntoView({ block: 'center' }));
          await recordCategorySpread(page, selected, columns);
          await link.click();
          await settledWorkspace(page);
          await assertCategorySpread(page);
          await recordCategorySpread(page, selected, columns);
          if (back === 'button') await page.getByRole('link', { name: 'Back to Gunpla' }).click();
          else await page.goBack();
          await settledWorkspace(page);
          await assertCategorySpread(page);
          await expect(link).toBeFocused();
          await expect(
            page.locator('[data-category-bridge], [data-shelf-morph-overlay]'),
          ).toHaveCount(0);
        }
      }
    });
  }
}

for (const count of [0, 1, 6, 7]) {
  test(`overview captions and preview limits reflect ${count} completed items`, async ({
    page,
  }) => {
    await mock(page);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.route('**/collection/shelves*', (route) => {
      const response = envelope(
        Array.from({ length: count }, (_, index) => item(index + 1)),
        count,
      );
      response.data.backlog_shelf = {
        id: 1,
        name: 'Backlog',
        count: 1,
        items: [{ ...item(99), status: 0 }],
      };
      return route.fulfill({ json: response });
    });
    await page.route('**/collection/statistics*', (route) =>
      route.fulfill({
        json: {
          data: {
            total_count: count + 1,
            completed_count: count,
            backlog_count: 1,
            limited_count: 0,
          },
        },
      }),
    );
    await page.goto('/');
    await settledWorkspace(page);
    const scene = page.locator('[data-scene-active="true"]');
    await expect(scene.getByRole('link', { name: /^Kit / })).toHaveCount(Math.min(count, 6));
    await expect(scene.getByRole('link', { name: /View all \d+ Gunpla items/ })).toHaveCount(
      count > 6 ? 1 : 0,
    );
    if (count > 6)
      await expect(scene.getByRole('link', { name: /View all \d+ Gunpla items/ })).toContainText(
        `View all ${count}`,
      );
    await expect(scene.getByRole('heading', { name: 'Gunpla', exact: true })).toHaveCount(
      count ? 1 : 0,
    );
    await expect(scene.getByRole('heading', { name: 'Backlog', exact: true })).toBeVisible();
    await expect(scene.getByText('Kit 99', { exact: true })).toBeVisible();
    await expect(scene.getByRole('link', { name: 'Kit 99', exact: true })).toHaveCount(0);
    for (const width of [1440, 1100, 820, 390]) {
      await page.setViewportSize({ width, height: 900 });
      const expectedColumns = width >= 1280 ? 6 : width >= 992 ? 4 : width >= 768 ? 3 : 2;
      await expect
        .poll(() =>
          scene
            .locator('[data-shelf-scroll]')
            .first()
            .evaluate((node) => getComputedStyle(node).gridTemplateColumns.split(' ').length),
        )
        .toBe(expectedColumns);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
      if (count) {
        const link = scene.getByRole('link', { name: 'Kit 1', exact: true });
        const placement = await link.evaluate((node) => {
          const caption = node
            .closest('[data-scene-part="box"]')!
            .querySelector('[data-scene-part="caption"] p')!
            .getBoundingClientRect();
          const image = node.querySelector('img')!.getBoundingClientRect();
          const ledge = node
            .closest('[data-shelf-scroll]')!
            .parentElement!.querySelector('[data-scene-ledge]')!
            .getBoundingClientRect();
          return {
            caption: caption.top,
            image: image.bottom,
            ledge: ledge.top,
            edge: ledge.bottom,
          };
        });
        expect(Math.abs(placement.image - placement.ledge)).toBeLessThanOrEqual(1.5);
        expect(placement.caption).toBeGreaterThanOrEqual(placement.edge + 6);
      }
    }
  });
}

for (const mode of ['delayed', 'cached', 'single', 'no-cover', 'empty'] as const) {
  test(`gallery initializes once with ${mode} data and preserves manual selection`, async ({
    page,
  }) => {
    await mock(page);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const record = {
      ...item(1),
      cover: mode === 'no-cover' || mode === 'empty' ? '' : item(1).cover,
      pictures:
        mode === 'single' || mode === 'empty'
          ? []
          : ['https://example.com/build.png', 'https://example.com/second.png'],
      built_at: '2026-08-06',
      description: 'Original personal note',
    };
    let release = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route(/\/collection\/1$/, async (route) => {
      if (mode === 'delayed') await gate;
      await route.fulfill({ json: { data: record } });
    });
    if (mode === 'cached') {
      await page.goto('/item/1/kit-1');
      await expect(page.getByText('2 / 3', { exact: true })).toBeVisible();
      await page.reload();
    } else await page.goto('/item/1/kit-1');
    if (mode === 'delayed') {
      await expect(page.getByText('Loading collection detail...', { exact: true })).toBeAttached();
      await expect(page.getByText('1 / 3', { exact: true })).toHaveCount(0);
      release();
    }
    await settledWorkspace(page);
    if (mode === 'empty') {
      await expect(page.getByText('No images available', { exact: true })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Next image', exact: true })).toHaveCount(0);
      return;
    }
    const initial = mode === 'single' ? '1 / 1' : mode === 'no-cover' ? '1 / 2' : '2 / 3';
    await expect(page.getByText(initial, { exact: true })).toBeVisible();
    await expect(page.getByText('Completed on', { exact: true })).toBeVisible();
    await expect(
      page.getByRole('button', {
        name: mode === 'single' ? 'Show box art' : 'Show photo 1',
        exact: true,
      }),
    ).toHaveAttribute('aria-pressed', 'true');
    if (mode === 'single') return;
    const first = page.locator('[data-gallery-thumbnails] button').first();
    await first.click();
    await expect(first).toHaveAttribute('aria-pressed', 'true');
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(first).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('link', { name: 'Back to shelves', exact: true }).click();
    await settledWorkspace(page);
    await page.goBack();
    await settledWorkspace(page);
    await expect(
      page.locator('[data-scene-active="true"] [data-gallery-thumbnails] button').first(),
    ).toHaveAttribute('aria-pressed', 'true');
  });
}

test('gallery restores image identity after reordering and clamps a removed selection', async ({
  page,
}) => {
  await mock(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  let pictures = ['https://example.com/build.png', 'https://example.com/second.png'];
  await page.route(/\/collection\/1$/, (route) =>
    route.fulfill({ json: { data: { ...item(1), pictures } } }),
  );
  await page.goto('/item/1/kit-1');
  await page.getByRole('button', { name: 'Show photo 2', exact: true }).click();
  await expect(page.getByText('3 / 3', { exact: true })).toBeVisible();
  pictures = [pictures[1], pictures[0]];
  await page.evaluate(() => localStorage.removeItem('v2:collection_1'));
  await page.reload();
  await expect(page.getByText('2 / 3', { exact: true })).toBeVisible();
  await expect(page.locator('[data-gallery-current-image]')).toHaveAttribute('src', /second\.png/);
  pictures = [];
  await page.evaluate(() => localStorage.removeItem('v2:collection_1'));
  await page.reload();
  await expect(page.getByText('1 / 1', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Show box art', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.getByRole('button', { name: 'Next image', exact: true })).toHaveCount(0);
});

for (const category of ['figure', 'other-model-kit'] as const) {
  test(`non-Gunpla ${category} captions omit grade and scale on overview and category shelves`, async ({
    page,
  }) => {
    await mock(page);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const records = [
      {
        ...item(101),
        type: {
          ...item(101).type,
          name: category === 'figure' ? 'Figure' : 'Other Model Kit',
          scale: 'Unknown Scale',
          grade: { id: 0, name: 'No Grade', short_name: 'NG' },
        },
      },
      {
        ...item(102),
        type: {
          ...item(102).type,
          name: category === 'figure' ? 'Figure' : 'Other Model Kit',
          scale: '1/7',
        },
      },
    ];
    await page.route('**/collection/shelves*', (route) => {
      const response = envelope();
      response.data[category === 'figure' ? 'figure_shelf' : 'other_model_kit_shelf'] = {
        id: 1,
        name: records[0].type.name,
        count: 7,
        items: records,
      };
      response.data.backlog_shelf = {
        id: 3,
        name: 'Backlog',
        count: 2,
        items: [
          { ...records[0], id: 201, title: 'Backlog figure', status: 0 },
          { ...item(202), title: 'Backlog Gunpla', status: 0 },
        ],
      };
      return route.fulfill({ json: response });
    });
    await page.goto('/');
    await settledWorkspace(page);
    const root = page.locator('[data-scene-active="true"]');
    for (const id of [101, 102, 201]) {
      await expect(
        root.locator(`[data-part-item="${id}"] [data-scene-part="caption"] p`),
      ).toHaveCount(1);
    }
    await expect(root.locator('[data-part-item="1"] [data-scene-part="caption"]')).toContainText(
      'HG \u00b7 1/144',
    );
    await expect(root.locator('[data-part-item="202"] [data-scene-part="caption"]')).toContainText(
      'HG \u00b7 1/144',
    );
    await root
      .getByRole('link', {
        name: new RegExp(
          `View all 7 ${category === 'figure' ? 'Figures' : 'Other Model Kits'} items`,
        ),
      })
      .click();
    await settledWorkspace(page);
    for (const id of [101, 102]) {
      await expect(
        page.locator(
          `[data-scene-active="true"] [data-part-item="${id}"] [data-scene-part="caption"] p`,
        ),
      ).toHaveCount(1);
    }
  });
}

for (const scale of [undefined, '', ' Unknown Scale ', 'unknown scale', '1/144', 'Non-scale']) {
  test(`detail scale presentation handles ${JSON.stringify(scale)}`, async ({ page }) => {
    await mock(page);
    await page.route(/\/collection\/1$/, (route) =>
      route.fulfill({
        json: {
          data: {
            ...item(1),
            type: {
              ...item(1).type,
              name: 'Other Model Kit',
              scale,
              grade: { id: 0, name: 'No Grade', short_name: 'NG' },
            },
            built_at: '2026-08-06',
            manufacturer: { id: 1, name: 'Bandai' },
          },
        },
      }),
    );
    await page.goto('/item/1/kit-1');
    await settledWorkspace(page);
    const known = scale === '1/144' || scale === 'Non-scale';
    const info = page.locator('[data-detail-information]');
    await expect(info.getByText('Scale', { exact: true })).toHaveCount(known ? 1 : 0);
    await expect(info.getByText(/unknown scale/i)).toHaveCount(0);
    if (known) await expect(info.getByText(scale!, { exact: true })).toHaveCount(2);
    await expect(info.getByText('Completed on', { exact: true })).toBeVisible();
    await expect(info.getByText('Bandai', { exact: true })).toBeVisible();
  });
}

for (const width of [1440, 390]) {
  test(`category morph fades captions without scaling and retains a single artwork owner at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 1100 });
    await mock(page);
    await page.goto('/');
    await settledWorkspace(page);
    await page
      .getByRole('link', { name: 'Kit 1', exact: true })
      .locator('img')
      .evaluate((node) => (node as HTMLImageElement).decode());
    for (const direction of ['forward', 'back']) {
      await page.evaluate(() => {
        const frames: {
          ownerCount: number;
          ledges: { opacity: number; hidden: boolean }[];
          captions: { opacity: number; hidden: boolean; scale: number }[];
        }[] = [];
        let stopped = false;
        Reflect.set(window, '__categoryCaptionFrames', {
          frames,
          stop: () => {
            stopped = true;
          },
        });
        const painted = (node: Element) => {
          for (let current: Element | null = node; current; current = current.parentElement) {
            const style = getComputedStyle(current);
            if (
              style.display === 'none' ||
              style.visibility === 'hidden' ||
              Number(style.opacity) < 0.01
            )
              return false;
          }
          const rect = node.getBoundingClientRect();
          return rect.width > 0 && rect.height > 0 && rect.bottom > 0 && rect.top < innerHeight;
        };
        const sample = () => {
          frames.push({
            ownerCount: Array.from(
              document.querySelectorAll(
                'img[data-shelf-morph="cover-1"], [data-category-bridge-item="cover-1"] img',
              ),
            ).filter(painted).length,
            ledges: Array.from(
              document.querySelectorAll(
                '[data-shelf-scene="/"] [data-scene-ledge]:not([data-shelf-leading-ledge])',
              ),
            ).map((node) => ({
              opacity: Number(getComputedStyle(node).opacity),
              hidden: getComputedStyle(node).visibility === 'hidden',
            })),
            captions: Array.from(
              document.querySelectorAll('[data-part-item="1"] [data-scene-part="caption"]'),
            ).map((node) => {
              const style = getComputedStyle(node),
                matrix = new DOMMatrixReadOnly(style.transform);
              return {
                opacity: Number(style.opacity),
                hidden: style.visibility === 'hidden',
                scale: matrix.a,
              };
            }),
          });
          if (!stopped) requestAnimationFrame(sample);
        };
        requestAnimationFrame(sample);
      });
      if (direction === 'forward')
        await page.getByRole('link', { name: /View all \d+ Gunpla items/ }).click();
      else await page.getByRole('link', { name: 'Back to shelves', exact: true }).click();
      await settledWorkspace(page);
      const frames = await page.evaluate(() => {
        const capture = Reflect.get(window, '__categoryCaptionFrames');
        capture.stop();
        return capture.frames as {
          ownerCount: number;
          ledges: { opacity: number; hidden: boolean }[];
          captions: { opacity: number; hidden: boolean; scale: number }[];
        }[];
      });
      expect(
        frames.every((frame) => frame.ownerCount === 1),
        JSON.stringify(frames),
      ).toBe(true);
      if (width === 390) {
        const ledges = frames.flatMap((frame) => frame.ledges);
        expect(
          ledges.some((ledge) => !ledge.hidden && ledge.opacity > 0.01 && ledge.opacity < 0.99),
        ).toBe(true);
      }
      const captions = frames.flatMap((frame) => frame.captions);
      expect(captions.some((caption) => caption.opacity > 0.01 && caption.opacity < 0.99)).toBe(
        true,
      );
      expect(captions.every((caption) => !caption.hidden && caption.scale === 1)).toBe(true);
    }
  });
}

test('resizing an active category morph settles the responsive destination and removes bridges', async ({
  page,
}) => {
  await mock(page);
  await page.goto('/');
  await settledWorkspace(page);
  await page.getByRole('link', { name: /View all \d+ Gunpla items/ }).click();
  await expect(page.locator('[data-category-bridge]')).toBeAttached();
  await page.setViewportSize({ width: 390, height: 844 });
  await settledWorkspace(page);
  await expect(page.locator('[data-category-bridge]')).toHaveCount(0);
  await expect(page.locator('[data-scene-active="true"]')).toHaveCount(1);
  await expect(page.getByRole('heading', { name: 'Gunpla', exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.goBack();
  await settledWorkspace(page);
  await expect(page.getByRole('link', { name: /View all \d+ Gunpla items/ })).toBeFocused();
});

test('resize during category bridge decoding releases stale work', async ({ page }) => {
  await mock(page);
  await page.goto('/');
  await settledWorkspace(page);
  await page.evaluate(() => {
    const decode = HTMLImageElement.prototype.decode;
    const release: (() => void)[] = [];
    Reflect.set(window, '__releaseCategoryDecode', () => release.forEach((resolve) => resolve()));
    HTMLImageElement.prototype.decode = async function () {
      await decode.call(this);
      if (this.closest('[data-category-bridge]'))
        await new Promise<void>((resolve) => release.push(resolve));
    };
  });
  await page.getByRole('link', { name: /View all \d+ Gunpla items/ }).click();
  await expect(page.locator('[data-category-bridge]')).toHaveCSS('visibility', 'hidden');
  await page.setViewportSize({ width: 390, height: 844 });
  await settledWorkspace(page);
  await page.evaluate(() => Reflect.get(window, '__releaseCategoryDecode')());
  await expect(page.locator('[data-category-bridge]')).toHaveCount(0);
  await expect(page.locator('[data-scene-active="true"]')).toHaveCount(1);
  await expect(page.getByRole('heading', { name: 'Gunpla', exact: true })).toBeVisible();
});

for (const width of [390, 820, 1100, 1700]) {
  test(`Shelves routes share container edges and gutters at ${width}px`, async ({ page }) => {
    await mock(page);
    await mockMixedArtwork(page);
    await page.setViewportSize({ width, height: 1000 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const main = page.getByRole('main');
    const checkView = async (name: string) => {
      await expect(main).toHaveCount(1);
      await expect(main.getByRole('heading', { level: 1, name, exact: true })).toBeVisible();
      await expect
        .poll(() =>
          main.locator('a:visible, button:visible').evaluateAll((controls) =>
            controls.flatMap((control) => {
              const rect = control.getBoundingClientRect();
              return rect.width < 44 || rect.height < 44
                ? [control.getAttribute('aria-label') || control.textContent]
                : [];
            }),
          ),
        )
        .toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    };
    await page.goto('/');
    await settledWorkspace(page);
    await checkView('My Collection');
    const bounds = () =>
      page.locator('[data-scene-active="true"] [data-shelf-container]').evaluate((node) => {
        const rect = node.getBoundingClientRect(),
          style = getComputedStyle(node);
        return {
          left: rect.left,
          right: rect.right,
          width: rect.width,
          paddingLeft: style.paddingLeft,
          paddingRight: style.paddingRight,
        };
      });
    const overview = await bounds();
    expect(overview.width).toBe(Math.min(width, 1440));
    expect(overview.paddingLeft).toBe(width < 768 ? '16px' : width < 992 ? '24px' : '32px');
    await page.getByRole('link', { name: /View all \d+ Gunpla items/ }).click();
    await settledWorkspace(page);
    await expect.poll(bounds).toEqual(overview);
    await checkView('Gunpla');
    await expect(main.getByRole('searchbox', { includeHidden: true })).toHaveCount(0);
    const current = main
      .getByRole('navigation', { name: 'Shelf categories' })
      .locator('[aria-current="page"]');
    await expect(current).toHaveCSS('border-bottom-left-radius', '0px');
    await expect(current).toHaveCSS('border-bottom-right-radius', '0px');
    await page.getByRole('link', { name: 'Kit 1', exact: true }).click();
    await settledWorkspace(page);
    await expect.poll(bounds).toEqual(overview);
    await expect(
      page.locator('[data-scene-active="true"] [data-gallery-thumbnails]'),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: /thumbnails/i })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Previous image', exact: true })).toHaveCount(1);
    await expect(page.getByRole('button', { name: 'Next image', exact: true })).toHaveCount(1);
    await checkView('Kit 1');
    const stage = main.locator('[data-gallery-item]');
    expect(await stage.evaluate((node) => getComputedStyle(node, '::after').borderTopWidth)).toBe(
      '0px',
    );
    const alphas = await stage.getByRole('button').evaluateAll((arrows) => {
      // Resolve computed rgba() and color-mix() results without relying on CSS serialization.
      const pixel = document.createElement('canvas').getContext('2d')!;
      return arrows.map((arrow) => {
        pixel.clearRect(0, 0, 1, 1);
        pixel.fillStyle = getComputedStyle(arrow).backgroundColor;
        pixel.fillRect(0, 0, 1, 1);
        return pixel.getImageData(0, 0, 1, 1).data[3] / 255;
      });
    });
    expect(alphas).toHaveLength(2);
    for (const alpha of alphas) {
      expect(alpha).toBeGreaterThan(0);
      expect(alpha).toBeLessThan(0.75);
    }
  });
}

for (const reduced of [false, true]) {
  test(`gallery changes immediately while a selected image is pending with reduced motion ${reduced}`, async ({
    page,
  }) => {
    await mock(page);
    if (reduced) await page.emulateMedia({ reducedMotion: 'reduce' });
    const photos = [1, 2, 3].map((id) => `https://example.com/image/upload/photo-${id}.png`);
    await page.route(/\/collection\/1$/, (route) =>
      route.fulfill({ json: { data: { ...item(1), pictures: photos } } }),
    );
    let release = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    let requested = 0;
    await page.route('**/w_1280*/photo-2.png', async (route) => {
      requested++;
      await gate;
      await route.fulfill({ path: 'public/favicon.png' }).catch(() => undefined);
    });
    await page.goto('/item/1/kit-1');
    await settledWorkspace(page);
    await expect(page.locator('[data-gallery-current-image]')).toBeVisible();
    try {
      await page.getByRole('button', { name: 'Next image', exact: true }).click();
      await expect(page.getByText('3 / 4', { exact: true })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Show photo 2', exact: true })).toHaveAttribute(
        'aria-pressed',
        'true',
      );
      await expect.poll(() => requested).toBe(1);
      const current = page.locator('[data-gallery-layer="current"]');
      await expect(current.locator('img')).toHaveAttribute('src', /w_1280.*photo-2/);
      await expect(current.locator('img')).toHaveCSS('visibility', 'hidden');
      await expect(page.locator('[data-gallery-layer="outgoing"]')).toHaveCount(0);
      await expect(page.locator('[data-gallery-current-image]')).toHaveCount(0);
      release();
      await expect(page.locator('[data-gallery-current-image]')).toHaveAttribute('src', /photo-2/);
      await expect(page.locator('[data-gallery-current-image]')).toBeVisible();
      expect(requested).toBe(1);
    } finally {
      release();
    }
  });
}

test('rapid gallery changes discard old layers and ignore late image completion', async ({
  page,
}) => {
  await mock(page);
  await page.route(/\/collection\/1$/, (route) =>
    route.fulfill({
      json: {
        data: {
          ...item(1),
          pictures: [1, 2, 3].map((id) => `https://example.com/image/upload/rapid-${id}.png`),
        },
      },
    }),
  );
  let release = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/w_1280*/rapid-2.png', async (route) => {
    await gate;
    await route.fulfill({ path: 'public/favicon.png' }).catch(() => undefined);
  });
  await page.goto('/item/1/kit-1');
  await settledWorkspace(page);
  try {
    await page.getByRole('button', { name: 'Next image', exact: true }).click();
    await page.getByRole('button', { name: 'Next image', exact: true }).click();
    await expect(page.getByText('4 / 4', { exact: true })).toBeVisible();
    expect(await page.locator('[data-gallery-layer]').count()).toBeLessThanOrEqual(2);
    await expect(page.locator('[data-gallery-current-image]')).toHaveAttribute('src', /rapid-3/);
    release();
    await expect(page.locator('[data-gallery-layer="outgoing"]')).toHaveCount(0);
    await expect(page.locator('[data-gallery-current-image]')).toHaveAttribute('src', /rapid-3/);
    await page.getByRole('button', { name: 'Next image', exact: true }).click();
    await expect(page.getByText('1 / 4', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Previous image', exact: true }).click();
    await expect(page.getByText('4 / 4', { exact: true })).toBeVisible();
  } finally {
    release();
  }
});

test('enabling reduced motion during a gallery slide removes the outgoing layer', async ({
  page,
}) => {
  await mock(page);
  await page.goto('/item/1/kit-1');
  await settledWorkspace(page);
  await expect(page.getByRole('img', { name: 'Kit 1 - Photo 1', exact: true })).toBeVisible();
  const outgoingCount = await page
    .getByRole('button', { name: 'Show box art', exact: true })
    .evaluate(
      (node) =>
        new Promise<number>((resolve) => {
          const observer = new MutationObserver(() => {
            const count = document.querySelectorAll('[data-gallery-layer="outgoing"]').length;
            if (count) {
              observer.disconnect();
              resolve(count);
            }
          });
          observer.observe(document.body, { childList: true, subtree: true, attributes: true });
          (node as HTMLButtonElement).click();
        }),
    );
  expect(outgoingCount).toBe(1);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(page.locator('[data-gallery-layer="outgoing"]')).toHaveCount(0);
  await expect(page.locator('[data-gallery-current-image]')).toHaveAttribute(
    'alt',
    'Kit 1 - Box art',
  );
});

test('returning to a category while the selected image is pending preserves navigation and focus', async ({
  page,
}) => {
  await mock(page);
  await page.route(/\/collection\/1$/, (route) =>
    route.fulfill({
      json: {
        data: {
          ...item(1),
          pictures: [
            'https://example.com/ready.png',
            'https://example.com/image/upload/pending.png',
          ],
        },
      },
    }),
  );
  let release = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/w_1280*/pending.png', async (route) => {
    await gate;
    await route.fulfill({ path: 'public/favicon.png' }).catch(() => undefined);
  });
  await page.goto('/shelf/gunpla');
  await settledWorkspace(page);
  const link = page.getByRole('link', { name: 'Kit 1', exact: true });
  await link.click();
  await settledWorkspace(page);
  try {
    await page.getByRole('button', { name: 'Next image', exact: true }).click();
    await expect(page.getByText('3 / 3', { exact: true })).toBeVisible();
    await page.getByRole('link', { name: 'Back to Gunpla', exact: true }).click();
    await settledWorkspace(page);
    await expect(link).toBeFocused();
    await expect(page.locator('[data-shelf-morph-overlay], [data-shelf-morph-blend]')).toHaveCount(
      0,
    );
    await recordCoverMovement(page);
    await link.click();
    await settledWorkspace(page);
    await assertCoverMovement(page);
    await expect(page.getByText('3 / 3', { exact: true })).toBeVisible();
    await expect(page.locator('[data-gallery-layer="current"] img')).toHaveCSS(
      'visibility',
      'hidden',
    );
    await expect(page.locator('[data-shelf-morph-overlay]')).toHaveCount(0);
    release();
    await expect(page.locator('[data-gallery-current-image]')).toHaveAttribute('src', /pending/);
    await page.getByRole('link', { name: 'Back to Gunpla', exact: true }).click();
    await settledWorkspace(page);
    await expect(page.getByRole('heading', { name: 'Gunpla', exact: true })).toBeVisible();
    await expect(page.locator('[data-scene-active="true"]')).toHaveCount(1);
  } finally {
    release();
  }
});

for (const width of [390, 1280]) {
  for (const origin of ['/', '/shelf/gunpla']) {
    test(`only painted box art opens details from ${origin} at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await mock(page);
      await page.route('https://example.com/**', (route) => {
        const portrait = route.request().url().endsWith('/kit-2.png');
        return route.fulfill({
          contentType: 'image/svg+xml',
          body: `<svg xmlns="http://www.w3.org/2000/svg" width="${portrait ? 100 : 300}" height="${portrait ? 300 : 100}"><rect width="100%" height="100%" fill="#a84935"/></svg>`,
        });
      });
      await page.goto(origin);
      await settledWorkspace(page);
      for (const id of [1, 2]) {
        const link = page.getByRole('link', { name: `Kit ${id}`, exact: true });
        await link.scrollIntoViewIfNeeded();
        await link.locator('img').evaluate((node) => (node as HTMLImageElement).decode());
        const geometry = await link.evaluate((node) => {
          const link = node.getBoundingClientRect();
          const card = node.querySelector('[role="group"]')!.getBoundingClientRect();
          const cell = node.closest('[data-part-item]')!.getBoundingClientRect();
          const image = node.querySelector('img')!.getBoundingClientRect();
          return {
            link: { left: link.left, top: link.top, width: link.width, height: link.height },
            card: { left: card.left, top: card.top, width: card.width, height: card.height },
            image: { width: image.width, height: image.height },
            cell: { left: cell.left, right: cell.right, top: cell.top },
          };
        });
        expect(geometry.link).toEqual(geometry.card);
        expect(Math.abs(geometry.link.width - geometry.image.width)).toBeLessThanOrEqual(2.1);
        expect(Math.abs(geometry.link.height - geometry.image.height)).toBeLessThanOrEqual(2.1);
        const blankPoints = [];
        if (geometry.link.top - geometry.cell.top > 16) {
          blankPoints.push({
            x: geometry.link.left + geometry.link.width / 2,
            y: geometry.link.top - 12,
          });
        }
        if (geometry.cell.right - geometry.link.left - geometry.link.width > 12) {
          blankPoints.push({
            x: geometry.cell.right - 4,
            y: geometry.link.top + geometry.link.height / 2,
          });
        }
        for (const point of blankPoints) {
          expect(
            await page.evaluate(
              ({ x, y }) => Boolean(document.elementFromPoint(x, y)?.closest('a')),
              point,
            ),
          ).toBe(false);
          await page.mouse.click(point.x, point.y);
          await expect(page).toHaveURL(new RegExp(`${origin}$`));
        }
        const caption = page.locator(
          `[data-scene-active="true"] [data-part-item="${id}"] [data-scene-part="caption"]`,
        );
        await expect(caption.locator('a')).toHaveCount(0);
        await caption.click({ position: { x: 8, y: width === 390 ? 36 : 40 } });
        await expect(page).toHaveURL(new RegExp(`${origin}$`));
        const restingEntry = await link.evaluate((node) => ({
          key: history.state.key || 'default',
          offset:
            node.parentElement!.getBoundingClientRect().bottom - (node as HTMLElement).offsetHeight,
          scroll: scrollY,
        }));
        await link.hover();
        await expect
          .poll(() =>
            link.evaluate((node) => new DOMMatrixReadOnly(getComputedStyle(node).transform).m42),
          )
          .toBeCloseTo(-2, 1);
        await link.click();
        const savedOffset = await page.evaluate(
          (key) => JSON.parse(sessionStorage.getItem(`shelves:entry:${key}`)!).data.offset,
          restingEntry.key,
        );
        expect(savedOffset).toBeCloseTo(restingEntry.offset, 0);
        await expect(page).toHaveURL(new RegExp(`/item/${id}/`));
        await settledWorkspace(page);
        await page.goBack();
        await settledWorkspace(page);
        await expect(link).toBeFocused();
        expect(await page.evaluate(() => scrollY)).toBeCloseTo(restingEntry.scroll, 0);
      }
      const first = page.getByRole('link', { name: 'Kit 1', exact: true });
      await page.keyboard.press('Tab');
      await first.focus();
      await expect(first).toHaveCSS('outline-style', 'solid');
      await page.keyboard.press('Enter');
      await expect(page).toHaveURL(/\/item\/1\//);
      await settledWorkspace(page);
    });
  }
}

for (const width of [390, 1280]) {
  test(`compact shelves preserve long captions and row clearance at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 1100 });
    await mock(page);
    await page.route('**/collection/shelves*', (route) => {
      const response = envelope(
        Array.from({ length: 12 }, (_, i) => ({
          ...item(i + 1),
          title: i === 0 ? 'Kit 1' : `Kit ${i + 1} with a long title that fills two caption lines`,
        })),
      );
      if (!new URL(route.request().url()).searchParams.has('category')) {
        response.data.figure_shelf = {
          id: 1,
          name: 'Figure',
          count: 1,
          items: [{ ...item(100), type: { ...item(100).type, name: 'Figure' } }],
        };
      }
      return route.fulfill({ json: response });
    });
    await page.route('https://example.com/**', (route) =>
      route.fulfill({
        contentType: 'image/svg+xml',
        body: `<svg xmlns="http://www.w3.org/2000/svg" width="${route.request().url().endsWith('/kit-2.png') ? 100 : 300}" height="100"><rect width="100%" height="100%" fill="#a84935"/></svg>`,
      }),
    );
    await page.goto('/');
    await settledWorkspace(page);
    const overviewSpacing = await page
      .locator('[data-scene-active="true"] [data-scene-part="shelf"]')
      .evaluateAll((nodes) => {
        const first = nodes[0].getBoundingClientRect();
        const second = nodes[1].getBoundingClientRect();
        const rows = nodes[0].querySelectorAll('[data-shelf-scroll]');
        return {
          sectionGap: second.top - first.bottom,
          rowGap:
            rows.length > 1
              ? rows[1].parentElement!.getBoundingClientRect().top -
                rows[0].parentElement!.getBoundingClientRect().bottom
              : null,
        };
      });
    expect(overviewSpacing.sectionGap).toBe(width === 390 ? 20 : 24);
    if (width === 390) expect(overviewSpacing.rowGap).toBe(12);
    await page.getByRole('link', { name: /View all \d+ Gunpla items/ }).click();
    await settledWorkspace(page);
    const layout = await page
      .locator('[data-scene-active="true"] [data-shelf-scroll]')
      .evaluateAll((rows) => {
        const firstRow = rows[0].parentElement!.getBoundingClientRect();
        const nextRow = rows[1].parentElement!.getBoundingClientRect();
        const artworkClearance = rows.map((row) => {
          const slots = Array.from(row.querySelectorAll('[data-shelf-artwork-slot]'));
          const cards = Array.from(row.querySelectorAll('[role="group"]'));
          const captions = Array.from(row.querySelectorAll('[data-scene-part="caption"]'));
          const gradeTops = captions.map(
            (caption) => caption.lastElementChild!.getBoundingClientRect().top,
          );
          const tallest = Math.max(...cards.map((card) => card.getBoundingClientRect().height));
          const slotHeight = slots[0].getBoundingClientRect().height;
          const ledge = row
            .parentElement!.querySelector('[data-scene-ledge]')!
            .getBoundingClientRect();
          return {
            unused: slotHeight - tallest,
            gradeOffset: Math.max(...gradeTops) - Math.min(...gradeTops),
            titleOffsets: captions.map((caption, index) =>
              Math.abs(
                caption.firstElementChild!.getBoundingClientRect().left -
                  cards[index].getBoundingClientRect().left,
              ),
            ),
            baselines: cards.map((card) =>
              Math.abs(card.getBoundingClientRect().bottom - ledge.top),
            ),
          };
        });
        return {
          gap: nextRow.top - firstRow.bottom,
          artworkClearance,
          captions: Array.from(
            document.querySelectorAll('[data-scene-active="true"] [data-scene-part="caption"]'),
          ).map((caption) => {
            const rect = caption.getBoundingClientRect();
            const last = caption.lastElementChild!.getBoundingClientRect();
            return {
              height: rect.height,
              padding: getComputedStyle(caption).paddingTop,
              remaining: rect.bottom - last.bottom,
            };
          }),
        };
      });
    expect(layout.gap).toBe(16);
    for (const row of layout.artworkClearance) {
      expect(Math.abs(row.unused)).toBeLessThan(1);
      expect(row.gradeOffset).toBeLessThan(1);
      for (const distance of row.titleOffsets) expect(distance).toBeLessThan(1);
      for (const distance of row.baselines) expect(distance).toBeLessThan(1);
    }
    for (const caption of layout.captions) {
      expect(caption.height).toBe(104);
      expect(caption.padding).toBe(width === 390 ? '30px' : '34px');
      expect(caption.remaining).toBeGreaterThanOrEqual(0);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  });
}

test('legacy shelf bookmarks replace the history entry and preserve query and fragment', async ({
  page,
}) => {
  await mock(page);
  await page.goto('/admin/login');
  for (const [oldPath, newPath] of [
    ['/shelves', '/'],
    ['/shelves/category/gunpla', '/shelf/gunpla'],
    ['/shelves/collection/1', '/item/1'],
    ['/shelves/collection/1/kit-1', '/item/1/kit-1'],
  ]) {
    await page.goto(oldPath + '?ref=bookmark#saved');
    await expect(page).toHaveURL(new URL(newPath + '?ref=bookmark#saved', page.url()).href);
    await page.goBack();
    await expect(page).toHaveURL(/\/admin\/login$/);
  }
});

test('home routes tracking URLs to Shelves and classic filter bookmarks to Classic', async ({
  page,
}) => {
  await mock(page);
  await mockClassic(page);
  await page.goto('/?utm_source=share#saved');
  await expect(page.getByRole('button', { name: 'Switch to Classic View' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Switch to Classic View' })).toBeVisible();
  await page.goto('/?sortby=name&limit=10&utm_source=share#saved');
  await expect(page).toHaveURL(/\/classic\?sortby=name&limit=10&utm_source=share#saved$/);
  await expect(page.getByRole('button', { name: 'Switch to Shelves View' })).toBeVisible();
});
