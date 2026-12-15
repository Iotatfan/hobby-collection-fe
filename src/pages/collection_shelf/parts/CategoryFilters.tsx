import { Box, Button, Flex, Icon, IconButton, Link, Menu, Portal, Text } from '@chakra-ui/react';
import { ChevronDown, SlidersHorizontal, X } from 'lucide-react';
import { memo, useId, useRef, useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import type { ShelfCategory, ShelfFilters } from '@/libs/collection/collection';
import type { CategorySceneData } from '@/layouts/shelves/scene';
import { useShelfSceneCurrent } from '@/layouts/shelves/scene';
import { warmShelfRoute } from '@/layouts/shelves/warmup';
import { categories } from '../helpers/categories';
import { filterFields } from '../helpers/filters';

type Option = { id: number; name: string };
type Field = { key: keyof ShelfFilters; label: string; options: Option[]; showAll?: boolean };

const allOption = { id: 0, name: 'All' };
const gradeShortcuts = ['HG', 'RG', 'MG'];

const filterPill = {
  layerStyle: 'shelfPanel',
  borderRadius: 'full',
  color: 'shelves.text',
  _hover: { borderColor: 'shelves.sky', bg: 'shelves.raised' },
  focusRingColor: 'shelves.link',
} as const;

function FilterDropdown({
  field,
  value,
  change,
  disabled,
  focusToolbar,
}: {
  field: Field;
  value?: number;
  change: (value?: number) => void;
  disabled: boolean;
  focusToolbar: () => void;
}) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const current = useShelfSceneCurrent();
  const menuOptions = field.showAll === false ? field.options : [allOption, ...field.options];
  const selected = value !== undefined;
  const selectedLabel = field.options.find((option) => option.id === value)?.name;
  const selection = selectedLabel ?? (disabled ? 'Selected option' : 'Unavailable option');
  const triggerDisabled = disabled || menuOptions.length === 0;

  const clear = () => {
    setOpen(false);
    const trigger = triggerRef.current;
    if (trigger && !trigger.disabled) trigger.focus({ preventScroll: true });
    else focusToolbar();
    change();
  };

  return (
    <Menu.Root
      open={current && open && !triggerDisabled}
      onOpenChange={({ open }) => setOpen(open)}
      positioning={{ placement: 'bottom-start', gutter: 8 }}
    >
      <Flex
        {...filterPill}
        minW={0}
        maxW="min(100%, {sizes.72})"
        align="stretch"
        bgColor={selected ? 'shelves.link/15' : 'shelves.panel'}
        borderColor={selected ? 'shelves.link' : 'shelves.border'}
      >
        <Menu.Trigger asChild>
          <Button
            ref={triggerRef}
            aria-label={field.label}
            aria-description={selected ? selection : 'No selection'}
            disabled={triggerDisabled}
            variant="ghost"
            minH={11}
            minW={11}
            flex="1"
            px={{ base: 3, md: 2, lg: 3 }}
            color={selected ? 'shelves.link' : 'shelves.text'}
            textStyle="controlLabel"
            borderStartRadius="full"
            borderEndRadius={selected ? 'none' : 'full'}
            _hover={{ bg: 'whiteAlpha.100' }}
            _expanded={{ bg: 'whiteAlpha.100' }}
            textAlign="left"
            focusVisibleRing="inside"
            focusRingColor="shelves.link"
          >
            <Text as="span" minW={0} truncate title={selected ? selection : undefined}>
              {field.label}
              {selected ? `: ${selection}` : ''}
            </Text>
            {!selected && <Icon as={ChevronDown} boxSize={4} flexShrink={0} aria-hidden="true" />}
          </Button>
        </Menu.Trigger>
        {selected && (
          <IconButton
            aria-label={`Clear ${field.label} filter`}
            variant="ghost"
            minH={11}
            w={11}
            minW={11}
            flexShrink={0}
            borderStartRadius="none"
            borderEndRadius="full"
            color="shelves.muted"
            _hover={{ bg: 'whiteAlpha.100', color: 'white' }}
            focusVisibleRing="inside"
            focusRingColor="shelves.link"
            onClick={clear}
          >
            <X aria-hidden="true" />
          </IconButton>
        )}
      </Flex>
      <Portal>
        <Menu.Positioner>
          <Menu.Content
            minW="min(16rem, calc(100vw - 32px))"
            maxW="min(24rem, calc(100vw - 32px))"
            maxH="20rem"
            overflowY="auto"
            bg="shelves.surface"
            color="white"
            borderWidth="1px"
            borderColor="whiteAlpha.200"
            borderRadius="lg"
            p={1.5}
            boxShadow="xl"
            className="custom-scrollbar"
          >
            <Menu.RadioItemGroup
              value={value?.toString() || ''}
              onValueChange={({ value }) => {
                change(value ? Number(value) : undefined);
                setOpen(false);
              }}
            >
              {menuOptions.map((option) => (
                <Menu.RadioItem
                  key={option.id}
                  value={option.id ? String(option.id) : ''}
                  minH="44px"
                  fontSize="sm"
                  borderRadius="md"
                  color="white"
                  whiteSpace="normal"
                  overflowWrap="anywhere"
                  _checked={{ color: 'white', bg: 'whiteAlpha.100' }}
                  _highlighted={{
                    bg: 'whiteAlpha.200',
                    color: 'white',
                    outline: '2px solid',
                    outlineColor: 'shelves.link',
                    outlineOffset: '-2px',
                  }}
                >
                  <Menu.ItemIndicator color="white" />
                  {option.name}
                </Menu.RadioItem>
              ))}
            </Menu.RadioItemGroup>
          </Menu.Content>
        </Menu.Positioner>
      </Portal>
    </Menu.Root>
  );
}

