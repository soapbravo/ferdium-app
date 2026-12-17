# Offline fork of Ferdium

This repository is a fork of [ferdium/ferdium-app](https://github.com/ferdium/ferdium-app) that is meant to work fully offline. People sign in through the embedded local server, and recipes and their icons ship inside the build. Everything below sits on top of upstream `develop`. Keep this file current whenever you add, change or drop a fork-only change.

## Remotes and branches

| Remote | Repository | Role |
|---|---|---|
| `origin` | `soapbravo/ferdium-app` | This fork. Work happens on `develop`. |
| `srcgit` | `ferdium/ferdium-app` | Upstream. Never push here. |

The fork's commits are kept as a linear series on top of `srcgit/develop` and are not merged. To sync with upstream:

```bash
git fetch srcgit origin
git branch backup/develop-before-rebase-$(date +%Y%m%d) develop   # safety net, keep local
git rebase srcgit/develop
# resolve conflicts, then: pnpm install, pnpm typecheck, pnpm test, pnpm build
git push --force-with-lease=develop:$(git rev-parse origin/develop) origin develop
```

Always pin the lease to the old remote commit, as shown above. Never run a bare `--force`.

When you resolve conflicts, keep the fork's intent described below. For example, `electron-builder.yml` stays x64-only even if upstream adds arm64 targets.

## Fork-only changes

Find the commits with `git log --oneline srcgit/develop..develop`. Hashes change on every rebase, so refer to them by subject.

### 1. Local-server sign-in on 127.0.0.1 (`feat: use 127.0.0.1 since VPNs do not support localhost`)

- Every `localhost` the app uses is replaced with `127.0.0.1`, because some VPN clients break the resolution of `localhost`. The affected files are:
  - `src/config.ts` (`LOCAL_HOSTNAME`, `LOCAL_API`, `LOCAL_WS_API`, `LOCAL_API_WEBSITE`, `LOCAL_TODOS_FRONTEND_URL`)
  - `src/electron/ipc-api/localServer.ts`
  - `src/index.html` (livereload)
  - `src/internal-server/env.ini`
  - `src/internal-server/config/database.js` and `session.js`
- `src/helpers/serverless-helpers.ts` shows an `alert('Login using local server')` before it signs in to the local server. It carries an `eslint-disable-next-line no-alert`, because the pre-commit hook allows zero lint warnings.
- After upstream merges, check new code for `localhost`: `git grep -n localhost -- src`.

### 2. Default settings (`feat: update config`)

- `liftSingleInstanceLock` defaults to `true` in `DEFAULT_APP_SETTINGS` (`src/config.ts`), so several instances can run at once.

### 3. Build targets and offline Electron cache (`feat: add copilot, use offline asset for build`)

- `electron-builder.yml` builds x64 only, for every platform. Upstream's arm64 targets and the Windows arm64 zip are removed.
- `electron-builder.env` sets `ELECTRON_CACHE=.cache/electron` and `ELECTRON_SKIP_DOWNLOAD=1`. electron-builder 26 does not honour these. It reads the Electron zip from `%LOCALAPPDATA%\electron\Cache` on Windows. To build offline, put `electron-v<version>-win32-x64.zip` there, or set `electronDownload.cache` in `electron-builder.yml`.
- `.github/copilot-instructions.md` was added for Copilot. Its Node and pnpm versions are out of date. This file and `CLAUDE.md` are authoritative.

### 4. electron-builder 26.18.1 (`fix: bump electron-builder to 26.18.1 so string-width is packaged`)

- In electron-builder 26.15.x, the pnpm module collector dropped `string-width` from `app.asar`. The cause is the `string-width-cjs` npm alias. Without that package, `sqlite3` fails to load (node-pre-gyp → npmlog → gauge → wide-align → string-width). The internal server then returns 500, and the login screen shows "Could not load services and user information".
- Upstream has the same fix open as [ferdium/ferdium-app#2624](https://github.com/ferdium/ferdium-app/pull/2624). Once upstream ships it, drop this commit during the rebase.
- `pnpm-workspace.yaml` pins `'app-builder-lib>@noble/hashes': 1.8.0`. Versions 1.8.1 and 1.8.2 appeared right after the December 2026 npm worm wave. Remove the pin only after checking that newer releases are clean.
- After every build, confirm the internal server can load its modules. On a fresh profile, sign in with "Use Ferdium without an Account". It must not show the red banner, and the main log must not contain `Cannot find module`.

### 5. Recipe icons bundled for offline use (`feat: bundle recipe icons so they render offline`)

- Recipes point their icons at a CDN (`cdn.franzinfra.com` / `cdn.jsdelivr.net`), so the icons break offline.
- `esbuild.mjs` (`copyRecipeIcons`) copies `recipes/recipes/<id>/icon.svg` to `build/recipes/icons/<id>.svg`. That folder ends up in `resources/app.asar.unpacked/recipes/icons`.
- `bundledRecipeIcon(recipeId, url)` in `src/helpers/asar-helpers.ts` swaps any `http(s)` icon URL for the bundled file's `file://` URL when that file exists. Otherwise it keeps the remote URL. Results are cached per recipe id.
- It is used in three places:
  - `src/models/Recipe.ts` (`defaultIcon`, which the sidebar service icons use)
  - `src/models/RecipePreview.ts` (`icons.svg`, which the recipe list and welcome screen use)
  - `src/components/auth/SetupAssistant.tsx`
- Tests are in `test/helpers/asar-helpers.test.ts`.
- Recipes without an `icon.svg` upstream (for example `it-tools`, which uses a favicon from its own site) still need the network for their icon.

### 6. `scripts/add-latest-recipes.cmd` (`feat: add script to install latest recipes into a build`)

Windows script that puts the latest recipes into an already-built app:

```bat
scripts\add-latest-recipes.cmd [FerdiumFolder]   & rem default: out\win-unpacked
```

1. It updates the `recipes` submodule to the latest `main` (`git submodule update --init --remote recipes`).
2. It installs the recipes' dependencies with a frozen lockfile, no install scripts and a 3-day minimum release age.
3. It runs `node scripts\package.js` inside `recipes`. It calls the script directly rather than `pnpm package`, which would trigger husky's `prepare` hook.
4. It replaces the `*.tar.gz` files, `all.json`, `featured.json` and `icons\` in `<FerdiumFolder>\resources\app.asar.unpacked\recipes`.

- At runtime the app reads only `<id>.tar.gz` (which must have `package.json` at its root), `all.json` and `icons\<id>.svg`. The other plain files in that folder are unused.
- Older builds (before change 5) do not use `icons\`.
- `.gitattributes` has `*.cmd text eol=crlf`. Without it, cmd misparses the script when it is checked out with LF line endings.
- Counting is done in pure cmd. Do not use `find /c`: in Git Bash's PATH it resolves to GNU `find` and crawls the drive.

## How recipes get into a build

`pnpm build` copies `recipes/archives/*.tar.gz` and `recipes/*.json` (see the `copy` plugin in `esbuild.mjs`) only if the submodule has been packaged first. Packaging output is gitignored, so a clean checkout builds without recipes. Either package the recipes before building, or run the script after building:

```bash
git submodule update --init recipes
cd recipes && pnpm install --frozen-lockfile --ignore-scripts && node scripts/package.js && cd ..
pnpm build
# or, after the build:
scripts\add-latest-recipes.cmd
```

The build output is in `out/`: `win-unpacked/`, `Ferdium-win-AutoSetup-<version>-x64.exe` and `Ferdium-win-Portable-<version>-x64.exe`. The version comes from `package.json`. It still matches upstream's nightly number, so file names don't tell fork builds apart from upstream builds.

## Dependency hygiene

Supply-chain attacks hit npm repeatedly in 2025–2026, so:

- Install with `pnpm install --frozen-lockfile`. Only packages listed under `allowBuilds` in `pnpm-workspace.yaml` may run install scripts. Keep that list minimal.
- When adding or bumping a dependency, use a minimum release age (for example `--config.minimum-release-age=4320`, which is 3 days in minutes). Before committing the lockfile, review every changed entry: check publish dates, provenance, install scripts, and the OSV and npm advisories.
- Prefer a `pnpm.overrides` pin in `pnpm-workspace.yaml`, with a comment explaining why, over accepting a suspicious fresh release.

## Testing the packaged app offline

- Set `FERDIUM_APPDATA_DIR` to an empty folder to run a build against a throwaway profile, so your real profile isn't touched. See `src/environment-remote.ts`.
- To test without internet, start the app with `--remote-debugging-port=<port>`. Then, over the Chrome DevTools Protocol, call `Network.setBlockedURLs` with `https://*` and `wss://*`.
- Then check that:
  - local-server sign-in works;
  - adding a service works;
  - sidebar and recipe-list icons load from `file:///.../app.asar.unpacked/recipes/icons/`.
