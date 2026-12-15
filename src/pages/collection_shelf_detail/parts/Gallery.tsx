import { Box, Flex, IconButton, Image, Text } from '@chakra-ui/react';
import { ChevronLeft, ChevronRight, ImageOff } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { shelfMotion } from '@/layouts/shelves/motion';
import { cloudinarySizes } from '@/utils/cloudinary';

interface GalleryProps {
  title: string;
  cover: string;
  images: string[];
  index: number;
  setIndex: (index: number, direction?: number) => void;
  direction?: number;
  imageChange?: number;
}

type GalleryFrame = { key: string; source: string; name: string };
const MotionBox = motion.create(Box);
const arrowStyles = {
  layerStyle: 'galleryControl',
  bgColor: 'shelves.surface/55',
  position: 'absolute',
  top: '50%',
  transform: 'translateY(-50%)',
  zIndex: 10,
  variant: 'plain',
  borderRadius: 'full',
  boxSize: 11,
  _hover: { bgColor: 'shelves.surface/70', borderColor: 'shelves.link' },
  _active: { bgColor: 'shelves.surface/80' },
  focusVisibleRing: 'outside',
  focusRingColor: 'shelves.link',
  _motionReduce: { transition: 'none' },
} as const;

function GalleryImage({ frame, current }: { frame: GalleryFrame; current: boolean }) {
  const [status, setStatus] = useState<'pending' | 'ready' | 'failed'>('pending');
  return (
    <>
      {status !== 'failed' && (
        <Image
          data-gallery-current-image={current && status === 'ready' ? '' : undefined}
          src={cloudinarySizes(frame.source).preview}
          alt={current ? frame.name : ''}
          visibility={status === 'ready' ? 'visible' : 'hidden'}
          onLoad={() => setStatus('ready')}
          onError={() => setStatus('failed')}
          w="full"
          h="full"
          objectFit="contain"
          draggable={false}
          decoding="async"
        />
      )}
      {status === 'failed' && current && (
        <Flex position="absolute" inset={0} align="center" justify="center">
          <Text color="shelves.muted">Image unavailable</Text>
        </Flex>
      )}
    </>
  );
}

export function GalleryHero({
  title,
  cover,
  images,
  index,
  setIndex,
  direction = 1,
  imageChange = 0,
}: GalleryProps) {
  const reduced = useReducedMotion();
  const selected = images[index];
  const name = `${title} - ${index === 0 && cover ? 'Box art' : `Photo ${cover ? index : index + 1}`}`;
  const key = `${selected}:${imageChange}`;
  const [frames, setFrames] = useState<{ current: GalleryFrame; previous: GalleryFrame | null }>({
    current: { key, source: selected, name },
    previous: null,
  });
  if (frames.current.key !== key) {
    setFrames({
      previous: reduced ? null : frames.current,
      current: { key, source: selected, name },
    });
  } else if (reduced && frames.previous) {
    setFrames({ ...frames, previous: null });
  }
  const layers = [...(frames.previous ? [frames.previous] : []), frames.current];
  return (
    <>
      {selected ? (
        layers.map((frame) => {
          const current = frame.key === frames.current.key;
          return (
            <MotionBox
              key={frame.key}
              data-gallery-layer={current ? 'current' : 'outgoing'}
              aria-hidden={!current}
              position="absolute"
              inset={0}
              initial={
                frames.previous && current && !reduced ? { x: `${direction * 100}%` } : false
              }
              animate={{ x: current || reduced ? '0%' : `${-direction * 100}%` }}
              transition={{
                duration: reduced ? 0 : shelfMotion.galleryDuration,
                ease: shelfMotion.categoryEase,
              }}
              onAnimationComplete={() => {
                if (!current)
                  setFrames((previous) =>
                    previous.previous?.key === frame.key
                      ? { ...previous, previous: null }
                      : previous,
                  );
              }}
            >
              <GalleryImage frame={frame} current={current} />
            </MotionBox>
          );
        })
      ) : (
        <Flex w="full" h="full" align="center" justify="center">
          <Text color="shelves.muted">No images available</Text>
        </Flex>
      )}
      {images.length > 0 && (
        <>
          <Box
            position="absolute"
            top={3}
            right={3}
            layerStyle="galleryControl"
            borderRadius="full"
            px={2.5}
            py={1}
            fontFamily="shelfMono"
            fontSize="xs"
            fontWeight="medium"
            zIndex={5}
          >
            {index + 1} / {images.length}
          </Box>
          <Text srOnly role="status" aria-live="polite">
            {name}, image {index + 1} of {images.length}
          </Text>
        </>
      )}
      {images.length > 1 && (
        <>
          <IconButton
            {...arrowStyles}
            aria-label="Previous image"
            onClick={() => setIndex((index + images.length - 1) % images.length, -1)}
            left={3}
          >
            <ChevronLeft aria-hidden="true" />
          </IconButton>
          <IconButton
            {...arrowStyles}
            aria-label="Next image"
            onClick={() => setIndex((index + 1) % images.length, 1)}
            right={3}
          >
            <ChevronRight aria-hidden="true" />
          </IconButton>
        </>
      )}
    </>
  );
}

