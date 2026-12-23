# Delish Restaurant – Frontend

HTML5, CSS3 and Vanilla JavaScript ES Modules. No framework, no build step.

## Run locally
Serve the `frontend/` folder from its root (paths are root-relative):

    npx serve .        # or VS Code Live Server

Customer pages use client-side navigation with browser Back and Forward support; direct page URLs still work.

1. Copy your Firebase **web app** config into `src/config/firebase-config.js`.
2. Start the backend on `http://localhost:5000` (see `src/config/app-config.js`).

## Status
- Phase 1 (foundation): done – tokens, global CSS, navbar, footer, toast, `api.service.js`, Firebase config.
- Phase 2 (auth): login done; register and forgot password pending.
- Customer pages other than login: waiting for approved designs.

## Confirmed backend endpoints
POST `/users/sync` · GET `/users/me` · PATCH `/users/me`. Everything else must be confirmed first.

## Homepage images and mock data
The homepage uses MOCK data from `src/services/mock/home.mock.js` (clearly separated from `api.service.js`).
Add photos to `public/images/` using the file names in that file (hero.jpg, dish-*.jpg, restaurant-*.jpg).
Missing images fall back to a placeholder icon.
