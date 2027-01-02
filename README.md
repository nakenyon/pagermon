# PagerMon (Docker fork)

![Tests](https://img.shields.io/github/actions/workflow/status/nakenyon/pagermon/tests.yml?branch=main&label=Tests)
![Images](https://img.shields.io/github/actions/workflow/status/nakenyon/pagermon/docker-publish.yml?branch=main&label=Images)
![License](https://img.shields.io/github/license/nakenyon/pagermon.svg?style=flat)

PagerMon receives pager messages with an RTL-SDR dongle and shows them on a web page
as they arrive. It decodes POCSAG, FLEX and EAS.

This is a fork of [PagerMon](https://github.com/pagermon/pagermon) that runs entirely
in Docker.

> **Most of this fork's changes were written by an AI agent** (Claude), under human
> direction. The original application is the work of its human authors. See
> [About this fork](#about-this-fork).

![The message list in the default theme, with made-up messages](docs/images/default.png)

## How it works

There are two images:

- **Server** (`ghcr.io/nakenyon/pagermon-server`): the website, database and API.
- **Client** (`ghcr.io/nakenyon/pagermon-client`): listens to one dongle, decodes the
  messages and sends them to the server.

They can run on the same machine or on different ones, on a PC or a Raspberry Pi
(3 or newer, with a 64-bit system). One server can take messages from several clients.

## Quick start

You need Docker with Compose, an RTL-SDR dongle, and the frequency and protocol of the
pager system you want to receive.

**1. Create `docker-compose.yml`**

```yaml
services:
  pagermon-server:
    image: ghcr.io/nakenyon/pagermon-server:latest
    ports:
      - "3000:3000"
    volumes:
      - ./data/server:/data
    environment:
      - NODE_ENV=production
      - TZ=America/New_York
    restart: unless-stopped

  pagermon-client:
    image: ghcr.io/nakenyon/pagermon-client:latest
    devices:
      - /dev/bus/usb:/dev/bus/usb
    volumes:
      - ./data/client:/data
    environment:
      - TZ=America/New_York                # the pager system's timezone
      - PAGERMON_SERVER=http://pagermon-server:3000
      - PAGERMON_API_KEY=paste-your-key-here
      - PAGERMON_IDENTIFIER=CLIENT1        # a short name for this client
      - RTL_FREQ=453.600M
      - MULTIMON_PROTOCOL=POCSAG1200
    restart: unless-stopped
```

**2. Start the server**

```bash
docker compose up -d pagermon-server
```

Open `http://<your-server>:3000` and log in as `admin` with the password `changeme`.
**Change that password right away.**

**3. Start the client**

Copy an API key from **Admin → Settings → API keys** into `PAGERMON_API_KEY`, set your
frequency and protocol, then run:

```bash
docker compose up -d
docker compose logs -f pagermon-client
```

Decoded messages appear in the log and on the website. If nothing arrives, see the
[client guide](client/README.md) for gain, squelch and the other radio settings.

## Common tasks

### Update

```bash
docker compose pull
docker compose up -d
```

If the server and clients are on different machines, update the server first. The
[changelog](CHANGELOG.md) lists what changed.

Releases after 2026.12.31 need a 64-bit system. On a Raspberry Pi, check with
`docker version --format '{{.Server.Arch}}'`. If it says `arm`, reinstall with 64-bit
Raspberry Pi OS or stay on 2026.12.31.

`latest` is the newest release. To choose when you update, use a version from the
[releases page](https://github.com/nakenyon/pagermon/releases) without the `v`, such as
`pagermon-server:2026.12.31`. `main` is the newest unreleased build.

### Back up

Everything the server needs, including its settings and SQLite database, is in the
folder mounted at `/data`. Stop the server, then copy that folder.

### Use several dongles

Run one client container per dongle and give each a different `RTL_DEVICE` (`0`, `1`
and so on). Two containers can't share a dongle.

Those numbers can change after a reboot. To avoid that, give each dongle its own serial
number with `rtl_eeprom -s` and use the serial as `RTL_DEVICE`.

This repository's [docker-compose.yml](docker-compose.yml) and
[.env.example](.env.example) are a template with two servers, each with its own client.

### Move an existing install to Docker

1. Stop the old server.
2. Copy its `config/config.json` and `messages.db` into the server's data folder
   (`./data/server` above).
3. Run `docker compose up -d`.

Your messages, users, API keys and settings carry over. Automatic deletion of old
messages is switched off the first time it starts, so turn it back on in Settings if
you want it.

## Features

- Live updates, search, and browser notifications
- Filters for systems, agencies and any number of aliases, which you can bookmark
- Names, colors and icons for each capcode, plus keyword highlighting
- User accounts, with [password reset and new-user emails](server/docs/accounts-and-email.md)
- Five themes, with a choice of font and size for each user
- An announcement banner, and a "What's new" box after updates
- [Alerts when a client goes offline or stops receiving pages](server/docs/reader-health.md)
- [Several paging systems on one server](server/docs/multi-system-upgrade.md)
- Duplicate filtering, and optional deletion of old messages
- SQLite by default; MySQL is also supported

Plugins can forward messages to Pushover, Prowl, Telegram, Discord, Gotify, Slack,
Microsoft Teams, email, webhooks, shell scripts or another PagerMon server. Others
filter or rewrite messages with regular expressions.

## Themes

Everyone can pick their own from the **Appearance** menu. The admin chooses the one
people see until they do. The messages shown are made up.

| Default | Dark |
|---|---|
| ![Default theme](docs/images/default.png) | ![Dark theme](docs/images/dark.png) |

| Compact Default | Compact Dark |
|---|---|
| ![Compact Default theme](docs/images/compact-default.png) | ![Compact Dark theme](docs/images/compact-dark.png) |

| Dracula |
|---|
| ![Dracula theme](docs/images/dracula.png) |

## Guides

| Guide | What it covers |
|---|---|
| [Client](client/README.md) | Radio and decoder settings, sending to several servers, importing aliases |
| [Accounts and email](server/docs/accounts-and-email.md) | Outgoing email, password reset, new users, running without HTTPS |
| [Reader Health](server/docs/reader-health.md) | Offline and silence alerts |
| [Multiple systems](server/docs/multi-system-upgrade.md) | Separate paging systems on one server |
| [Consolidating servers](server/docs/consolidating-instances.md) | Merging existing PagerMon servers into one |
| [Development and releases](server/docs/development.md) | Building, testing, branches and releasing |

## About this fork

Upstream's last release was 0.3.13, in September 2023. The application is still largely
theirs. This fork adds the Docker images and automated builds, along with the newer
features, themes and fixes listed in the [changelog](CHANGELOG.md). Those additions
have mainly been used by one deployment.

### Credits

- **[Dave McKenzie](https://github.com/davidmckenzie)**, who created PagerMon in 2017.
- **[Upstream's contributors](https://github.com/pagermon/pagermon/graphs/contributors)**,
  including Daniel Williams, eopo, Nathanial Marsh, DanrwAU and Maxwell Watermolen.
- **[bullseye555](https://github.com/bullseye555)**, for the themes in this fork.
- [multimon-ng](https://github.com/EliasOenal/multimon-ng),
  [osmocom/rtl-sdr](https://github.com/osmocom/rtl-sdr) and
  [jSAME](https://github.com/MaxwellDPS/jsame), which do the receiving and decoding.
- The [Dracula](https://draculatheme.com) palette and the
  [Hack](https://sourcefoundry.org/hack/) font.

## Help and contributing

Report bugs and request features in this fork's
[issues](https://github.com/nakenyon/pagermon/issues). Please don't take questions about
this fork to upstream, who can't support it.

Pull requests are welcome against `main`. See
[Development and releases](server/docs/development.md) first.

## License

This project is licensed under The Unlicense - because fuck licenses. Do what you want with it. :>
