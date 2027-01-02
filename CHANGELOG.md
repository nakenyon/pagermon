# Unreleased

* **Raspberry Pis need a 64-bit system.** There are no more 32-bit ARM images, as Node
  24 has none. To check, run `docker version --format '{{.Server.Arch}}'`. If it says
  `arm`, reinstall with 64-bit Raspberry Pi OS (any Pi 3 or newer can run it) or stay
  on 2026.12.31, which keeps working.
* The server and client run on Node 24. Node 18 no longer gets security fixes.
* Libraries that nothing used are gone from both images, and the server no longer
  serves its installed libraries at `/node_modules`.
* A page that arrives late now appears in the message list in time order straight away.
  It used to sit at the top until the list was reloaded.

# 2026.12.31

* **The admin pages have a menu down the left-hand side.** It links to Aliases, Users,
  Systems, Imports and each part of Settings. Settings now shows one section at a
  time, each with its own address. They are still one form, so Save covers every
  section. PagerMon says when there are unsaved changes and asks before leaving. If a
  field stops a save, its section opens. On small screens the menu folds into a
  button. "Global" is now "General", "Auth" is "Sign-in" and "API keys", and
  "Monitoring" is "Analytics"; the pop-up and banner settings are under
  "Announcements".
* **Aliases are readable in any color.** On every theme, text in an alias color is
  shifted only as far as needed to read against the background. Text and icons on top
  of an alias or system color are white or black, whichever shows. The color itself is
  still used as set for cells and icons. The dark themes' red admin table text is
  lighter too.
* Compact Default shows the System column on windows narrower than 1366px, like the
  other themes.
* On phones, the Users button on the admin page opens Users. It led nowhere. The Help
  button opens this fork's guides.
* **Filter the message list by several aliases.** A searchable menu beside the system
  selector takes any number of aliases. The choice is kept in the page's address, so a
  filtered view can be bookmarked, and searching stays within it. Browser
  notifications follow the filter too. The new `GET /api/aliases` lists aliases
  without their capcodes, and `alias` on `/api/messages` and `/api/messageSearch`
  takes comma-separated ids.
* Changing page in the message list no longer loads the messages twice.
* Fixed: new messages did not appear in a filtered list that was empty, and pushed out
  older ones in a list shorter than a page.
* **Theme, font and font size now follow your login.** Choosing them while logged
  in saves them to your account, so they apply wherever you log in. An account
  without a choice takes on the browser's at the next login. Logged out, the
  choice still belongs to the browser.
* **Users see what changed after an update.** A small "What's new" box appears until
  it is dismissed, and can be reopened from a link in the footer. It lists only
  changes users would notice, from `server/lib/whatsnew.json`. Only logged-in users
  see it, unless "What's New for Visitors" is ticked in Settings.
* The font menu names the font that "Theme default" stands for.
* **New users can be emailed their login details.** Creating a user now sends them
  a link to the paging log, their username and a temporary password they must
  change when they first log in, within 7 days. Needs the Email settings and Site URL; without
  them, or with the box unticked, the admin sets a password as before.
* Reader Health's recent incidents and notification deliveries now clear
  themselves 14 days after an incident closes. Ongoing outages and unsent
  notifications are kept. Any older history is removed on the first start.
* **PagerMon says when a client is offline.** Clients check in every 5 minutes. After
  two missed check-ins a banner appears above the message list, until the client is
  back. Alerts can also go to Reader Health's email, Pushover, Telegram and Discord
  destinations. Admin settings list the clients, and choose who sees the banner
  (logged-in users by default). Update the server first, then each client.
* **The client supports the RTL-SDR Blog V4L** (V4 Lite). Its RTL-SDR driver is now
  osmocom v2.0.3, which also makes `rtl_fm` exit with an error, instead of
  hanging, when the dongle fails or is unplugged.
* The client logs the full `rtl_fm` and `multimon-ng` commands, with every flag,
  at startup.

# 2026.12.30

* Fixed: in the message list, the agency sat about 9px lower than the alias and
  the rest of the row when using a Font Awesome 5 SVG kit.
* In the `default`, `Dark` and `Dracula` themes, the system filter sits beside the
  other message list buttons, as in the compact themes, instead of wrapping below.
* Every theme now shows the seconds in a page's time. Only Compact Dark did.
* The client now logs the squelch level at startup. `rtl_fm` only reports the
  gain.

# 2026.12.29

* **New theme: Dracula.** The Dark layout in the Dracula palette, set in the Hack
  monospace font.
* **Everyone can choose their own theme, font and font size** from the new
  Appearance menu in the navbar, without logging in. The choice is a cookie, so
  it applies to that browser only. Nine fonts are bundled, including Hack, JetBrains Mono, Inter and
  the accessibility fonts Atkinson Hyperlegible and OpenDyslexic.
* The theme in `/admin/settings` is now the default for people who have not
  chosen, and changing it no longer needs a restart.
* The GitHub link in the footer, and the "log an issue" link shown when there are
  no messages, now go to this fork.

# 2026.12.28

* Fixed (client): pages that are blank once control codes such as `<NUL>` or a
  timestamp are stripped are no longer sent. The server rejects blank messages,
  so each one logged "address or message missing" and was retried 10 times. They
  still appear in the reader log as the raw line.

# 2026.12.23

* **The announcement banner can be hidden on the login page.** A new "Show Banner
  on Login Page" setting covers the login, registration, password reset and
  profile pages; the banner above the message list is unaffected. It defaults to
  on, including for existing configs, so nothing changes until it is unticked.
