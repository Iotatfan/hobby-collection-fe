import { shelfColumns, shelfCaptionHeight } from '@/pages/collection_shelf/helpers/categories';
import { Box, Grid, Skeleton, useBreakpointValue } from '@chakra-ui/react';
import { useReducedMotion } from 'framer-motion';

export function ShelfSkeletonRows({
  count = 12,
  headings = 'all',
  appended = false,
}: {
  count?: number;
  headings?: 'all' | 'first' | 'none';
  appended?: boolean;
}) {
  const rowSize = useBreakpointValue(shelfColumns) || 2;
  const reduced = useReducedMotion();
  return (
    <Box data-shelf-skeleton="rows" aria-hidden="true">
      {Array.from({ length: Math.ceil(count / rowSize) }, (_, row) => (
        <Box
          key={row}
          mt={row === 0 && !appended ? 8 : headings === 'all' ? { base: 5, md: 6 } : 4}
        >
          {(headings === 'all' || (headings === 'first' && row === 0)) && (
            <Skeleton h="28px" w="180px" mb={5} animation={reduced ? 'none' : undefined} />
          )}
          <Grid
            templateColumns={`repeat(${rowSize}, minmax(0, 1fr))`}
            alignItems="end"
            gap={{ base: 4, md: 7 }}
            px={3}
            h="145px"
            mt={4}
          >
            {Array.from({ length: Math.min(rowSize, count - row * rowSize) }, (_, index) => (
              <Skeleton
                key={index}
                w="full"
                h={index % 2 ? '110px' : '145px'}
                borderRadius="sm"
                animation={reduced ? 'none' : undefined}
              />
            ))}
          </Grid>
          <Box
            h={{ base: '24px', md: '28px' }}
            borderRadius="sm"
            bg="linear-gradient(180deg,#c08a52,#81512d 48%,#4c2c19)"
          />
          <Box
            h={{
              base: `calc(${shelfCaptionHeight} - 24px)`,
              md: `calc(${shelfCaptionHeight} - 28px)`,
            }}
            pt={3}
          >
            <Skeleton h="20px" w="60%" animation={reduced ? 'none' : undefined} />
          </Box>
        </Box>
      ))}
    </Box>
  );
}
