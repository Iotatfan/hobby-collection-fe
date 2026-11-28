import { Suspense } from 'react';
import { RouterProvider, createBrowserRouter } from 'react-router-dom';
import { routes, type IRoute } from '@/router/index';
import { Box, Flex, Spinner } from '@chakra-ui/react';

const toRouteObjects = (routeItems: IRoute[]): Parameters<typeof createBrowserRouter>[0] => {
  return routeItems.map(({ name, path, component: Component, handle, children }) => ({
    id: name,
    path,
    element: <Component />,
    handle,
    children: children ? toRouteObjects(children) : undefined,
  }));
};

const router = createBrowserRouter(toRouteObjects(routes), {
  basename: import.meta.env.BASE_URL,
});

const RouteFallback = () => {
  const pathname = window.location.pathname.slice(import.meta.env.BASE_URL.length);
  const shelves = !pathname || /^(?:shelves|shelf|item)(?:\/|$)/i.test(pathname);
  return (
    <Flex
      w="100%"
      h="100vh"
      bg={shelves ? 'shelves.surface' : 'background.bg'}
      color={shelves ? 'white' : undefined}
      justifyContent="center"
      alignItems="center"
    >
      <Spinner size="xl" />
    </Flex>
  );
};

const fallback = <RouteFallback />;

function App() {
  return (
    <Suspense fallback={fallback}>
      <Box minH="100dvh" bg="background.bg">
        <RouterProvider router={router} fallbackElement={fallback} />
      </Box>
    </Suspense>
  );
}

export default App;
