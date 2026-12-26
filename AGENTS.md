# AGENTS.md

Guidance for AI coding agents working on `electron-preferences`.

## Project Overview

`electron-preferences` is an Electron library that provides:

1. **Main-process preferences store (`index.js`)**: `ElectronPreferences` (extending `EventEmitter2`) persists JSON preferences to disk, merges defaults, emits change/button events, encrypts/decrypts secrets via Electron `safeStorage`, and manages the preferences `BrowserWindow`.
2. **Preload bridge (`preload.js`)**: Exposes `window.api` to the preferences renderer via `contextBridge` with `contextIsolation: true`.
3. **Renderer GUI (`src/app/`, `scss/`, `assets/`)**: A React + SCSS application bundled by Webpack into `build/` and loaded into the preferences `BrowserWindow`.
4. **Demo app (`example/`)**: A standalone Electron app importing `../` (`index.js`) to exercise all field types, conditional visibility, themes, custom CSS, and IPC APIs.

- **Default branch**: `development` (`main` tracks releases).
- **Published package files** (`package.json` `"files"`): `index.js`, `preload.js`, `build/`. Any edit under `src/`, `scss/`, or `assets/` must be built into `build/` to take effect at runtime.

## Repository Layout

```text
.github/workflows/ci.yml  # GitHub Actions CI (Node 22: tests, build, test lint)
index.js                  # Main-process ElectronPreferences class & ipcMain handlers (CommonJS)
preload.js                # Context-isolated preload script exposing window.api (CommonJS)
webpack.config.js         # Bundles src/app/index.jsx -> build/app.js and copies assets/ -> build/
vitest.config.mjs         # Vitest config (React JSX plugin + virtual CSS/SCSS stub)
assets/
  index.html              # Renderer HTML shell (#window mount point)
  svg/*.svg               # Bundled sidebar section icons (referenced by filename without .svg)
scss/
  style.scss              # Root stylesheet (light/dark theme + @imports of component styles)
src/app/
  index.jsx               # React root (<App />), IPC bootstrap, debounced saving (ESM)
  utils/                  # debounce.js, isArray.js, keycodeToChar.js, newGuid.js
  components/
    generic/hideable/     # HideableComponent evaluating section/group/field hideFunction
    sidebar/              # Section tab list with SVG mask icons & keyboard navigation
    main/                 # Scrollable active section panel
      components/group/   # Group container & fieldMap dispatching field.type -> component
        components/fields/# Field components (see Field System below)
test/
  setup.js                # Global Vitest setup (@testing-library/jest-dom + RTL cleanup)
  helpers/electronMock.js # Reusable Electron mock injected into CJS require.cache
  utils/                  # Pure utility unit tests
  main/                   # Main-process ElectronPreferences & IPC tests (real temp fs)
  preload/                # Preload contextBridge & deserialization tests
  components/             # Core UI & all 13 field component tests (jsdom + RTL)
  app/                    # Renderer App smoke test (src/app/index.jsx)
example/                  # Demo Electron app (main.js, preferences.js, preload.js, renderer.js)
misc/
  build-icon-list.js      # Helper script to generate README icon table (requires handlebars & glob)
```

## Commands

| Command | Purpose |
| --- | --- |
| `npm run build` | Clean `./build` and run production Webpack build (also runs via `prepare`). |
| `npm run build:dev` | Clean `./build` and run development Webpack build. |
| `npm run lint` | Run `eslint . --fix --ext .js,.jsx,.ts,.tsx` (**mutates files in place**). |
| `npm run example` | Launch the demo Electron app (`cd example && electron main.js`). Requires `build/`. |
| `npm run build:example` | Run `npm run build` followed by `npm run example`. |
| `npm test` | Run the Vitest unit and component test suite once (`vitest run`). |
| `npm run test:watch` | Run Vitest in interactive watch mode. |

