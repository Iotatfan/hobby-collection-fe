import { useNavigate } from 'react-router-dom';
import PageBack from '@/components/PageBack';
import { useShelfLocation } from '@/layouts/shelves/scene';
import { warmShelfRoute } from '@/layouts/shelves/warmup';
import {
  canReturn,
  validOrigin,
  type ShelfNavigation,
} from '@/pages/collection_shelf/helpers/navigation';

export default function ShelfBackLink({
  destination,
  preload = false,
}: {
  destination?: '/' | '/classic';
  preload?: boolean;
}) {
  const location = useShelfLocation();
  const navigate = useNavigate();
  const origin = (location.state as ShelfNavigation | null)?.origin;
  const detailOrigin = !destination && validOrigin(origin) ? origin : undefined;
  const to = destination ?? detailOrigin?.path ?? '/';
  const label = detailOrigin?.label ?? (to === '/classic' ? 'collection' : 'shelves');
  const warm = preload ? () => warmShelfRoute(to) : undefined;

  return (
    <PageBack
      label={`Back to ${label}`}
      shelf
      link={{
        to,
        onClick: (event) => {
          if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
            return;
          if (origin?.path === to && canReturn(origin)) {
            event.preventDefault();
            navigate(-1);
          }
        },
        onMouseEnter: warm,
        onFocus: warm,
      }}
    />
  );
}