* Fixed: the "Info (blue)" banner was purple, because the Bootswatch Paper
  stylesheet every theme loads defines info alerts that way.

# 2026.12.19

* **The bootstrap `admin` account (user ID 1) can now be deleted.** It was
  permanently protected, which kept exactly the account that often still holds
  the published default password. The protection that matters is being able to
  administer the install at all, so the rule is now: an admin cannot delete
  their own account, and no delete - single or bulk - or edit may leave the
  install without an active admin. A refused bulk delete removes nobody.
  * Fixed: the bulk user delete never had the ID 1 check at all (it existed only
    in the admin UI), and nothing stopped an admin deleting themselves or the
    last admin, or demoting/disabling the last admin.
* **New installs get their own secrets.** `config/default.json` is public, and a
  new config was copied from it verbatim, so every install started with the same
  `sessionSecret` and the same two example API keys. First boot - Docker or not
  - now generates a random session secret and API keys.
* **Startup warns about published defaults still in use**: a default
  `sessionSecret`, an example API key, or an active account whose password is
  the default `changeme`. Existing configs are not rewritten - changing the
  session secret logs everyone out and API keys are configured on readers - so
  each is logged as a `SECURITY:` warning on every start until fixed.

# 2026.9.26

* Fixed: a Pushover API error - for example a group key with no users or
  active devices - crashed the whole server with an uncaughtException. It then
  restarted a few seconds later, but every other plugin still running for that
  message was killed mid-flight, so an SMTP email for the same alias was
  silently never sent. The error handler was attached to the message rather
  than the Pushover client, where the library looks for it. Pushover errors are
  now logged and the other plugins complete.
* **Secrets are no longer written to the logs at any level.** At `debug`, the
  plugin dispatcher dumped the full plugin configuration and alias settings for
  every message, so `pagermon.log` held the SMTP password, Pushover and other
  API keys, Discord webhook URLs, Pushover/Prowl user keys and alias email
  recipients in cleartext; `db.log` held the same through logged query
  bindings; and `http.log` held raw password-reset tokens from the reset link
  URL. Structured dumps now mask credential fields (webhook URLs keep their
  host), and every line from every logger is scrubbed as a safety net - by the
  values currently in secret config fields, by field name, and by format
  (bcrypt hashes, chat webhook URLs, Telegram bot tokens, reset/verify links,
  credentials in query strings).
  * **Existing log files are not rewritten.** If you have run at `debug`,
    rotate the SMTP password and any API keys that appear in them and delete
    the old `logs/*.log` files.
* Fixed: an error raised before routing - such as a malformed JSON request
  body - rendered Express's bare `<pre>Bad Request</pre>` instead of the themed
  error page, because the page's header needs `faKey` and `version`, which
  only the routers set. A logged-in user or Google Analytics being enabled
  broke it the same way (`user`, `gaTrackingCode`). The error handler now sets
  everything the page reads, and logs if the page ever fails to render rather
  than failing silently.
* The SMTP plugin's success log line now includes the message id instead of a
  literal `%s`.
* **SMTP on port 465 may be blocked by your host.** Some cloud providers
  (Hetzner Cloud, for one) block outbound ports 25 and 465 by default, which
  makes the SMTP plugin hang until it times out. Use port **587** with *Enable
  SSL/TLS* off: the plugin requires STARTTLS and validates the certificate, so
  the connection is still encrypted.

# 2026.9.15

* **Multi-system support.** A CAPCODE address is only unique within a paging
  system, so one PagerMon instance could not serve two networks: the same
  address resolved to one arbitrary alias regardless of which network the page
  came from. Aliases and messages are now scoped to a first-class `system`.
  See the [upgrade guide](server/docs/multi-system-upgrade.md) before deploying.
* **Client multi-server delivery.** A reader can fan decoded pages directly to
  several PagerMon servers using the familiar `PAGERMON_SERVER`/
  `PAGERMON_API_KEY` pair plus numbered `PAGERMON_SERVER_2`/
  `PAGERMON_API_KEY_2` variables. Each target has its own API key and retries
  independently. This supports a reversible consolidation proof of concept
  without MessageRepeat.
* **Existing-instance consolidation.** Admin → Imports analyzes an old
  `messages.db`, presents user merges for review, supports transactional dry
  runs, and applies an import as a maintenance-mode background job. Capcodes,
  message history and users can move together; sessions, reset tokens,
  reader-health state and configuration are deliberately not imported. See
  [the consolidation runbook](server/docs/consolidating-instances.md).
  * **Breaking change.** Consolidating instances retires the old per-instance
    hostnames. Update reader configuration, bookmarks, integrations and reverse
    proxy entries before stopping the old instances.
  * A merged user keeps the existing target account's password, role and status;
    tell users that password reset may be needed after cutover.
  * The target SQLite database receives a `messages.db.bak-pre-import-*` backup
    before an Admin UI apply. Rehearse every source using Dry run first.
* The API key decides which system a message belongs to. A key may optionally be
  allowed to choose among named systems using the reader's `source` field. A key
  with no system configured - which is every key immediately after upgrading -
  posts into the default system, so ingest keeps working untouched.
* Viewers get a system selector on the message list and a system badge per row,
  both shown only once a second system exists. The choice is a display
  preference stored in a cookie, not a permission: every viewer can see every
  system. Live updates are filtered to match.
