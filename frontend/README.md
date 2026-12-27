# Delish Restaurant – Frontend

HTML5, CSS3 and Vanilla JavaScript ES Modules. No framework, no build step.

## Run locally
Serve the `frontend/` folder from its root (paths are root-relative):

    npx serve .        # or VS Code Live Server

Customer pages use client-side navigation with browser Back and Forward support; direct page URLs still work.

1. Set the public Firebase Web App fields and `API_BASE_URL` in `.env` (start from `.env.example`).
2. Run `node scripts/generate-public-config.mjs` before serving or packaging the frontend. This writes the browser-readable `public-config.js` used by native ES modules.
3. Start the backend on `http://localhost:5000` for local development. The API base path is `/api/v1`.

`public-config.js` contains only public Firebase Web App identifiers and the API URL. Never put Firebase Admin credentials, database passwords, or server secrets in `.env` or the generated file. If Firebase fields are blank, auth pages show a configuration error and auth calls fail safely.

## Status
- Phase 1 (foundation): done – tokens, global CSS, navbar, footer, toast, `api.service.js`, Firebase config.
- Authentication includes email login, registration, Google login, and password reset.
- Customer pages other than login: waiting for approved designs.

## Confirmed backend endpoints
POST `/users/sync` · GET `/users/me` · PATCH `/users/me`. Everything else must be confirmed first.

## Homepage images and mock data
The homepage uses MOCK data from `src/services/mock/home.mock.js` (clearly separated from `api.service.js`).
Add photos to `public/images/` using the file names in that file (hero.jpg, dish-*.jpg, restaurant-*.jpg).
Missing images fall back to a placeholder icon.
