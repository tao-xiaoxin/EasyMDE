# EasyMDE Agent Instructions

EasyMDE is a standalone WordPress 6.7+ / PHP 7.4+ Markdown editor plugin with split-pane live preview, local assets, and WordPress-native media, revisions, saving, and publishing. Admin UI uses React 18 (`wp.element`), TypeScript, and Vite in `frontend/src/`, built to `assets/build/`.

## Directories

- `src/` — PHP backend (`Admin/`, `Content/`, `Frontend/`, `ImageHosting/`, `Rest/`, `Support/`, `Theme/`, `Plugin.php`).
- `frontend/src/` — React 18 / TypeScript admin editor, Settings Center, and public bundles.
- `assets/` — Compiled builds (`build/`), CSS (`css/`, `themes/`), vendored libs (`vendor/`), images, math atlas.
- `templates/` — Admin PHP view templates.
- `tests/` — PHPUnit (`Unit/`, `Integration/`), Node guardrails (`Node/`), Playwright E2E (`e2e/`).

## Validation

```bash
npm run frontend:check
npm run i18n:check
npm run notices:check
npm test
composer run lint:phpcs
composer run test:phpunit
```

## Core Principles

- PHP/WordPress owns auth, capabilities, nonces, persistence, revisions, and formal Markdown rendering (`league/commonmark`); React owns admin UI only.
- Read, open, and preview paths are zero-write; persist or migrate state only on explicit user Save.
- Keep all runtime assets local; never add CDNs, remote executable code, or unapproved external services.
- Treat client, stored, REST, and clipboard inputs as untrusted and test failure boundaries directly.
- Never fabricate unrun checks, fake success, or leak secrets, private data, or local paths.
- Keep diffs minimal and scoped; preserve unrelated edits and require human approval for merges, closures, pushes, or destructive Git actions.
