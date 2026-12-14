import { createSystem, defaultConfig, defineConfig, defineTextStyles } from '@chakra-ui/react';
import { fieldAnatomy } from '@chakra-ui/react/anatomy';

const geist = '"Geist Variable", system-ui, sans-serif';

const textStyles = defineTextStyles({
  shelfPageTitle: {
    value: { fontSize: '3xl', fontWeight: 'semibold', lineHeight: '1.2', letterSpacing: 'tight' },
  },
  shelfSectionTitle: {
    value: { fontSize: 'lg', fontWeight: 'semibold', lineHeight: 'short' },
  },
  shelfItemTitle: {
    value: {
      fontSize: '0.8125rem',
      fontWeight: 'medium',
      lineHeight: '1.375',
    },
  },
  shelfTechnical: {
    value: {
      fontFamily: 'shelfMono',
      fontSize: 'shelfLabel',
      fontWeight: 'normal',
      lineHeight: 'short',
      letterSpacing: 'wider',
      textTransform: 'uppercase',
    },
  },
  homeTitle: {
    value: { fontSize: { base: '3xl', md: '4xl' }, fontWeight: 'bold', lineHeight: 'tight' },
  },
  pageTitle: {
    value: { fontSize: { base: '2xl', md: '3xl' }, fontWeight: 'semibold', lineHeight: 'tight' },
  },
  sectionTitle: {
    value: { fontSize: { base: 'xl', md: '2xl' }, fontWeight: 'semibold', lineHeight: 'tight' },
  },
  itemTitle: {
    value: { fontSize: 'md', fontWeight: 'semibold', lineHeight: 'short' },
  },
  body: {
    value: { fontSize: 'md', fontWeight: 'normal', lineHeight: 'relaxed' },
  },
  controlLabel: {
    value: { fontSize: 'sm', fontWeight: 'medium', lineHeight: 'short' },
  },
  metadata: {
    value: { fontSize: 'sm', fontWeight: 'normal', lineHeight: 'short' },
  },
});

// Keep the measured host at the artwork baseline. Both faces project into the page gutters.
const ledgeFace = {
  content: '""',
  position: 'absolute',
  insetInline: 'calc(-1 * var(--ledge-overhang))',
  backgroundColor: 'shelves.glass',
  backdropFilter: 'blur(12px)',
} as const;

const acrylicLedge = {
  '--ledge-overhang': { base: '0.5rem', md: '1rem' },
  _before: {
    ...ledgeFace,
    top: '-36%',
    height: '64%',
    clipPath:
      'polygon(var(--ledge-overhang) 0, calc(100% - var(--ledge-overhang)) 0, 100% 100%, 0 100%)',
    // The two corner gradients follow the diagonals at any plane depth.
    backgroundImage: [
      'linear-gradient(to bottom right, {colors.shelves.rim} calc(50% + 0.5px), transparent calc(50% + 1.5px))',
      'linear-gradient(to bottom left, {colors.shelves.rim} calc(50% + 0.5px), transparent calc(50% + 1.5px))',
      'linear-gradient(180deg, rgba(201,226,239,.68), rgba(156,190,210,.48) 75%, rgba(214,241,252,.64))',
    ].join(', '),
    backgroundSize: 'var(--ledge-overhang) 100%, var(--ledge-overhang) 100%, 100% 100%',
    backgroundPosition: 'left, right, center',
    backgroundRepeat: 'no-repeat',
    boxShadow: 'inset 0 1px {colors.shelves.rim}',
  },
  _after: {
    ...ledgeFace,
    top: '28%',
    height: '36%',
    backgroundImage: [
      'linear-gradient(115deg, {colors.shelves.reflection}, transparent var(--ledge-overhang))',
      'linear-gradient(245deg, {colors.shelves.reflection}, transparent var(--ledge-overhang))',
      'linear-gradient(180deg, rgba(160,201,224,.52), rgba(105,146,171,.28) 60%, rgba(181,216,235,.48))',
    ].join(', '),
    boxShadow:
      'inset 0 1px {colors.shelves.rim}, inset 0 0 0 1px {colors.shelves.reflection}, 0 8px 22px {colors.shelves.glow}, 0 2px 6px {colors.shelves.glow}',
  },
} as const;

