import { Box, Flex, Grid, Icon, Skeleton, Stat, Text } from '@chakra-ui/react';
import { BoxIcon, CheckCircle2, Clock, Star } from 'lucide-react';
import useCollectionStatistics from '../hooks/useCollectionStatistics';

interface StatisticsSectionProps {
  variant?: 'light' | 'dark';
}

const StatisticsSection = ({ variant = 'light' }: StatisticsSectionProps) => {
  const { statistics, isLoading, isError } = useCollectionStatistics();
  const isDark = variant === 'dark';
  const metrics = [
    {
      label: 'Total Items',
      value: statistics?.total_count,
      icon: BoxIcon,
      color: isDark ? 'shelves.sky' : '#5B6CF6',
    },
    {
      label: 'Completed',
      value: statistics?.completed_count,
      icon: CheckCircle2,
      color: isDark ? 'shelves.emerald' : '#38A169',
    },
    {
      label: 'Backlog',
      value: statistics?.backlog_count,
      icon: Clock,
      color: isDark ? 'shelves.amber' : '#D97706',
    },
    {
      label: 'P-Bandai / Limited',
      value: statistics?.limited_count,
      icon: Star,
      color: isDark ? 'shelves.lavender' : '#805AD5',
    },
  ];
  if (isDark) {
    return (
      <Box
        as="section"
        aria-label="Collection statistics"
        aria-busy={isLoading}
        data-testid="collection-statistics"
        layerStyle="shelfPanel"
        position="relative"
        mt={5}
        py={4}
        borderRadius="xl"
      >
        <Grid
          templateColumns={{ base: 'repeat(2, minmax(0, 1fr))', md: 'repeat(4, minmax(0, 1fr))' }}
          rowGap={4}
          alignItems="center"
          visibility={isError ? 'hidden' : 'visible'}
        >
          {metrics.map(({ label, value, icon, color }, index) => (
            <Flex
              key={label}
              align="center"
              gap={{ base: 2, lg: 3 }}
              px={{ base: 3, md: 2.5, lg: 5 }}
              minW={0}
              borderInlineStartWidth={{ base: index % 2 ? '1px' : '0', md: index ? '1px' : '0' }}
              borderColor="shelves.glass"
            >
              <Icon
                as={icon}
                aria-hidden="true"
                color={color}
                boxSize={{ base: 5, md: 6 }}
                flexShrink={0}
              />
              <Flex as="dl" direction="column-reverse" gap={1} minW={0}>
                <Text
                  as="dt"
                  fontSize={{ base: 'xs', md: 'shelfLabel', lg: 'xs' }}
                  color="gray.300"
                  textTransform="uppercase"
                  letterSpacing="wider"
                  lineHeight="short"
                  fontWeight="medium"
                  overflowWrap="anywhere"
                >
                  {label}
                </Text>
                <Box
                  as="dd"
                  fontSize={{ base: 'xl', md: '2xl' }}
                  lineHeight="shorter"
                  fontWeight="semibold"
                  fontVariantNumeric="tabular-nums"
                  overflowWrap="anywhere"
                >
                  {isLoading ? (
                    <Skeleton w={10} maxW="full" h="1lh" _motionReduce={{ animation: 'none' }} />
                  ) : (
                    (value ?? 0)
                  )}
                </Box>
              </Flex>
            </Flex>
          ))}
        </Grid>
        {isError && (
          <Flex
            role="status"
            position="absolute"
            inset={0}
            align="center"
            justify="center"
            px={3}
            textAlign="center"
            textStyle="metadata"
          >
            Collection statistics unavailable.
          </Flex>
        )}
      </Box>
    );
  }
  if (isError) return null;

  return (
    <Box
      mt={3}
      borderWidth="1px"
      borderColor="gray.200"
      borderRadius="xl"
      bg="transparent"
      py={{ base: 4, md: 5 }}
      boxShadow="sm"
      data-testid="collection-statistics"
    >
      <Grid
        templateColumns={{ base: 'repeat(2, minmax(0, 1fr))', md: 'repeat(4, minmax(0, 1fr))' }}
        alignItems="center"
        justifyContent="space-evenly"
        gap={{ base: 3, md: 0 }}
        w="full"
      >
        {metrics.map(({ label, value, icon, color }, index) => (
          <Flex
            key={label}
            align="center"
            gap={2}
            px={{ base: 2, md: 4 }}
            minW={0}
            borderLeftWidth={index > 0 ? { base: index % 2 ? '1px' : '0', md: '1px' } : '0'}
            borderColor="gray.200"
          >
            {isLoading ? (
              <>
                <Skeleton boxSize={9} flexShrink={0} borderRadius="md" />
                <Flex direction="column" gap={1} minW={0}>
                  <Skeleton h="24px" w="40px" maxW="full" />
                  <Skeleton h="14px" w="64px" maxW="full" />
                </Flex>
              </>
            ) : (
              <>
                <Icon as={icon} flexShrink={0} boxSize={9} color={color} />
                <Stat.Root gap={0} minW={0}>
                  <Stat.ValueText>{value ?? 0}</Stat.ValueText>
                  <Stat.Label textStyle="metadata" whiteSpace="normal" overflowWrap="anywhere">
                    {label}
                  </Stat.Label>
                </Stat.Root>
              </>
            )}
          </Flex>
        ))}
      </Grid>
    </Box>
  );
};
export default StatisticsSection;
