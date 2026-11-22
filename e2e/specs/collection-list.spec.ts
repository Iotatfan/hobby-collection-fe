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

  await page.goto('/');
  await expect(page.getByText('First item')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Next' })).toBeDisabled();
});

test('persists filter changes in the URL', async ({ page }) => {
  await page.route('**/collection?*', async (route) => {
    await route.fulfill({ json: { data: { collections: [] } } });
  });

  await page.goto('/');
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

    await page.goto('/');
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
    await page.goto('/');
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
