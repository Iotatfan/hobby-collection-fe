import { memo } from 'react';
import { Badge, Box, Flex, Icon, Link, Text, useBreakpointValue } from '@chakra-ui/react';
import { ChevronRight, LucideIcon } from 'lucide-react';
import { Link as RouterLink, useNavigate } from 'react-router-dom';
import { useShelfLocation as useLocation } from '@/layouts/shelves/scene';
import { warmShelfRoute } from '@/layouts/shelves/warmup';
import { captureSource } from '../helpers/navigation';
import { categories, shelfColumns, shelfCaptionHeight } from '../helpers/categories';
import type { ShelfCategory } from '@/libs/collection/collection';
import { IShelf } from '@/libs/collection/collection';
import ScenePart from '@/layouts/shelves/ScenePart';
import ShelfItem from './ShelfItem';

interface ShelfProps {
  shelf: IShelf;
  icon: LucideIcon;
  accent: string;
  category?: ShelfCategory;
  expanded?: boolean;
  order?: number;
  showHeading?: boolean;
}

const Shelf = ({
  shelf,
  icon,
  accent,
  category,
  expanded = false,
  order = 0,
  showHeading = true,
}: ShelfProps) => {
  const location = useLocation();
  const navigate = useNavigate();
  const columns = useBreakpointValue(shelfColumns) || 2;
  const slug = category;
  const displayName = slug ? categories[slug].name : shelf.name;
  const items = !expanded && slug ? shelf.items.slice(0, 6) : shelf.items;
  const rows = Array.from({ length: Math.ceil(items.length / columns) }, (_, index) =>
    items.slice(index * columns, (index + 1) * columns),
  );
  const hasViewAllLink = !expanded && shelf.count > 6 && Boolean(slug);

  return (
    <ScenePart
      order={order}
      role="shelf"
      category={slug}
      as="section"
      data-shelf-leading={!expanded || shelf.id === 0 ? '' : undefined}
    >
      {showHeading && (
        <ScenePart
          role="information"
          display="flex"
          alignItems="center"
          justifyContent="space-between"
          mb={2}
          gap={{ base: 2, md: 4 }}
          minH={11}
        >
          <Flex align="center" gap={2} minW={0}>
            <Icon as={icon} aria-hidden="true" boxSize={5} color={accent} flexShrink={0} />
            <Text as="h2" color="shelves.text" textStyle="shelfSectionTitle" textWrap="balance">
              {displayName}
            </Text>
            <Badge
              bg={`${accent}/10`}
              borderWidth="1px"
              borderColor={`${accent}/20`}
              color={accent}
              borderRadius="md"
              px={2}
              py={0.5}
              fontSize="xs"
              fontWeight="medium"
              flexShrink={0}
            >
              {shelf.count}
            </Badge>
            {shelf.name === 'Backlog' && (
              <Text color="shelves.muted" display={{ base: 'none', md: 'block' }}>
                Waiting to be built
              </Text>
            )}
          </Flex>

          {hasViewAllLink && (
            <Link
              focusRing="none"
              focusVisibleRing="outside"
              asChild
              minH="44px"
              color="shelves.link"
              focusRingColor="shelves.link"
              fontSize="sm"
              fontWeight="semibold"
              display="inline-flex"
              alignItems="center"
              gap={1}
              flexShrink={0}
              _hover={{ color: 'white', textDecoration: 'none' }}
            >
              <RouterLink
                onMouseEnter={() => warmShelfRoute(`/shelf/${slug}`)}
                onFocus={() => warmShelfRoute(`/shelf/${slug}`)}
                data-shelf-anchor={`category-${slug}`}
                aria-label={`View all ${shelf.count} ${displayName} items`}
                to={`/shelf/${slug}`}
                onClick={(event) => {
                  if (
                    event.button ||
                    event.metaKey ||
                    event.ctrlKey ||
                    event.shiftKey ||
                    event.altKey
                  )
                    return;
                  event.preventDefault();
                  const state = captureSource(location, event.currentTarget, 'shelves');
                  navigate(`/shelf/${slug}`, {
                    state: { ...state, preview: { category: slug, shelf } },
                  });
                }}
              >
                View all {shelf.count}
                <ChevronRight size={18} />
              </RouterLink>
            </Link>
          )}
        </ScenePart>
      )}

      {rows.map((row, rowIndex) => (
        <Box key={rowIndex} position="relative" mb={rowIndex < rows.length - 1 ? 3 : 0}>
          <Flex
            data-shelf-scroll=""
            position="relative"
            zIndex={1}
            display="grid"
            gridTemplateColumns={`repeat(${columns}, minmax(0, 1fr))`}
            gridTemplateRows={`auto ${shelfCaptionHeight}`}
            align="stretch"
            columnGap={{ base: 4, md: 7 }}
            rowGap={0}
            px={{ base: 2, md: 3 }}
            pt={4}
          >
            {row.map((item, index) => (
              <ShelfItem
                key={item.id}
                item={item}
                index={rowIndex * columns + index}
                contained={expanded}
                clickable={Boolean(slug)}
              />
            ))}
          </Flex>

          <ScenePart
            role="ledge"
            data-scene-ledge=""
            data-shelf-leading-ledge={rowIndex === 0 ? '' : undefined}
            pointerEvents="none"
            position="absolute"
            left={0}
            right={0}
            top={`calc(100% - ${shelfCaptionHeight})`}
            h={{ base: '24px', md: '28px' }}
            layerStyle="acrylicLedge"
          />
        </Box>
      ))}
    </ScenePart>
  );
};

export default memo(Shelf);
