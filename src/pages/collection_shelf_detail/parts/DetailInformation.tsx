import { Badge, Box, Button, Flex, Grid, HStack, Text } from '@chakra-ui/react';
import { useLayoutEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import type { ICollection } from '@/libs/collection/collection';
import {
  buildAddonLabels,
  resolveGradeBadge,
} from '@/pages/collection_detail/helpers/collectionDetail.helpers';
import ReleaseBadge from '@/pages/collection_list/parts/ReleaseBadge';
import { formatBuiltDateLabel } from '@/utils/date';

const MotionBox = motion.create(Box);
const badgeStyles = {
  borderRadius: 'full',
  px: 3,
  py: 1,
  minH: 7,
  maxW: 'full',
  whiteSpace: 'normal',
  overflowWrap: 'anywhere',
  fontSize: 'xs',
  fontWeight: 'semibold',
} as const;

export default function DetailInformation({
  collection,
  fade,
}: {
  collection: ICollection;
  fade: boolean;
}) {
  const reduced = useReducedMotion();
  const [expanded, setExpanded] = useState(false);
  const [long, setLong] = useState(false);
  const description = useRef<HTMLParagraphElement>(null);
  useLayoutEffect(() => {
    if (expanded) return;
    const check = () => {
      const node = description.current;
      setLong(Boolean(node && node.scrollHeight > node.clientHeight + 1));
    };
    const frame = requestAnimationFrame(check);
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(check);
    if (description.current) observer?.observe(description.current);
    return () => {
      cancelAnimationFrame(frame);
      observer?.disconnect();
    };
  }, [collection.description, expanded]);
  const rawScale = collection.type?.scale?.trim();
  const scale = rawScale && rawScale.toLowerCase() !== 'unknown scale' ? rawScale : undefined;
  const grade = resolveGradeBadge(collection.type?.grade?.name, scale, collection.type?.name);
  const release = collection.release_type?.name?.trim();
  const showRelease = release && release.toLowerCase() !== 'regular';
  const acquired = ['1', '2'].includes(String(collection.status));
  const date = formatBuiltDateLabel(acquired ? collection.acquired_at : collection.built_at);
  const specs = [
    ['Scale', scale],
    ['Brand', collection.manufacturer?.name],
    ['Series', collection.series?.name],
    [acquired ? 'Acquired on' : 'Completed on', date],
  ].filter(([, value]) => value);
  const addons = buildAddonLabels(collection.addons);
  return (
    <>
      {(grade.shouldShow || showRelease) && (
        <HStack flexWrap="wrap" maxW="full">
          {grade.shouldShow && (
            <Badge
              {...badgeStyles}
              bg="cyan.400/15"
              borderWidth="1px"
              borderColor="cyan.300/30"
              color="cyan.100"
            >
              {grade.label}
            </Badge>
          )}
          {showRelease && <ReleaseBadge release={release} {...badgeStyles} hideRegular />}
        </HStack>
      )}
      <Text as="h1" tabIndex={-1} textStyle="shelfPageTitle" maxW="full" overflowWrap="anywhere">
        {collection.title}
      </Text>
      <MotionBox
        w="full"
        minW={0}
        initial={fade && !reduced ? { opacity: 0 } : false}
        animate={{ opacity: 1 }}
        transition={{ duration: reduced ? 0 : 0.15 }}
      >
        {collection.description && (
          <Box w="full" mb={6}>
            <Box
              maxH={expanded ? { base: 'none', lg: '220px' } : { base: '160px', lg: '220px' }}
              overflowY={expanded ? { base: 'visible', lg: 'auto' } : 'hidden'}
              pr={expanded ? 2 : 0}
            >
              <Text
                ref={description}
                textStyle="body"
                color="gray.300"
                whiteSpace="pre-wrap"
                overflowWrap="anywhere"
                lineClamp={expanded ? 'none' : { base: 4, lg: 6 }}
              >
                {collection.description}
              </Text>
            </Box>
            {long && (
              <Button
                size="sm"
                variant="ghost"
                color="shelves.link"
                aria-expanded={expanded}
                focusVisibleRing="outside"
                focusRingColor="shelves.link"
                _hover={{ bg: 'shelves.glass' }}
                w="full"
                height="auto"
                minH="44px"
                mt={2}
                onClick={() => setExpanded((value) => !value)}
              >
                {expanded ? 'View less' : 'View more'}
              </Button>
            )}
          </Box>
        )}
        {specs.length > 0 && (
          <Grid
            as="dl"
            templateColumns={{ base: '{sizes.28} minmax(0, 1fr)', md: '{sizes.36} minmax(0, 1fr)' }}
            columnGap={4}
            rowGap={3}
            borderTopWidth="1px"
            borderColor="shelves.glass"
            pt={6}
            w="full"
          >
            {specs.map(([label, value]) => (
              <Box key={label} display="contents">
                <Text as="dt" textStyle="metadata" color="shelves.muted">
                  {label}
                </Text>
                <Text
                  as="dd"
                  textStyle="metadata"
                  fontFamily={label === 'Scale' ? 'shelfMono' : undefined}
                  overflowWrap="anywhere"
                >
                  {value}
                </Text>
              </Box>
            ))}
          </Grid>
        )}
        {addons.length > 0 || collection.features?.length || collection.modifications?.length ? (
          <Box w="full" h="1px" bg="shelves.glass" mt={specs.length ? 6 : 0} mb={6} />
        ) : null}
        {addons.length > 0 && (
          <Box mb={6} w="full">
            <Text textStyle="metadata" color="shelves.muted" mb={1}>
              Addons
            </Text>
            {addons.map((addon) => (
              <Text key={addon} textStyle="body" overflowWrap="anywhere">
                {addon}
              </Text>
            ))}
          </Box>
        )}
        {[
          ['Features', collection.features],
          ['Modifications', collection.modifications],
        ].map(
          ([label, tags]) =>
            Array.isArray(tags) &&
            tags.length > 0 && (
              <Box key={String(label)} mb={6} w="full">
                <Text textStyle="metadata" color="shelves.muted" mb={2}>
                  {String(label)}
                </Text>
                <Flex wrap="wrap" gap={2}>
                  {tags.map((tag) => (
                    <Box
                      key={tag.id}
                      px={3}
                      py={1.5}
                      maxW="full"
                      overflowWrap="anywhere"
                      layerStyle="shelfPanel"
                      rounded="full"
                      fontSize="sm"
                    >
                      {tag.name}
                    </Box>
                  ))}
                </Flex>
              </Box>
            ),
        )}
      </MotionBox>
    </>
  );
}