> **Runtime & install note**: `.nvmrc` currently specifies Node `16`, while modern environments run newer Node versions (e.g. Node 22). Until legacy dependencies are cleaned up (#222), `npm install` requires `--legacy-peer-deps` due to `cache-loader@4.1.0` declaring a `webpack@^4` peer dependency alongside `webpack@5`.

## Architecture & IPC Contract

### Main Process (`index.js`)

- `new ElectronPreferences(options)`:
  - Required option: `options.config.dataStore` (legacy top-level `options.dataStore` and `options.css` still work with deprecation warnings).
  - Loads existing JSON synchronously via `loadJsonFile.sync` and merges `options.defaults` per top-level section key.
  - Invokes optional `options.onLoad(preferences)` before initial `save()`, and `options.afterLoad(this)` after registering IPC listeners.
  - Public methods/properties: `show(section?)`, `close()`, `value(key?, value?)`, `save()`, `broadcast()`, `resetToDefaults()`, `decrypt(encryptedBase64)`, `getBrowserWindowOptions()`, plus getters `dataStore`, `browserWindowOverrides`, `config`, `defaults`, `preferences`.
  - Events emitted: `'save'` (frozen deep clone of preferences) and `'click'` (button field `key`).
  - `BrowserWindow` enforces `contextIsolation: true` and `nodeIntegration: false` via `unOverridableWebPreferences`.
  - Custom CSS (`config.css`, resolved relative to `app.getAppPath()`) and initial section selection (`show(section)`) are applied on `webContents` `dom-ready` using `executeJavaScript` (always ending with `;0` to avoid non-cloneable return values).

### IPC Channels

- **Renderer → Main (sync)**: `getSections`, `getPreferences`, `getDefaults`, `getConfig`, `showOpenDialog`, `encrypt`, `decrypt` (`decrypt` is handled in `index.js` for host app preloads like `example/preload.js`, not exposed in library `preload.js`).
- **Renderer → Main (async / sync-compatible)**: `setPreferences` (sets `event.returnValue = null`, triggers `save()`, `broadcast()`, and emits `'save'`), `sendButtonClick`, `showPreferences`, `closePreferences`, `restoreDefaults`, `resetToDefaults`.
- **Main → All Renderers**: `preferencesUpdated` (sent by `broadcast()` to all `webContents`; exposed via `api.onPreferencesUpdated` in `preload.js`).
- **Function serialization**: `getSections` serializes `options.sections` with `serialize-javascript` so `hideFunction` callbacks survive IPC; `preload.js` deserializes them via `eval('(' + serializedJavascript + ')')`.

### Field System (`src/app/components/main/components/group/`)

`fieldMap` in `src/app/components/main/components/group/index.jsx` maps `field.type` to React components:

- `accelerator`, `button`, `checkbox`, `color`, `directory`, `dropdown`, `file`, `list`, `message`, `number` (shares `TextField`), `radio`, `secret`, `slider`, `text`.

To add a new field type:
1. Create `src/app/components/main/components/group/components/fields/<type>/index.jsx` (and optional `style.scss`).
2. Register it in `fieldMap` in `src/app/components/main/components/group/index.jsx`.
3. Import its `style.scss` in `scss/style.scss` (component SCSS is not auto-imported by JS).
4. Add usage to `example/preferences.js` and document its properties in `README.md`.
5. Add unit/component tests under `test/components/fields/<type>.test.jsx`.

## Testing

The test suite uses **Vitest** + **React Testing Library** + **jsdom** (`vitest.config.mjs`, `test/setup.js`):

- **Environments**: Tests default to `node` (main process, preload, utilities). Renderer and component tests opt into `jsdom` via `// @vitest-environment jsdom` at the top of the file.
- **Mocking Electron (CommonJS)**: Because `index.js` and `preload.js` load Electron via CommonJS `require('electron')`, main/preload tests use `createElectronMock()` and `installElectronMock()` from `test/helpers/electronMock.js` (which injects the mock into `require.cache`) and call `electronMock.reset()` between tests to prevent `ipcMain` listener leaks.
- **Disk persistence**: `test/main/index.test.js` uses real temporary directories (`os.tmpdir()`) rather than mocking `fs`, exercising `load-json-file` and `write-json-file` for real. Because `save()` does not return a Promise (#216), persistence assertions wait with `vi.waitFor(...)` and temp dirs are removed in `afterAll`.
- **Styles in tests**: `vitest.config.mjs` intercepts `.scss`/`.sass`/`.css` imports with a virtual empty module so `src/app/index.jsx` can be tested without invoking legacy `sass@1.55`.
- **`ReactModal` components**: Tests for `ListField` and `SecretField` mount into a dedicated `div` passed to `ReactModal.setAppElement(appRoot)` (passing `document.body` causes ReactModal to set `aria-hidden="true"` on its own portal).
- **Known bugs tracked with `it.fails`**: Confirmed bugs with open GitHub issues are encoded as `it.fails('... (GH #N)', ...)` tests. When fixing one of those issues, remove `.fails` from the corresponding test so it actively guards the fix.
- **Linting tests**: Check test files with `npx eslint --ext .js,.jsx,.mjs test/ vitest.config.mjs` without mutating untouched source files.
- **CI (`.github/workflows/ci.yml`)**: Runs on `ubuntu-latest` (Node 22) for pushes and PRs targeting `development` or `main`. Installs with `ELECTRON_SKIP_BINARY_DOWNLOAD=1 npm ci --legacy-peer-deps` (until #222 removes `cache-loader`), then runs `npm test`, `npm run build`, and the test ESLint check.
- **Electron E2E**: Full Playwright + Electron E2E tests are not yet set up and are tracked as a follow-up in #230.

## Code Style & Tooling Conventions

- **Module formats**:
  - Main process, preload, webpack config, and `example/`: CommonJS (`'use strict'`, `require`/`module.exports`).
  - Renderer (`src/app/**`): ES modules (`import`/`export`), transpiled by Babel + Webpack.
- **Formatting conflict (important)**:
  - `.eslintrc` extends `plugin:react/recommended` and `xo`, enforcing **tab** indentation, `padded-blocks: always`, `array-bracket-spacing: always`, `object-curly-spacing: always`, semicolons, and blank lines before `return` / after multiline blocks.
  - `.editorconfig` and `package.json` `"prettier"` specify **2 spaces**.
  - Because `npm run lint` runs `eslint --fix`, avoid running it blindly across untouched files unless you intend to reformat them (or until linting/formatting config is unified).

## Known Tech Debt & Gotchas

Keep these in mind when upgrading dependencies, refactoring, or writing tests:

1. **Global `ipcMain` listener leaks**: `new ElectronPreferences(...)` registers listeners directly on `ipcMain` without removing them on teardown. Unit tests instantiating `ElectronPreferences` multiple times must mock or clean up `ipcMain` listeners between tests.
2. **Unawaited async writes**: `save()` invokes `writeJsonFile(...)` without returning or awaiting the Promise. Tests checking disk persistence need to account for async writes (or `save()` should return the Promise).
3. **Renderer state sync**: `src/app/index.jsx` mutates `preferences` in place in `onFieldChange`, uses deprecated `ReactDOM.render` (React 18), and does not subscribe to `api.onPreferencesUpdated` to refresh an already-open preferences window when preferences change from the main process.
4. **Known bugs in main process & field/UI components** (covered by `it.fails` tests where applicable):
   - `index.js`: `value()` with no arguments returns `undefined` instead of a deep clone of all preferences (#226); `getBrowserWindowOptions()` overwrites `webPreferences.devTools` with `undefined` when `debug` is falsy (#227); `save()` does not return the `writeJsonFile` Promise (#216).
   - `fields/accelerator/index.jsx`: `modifierKeyCodes` is an Array but calls `.has(event.which)` (throws if `allowOnlyModifier` is enabled, #218).
   - `sidebar/index.jsx`: `onTablistKeyDown` is passed unbound (`onKeyDown={ this.onTablistKeyDown }`), making `this` undefined during keyboard navigation (#196); `<HideableComponent>` in `sidebar/index.jsx` and `main/index.jsx` is missing a `key` prop on the outer element (#221).
   - `fields/button/index.jsx`: compares `this.hideLabel === 'true'` (string) instead of boolean `true` (#219).
   - `fields/secret/index.jsx`: binds modal input to `this.value` (no getter exists; state is `this.state.updatedSecret`), misspells `this.modalCloseTimeoutMs` (getter is `modalCloseTimeoutMS`), and uses global `api` without `/* global api */` (#220).
   - `fields/list/index.jsx`: sets `selected` on `<option>` instead of controlling `<select value={...}>`, and never calls `ReactModal.setAppElement(...)` (#221).
   - `fields/slider/index.jsx`: treats `value={0}` as falsy (`this.props.value || this.min`) and truncates fractional `step` values via `Number.parseInt` (#228).
   - Multiple field components (`ListField`, `DirectoryField`, `FileField`, `ColorField`, `CheckboxField`, `RadioField`) declare `PropTypes` for `value` that mismatch supported runtime types (#229).
5. **Stale/redundant dependencies**: `package.json` includes unused `babel-core` v6 alongside `@babel/core` v7, `cache-loader` (deprecated in Webpack 5), `electron` v23, `eslint` v8 / `xo` v0.52, and `react-color` (unmaintained with React 18 peer warnings).
6. **Duplicate IPC channels**: `index.js` defines both `restoreDefaults` and `resetToDefaults` with identical behavior.
7. **Security sensitivity**: `preload.js` uses `eval` for `serialize-javascript` deserialization, `fields/message/index.jsx` uses `dangerouslySetInnerHTML`, and `index.js` interpolates `config.css` / `section` into `executeJavaScript`. Be cautious not to weaken `contextIsolation` or expand untrusted input surfaces.
