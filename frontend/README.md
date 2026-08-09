<!-- Copyright (c) 2026 Interchouette-ITC -->
<!-- SPDX-License-Identifier: BUSL-1.1 -->

# Frontend

The Nx workspace contains the Angular `www` application and NestJS `api`.
The browser sends `/api` requests to NestJS. NestJS uses the Rust backend
for market and LLM operations and PostgREST for database-backed operations.
The development proxy forwards `/api` to port 3000.

## Development

Install Node.js 24 and npm. From this directory:

```sh
npm ci
npm run start:api
# In a second terminal:
npm run start:www
```

The applications also need their configured backend services. Review
[`.env.example`](.env.example), the [backend guide](../backend/README.md),
and the [local development guide](../docs/DEVELOPMENT.md) before starting them.
Keep credentials out of version control.

## Checks and builds

From the repository root:

```sh
make lint-frontend
make test-frontend
```

From this directory, `npm run build:www` and `npm run build:api` build the two
applications. See [`package.json`](package.json) for E2E and scenario scripts;
these may require browsers and a running stack. The frontend consumes the
committed [`wasm/pkg`](../wasm/pkg/) package; rebuild it from the repository
root with `make pack` when changing the Rust WASM bindings.
