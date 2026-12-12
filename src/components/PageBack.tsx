import { Box, Button } from '@chakra-ui/react';
import { ArrowLeft } from 'lucide-react';
import type { MouseEventHandler } from 'react';
import { Link, type LinkProps } from 'react-router-dom';

type PageBackProps = { label: string; shelf?: boolean } & (
  | { link: LinkProps; onClick?: never }
  | { link?: never; onClick: MouseEventHandler<HTMLButtonElement> }
);

export default function PageBack({ label, shelf, link, onClick }: PageBackProps) {
  const content = (
    <>
      <ArrowLeft aria-hidden="true" />
      {label}
    </>
  );

  return (
    <Box mb={3}>
      <Button
        asChild={Boolean(link)}
        data-shelf-back={shelf ? '' : undefined}
        onClick={onClick}
        variant="plain"
        size="sm"
        minH={11}
        minW={11}
        px={0}
        gap={2}
        color={shelf ? 'shelves.link' : 'fg.muted'}
        textStyle="controlLabel"
        _hover={{ textDecoration: 'underline' }}
        focusVisibleRing="outside"
      >
        {link ? <Link {...link}>{content}</Link> : content}
      </Button>
    </Box>
  );
}