* Admins get a Systems page, a System field on each alias, and a System
  selection per API key under Settings. A system cannot be deleted while aliases
  or messages still belong to it, and the default system cannot be deleted.
* Fixed: editing one system's alias could re-point another system's messages,
  because the alias refresh matched capcodes across the whole table.
* Fixed: message search combined an address with an agency using an
  unparenthesised `OR`, so it returned every message matching the address
  whatever its agency.
* Fixed: the message list applied its system filter only to messages with no
  alias, while reporting the correctly filtered total - so the rows and the
  pagination disagreed.
* Fixed: pagination state was shared between concurrent requests, so two
  overlapping requests could corrupt each other's page and offset.
* Fixed: live updates ignored the alias filter, so an alias-filtered view
  received every message on the system.
* The message-list front end moves to `themes/_shared`, where it is one file
  rather than four inline copies that had already begun to drift.
* Database migration adds a `systems` table and a `system_id` on both
  `capcodes` and `messages`, with `unique(system_id, address)`. Existing installs
  migrate to a single default system named after `monitorName`, so behaviour is
  unchanged until a second system is created.
  * **Upgrade note.** The first start after upgrading runs a one-time backfill
    over the `messages` table. Do not kill the container while it runs, and
    raise the healthcheck start period if you use one. Measured at 0.30s for a
    47,942-message sqlite database; it scales linearly with retained messages.
  * The sqlite full-text trigger on `messages` is narrowed to
    `AFTER UPDATE OF message, alias_id`. It previously re-tokenised the message
    body into the FTS index on *every* column update, including ones that could
    not affect it. Search results are unchanged; bulk updates are ~4x cheaper.

# 2026.9.14

* Add opt-in **Reader Health** monitoring per API key, with a six-hour default
  timeout, one outage alert, and recovery notifications through email, Pushover,
  Telegram and Discord. Administrators select destinations and user recipients.
* Persist receipt/incident/delivery state across restarts, count valid messages
  before duplicate and ignore filters, and retry failed notifications independently.
* Add shared admin settings/status/test controls, credential masking, protected
  settings writes and an additive database migration. Monitoring stays disabled
  until configured. See [setup and limitations](server/docs/reader-health.md).
* Match Reader Health controls, tables and dark-theme panels to the existing
  Admin Settings theming, including Dark and Compact Dark where Bootswatch Paper
  would otherwise render bright white panels.
* Automated provider tests use mocks; live channel and browser verification is
  still required before production enablement. No live configuration is changed
  by development of this feature.

# 2026.8.15

**Editing or creating an alias no longer takes twelve seconds.** Opening
`#/aliases/<id>` blocked the browser's main thread for ~12s before the page was
usable. Measured on a real instance: the alias fetch, which is issued from the
settings callback, did not leave the browser until **13.0 seconds** after
navigation, despite the settings request having completed at 1.2 seconds.

The cause was the FontAwesome icon picker. Its 1001-icon grid was built with
`ng-repeat` and sat in a plain Bootstrap modal with no `ng-if`, so it was
constructed on **every** alias page load whether or not anyone opened the picker.
Angular was not the problem — its share was **12ms**. The other **12,524ms** was
the FontAwesome SVG kit, whose MutationObserver had to process 1001 elements
inserted one at a time, most of them twice: `ng-repeat` inserts
`class="... fa-{{faIcon}}"` unresolved, matching no icon, then rewrites it on the
next digest.

The grid is now plain DOM, built on first open, one write per 100-icon chunk with
final class names already in the markup and each chunk attached as a single
fragment. The picker fills progressively, so the full set is still browsable by
scrolling. Filtering is unchanged in behaviour — case-insensitive substring — and
is now debounced.

Measured on the same page after the change: icon elements on load **1001 → 0**,
inline SVGs **1017 → 16**, Angular watchers **2222 → 104**.

The two page-load requests also now run in parallel instead of the alias fetch
waiting for the settings response, and a failed settings request renders the form
without plugin config rather than leaving the page empty forever.

**The Refresh Aliases button works on the alias detail page.** It read
`results.database.aliasRefreshRequired`, but `/admin/settingsData` returns the
flag under `results.settings.database`, so the button had never appeared there.
While in that code, `POST /api/capcodeRefresh` now answers with a 500 on failure
instead of logging and leaving the request hanging.

*Not changed, having measured it:* the refresh query itself was suspected of being
pathologically slow. Against a copy of a real 47,827-row database it completes in
**2.7s**, and a rewrite issuing one statement per distinct address produced
identical output but took **5.2s** while holding the write lock throughout. The
original single-statement form is the faster one and stays.

# 2026.8.14

**SMTP no longer sends your password over an unencrypted connection.** The
plugin disabled certificate validation outright and never insisted on TLS, which
mattered little on port 465, where the socket is encrypted from the first byte.
It matters a great deal on 587, where the session opens in plaintext and only
upgrades if the server offers STARTTLS: anyone positioned to intercept that
connection could strip the upgrade and read the credentials in the clear.

The transport now sets `requireTLS` and validates the server certificate. For an
internal relay with a self-signed certificate there is a new **Allow Self-Signed
Certificates** checkbox in the plugin settings.

*Upgrade note:* if you point PagerMon at a mail server with a self-signed or
otherwise untrusted certificate, sending will start failing on this release until
you enable that checkbox. Every publicly trusted provider is unaffected.

