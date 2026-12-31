# Development and releases

## Building from source

`docker-compose.dev.yml` builds both images from your checkout instead of pulling
them:

```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d --build
```

## Tests

The server tests run on Node 18 and must pass. You don't need Node installed:

```bash
docker run --rm -v "$PWD/server:/app" -w /app node:18-bookworm-slim \
  sh -c 'npm ci && npm run test-text'
```

The tests use their own SQLite database, `server/test/messages.db`. If an interrupted
run causes `Migration table is already locked`, delete that file.

## Making changes

- Open pull requests against `main` and add a line to `CHANGELOG.md`.
- **Update the READMEs in the same change.** When you add or change something, check
  `README.md`, `client/README.md` and the guides in `server/docs`. Keep `README.md`
  short and put the detail in a guide. A new theme needs a screenshot in
  `docs/images`, using made-up messages.
- Make database schema changes with a Knex migration in `server/knex/migrations`.
- Each theme has its own `views/global/` and admin templates, so a change to one
  usually has to be made in all five. Files common to every theme are in
  `server/themes/_shared`, including the admin menu. A new settings section goes in
  `SettingsSections` in `admin.main.js` as well as in the page. Fonts are listed in `server/lib/appearance.js`.
- Never use an alias or system color for text directly. Pass it through the `readable`
  filter, or use `textOver` for text on top of it. Both are in
  `server/themes/_shared/public/javascripts/colours.js`.
- If users would notice the change, add it to `server/lib/whatsnew.json`, newest
  release first. Each version there must also be a heading in `CHANGELOG.md`. Leave a
  release out if it has nothing for users.

## Branches

- `main` is the default branch. Everything is built and released from it.
- `master` is a read-only mirror of upstream. To bring in upstream changes,
  fast-forward `master` from `upstream/master`, then merge it into `main`.

## Releasing

Versions are dates: `YYYY.M.D`, tagged `vYYYY.M.D`.

1. Rename the "Unreleased" heading in `CHANGELOG.md`, and any "Unreleased" entry in
   `server/lib/whatsnew.json`, to the new version.
2. Set the version in both packages. `npm version` keeps `package.json` and
   `package-lock.json` in step, which `npm ci` needs:

   ```bash
   (cd server && npm version YYYY.M.D --no-git-tag-version)
   (cd client && npm version YYYY.M.D --no-git-tag-version)
   ```

3. Commit, then tag and push:

   ```bash
   git tag -a vYYYY.M.D -m "YYYY.M.D"
   git push origin main --follow-tags
   ```

**Don't pad the month or day.** `v2026.7.29` works. `v2026.07.29` isn't valid semver,
so no version tag is published, and nothing reports an error.

## Image builds

GitHub Actions builds both images for `linux/amd64`, `linux/arm64` and
`linux/arm/v7`. A push to `main` builds only the images whose files changed; a
release tag builds both.

The ARM builds run under emulation. The server takes about 22 minutes when its
dependencies change, and far less when they come from the build cache.
