# BuscaTuNido Web

Mobile-first web application for BuscaTuNido, built with Next.js, Tailwind CSS, and shadcn/ui.

<p align="center">
  <img src="assets/map-dark.png" alt="BuscaTuNido - Dark Mode" width="48%" />
  &nbsp;
  <img src="assets/map-light.png" alt="BuscaTuNido - Light Mode" width="48%" />
</p>

## Deployment

The production web app runs on [Vercel](https://buscatunido.vercel.app/). Set `API_INTERNAL_URL` to the assigned Cloud Run service URL. The API serves Swagger at `/api/docs` on that host.

## Getting Started

### Prerequisites

- Node.js 24.x
- pnpm 12.21.0

### Environment Configuration

Copy `.env.example` to `.env.local` (or `.env`) and adjust values as needed:

```bash
cp .env.example .env.local
```

- `API_INTERNAL_URL` is the absolute server-side API address. Use `http://localhost:4000` for local development.
- `NEXT_PUBLIC_API_URL` controls browser requests. Keep `/api` for the Next.js rewrite to `API_INTERNAL_URL`.
- `NEXT_PUBLIC_APP_URL` is the canonical public address for the web app.
- `NEXT_PUBLIC_STORAGE_BASE_URL` is the public Cloudflare R2 media address, such as `https://media.buscatunido.cl`. The browser also loads local API uploads directly during development.
- `NEXT_PUBLIC_TURNSTILE_SITE_KEY` is the public site key for the login challenge. Keep the matching secret in the API environment.

### Commands

```bash
# Install dependencies
pnpm install

# Start development server (Turbopack)
pnpm dev

# Build production bundle
pnpm build

# Start production server
pnpm start

# Format and lint autofix (Biome)
pnpm run check

# Code quality check (Biome read-only)
pnpm run review

# Run the frontend test suite
pnpm run test
```
