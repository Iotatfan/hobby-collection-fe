import { createSystem, defaultConfig, defineConfig, defineTextStyles } from '@chakra-ui/react';
import { fieldAnatomy } from '@chakra-ui/react/anatomy';

const geist = '"Geist Variable", system-ui, sans-serif';

const textStyles = defineTextStyles({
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

const customConfig = defineConfig({
  theme: {
    textStyles,
    slotRecipes: {
      field: {
        slots: fieldAnatomy.keys(),
        base: {
          label: { textStyle: 'controlLabel' },
        },
      },
    },
    tokens: {
      fonts: {
        body: { value: geist },
        heading: { value: geist },
      },
      colors: {
        gold: { value: '#EAB308' },
        purple: { value: '#7C3AED' },
        regular: { value: '#374151' },
        blueTint: { value: '#F5F7FA' },
        shelves: {
          surface: { value: '#0a192f' },
          raised: { value: '#11243A' },
          border: { value: '#30445F' },
          text: { value: '#F5F7FF' },
          muted: { value: '#B8C8E0' },
          action: { value: '#4F46E5' },
          actionHover: { value: '#4338CA' },
          link: { value: '#A5B4FC' },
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
