import { Box, Button, IconButton, Text } from '@chakra-ui/react';
import { motion, useReducedMotion } from 'framer-motion';
import type { LucideIcon } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

const MotionBox = motion(Box);

interface ViewToggleButtonProps {
  to: string;
  label: string;
  icon: LucideIcon;
  floating?: boolean;
  caption?: string;
}

const ViewToggleButton = ({
  to,
  label,
  icon: Icon,
  floating = true,
  caption,
}: ViewToggleButtonProps) => {
  const navigate = useNavigate();
  const reduced = useReducedMotion();

  if (caption) {
    return (
      <Button
        id="view-toggle-btn"
        aria-label={label}
        title={label}
        onClick={() => navigate(to)}
        layerStyle="shelfPanel"
        variant="plain"
        color="shelves.text"
        borderRadius="full"
        h={12}
        minW={12}
        px={{ base: 0, md: 4 }}
        gap={2}
        focusVisibleRing="outside"
        focusRingColor="shelves.link"
        _hover={{ bg: 'shelves.raised', borderColor: 'shelves.link' }}
        _active={{ bg: 'shelves.surface' }}
        _motionReduce={{ transition: 'none' }}
      >
        <Icon aria-hidden="true" />
        <Text as="span" hideBelow="md">
          {caption}
        </Text>
      </Button>
    );
  }

  return (
    <MotionBox
      position={floating ? 'fixed' : 'relative'}
      bottom={floating ? { base: '24px', md: '32px' } : undefined}
      right={floating ? { base: '24px', md: '32px' } : undefined}
      zIndex={1000}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      whileHover={reduced ? undefined : { scale: 1.1 }}
      whileTap={reduced ? undefined : { scale: 0.92 }}
    >
      <IconButton
        id="view-toggle-btn"
        aria-label={label}
        title={label}
        onClick={() => navigate(to)}
        borderRadius="full"
        size="lg"
        w={14}
        h={14}
        bg="blue.800"
        color="white"
        shadow="0 8px 32px rgba(30, 58, 138, 0.45), 0 2px 8px rgba(0,0,0,0.25)"
        _hover={{
          bg: 'blue.700',
          shadow: '0 12px 40px rgba(30, 58, 138, 0.6), 0 4px 12px rgba(0,0,0,0.3)',
        }}
        _active={{ bg: 'blue.900' }}
      >
        <Icon size={22} />
      </IconButton>
    </MotionBox>
  );
};

export default ViewToggleButton;