This came out of chasing `SMTP:Error: Connection timeout`, which turned out not
to be a PagerMon fault at all - the network was blocking outbound 465 and 25. If
you see that error, check port reachability before your credentials; port 587
with *Enable SSL/TLS* switched off is the configuration to prefer.

**The homepage search bar is back to an underline.** The dark-theme input fix in
2026.8.11 gave every input a bordered box, and its selector list caught the
homepage search field along with the login and admin forms it was aimed at. The
search field is styled on its own now and keeps the lighter underline treatment;
forms keep their boxes.

**Search and pagination can appear at both ends of the message list.** Pagination
now renders above *and* below the list in every theme - previously Compact Dark
had it only at the top and the other themes only at the bottom. The *Homepage
Search Bar Location* setting takes a new **Both** value alongside Top and Bottom.

Consolidating the search form into a single partial per theme fixed two faults
that had been hiding in the hand-copied duplicates:

* the bottom copy called a misspelled `clearSeaarch()`, so its clear button did
  nothing at all. Only installs with the search bar at the bottom were affected.
* Compact Dark rendered the bottom search block twice, giving two stacked search
  bars.

**Stylesheets are version-stamped in every theme.** 2026.8.13 stamped the SPA
bundles and partials, and stamped `style.css` in Compact Dark only. The other
three themes linked it unstamped, so a cached stylesheet could survive an
upgrade indefinitely behind a CDN - including the search bar change above.

# 2026.8.13

**Upgrades no longer need a hard refresh.** The 2026.8.12 fix was correct on the
server, but users kept seeing the old broken forgot-password form because the
browser was still running the JavaScript and partials it had cached before the
upgrade. Either stale half is enough: a fresh bundle driving an old partial
binds to the wrong property just as surely as the reverse.

The SPA bundles and every Angular partial URL now carry the release version
(`auth.main.js?v=2026.8.13`, `/templates/auth/forgot.html?v=2026.8.13`), making
each release a distinct resource that no browser or CDN can serve from cache.
That matters particularly behind Cloudflare, which caches JavaScript by default.

Upgrading *to* this release still needs one hard refresh (Ctrl+Shift+R), since
the page that would load the new URLs is itself the cached one. From here on it
is automatic.

# 2026.8.12

**The forgot-password and set-new-password forms did not work at all.** Entering
an email and clicking *Send reset link* returned "Email address is required";
submitting a new password from an emailed link would have failed the same way.
Self-service password reset was unusable in a browser from the moment it shipped
in 2026.8.10.

Both forms are wrapped in an `ng-if`, which in AngularJS creates a **child
scope**. `ng-model="email"` inside one writes `email` onto that child instead of
updating the controller's property, so the controller read `undefined` and sent
an empty body. The forms now bind through an object (`data.email`,
`data.password`) - the standard "always have a dot" rule - so the write reaches
the object the controller owns. The logged-in change-password form was moved to
the same pattern; it worked only because nothing happened to create a scope
around it.

Every test for this feature drove the API directly, with curl or chai-http, and
so never exercised the Angular layer where the bug lived. Added:

* a template test that fails on a dotless `ng-model` underneath an
  `ng-if`/`ng-repeat`/`ng-switch`, and on a `ui-validate` comparison left
  pointing at a bare property. It flags only that combination, so the
  long-standing admin templates whose dotless bindings are safe are not churned.
* the three forms are now also verified in a real browser (typing, clicking,
  asserting what the page shows) before release.

# 2026.8.11

Fixes two problems in 2026.8.10.

**Schema upgrades could be skipped silently, breaking user management.** On a
busy host the 2026.8.10 migration could fail at boot with `SQLITE_BUSY:
database is locked`, and the failure was only logged - so the server carried on
running new code against the old schema. Reads looked fine; adding or editing a
user failed with `table users has no column named pwchangedat`.

The contention comes from the `connect-sqlite3` session store opening the *same*
database file as the application and writing its sessions table during startup.
Three changes:

* `busy_timeout` of 15s on sqlite connections, so ordinary writes wait for a
  brief lock instead of failing instantly. This helps message ingest generally.
  It deliberately does not rescue the migration lock: sqlite returns
  `SQLITE_BUSY` immediately, ignoring the timeout, when a transaction that has
  already read tries to upgrade to a write while another connection holds one.
* Migrations now retry (3 attempts, 10s apart) on either `SQLITE_BUSY` or a
  `knex_migrations_lock` row left set by a process killed mid-migration, which
  never clears itself. After the retries a held lock is treated as stale and
  cleared. A migration that still cannot be applied is logged as a prominent
  block rather than one line.
* Reading the current DB version is no longer a gate on running migrations. A
  transient error there previously meant the upgrade was never attempted at all.

Upgrade note: if you are already on 2026.8.10 and hit this, restarting on
2026.8.11 applies the pending migration. No manual database work is needed.

Migration logging was also wrong: it read knex's *batch number* as a status
code, so an upgrade applied in batch 3 or later logged nothing. It now names the
migrations it applied.

**Dark themes: form inputs were nearly invisible.** Bootswatch "paper" draws an
input as a 1px `#666666` underline image with no border and a transparent
background, which all but disappears against the dark themes' `#373737` - and
its focused state is `#212121`, darker than the page. Inputs in the Dark and
Compact Dark themes now have a real bordered box. This affected every form in
those themes, not just the new password pages.

`login.html` joins `themes/_shared` - the dark copies differed only by inline
`color:white` overrides that the stylesheet now handles.

# 2026.8.10

