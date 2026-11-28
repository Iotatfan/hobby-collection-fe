import { memo } from 'react';
import { Badge, Box, Card, Image, Text } from '@chakra-ui/react';
import { motion } from 'framer-motion';
import { cloudinarySizes } from '@/utils/cloudinary';
import { formatBuiltDateLabel } from '@/utils/date';
import { ICollectionStatus } from '@/libs/collection/collection';
import ReleaseBadge from './ReleaseBadge';
import { Link as RouterLink } from 'react-router-dom';
import { slugify } from '@/pages/collection_detail/helpers/collectionDetail.helpers';

interface IItemCard {
  id: number;
  grade: string;
  scale: string;
  typeName: string;
  cover: string;
  title: string;
  releaseType: string;
  status?: ICollectionStatus | string | null;
  builtAt?: string | null;
  acquiredAt?: string | null;
  index?: number;
  eagerImage?: boolean;
  canManage?: boolean;
}

const MotionBox = motion.create(Box);

const ItemCard: React.FC<IItemCard> = ({
  id,
  grade,
  scale,
  typeName,
  cover,
  title,
  releaseType,
  status,
  builtAt,
  acquiredAt,
  index,
  eagerImage = false,
  canManage = false,
}) => {
  const shouldShowGradeScaleBadge = scale !== 'Unknown Scale';
  const regularBadgeColors = {
    bg: 'badge.regular.bg',
    color: 'badge.regular.fg',
  } as const;
  const normalizedStatus = String(status ?? '')
    .trim()
    .toLowerCase();
  const shouldUseAcquiredDate = normalizedStatus === '1' || normalizedStatus === '2';
  const shouldShowBacklogLabel = normalizedStatus === '1';
  const dateLabelPrefix = shouldUseAcquiredDate ? 'Acquired' : 'Built';
  const statusDateLabel = formatBuiltDateLabel(shouldUseAcquiredDate ? acquiredAt : builtAt);

  const isClickable = !shouldShowBacklogLabel || canManage;

  const cardContent = (
    <MotionBox
      initial={{ opacity: 0, y: 50 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: (index || 0) * 0.05, duration: 0.5 }}
    >
      <Card.Root
        w="full"
        borderRadius="md"
        borderStyle="solid"
        shadow="xl"
        role="group"
        overflow="hidden"
        aspectRatio="3/4"
        minW={{ base: 0, lg: '180px' }}
        borderColor="gray.200"
        transition="all 0.2s ease"
        _hover={
          isClickable
            ? { borderColor: 'gray.400', cursor: 'pointer', transform: 'translateY(-10px)' }
            : { borderColor: 'gray.200', cursor: 'disabled' }
        }
      >
        <Box position="relative" overflow="hidden">
          {(typeName || shouldShowGradeScaleBadge) && (
            <Box
              position="absolute"
              top="10px"
              left="10px"
              zIndex={1}
              display="flex"
              flexDirection="column"
              gap={1}
              alignItems="flex-start"
            >
              {typeName && (
                <Badge
                  variant="solid"
                  bg={regularBadgeColors.bg}
                  color={regularBadgeColors.color}
                  fontSize="xs"
                  fontWeight="medium"
                  opacity={0.9}
                >
                  {typeName}
                </Badge>
              )}
              {shouldShowGradeScaleBadge && (
                <Badge
                  variant="solid"
                  bg={regularBadgeColors.bg}
                  color={regularBadgeColors.color}
                  fontSize="xs"
                  fontWeight="medium"
                  opacity={0.9}
                >
                  {grade == 'NG' ? `${scale}` : `${grade} \u2022 ${scale}`}
                </Badge>
              )}
            </Box>
          )}
          <Image
            boxSize="full"
            maxBlockSize="12rem"
            alt={`${title} cover`}
            objectFit="cover"
            css={{
              aspectRatio: '4/3',
            }}
            src={cloudinarySizes(cover).cover}
            loading={eagerImage ? 'eager' : 'lazy'}
            decoding="async"
            onError={(event) => {
              event.currentTarget.src = '/favicon.png';
            }}
          />
        </Box>

        <Card.Body p={2} gap={1}>
          <Card.Title truncate lineClamp={2} textStyle="itemTitle" pb="6px">
            {title}
          </Card.Title>
          <Box>
            <ReleaseBadge release={releaseType} fontSize="xs" fontWeight="medium" />
            {shouldShowBacklogLabel && (
              <Text mt={1} textStyle="metadata" color="blackAlpha.900">
                Backlog
              </Text>
            )}
            {statusDateLabel && (
              <Text mt={1} textStyle="metadata" color="blackAlpha.900">
                {dateLabelPrefix}: {statusDateLabel}
              </Text>
            )}
          </Box>
        </Card.Body>
      </Card.Root>
    </MotionBox>
  );

  if (isClickable) {
    return (
      <RouterLink
        aria-label={title}
        state={{ fromClassicList: true }}
        to={`/collection/${id}/${slugify(title)}`}
        style={{ display: 'block', width: '100%' }}
      >
        {cardContent}
      </RouterLink>
    );
  }

  return cardContent;
};

export default memo(ItemCard);
