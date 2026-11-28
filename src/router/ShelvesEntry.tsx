import { lazy } from 'react';
import { Navigate, useLocation } from 'react-router-dom';

const ShelvesWorkspace = lazy(() => import('@/layouts/shelves'));
const classicListKeys = [
  'collection',
  'collection_type_id',
  'limit',
  'offset',
  'sort',
  'sortby',
  'release_type_id',
  'release_type',
  'groups',
  'grade_id',
  'scale_id',
];

export default function ShelvesEntry() {
  const { pathname, search, hash } = useLocation();
  if (pathname === '/' && search) {
    const params = new URLSearchParams(search);
    if (classicListKeys.some((key) => params.has(key))) {
      return <Navigate replace to={{ pathname: '/classic', search, hash }} />;
    }
  }
  return <ShelvesWorkspace />;
}