**Self-service password reset.** Users can recover their own account from an
emailed link instead of asking an admin to set a password by hand. Off by
default — see the [Password reset](README.md#password-reset) section for setup.
Configure a **Site URL** (Settings → Global) and the new **Email** section
(Settings), then enable it under Settings → Auth. There is a *Send test email*
button that reports the real SMTP error rather than hiding it in the logs.

Reset links are single use, expire after 60 minutes by default, and are
superseded when a new one is issued. Only a hash of each token is stored. The
"forgot" form answers identically whether or not an address is registered, so it
cannot be used to discover which addresses have accounts.

Because a reset link is a bearer credential for an account, this ships with the
surrounding auth code tightened. Some of these are behaviour changes:

* **Changing a password now signs out that account's other sessions.** Sessions
  record the password generation they were issued against. Without this a reset
  would not actually evict someone already holding a stolen session cookie.
  Admin-initiated resets do it too.
* **Changing your own password now requires your current one.** Previously any
  live session could set a new password, so a borrowed browser or a stolen
  cookie meant a permanently stolen account.
* **Changing your email address now requires confirming the new one**, with a
  notice sent to the old address. Otherwise a stolen session could repoint the
  recovery address and then use the reset flow. If no mail server is configured
  the address still saves directly, as before.
* **A minimum password length is enforced** (default 10, configurable under
  Settings → Auth) across registration, password changes and admin-created
  accounts. Existing passwords are unaffected until they are next changed.
* `/auth/userCheck/username` and `/auth/userCheck/email` now return only
  `{taken: true|false}`. They previously echoed the matching account back to
  anyone who asked, which made them a public account-enumeration service.
* CSRF protection added to the `/auth` routes, and session cookies now set
  `sameSite=lax`. The `secure` flag is derived from the Site URL scheme and can
  be forced either way with `SECURE_COOKIES`. **If you set an `https` Site URL
  but reach an instance over plain HTTP, logins there will break** — set
  `SECURE_COOKIES=false`.
* The session is now regenerated on login (session fixation), and `resave` /
  `saveUninitialized` are off — `resave` had been the string `'true'`, which is
  truthy, so every request was rewriting its session row.
* New password hashes use bcrypt cost 12, up from 10. Hashing and verification
  moved to bcryptjs' async API: it is pure JavaScript, so a synchronous cost-12
  hash blocked the event loop for ~500ms, stalling message ingest on every
  login.
* `nodemailer` was declared as `"latest"` and is now pinned, since it is on the
  credential-recovery path.

Also in this release:

* `themes/_shared` now holds assets that were byte-identical across all four
  themes (`auth.main.js`, `reset.html`, `profile.html`). A theme still overrides
  any of them by shipping its own copy. Custom themes are unaffected.
* Expired and spent tokens are cleaned up by a daily job.

# 2026.8.1

* Message rotation is now actually implemented. Upstream shipped the config
  keys and admin UI in 2017 with a "not yet implemented" warning; the keys were
  never consumed by any code. Semantics are a continuously-enforced retention
  horizon: messages older than `rotateDays × rotateKeep` days (default 7 × 4 =
  28) are deleted by an hourly job. Enable it under Settings → Messages.
* **Upgrade/BYO-database safety**: because `rotationEnabled: true` was
  upstream's shipped default while the feature was unimplemented, any existing
  config claims rotation is on without the admin ever choosing it. On first
  boot after upgrading, the flag is reset to `false` once (logged), and must be
  deliberately re-enabled in admin settings. Imported upstream databases are
  never purged without that opt-in.
* Announcement banner: text is now centered with a larger font for readability.
* Settings UI: rotation fields un-disabled, labels/help text updated to the
  real semantics; note that deleting rows does not shrink a sqlite file (freed
  space is reused).

# 2026.7.30

Makes the ARM support usable from a release tag. 2026.7.29 published an
amd64-only server image, so the Raspberry Pi support existed only on `:main`.

* Server images now build for `linux/arm64` and `linux/arm/v7` alongside
  `linux/amd64`, matching the client. Both halves of the stack can now run on a
  Pi, on x86, or in any combination — previously only the client could.
* Fix: the `sqlite3` native build failed on Python 3.12 with
  `ModuleNotFoundError: No module named 'distutils'` (removed by PEP 632, still
  imported by the node-gyp bundled with Node 18). `py3-setuptools` vendors it
  back. This surfaced on `linux/arm/v7`, whose base image already ships Python
  3.12, but would have broken amd64 builds too as soon as `node:18-alpine`
  rebased.
* CI: image build layers are cached in the registry as a `:buildcache` tag.
  Measurement showed the ~22 minute arm build was QEMU overhead on `npm ci`
  across ~1165 packages rather than compilation — arm64 was slower than arm/v7
  despite getting a prebuilt `sqlite3` — so caching the builder layer is what
  helps. Rebuilds with no dependency change drop to well under a minute.
* CI: builds no longer trigger for changes the Docker build context can't see
  (markdown, `server/test/`), which were producing byte-identical images.
* Docs: both READMEs rewritten around the containerized workflow, with
  attribution to upstream and its contributors.

No runtime code changed in this release.

# 2026.7.29

First release of the `nakenyon` fork. Versioning switches to CalVer
(`vYYYY.M.D`) from here — upstream has not cut a release since 0.3.13 in
September 2023, and this fork has diverged far enough that continuing its
version line would be misleading.

* Docker support for both server and client, driven entirely by environment
  variables — no config file editing needed for the radio side.
* Client image builds `rtl_fm` from the current osmocom/rtl-sdr source rather
  than Debian's packaged librtlsdr, which silently produces undemodulatable
  signal on RTL-SDR Blog V3/V4 dongles.
* Two new themes: Dark and Compact Default, alongside default and Compact Dark.
* Admin-editable announcement banner, shown on the login page and above the
  message list, with info/warning/critical severities. Intended for maintenance
  windows.
* Fix: successful logins never reset the brute-force counter
  (`ExpressBrute.reset()` was called with the wrong arguments), so failed
  attempts accumulated toward a lockout regardless of intervening successes.
* Fix: every logout returned ECONNRESET instead of a redirect — the handler read
  `req.user.username` after `req.logout()` had cleared it, throwing after the
  response headers were already sent.
* CI rebuilt: images only rebuild when their own directory changes, releases are
  cut from tags, and the server test suite runs on Node 18 (matching the
  `engines` field) rather than the previously pinned 12.16.x.

# TBA
* Fix PiBuilder @marshy #604

# 0.3.13 - 2023-09-04
* Add Config option to fix FA icon's no longer loading. @marshyonline

# 0.3.12a - 2022-12-23
* Revert #531 due to ongoing issues with crashes and 500 errors. @Danrw
 
# 0.3.12 - 2022-12-23
* Add .DS_Store to gitignore for mac users #532 @eopo
* Added support for multi-target push notifications in Pushover, Telegram and Prowl #531 @eopo
* Fix failing dependencies #530 @eopo
* Added support for non-standard ports when connecting to mysql databases #520 @MitchDrage
* Added Alias Description Helpers - Alias Template, FontAwesome #514 @geelongmicrosoldering
* Fix CSS Layout of Buttons on mobile devices #513 @geelongmicrosoldering
* Better Regex/Text Matching #510 @geelongmicrosoldering
* Refresh alias automatically when single capcode alias is updated #499 @geelongmicrosoldering
* Change includes to HTTPS to support [CORS-RFC1918](https://wicg.github.io/private-network-access/) #477 @e-bits
* Make mysql cron adjustable from settings #473 @geelongmicrosoldering
* Added support for non-standard ports when connecting to mysql databases @MitchDrage
* Change includes to HTTPS to support [CORS-RFC1918](https://wicg.github.io/private-network-access/) @e-bits

# 0.3.11e - 2022-01-19
* [HOTFIX ] Downgrade installed version of multimon-ng @marshyonline

# 0.3.11d - 2022-01-13
* Fix Pagermon Pi Image Building @marshyonline (Special thanks to Wade A for his help debuging issues with Raspbery Pi's)

# 0.3.11b/c - 2021-12-30
* Fix Docker Image Building @marshyonline

# 0.3.11a - 2021-12-30
* updated jSAME to 0.2.3 and moved to NPM from github #484 @MaxwellDPS

# 0.3.11 - 2021-05-21
* Added EAS support, Just run multimon-ng -a EAS #432 @maxwelldps
* Added EAS FIltering Based on FIPS and EVENT and moved [jsame to git](https://github.com/MaxwellDPS/jsame/packages/329242) And updated jSAME to 0.1.9 #435 @MaxwellDPS
* Fix to PDW Python ingestion script time format #439 @jjeffhendryx
* Fix Gotify Plugin URL construction #445 @stubbers
* Fix textAngular.css not being called in header.ejs #449 @DingosGotMyBaby
* Fix Alias Column on iPhoneX devices #450 @DanrwAU
* Fix Index breaking bug in #412 #452 @DanrwAU
* Fix Broken Alias Search #453 @marshyonline
* Fix Twitter trunication at 280 chars #461 @maxwelldps
* Fixed Typo's #465 @geelongmicrosoldering
* Fix layout when message contains long word #474 @geelongmicrosoldering
* Improved wildcard feature #458 @eopo

# 0.3.10 - 2020-06-24

* Downgrade discord.js package to fix crashes #415 @DanrwAU
* Add user-agent strings for webhook plugins #416 @DanrwAU
* Cleanup redundant code in db.js #417 @DanrwAU
* Add Multi-User support, moves all authentication to be DB backed. #411 @DanrwAU
* Add Unit testing #420 @DanrwAU @marshyonline

# 0.3.9 - 2020-05-13
 
 * Add fix allowing for greater than 100KB CSV files #397 @DanrwAU
 * Remove errant packages that shouldn't have made the release #398 @DanrwAU
 * Fix 500 errors filling the logs with errors #398 @DanrwAU
 * Convert PMX to PM2/IO #398 @DanrwAU
 * Migrated plugins from request and http to axios client #401 @SloCompTech
 * Add fix for Multi-Delete on MySQL DB #403 @DanrwAU
 * Fix Delete button on AliasDetail screen #404 @DanrwAU
 * Fix Shell Plugin callbacks #407 @all3kcis
 
 # 0.3.8 - 2020-05-04

* Add CSV Export for Aliases #383 #388 @DanrwAU
* Add Theme support #385 @DanrwAU
* Docker documentation update #387 @SloCompTech
* Implement FontAwesome 5 #389 @Maaaaattee @DanrwAU 
* Readability update #390 @RyanUnderwood
* Add title support #391 @RyanUnderwood
* Add CSV Import for Aliases #392 @DanrwAU
* Add fix for Sitename being blank #395 @DanrwAU @davidmckenzie 

# 0.3.7 - 2020-04-21

* Add Oracle support because why the heck not #345 @davidmckenzie
* Fix new FLEX multimon format #357 @davidmckenzie
* ~~Changed FontAwesome to v5.13.0 + Switched to cdnjs.cloudflare.com to serve #365 @MaxwellDPS~~
* Docker Improvements and Auto-build with dockerhub #367 @SloCompTech
* ~~Add FontAwesome Shims to make 0.3.7 non-breaking #369 @DanrwAU~~
* Fix Agency Searching crashing applicaiton #370 @DanrwAU
* Docker: Fix for saving config in docker if changed UID,GID #376 @SloCompTech
* Docker: Multistage build #377 @SloCompTech
* Add option to relocate searchbar #378 @marshyonline, @DanrWAU

Note: FontAwesome V5 removed due to compatibility issues

# 0.3.6 - 2020-03-19

* Add Generic Webhook plugin #325 @stubbers
* Cleanup legacy DB code, add more logging to Knex #335 @DanrwAU
* GA De-Dupe - Resolved Dupe GA Hits. @marshyonline
* Add front page popout. @marshyonline
* Fix mixed content errors on admin panel @davidmckenzie
* Fix Knex serialisation #343 @davidmckenzie
* Enable Help Button @marshyonline

# 0.3.5 - 2019-09-06

* Add Knex logging to Winston #311 @DanrwAU
* Fix incorrect setting in default.json #310 @DanrwAU
* Add Google Analytics Support @Marshyonline
* Change Footer link to Pagermon Repo to prevent tracking @marshyonline
* Add Login_Failed to failed login URL to allow Log Scanners to detect failed logins easier. @marshyonline

# 0.3.4 - 2019-08-22

* Fix error handling of messagerepeat plugin #304 @DanrwAU
* Add support for Azure Application Insights #306 @DanrwAU
* Fix Vulnerability in capcodeCheck route leaking capcodes and plugin data #308 @DanrwAU @marshyonline

# 0.3.3 - 2019-08-14

* Fixed Messages/id route #295 @SloCompTech
* Added Prowl-Plugin. Very similar to Pushover, but just for iOS and a little different. #293 #297 @eopo
* Fix security vulnerability - capcode route security in v0.2.2 did not account for the case sensitivity of route URIs. #292 @davidmckenzie (Thanks to TallTechDude for picking this up!)
* Add Agency route to the API to allow listing of distinct agencies. Not used in the application as yet. #300 @DanrwAU
* Add PDW Admin Override. Allow's admins to see messages that would normally be filtered by PDWMode, to allow creation of aliases/full visibility of received messages. #298 @marshyonline @DanrwAU
* Fix duplicate message checking when multiple clients are sending the same message #301 @DanrwAU
* Really fix duplicate message handling by adding tech debt #302 @davidmckenzie

# 0.3.2 - 2019-05-15

**MySQL/MariaDB Upgrades from 0.3.0/0.3.1 aren't possible. Databases will need to be recreated and data re-imported.**

**Fixes DoS Vulerability in search handling** #286, #288 @davidmckenzie

* Multiple Bugfixes and cleanups for Knex. Mainly around MySQL/MariaDB #281 @DanrwAU
    * Makes DB Settings required when MySQL/MariaDB Selected
    * Removes MariaDB specific settings, Knex uses the MySQL library to drive MariaDB
    * Removes old Debugging Code
    * Removes custom Trigger for creating capcodes
    * Sets capcodes.id column to correct autoincrementing type - ***BREAKING CHANGE***
    * Set's Foreign Key correctly between messages.alias_id and capcodes.id 
    * Sets correct Charset and Collation for MariaDB Compatibility 
* Add sticky buttons to all pages, standardize size and layout. #275 @DanrwAU
* Plugin: Shell Script Plugin #154 @all3kcis


# 0.3.1 - 2019-05-07

* **Fixes DoS vulnerability in search handling** #278 @davidmckenzie
* Remove stripping of double quotes from messages #274 @DanrwAU
* Hide database password and add visible toggle #273 @DanrwAU
* Resolve migration did not return a promise errors #272 @DanrwAU

# 0.3.0 - 2019-04-28

**Upgrade Notes:** 
This is a major release with a complete rewrite of all database queries. 

This may result in unintended or different behaviour to previous versions, in testing this has mainly been around searching. 

Upgrades are only possible from version **0.2.3**, if you are on a lower version than this, you must first upgrade to 0.2.3 then upgrade to 0.3.0 

**PLEASE ENSURE YOU TAKE A FULL BACKUP BEFORE PERFORMING THE UPGRADE** 

* Compeletly rebuilt database driver to use the [KnexJS](https://knexjs.org/) query builder. #174 @DanrwAU
    * **Upgrades of existing SQLite databases must be performed from v0.2.3**
    * Adds  **EXPERIMENTAL** support for **MySQL** - This is used at users own risk, limited testing has been performed however not recommended for production. 
    * MariaDB may also work however this has not been tested at all.
    * Conversion of existing databases is up to the user. We recommend starting a new database if you would like to switch to MySQL.
    * This is super BETA, it has been tested as best as possible but bugs WILL exist. Please report via github bugtracker. 
    * Database upgrades are now handled by migration files to make upgrades easier in the future. 

* Convince Winston to follow the laws of Physics #251 @DanrwAU
* More complete docker support #243, #249 @nicko170
* Fix display issues on large resolution mobile devices #241, #253 @DanrwAU
* Update old repository URL in package.json and index.ejs #240 #252 #263 @DanrwAU @WasThisUsernameTaken
* Add ability to select the icon size on the homepage #239 @DanrwAU
* Fix 404 error when trailing slash added to hostname in client config #223 @DanrwAU
* Patch Total.js CVE #232 @marshyonline
* Message Repeat Plugin #222 @marshyonline
* Parse timestamps in messages #72 @davidmckenzie
* Compatibility with multimon timestamp option #57 @davidmckenzie
* Fix URL state not updating properly on Firefox #229 @davidmckenzie
* Updates import.js to support generic CSV import #260 @davidmckenzie
* Added Gotify Plugin #257 @ryaneast

# 0.2.3 - 2019-02-05

* Fix cookies expiring on browser close #206
* Fix refresh aliases button not appearing #194
* Remove solid white background from Icon images #216
* Fix capcode route not allowing API authentication #218

# 0.2.2 - 2019-01-15

* Fix security vulnerability - /api/capcodes route unsecured and leaking confidential info when hideCapcode and secMode both disabled

# 0.2.1 - 2019-01-13

* Added CHANGELOG.md (hey, that's this thing!) #192
* Stopped naughty Winston from modifying objects #152
* Added missing dependencies #153
* Updated README.md #163
* Added regex replacement plugin #172
* Client script now properly handles "KFC" flags #173
* Client script now retries sending messages 10 times before it gives up and goes back to napping #173
* Added additional index for... indexing things #181
* Update documentation to point to correct FA icons #182
* Added PDW to PagerMon python client script #183
* Added User-Agent to Powershell client script #184
* Fixed bug on Pushover plugin when configuration partially missing #186
* Made cookie hostname configuration optional, to make bad stuff less bad #188
* Added optional flag to include function codes with address on POCSAG messages #191


# 0.2.0 - 2018-12-06

* All notification engines (Telegram, Discord, etc.) have been moved to independent plugins that can be enabled/disabled globally and per-alias
* Plugins exist for Discord, Microsoft Teams, Pushover, SMTP, Slack, Telegram, Twitter #142
* Added plugin to filter out messages before processing
* Plugin configuration is now stored in one big char column that holds JSON
* Migrated to Winston logging so that the loglevel option actually works
* Logging for HTTP vs all other things are now segregated in files under the log directory
* Messages now sort by timestamp instead of id #148 
* Minimum address length bumped down to 2 for compatibility with POCSAG1200 #145 
* Improvements to security mode make it more secure and stuff #118 / #136
* History state pushed to browser on page or search #120
* Cookies now work on www and non-www domains when set properly in ENV vars #121
* Clicking on things now makes pretty popovers #123
* Duplicate message filtering can now be based on time, instead of last x messages #126
* Fragmented FLEX messages are now (almost) handled properly #110
* Started to actually reference PRs in change notes.

# 0.1.8 - 2018-08-20

* Search capability has been refactored to depend on the Full Text Search (FTS3) module of SQLite. Database structure should be automagically updated on first start, however if you encounter any issues please see #102.
* Dependencies updated to fix a few security vulnerabilities.

*(Note: Despite the introduction of searching capabilities, the release notes for 0.1.7 are still missing. If found, please escort to your nearest developer.)*

# 0.1.6 - 2018-08-20

* Adds the ability for pushover notifications to be sent to a different destination on a per-alias basis
* Make the 'edit alias' links on homepage open in new window
* Add option to hide capcodes and source column from main UI unless admin
* Fix for multimon's curious encoding of square brackets
* Client console output uses the padded address for prettier text alignment
* Fix for an undefined body in response under certain conditions

# 0.1.5 - 2018-04-24

* Adds email support

# 0.1.4 - 2017-08-15

* Adds pushover notifications

# 0.1.3 - 2017-06-30

This release contains a huge number of changes to the database structure, as well as a complete refactor of huge chunks of the API. Please ensure instructions are read and understood before upgrading:

### [Upgrade Instructions](https://github.com/davidmckenzie/pagermon/wiki/0.1.3-Upgrade-Instructions)

#### Change Notes
* Massive performance optimisation
* Change to stricter capcode alias matching
* Client updated to send new capcode format, and new message format
* Many minor tweaks and bugfixes
* [Wiki](https://github.com/davidmckenzie/pagermon/wiki) has been created (it's really empty at the moment).

# 0.1.2 - 2017-06-24

This release mostly contains bug fixes and minor UI tweaks.
* Updated documentation
* Cdnjs and unpkg includes now explicitly specify HTTPS
* Fixed bug with async loading of includes
* Added FLEX support and expanded POCSAG to include other bitrates
* Capcodes can now be longer than 7 chars
* Fixed bug with special chars in messages, improved sanitisation
* Prevented inappropriate database closing
* Refactored the message pushing system:
  * Incoming messages obey filters
  * Ignored messages are now actually ignored
  * Socket emit sends full message, instead of instructing clients to get it themselves (reduces load on DB and number of HTTP calls)
* Browser now scrolls to top when clicking on a filter
* Banner alerts now fade after 3 seconds
* Some minor code cleanup and cute little puppies

# 0.1.1 - 2017-06-14

* Added a regex aliasing feature - allows you to set labels for specific search strings, which are displayed in a tooltip when hovering over the search match.
* Added a 'source' column to the messages table - allows you to visually differentiate between messages that come from different systems or locations

# 0.1.0 - 2017-06-12

✨ Initial release
