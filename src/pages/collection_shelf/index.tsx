import { Box, Text } from '@chakra-ui/react';
import { List } from 'lucide-react';
import ViewToggleButton from '@/layouts/hobby_showcase/ViewToggleButton';
import { OverviewSummary, OverviewShelves } from './parts/Overview';
import useCollectionShelves from './hooks/useCollectionShelves';
import { useShelfRestoration } from './helpers/navigation';
import { useShelfSceneReady, useShelfSceneCurrent } from '@/layouts/shelves/scene';
import { ShelfSkeletonRows } from '@/layouts/shelves/ShelfLoadingParts';
import ShelfPageContainer from '@/layouts/shelves/ShelfPageContainer';
import ScenePart from '@/layouts/shelves/ScenePart';
import { Helmet } from 'react-helmet-async';

const CollectionShelf = () => {
  const current = useShelfSceneCurrent();
  const { shelves, isLoading, isError } = useCollectionShelves();
  useShelfSceneReady(true);
  useShelfRestoration(true);
  const pageTitle = 'Hobby Collection Showcase';
  const pageDescription =
    'Explore my personal collection of model kits, custom builds, and hobby projects.';
  const pageUrl = 'https://hobby.iotatfan.com/';

  return (
    <>
      {current && (
        <Helmet>
          {/* Standard Page Info */}
          <meta name="description" content={pageDescription} />

          {/* Open Graph / Facebook / Discord */}
          <meta property="og:type" content="website" />
          <meta property="og:title" content={pageTitle} />
          <meta property="og:description" content={pageDescription} />
          {/* <meta property="og:image" content={pageImage} /> */}
          <meta property="og:url" content={pageUrl} />
          <meta property="og:site_name" content="Hobby Showcase" />

          {/* Twitter / X Card */}
          <meta name="twitter:card" content="summary_large_image" />
          <meta name="twitter:title" content={pageTitle} />
          <meta name="twitter:description" content={pageDescription} />
          {/* <meta name="twitter:image" content={pageImage} /> */}
        </Helmet>
      )}

      <Box minH="100vh" bg="transparent">
        <ShelfPageContainer
          display="flex"
          flexDirection="column"
          w="full"
          pt="6"
          pb="28"
          minH="80vh"
          gap={{ base: 7, md: 8 }}
        >
          <ScenePart role="summary">
            <OverviewSummary />
          </ScenePart>

          {isLoading && (
            <>
              <ShelfSkeletonRows />
              <Text role="status">Loading shelves...</Text>
            </>
          )}

          {isError && (
            <Text color="red.300" fontWeight="medium">
              Failed to load collection shelves.
            </Text>
          )}

          {!isLoading && !isError && <OverviewShelves shelves={shelves} />}
        </ShelfPageContainer>
      </Box>

      <ScenePart
        role="controls"
        order={3}
        position="fixed"
        bottom={{
          base: 'max(24px, env(safe-area-inset-bottom))',
          md: 'max(32px, env(safe-area-inset-bottom))',
        }}
        right={{ base: '24px', md: '32px' }}
        zIndex={1000}
      >
        <ViewToggleButton
          floating={false}
          to="/classic"
          label="Switch to Classic View"
          icon={List}
          caption="Classic"
        />
      </ScenePart>
    </>
  );
};

export default CollectionShelf;
