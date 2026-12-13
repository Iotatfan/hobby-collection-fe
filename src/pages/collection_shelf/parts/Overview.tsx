import { Box, Text } from '@chakra-ui/react';
import { Clock } from 'lucide-react';
import type { ICollectionShelf } from '@/libs/collection/collection';
import StatisticsSection from '@/pages/collection_list/parts/StatisticsSection';
import { categories, isCategory } from '../helpers/categories';
import Shelf from './Shelf';

export function OverviewSummary() {
  return (
    <>
      <Text as="h1" tabIndex={-1} color="shelves.text" textStyle="shelfPageTitle">
        My Collection
      </Text>
      <Text color="shelves.muted" textStyle="metadata" mt={1}>
        Gunpla, figures &amp; model kits
      </Text>
      <StatisticsSection variant="dark" />
    </>
  );
}

export function OverviewShelves({ shelves }: { shelves: ICollectionShelf | null }) {
  const rows = shelves
    ? [
        ...Object.entries(categories).map(([slug, config]) => ({
          category: isCategory(slug) ? slug : undefined,
          shelf: shelves[config.key],
          icon: config.icon,
          accent: config.accent,
        })),
        { category: undefined, shelf: shelves.backlog_shelf, icon: Clock, accent: 'shelves.amber' },
      ].filter(({ shelf }) => shelf?.items?.length)
    : [];

  if (!rows.length) return <Text color="whiteAlpha.800">No shelf items found.</Text>;

  return (
    <Box display="flex" flexDirection="column" gap={{ base: 5, md: 6 }}>
      {rows.map((row, index) => (
        <Shelf key={row.category ?? 'backlog'} order={index} {...row} />
      ))}
    </Box>
  );
}