function CategoryFilters({
  category,
  data,
  count,
}: {
  category: ShelfCategory;
  data?: CategorySceneData;
  count: number;
}) {
  const [expanded, setExpanded] = useState(false);
  const panelId = useId();
  const toolbarRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const filters = data?.filters || {};
  const options = data?.options;
  const grades = options?.grades || [];
  const shortcuts = gradeShortcuts.map((label) => ({
    label,
    id: grades.find((grade) => grade.short_name.toUpperCase() === label)?.id,
  }));
  const extraGrades = grades.filter(
    (grade) => !gradeShortcuts.includes(grade.short_name.toUpperCase()),
  );
  const extraGradeId = shortcuts.some(({ id }) => id === filters.grade_id)
    ? undefined
    : filters.grade_id;
  const fields: Field[] =
    category === 'gunpla'
      ? [
          ...(extraGrades.length || extraGradeId !== undefined
            ? [
                {
                  key: 'grade_id' as const,
                  label: 'Additional grades',
                  showAll: false,
                  options: extraGrades.map((grade) => ({
                    ...grade,
                    name: grade.short_name || grade.name,
                  })),
                },
              ]
            : []),
          { key: 'release_type_id', label: 'Release Type', options: options?.release_types || [] },
          { key: 'series_id', label: 'Series', options: options?.series || [] },
        ]
      : [
          { key: 'scale_id', label: 'Scale', options: options?.scales || [] },
          {
            key: 'manufacturer_id',
            label: 'Brand',
            options: options?.manufacturers || [],
          },
          { key: 'series_id', label: 'Series', options: options?.series || [] },
        ];
  const activeCount = filterFields.filter((field) => filters[field] !== undefined).length;
  const total = options?.total_count;
  const countText = data?.pending
    ? data.error
      ? 'Results unavailable'
      : 'Updating items…'
    : activeCount && total !== undefined
      ? `${count} of ${total} items`
      : `${count} items`;

  const focusToolbar = () => {
    const toggle = toggleRef.current;
    const target = toggle?.getClientRects().length ? toggle : toolbarRef.current;
    target?.focus({ preventScroll: true });
  };

  const clearAll = activeCount > 0 && (
    <Button
      variant="ghost"
      size="sm"
      minH={11}
      px={{ base: 2, md: 3 }}
      color="shelves.link"
      _hover={{ bg: 'whiteAlpha.100' }}
      focusVisibleRing="outside"
      focusRingColor="shelves.link"
      onClick={() => {
        focusToolbar();
        data?.clearFilters();
      }}
    >
      Clear all
    </Button>
  );

  return (
    <Box mt={5}>
      {/* TODO: Add title search when /collection/shelves supports filtered counts and pagination for title queries. */}
      <Flex
        as="nav"
        aria-label="Shelf categories"
        gap={{ base: 1, md: 3 }}
        flexWrap="wrap"
        mb={4}
        borderBottomWidth="1px"
        borderColor="shelves.border"
      >
        {(Object.keys(categories) as ShelfCategory[]).map((slug) => (
          <Link
            key={slug}
            asChild
            minH="44px"
            px={{ base: 1, md: 3 }}
            py={2}
            fontSize="sm"
            fontWeight={slug === category ? 'semibold' : 'medium'}
            color={slug === category ? 'shelves.sky' : 'shelves.muted'}
            borderBottomWidth="2px"
            borderBottomRadius="none"
            borderColor={slug === category ? 'shelves.link' : 'transparent'}
            _hover={{ color: 'shelves.text', textDecoration: 'none', bg: 'shelves.glow' }}
            focusRingColor="shelves.link"
            focusVisibleRing="outside"
          >
            <RouterLink
              to={`/shelf/${slug}`}
              aria-current={slug === category ? 'page' : undefined}
              onMouseEnter={() => warmShelfRoute(`/shelf/${slug}`)}
              onFocus={() => warmShelfRoute(`/shelf/${slug}`)}
            >
              {categories[slug].name}
            </RouterLink>
          </Link>
        ))}
      </Flex>
      <Flex
        ref={toolbarRef}
        role="group"
        aria-label="Shelf filters"
        tabIndex={-1}
        focusVisibleRing="outside"
        focusRingColor="shelves.link"
        align="center"
        flexWrap="wrap"
        gap={2}
      >
        {category === 'gunpla' && (
          <Flex
            role="group"
            aria-label="Grade"
            w={{ base: 'full', md: 'auto' }}
            flexWrap="wrap"
            gap={2}
          >
            {[{ label: 'All', id: undefined }, ...shortcuts].map(({ label, id }) => {
              const isAll = label === 'All';
              const selected = (isAll || id !== undefined) && filters.grade_id === id;
              return (
                <Button
                  {...filterPill}
                  key={label}
                  variant="ghost"
                  minW="44px"
                  minH="44px"
                  px={{ base: 3, md: 2, lg: 3 }}
                  aria-pressed={selected}
                  disabled={!isAll && (id === undefined || data?.filtersLoading)}
                  bgColor={selected ? 'shelves.link' : 'shelves.panel'}
                  borderColor={selected ? 'shelves.link' : 'shelves.border'}
                  color={selected ? 'shelves.surface' : 'shelves.text'}
                  _hover={{
                    bg: selected ? 'shelves.sky' : 'shelves.raised',
                    borderColor: 'shelves.sky',
                  }}
                  focusVisibleRing="outside"
                  onClick={() => data?.changeFilter('grade_id', id)}
                >
                  {label}
                </Button>
              );
            })}
          </Flex>
        )}
        <Button
          {...filterPill}
          ref={toggleRef}
          display={{ base: 'inline-flex', md: 'none' }}
          variant="ghost"
          minH={11}
          px={2}
          aria-expanded={expanded}
          aria-controls={panelId}
          _expanded={{ borderColor: 'shelves.link', color: 'shelves.link' }}
          focusVisibleRing="outside"
          onClick={() => setExpanded((value) => !value)}
        >
          <SlidersHorizontal size={16} aria-hidden="true" /> Filters
          {activeCount > 0 && ` (${activeCount})`}
        </Button>
        {clearAll && <Box hideFrom="md">{clearAll}</Box>}
        <Flex
          id={panelId}
          display={{ base: expanded ? 'flex' : 'none', md: 'contents' }}
          order={1}
          w="full"
          minW={0}
          flexWrap="wrap"
          gap={2}
        >
          {fields.map((field) => (
            <FilterDropdown
              key={field.key}
              field={field}
              value={field.key === 'grade_id' ? extraGradeId : filters[field.key]}
              change={(value) => data?.changeFilter(field.key, value)}
              disabled={!options || Boolean(data?.filtersLoading)}
              focusToolbar={focusToolbar}
            />
          ))}
        </Flex>
        {clearAll && <Box hideBelow="md">{clearAll}</Box>}
        <Text
          role="status"
          aria-live="polite"
          aria-atomic="true"
          textStyle="metadata"
          color="whiteAlpha.700"
          ml="auto"
          py={2}
        >
          {countText}
        </Text>
      </Flex>
      {data?.filtersError && (
        <Flex align="center" gap={2} flexWrap="wrap">
          <Text textStyle="metadata" color="shelves.link">
            {data.filtersError}
          </Text>
          <Button
            variant="ghost"
            minH="44px"
            color="white"
            _hover={{ bg: 'whiteAlpha.100' }}
            onClick={data.retryFilters}
          >
            Reload filters
          </Button>
        </Flex>
      )}
    </Box>
  );
}

export default memo(CategoryFilters);