const customConfig = defineConfig({
  theme: {
    textStyles,
    layerStyles: {
      acrylicLedge: { value: acrylicLedge },
      galleryControl: {
        value: {
          backgroundColor: 'shelves.surface/80',
          borderWidth: '1px',
          borderColor: 'shelves.glass',
          backdropFilter: 'blur(12px)',
          color: 'shelves.text',
        },
      },
      shelfPanel: {
        value: {
          backgroundColor: 'shelves.panel',
          backgroundImage: 'linear-gradient(110deg, {colors.shelves.glow}, transparent 55%)',
          borderWidth: '1px',
          borderColor: 'shelves.glass',
          backdropFilter: 'blur(12px)',
          boxShadow: 'inset 0 1px {colors.shelves.glass}, 0 6px 24px {colors.blackAlpha.200}',
        },
      },
    },
    slotRecipes: {
      field: {
        slots: fieldAnatomy.keys(),
        base: {
          label: { textStyle: 'controlLabel' },
        },
      },
    },
    tokens: {
      fontSizes: {
        shelfLabel: { value: '0.6875rem' },
      },
      fonts: {
        body: { value: geist },
        heading: { value: geist },
        shelf: { value: '"Plus Jakarta Sans Variable", system-ui, sans-serif' },
        shelfMono: { value: '"JetBrains Mono Variable", ui-monospace, monospace' },
      },
      shadows: {
        selectedThumbnail: {
          value: '0 0 0 1px {colors.shelves.link}, 0 0 10px {colors.shelves.beam}',
        },
        shelfContact: { value: '0 2px 4px rgba(0,0,0,.55), 0 6px 10px -4px rgba(0,0,0,.65)' },
      },
      colors: {
        gold: { value: '#EAB308' },
        purple: { value: '#7C3AED' },
        regular: { value: '#374151' },
        blueTint: { value: '#F5F7FA' },
        shelves: {
          surface: { value: '#0E1116' },
          onyx: { value: '#131720' },
          raised: { value: '#1E293B' },
          border: { value: '#37465C' },
          text: { value: '#F1F5F9' },
          muted: { value: '#94A3B8' },
          glass: { value: 'rgba(148,163,184,.18)' },
          panel: { value: 'rgba(30,41,59,.68)' },
          sky: { value: '#8ACBFF' },
          emerald: { value: '#6DDBAD' },
          amber: { value: '#F7BC70' },
          lavender: { value: '#C5A6FF' },
          rim: { value: 'rgba(224,242,254,.85)' },
          glow: { value: 'rgba(125,211,252,.12)' },
          beam: { value: 'rgba(222,242,255,.27)' },
          reflection: { value: 'rgba(219,244,255,.62)' },
          action: { value: '#4F46E5' },
          actionHover: { value: '#4338CA' },
          link: { value: '#7DD3FC' },
        },
        specificationLabel: { value: '#55585fff' },
        specificationValue: { value: '#222325ff' },
      },
    },
    semanticTokens: {
      colors: {
        badge: {
          gold: {
            bg: { value: '{colors.gold}' },
            fg: { value: '{colors.black}' },
          },
          purple: {
            bg: { value: '{colors.purple}' },
            fg: { value: '{colors.white}' },
          },
          regular: {
            bg: { value: '{colors.regular}' },
            fg: { value: '{colors.white}' },
          },
        },
        background: {
          bg: { value: '{colors.blueTint}' },
        },
        scrollbar: {
          track: { value: 'rgba(26, 32, 44, 0.85)' },
          thumb: { value: 'rgba(113, 128, 150, 0.75)' },
          thumbHover: { value: 'rgba(160, 174, 192, 0.9)' },
        },
      },
    },
  },
  globalCss: {
    html: {
      overflowY: 'scroll',
      scrollbarWidth: 'thin',
      scrollbarColor: '{colors.scrollbar.thumb} {colors.scrollbar.track}',
      '&::-webkit-scrollbar': {
        width: '8px',
        height: '8px',
      },
      '&::-webkit-scrollbar-button': {
        display: 'none',
      },
      '&::-webkit-scrollbar-track': {
        background: '{colors.scrollbar.track}',
      },
      '&::-webkit-scrollbar-thumb': {
        background: '{colors.scrollbar.thumb}',
        borderRadius: '999px',
      },
      '&::-webkit-scrollbar-thumb:hover': {
        background: '{colors.scrollbar.thumbHover}',
      },
    },
    '.custom-scrollbar': {
      scrollbarWidth: 'thin',
      scrollbarColor: '{colors.scrollbar.thumb} {colors.scrollbar.track}',
      '&::-webkit-scrollbar': {
        width: '8px',
        height: '8px',
      },
      '&::-webkit-scrollbar-button': {
        display: 'none',
      },
      '&::-webkit-scrollbar-track': {
        background: '{colors.scrollbar.track}',
        borderRadius: '999px',
      },
      '&::-webkit-scrollbar-thumb': {
        background: '{colors.scrollbar.thumb}',
        borderRadius: '999px',
      },
      '&::-webkit-scrollbar-thumb:hover': {
        background: '{colors.scrollbar.thumbHover}',
      },
    },
  },
});

export const system = createSystem(defaultConfig, customConfig);