function ThumbnailImage({ source, alt }: { source: string; alt: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <Flex
        as="span"
        role="img"
        aria-label="Thumbnail unavailable"
        title="Thumbnail unavailable"
        align="center"
        justify="center"
        h="full"
        color="shelves.muted"
      >
        <ImageOff aria-hidden="true" size={20} />
      </Flex>
    );
  }
  return (
    <Image
      src={cloudinarySizes(source).thumb}
      alt={alt}
      onError={() => setFailed(true)}
      loading="lazy"
      decoding="async"
      w="full"
      h="full"
      objectFit="cover"
      pointerEvents="none"
      draggable={false}
    />
  );
}

export function GalleryThumbnails({
  title,
  cover,
  images,
  index,
  setIndex,
}: {
  title: string;
  cover: string;
  images: string[];
  index: number;
  setIndex: (index: number) => void;
}) {
  const viewport = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; scroll: number; pointer: number; dragged: boolean } | null>(
    null,
  );
  const suppressClick = useRef(false);
  const [overflow, setOverflow] = useState(false);
  useEffect(() => {
    const root = viewport.current;
    if (!root) return;
    const button = root.children[index] as HTMLElement | undefined;
    const measure = () => {
      const overflows = root.scrollWidth > root.clientWidth + 1;
      setOverflow(overflows);
      if (!overflows || !button || drag.current?.dragged) return;
      // Keep the selection ring inside the gutter even when both sizes overflow.
      const gutter = parseFloat(getComputedStyle(root).paddingLeft);
      const start = button.offsetLeft - gutter;
      const end = button.offsetLeft + button.offsetWidth + gutter;
      if (start < root.scrollLeft) root.scrollLeft = start;
      else if (end > root.scrollLeft + root.clientWidth) root.scrollLeft = end - root.clientWidth;
    };
    measure();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    observer?.observe(root);
    if (button) observer?.observe(button);
    if (!observer) window.addEventListener('resize', measure);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [images.length, index]);
  return (
    <Flex
      ref={viewport}
      data-gallery-thumbnails=""
      cursor={overflow ? 'grab' : 'default'}
      className="custom-scrollbar"
      role="group"
      aria-label="Image thumbnails"
      onPointerDown={(event) => {
        suppressClick.current = false;
        if (event.pointerType !== 'mouse' || event.button !== 0 || !overflow) return;
        drag.current = {
          x: event.clientX,
          scroll: event.currentTarget.scrollLeft,
          pointer: event.pointerId,
          dragged: false,
        };
      }}
      onPointerMove={(event) => {
        const current = drag.current;
        if (!current || event.buttons !== 1) return;
        const delta = event.clientX - current.x;
        if (Math.abs(delta) > 5) current.dragged = true;
        if (!current.dragged) return;
        event.currentTarget.setPointerCapture(current.pointer);
        event.currentTarget.scrollLeft = current.scroll - delta;
        suppressClick.current = true;
      }}
      onPointerUp={(event) => {
        if (drag.current && event.currentTarget.hasPointerCapture(drag.current.pointer))
          event.currentTarget.releasePointerCapture(drag.current.pointer);
        drag.current = null;
      }}
      onPointerCancel={() => {
        drag.current = null;
      }}
      onClickCapture={(event) => {
        if (suppressClick.current) {
          event.preventDefault();
          event.stopPropagation();
          suppressClick.current = false;
        }
      }}
      position="relative"
      gap={2}
      overflowX="auto"
      px={2}
      py={1}
      minW={0}
      w="full"
      justifyContent="safe center"
      touchAction="auto"
    >
      {images.map((image, imageIndex) => (
        <Box
          asChild
          key={`${image}-${imageIndex}`}
          flexShrink={0}
          w={{ base: '80px', md: '96px' }}
          h={{ base: '68px', md: '80px' }}
          borderRadius="lg"
          overflow="hidden"
          borderWidth="2px"
          borderColor={index === imageIndex ? 'shelves.rim' : 'shelves.glass'}
          boxShadow={index === imageIndex ? 'selectedThumbnail' : 'none'}
          position="relative"
          focusVisibleRing="inside"
          focusRingColor="shelves.amber"
          _hover={{ borderColor: 'shelves.link' }}
          transitionProperty="border-color"
          transitionDuration="fast"
          _motionReduce={{ transition: 'none' }}
          bg="shelves.raised"
        >
          <button
            type="button"
            aria-label={
              imageIndex === 0 && cover
                ? 'Show box art'
                : `Show photo ${cover ? imageIndex : imageIndex + 1}`
            }
            aria-pressed={index === imageIndex}
            onClick={() => setIndex(imageIndex)}
          >
            {imageIndex === 0 && cover && (
              <Text
                position="absolute"
                bottom={0}
                left={0}
                right={0}
                bg="blackAlpha.800"
                color="white"
                fontSize="xs"
                py={0.5}
                zIndex={1}
              >
                Box art
              </Text>
            )}
            <ThumbnailImage source={image} alt={`${title} thumbnail ${imageIndex + 1}`} />
          </button>
        </Box>
      ))}
    </Flex>
  );
}
