import ShelfPageContainer from '@/layouts/shelves/ShelfPageContainer';
import ShelfBackLink from '@/layouts/shelves/ShelfBackLink';
import { useLayoutEffect, useRef } from 'react';
import { Box, Text } from '@chakra-ui/react';
import { useShelfLocation, useShelfSceneReady } from '@/layouts/shelves/scene';

export default function UnavailableScene() {
  const active = useShelfSceneReady(true);
  const heading = useRef<HTMLParagraphElement>(null);
  useLayoutEffect(() => {
    if (active) {
      window.scrollTo(0, 0);
      heading.current?.focus({ preventScroll: true });
    }
  }, [active]);
  const location = useShelfLocation();
  const fallback = location.pathname === '/' ? '/classic' : '/';
  return (
    <ShelfPageContainer
      data-scene-error=""
      pt={6}
      pb={8}
      minH="100dvh"
      display="flex"
      flexDirection="column"
    >
      {/* Leave Back next in the keyboard sequence after the focused error heading. */}
      <Box order={1}>
        <Text ref={heading} as="h1" tabIndex={-1} textStyle="pageTitle">
          This view could not be opened.
        </Text>
        <Text mt={3}>Please return and try again.</Text>
      </Box>
      <ShelfBackLink destination={fallback} />
    </ShelfPageContainer>
  );
}
