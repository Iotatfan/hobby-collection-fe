import {
  Box,
  Button,
  Center,
  Flex,
  Grid,
  Spinner,
  Text,
  useBreakpointValue,
} from '@chakra-ui/react';
import { FlaskConical } from 'lucide-react';
import ViewToggleButton from '@/layouts/hobby_showcase/ViewToggleButton';
import useCollections from '@/hooks/collections/useCollections';
import { useEffect, useState, useCallback, useRef } from 'react';
import ItemCard from './parts/ItemCard';
import collectionServices from '@/services/content/collectionServices';
import {
  ICollectionTypeFilterItem,
  IFiguresScaleFilterItem,
  IGunplaGradeFilterItem,
  IReleaseTypeDrawerItem,
} from '@/libs/collection/collection';
import useCollectionListFilters from './hooks/useCollectionListFilters';
import CollectionFilters from './parts/CollectionFilters';
import StatisticsSection from './parts/StatisticsSection';
import { Helmet } from 'react-helmet-async';

const CollectionList = () => {
  const columns = useBreakpointValue({ base: 2, sm: 3, md: 4, xl: 5 }) ?? 2;
  const { getCollections, collections, totalCount } = useCollections();
  const requestControllerRef = useRef<AbortController | null>(null);
  const [isLoadingCollections, setIsLoadingCollections] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [collectionTypeOptions, setCollectionTypeOptions] = useState<ICollectionTypeFilterItem[]>(
    [],
  );
  const [figureScaleOptions, setFigureScaleOptions] = useState<IFiguresScaleFilterItem[]>([]);
  const [gunplaGradeOptions, setGunplaGradeOptions] = useState<IGunplaGradeFilterItem[]>([]);
  const [releaseTypeOptions, setReleaseTypeOptions] = useState<IReleaseTypeDrawerItem[]>([]);
  const {
    canGoNext,
    canGoPrev,
    collectionTypeId,
    currentPage,
    goNextPage,
    goPrevPage,
    handleCollectionTypeChange,
    handleGradeChange,
    handleScaleChange,
    handleReleaseTypeToggle,
    handleSortChange,
    isResolvingCollectionSlug,
    offset,
    query,
    selectedFigureScaleId,
    selectedGradeId,
    selectedReleaseTypeIds,
    selectedReleaseTypeLabel,
    selectedSortLabel,
    showFigureScaleFilter,
    showGunplaGradeFilter,
    sortBy,
  } = useCollectionListFilters({
    collectionsCount: collections?.length ?? 0,
    totalCount,
    collectionTypeOptions,
    figureScaleOptions,
    gunplaGradeOptions,
    releaseTypeOptions,
  });

  const handleFetchCollections = useCallback(async () => {
    if (isResolvingCollectionSlug) return;
    requestControllerRef.current?.abort();
    const controller = new AbortController();
    requestControllerRef.current = controller;
    setIsLoadingCollections(true);
    setErrorMessage(null);
    try {
      await getCollections(query, controller.signal);
    } catch {
      if (!controller.signal.aborted) setErrorMessage('Failed to load collections.');
    } finally {
      if (!controller.signal.aborted) setIsLoadingCollections(false);
    }
  }, [getCollections, isResolvingCollectionSlug, query]);

  useEffect(() => {
    void handleFetchCollections();
    return () => requestControllerRef.current?.abort();
  }, [handleFetchCollections]);

  useEffect(() => {
    if (!isLoadingCollections && offset > 0 && collections?.length === 0) goPrevPage();
  }, [collections, goPrevPage, isLoadingCollections, offset]);

  useEffect(() => {
    const loadFilterOptions = async () => {
      try {
        const filterContent = await collectionServices.getCollectionTypeFilters();
        setCollectionTypeOptions(filterContent.collection_types ?? []);
        setFigureScaleOptions(filterContent.figures_scales ?? []);
        setGunplaGradeOptions(filterContent.gunpla_grades ?? []);
        setReleaseTypeOptions(filterContent.release_types ?? []);
      } catch {
        setErrorMessage('Failed to load filter options.');
      }
    };

    void loadFilterOptions();
  }, []);

  const pageTitle = 'Hobby Collection Showcase';
  const pageDescription =
    'Explore my personal collection of model kits, custom builds, and hobby projects.';
  const pageUrl = 'https://hobby.iotatfan.com/classic';

  return (
    <>
      <Helmet>
        {/* Standard Page Info */}
        <title>{pageTitle}</title>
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

      <Flex
        w="full"
        mt="6"
        pb={{ base: 24, lg: 10 }}
        minH="80vh"
        alignItems="flex-start"
        gap="4"
        mx="auto"
        maxW="78rem"
        px={{ base: 4, md: 6, lg: 8 }}
      >
        <Box flexGrow="1" maxW="100%">
          <StatisticsSection />
          <CollectionFilters
            collectionTypeId={collectionTypeId}
            collectionTypeOptions={collectionTypeOptions}
            figureScaleOptions={figureScaleOptions}
            gunplaGradeOptions={gunplaGradeOptions}
            handleCollectionTypeChange={handleCollectionTypeChange}
            handleGradeChange={handleGradeChange}
            handleScaleChange={handleScaleChange}
            handleReleaseTypeToggle={handleReleaseTypeToggle}
            handleSortChange={handleSortChange}
            releaseTypeOptions={releaseTypeOptions}
            selectedFigureScaleId={selectedFigureScaleId}
            selectedGradeId={selectedGradeId}
            selectedReleaseTypeIds={selectedReleaseTypeIds}
            selectedReleaseTypeLabel={selectedReleaseTypeLabel}
            selectedSortLabel={selectedSortLabel}
            showFigureScaleFilter={showFigureScaleFilter}
            showGunplaGradeFilter={showGunplaGradeFilter}
            sortBy={sortBy}
          />
          {errorMessage && (
            <Text mt={2} color="red.500">
              {errorMessage}
            </Text>
          )}
          {isLoadingCollections ? (
            <Box display="flex" alignItems="center" justifyContent="center" h="50vh">
              <Spinner
                borderWidth="4px"
                animationDuration="0.65s"
                color="blackAlpha.800"
                size="xl"
              />
            </Box>
          ) : (
            <>
              <Grid
                marginTop={4}
                templateColumns={[
                  'repeat(2, 1fr)',
                  'repeat(3, 1fr)',
                  'repeat(4, 1fr)',
                  'repeat(4, 1fr)',
                  'repeat(5, 1fr)',
                ]}
                gap="6px"
              >
                {collections?.map((collection, index) => (
                  <Center key={collection.id}>
                    <ItemCard
                      id={collection.id}
                      index={index}
                      eagerImage={index < columns}
                      title={collection.title}
                      grade={collection.type?.grade?.short_name}
                      scale={collection.type?.scale}
                      typeName={collection.type?.name}
                      cover={collection.cover}
                      releaseType={collection.release_type?.name}
                      status={collection.status}
                      builtAt={collection.built_at}
                      acquiredAt={collection.acquired_at}
                    />
                  </Center>
                ))}
              </Grid>

              {collections?.length === 0 && (
                <Text mt={4} color="gray.500">
                  No collection items found for this filter.
                </Text>
              )}

              <Flex justify="space-between" align="center" mt={4}>
                <Button size="sm" variant="outline" disabled={!canGoPrev} onClick={goPrevPage}>
                  Previous
                </Button>
                <Text textStyle="metadata">Page {currentPage}</Text>
                <Button size="sm" variant="outline" disabled={!canGoNext} onClick={goNextPage}>
                  Next
                </Button>
              </Flex>
            </>
          )}
        </Box>
      </Flex>

      <ViewToggleButton to="/" label="Switch to Shelves View" icon={FlaskConical} />
    </>
  );
};

export default CollectionList;
