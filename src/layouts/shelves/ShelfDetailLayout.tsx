import { Flex } from '@chakra-ui/react';
import ShelfPageContainer from '@/layouts/shelves/ShelfPageContainer';
import ScenePart from '@/layouts/shelves/ScenePart';
import ShelfBackLink from '@/layouts/shelves/ShelfBackLink';
import type { ReactNode } from 'react';

interface Props {
  hero: ReactNode;
  thumbnails: ReactNode;
  information: ReactNode;
  itemId: string;
  coverSelected?: boolean;
}
/** Keep the loading and loaded gallery frames identical for the artwork handoff. */
export default function ShelfDetailLayout({
  hero,
  thumbnails,
  information,
  itemId,
  coverSelected = true,
}: Props) {
  return (
    <ShelfPageContainer pt={6} pb={10} minH="80vh">
      <ScenePart role="controls">
        <ShelfBackLink />
      </ScenePart>
      <Flex
        gap={{ base: 6, lg: 10 }}
        direction={{ base: 'column', lg: 'row' }}
        align="start"
        w="full"
      >
        <Flex
          data-detail-gallery=""
          flex={{ base: 'none', lg: '11 1 0' }}
          minW={0}
          direction="column"
          w="full"
          h={{ base: 'auto', lg: 'min(820px, 85vh)' }}
        >
          <ScenePart
            role="row"
            data-gallery-item={itemId}
            data-gallery-kind={coverSelected ? 'cover' : 'photo'}
            data-shelf-morph={coverSelected ? `cover-${itemId}` : undefined}
            position="relative"
            w="full"
            flex={{ base: 'none', lg: 1 }}
            h={{ base: '55vh', lg: 'auto' }}
            minH={0}
            borderRadius="xl"
            overflow="hidden"
            bg="shelves.panel"
            bgImage="linear-gradient(115deg, {colors.shelves.glow}, transparent 45%, {colors.shelves.surface})"
            backdropFilter="blur(12px)"
            _after={{
              content: '""',
              position: 'absolute',
              inset: 0,
              borderRadius: 'inherit',
              borderWidth: '1px',
              borderColor: 'shelves.glass',
              borderTopWidth: 0,
              pointerEvents: 'none',
              zIndex: 1,
            }}
          >
            {hero}
          </ScenePart>
          <ScenePart role="controls" order={1} w="full" flexShrink={0} pt={3} minW={0}>
            {thumbnails}
          </ScenePart>
        </Flex>
        <ScenePart
          role="information"
          order={2}
          display="flex"
          data-detail-information=""
          flex={{ base: 'none', lg: '9 1 0' }}
          minW={0}
          flexDirection="column"
          justifyContent="flex-start"
          alignItems="start"
          w="full"
          gap={4}
        >
          {information}
        </ScenePart>
      </Flex>
    </ShelfPageContainer>
  );
}
