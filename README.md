# Hobby Collection

A React frontend for browsing a hobby collection and managing its records and catalog data.

- **Shelves** (`/`) is the default view. Browse categories, filter a shelf, and open an item's gallery and specifications.
- **Classic View** (`/classic`) offers a filterable collection list and collection statistics.
- **Admin** (`/admin/login`) provides access to create and edit collection records and manage catalog options.

The frontend uses TypeScript, Vite, React Router, Chakra UI, and Framer Motion. It calls a separate collection API.

## Local setup

Use Node.js 22.12 or later and npm. Vite requires at least Node.js 22.12 on the Node.js 22 line, and Wrangler requires Node.js 22 or later.

1. Install dependencies with `npm ci`.
2. Copy [`.env.example`](.env.example) to `.env`. Set `VITE_API_BASE_URL` to a running collection API. The example points to `http://localhost:8080`. Set `VITE_CLOUDINARY_CLOUD_NAME` if your collection uses Cloudinary image paths.
3. Run `npm run dev` and open the URL printed by Vite.

Admin sign-in requires the password configured on the backend.

## Checks and preview

| Command                | Purpose                                        |
| ---------------------- | ---------------------------------------------- |
| `npm run build`        | Type-check and build the production bundle     |
| `npm run lint`         | Run ESLint                                     |
| `npm run format:check` | Check formatting with Prettier                 |
| `npm run preview`      | Build and start the local Cloudflare Worker    |
| `npm run test:e2e`     | Run Playwright against the configured base URL |

For Playwright, use the separate local-server setup in [Validation and deployment](docs/validation.md#playwright-setup).

## Documentation

- [Architecture](docs/architecture.md) covers routes, layouts, the Chakra theme, and the Shelves workspace.
- [Data, authentication, and configuration](docs/data-and-auth.md) covers API calls, admin authentication, caching, and browser and Worker settings.
- [Validation and deployment](docs/validation.md) covers development commands, Playwright, and Cloudflare Worker preview and deployment.
