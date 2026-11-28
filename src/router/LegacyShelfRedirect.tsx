import { Navigate, useLocation } from 'react-router-dom';

export default function LegacyShelfRedirect() {
  const { pathname, search, hash } = useLocation();
  const destination = pathname
    .replace(/^\/shelves\/?$/i, '/')
    .replace(/^\/shelves\/category\//i, '/shelf/')
    .replace(/^\/shelves\/collection\//i, '/item/');
  return <Navigate replace to={{ pathname: destination, search, hash }} />;
}
