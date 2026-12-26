<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://furey.github.io/freetvarr/img/freetvarr-logo-dark.gif"/>
    <img src="https://furey.github.io/freetvarr/img/freetvarr-logo-light.gif" alt="Freetvarr" width="400"/>
  </picture>
</p>

<p align="center">
  <strong>Record free-to-air TV.<br/>Watch it on your TV in any media player, ad free.*</strong><br/>
  A self-hosted TV recorder and player for any <a href="https://tvheadend.org/">TVHeadend</a>-compatible tuner (e.g. <a href="https://www.silicondust.com/hdhomerun/">HDHomeRun</a>).<br/>
  <sub>*optional via Comskip</sub>
</p>

<p align="center">
  <img alt="License: GPL-3.0-or-later" src="https://img.shields.io/badge/license-GPL--3.0--or--later-f28c28.svg?style=flat-square"/>
  <img alt="Node 24+" src="https://img.shields.io/badge/node-24%2B-3ba4ff.svg?style=flat-square"/>
  <img alt="Docker" src="https://img.shields.io/badge/docker-compose-3ba4ff.svg?style=flat-square"/>
  <a href="https://furey.github.io/freetvarr/"><img alt="Documentation" src="https://img.shields.io/badge/docs-vitepress-3ba4ff.svg?style=flat-square"/></a>
</p>

<p align="center">
  <img src="https://furey.github.io/freetvarr/img/hero.webp" alt="Freetvarr opening a live TV channel" width="800"/>
</p>

<p align="center">
  <a href="https://furey.github.io/freetvarr/"><strong>Read the documentation →</strong></a>
</p>

> [!IMPORTANT]<br>
> Have an old Fetch TV box? You can put [Freetvbox](https://furey.github.io/freetvbox/) on a Fetch Mighty (model `M616T`) and keep using it for free, once your Fetch account is closed (suspended isn't enough). For a Mini, or to switch to a TV tuner, see [Leaving Fetch TV](https://furey.github.io/freetvarr/guide/leaving-fetch). Save your recordings before you cancel.

> [!TIP]<br>
> Have a [Plex Pass](https://www.plex.tv/plex-pass/)? Plex's own recorder may be all you need. See [Plex DVR instead](https://furey.github.io/freetvarr/guide/plex-dvr).

## What it does

Freetvarr records free-to-air TV and puts it in your own media library, so you can watch it on your TV in [Plex](https://www.plex.tv/), [Jellyfin](https://jellyfin.org/) or [Kodi](https://kodi.tv/). It's free, with no subscription, and it runs on your own computer.

- Pick shows from a week-long [TV guide](https://furey.github.io/freetvarr/guide/tv-guide) on your phone or computer, one episode or the whole series.
- Have each recording filed under the right show and season in [your library](https://furey.github.io/freetvarr/guide/recordings).
- Watch [live TV](https://furey.github.io/freetvarr/guide/live-tv) in any browser at home, and pause or rewind it.
- [Skip the ads, or cut them out](https://furey.github.io/freetvarr/guide/ad-removal). It's off until you want it.
- Get [suggestions](https://furey.github.io/freetvarr/guide/for-you) from the week's guide, based on what you record and watch.
- Stop watching in [Plex](https://furey.github.io/freetvarr/guide/plex) and pick it up in Freetvarr, or the other way round.
- Set a recording [while you're out](https://furey.github.io/freetvarr/guide/away-from-home), through a private network such as Tailscale.

It doesn't search for shows or download them. It records what your aerial picks up.

<https://github.com/user-attachments/assets/858de2d3-83ad-4651-bbce-9f8316ebf8af>

<p align="center">
  <img src="https://furey.github.io/freetvarr/img/screenshot-dashboard.png" alt="Freetvarr's Home page" width="100%"/>
  <br/><em>Home</em>
</p>

<p align="center">
  <img src="https://furey.github.io/freetvarr/img/screenshot-guide.png" alt="The TV guide" width="100%"/>
  <br/><em>TV guide</em>
</p>

<p align="center">
  <img src="https://furey.github.io/freetvarr/img/screenshot-recordings.png" alt="The Recordings page" width="100%"/>
  <br/><em>Recordings</em>
</p>

## What you need

- **A TV tuner that works with TVHeadend.** I use an HDHomeRun Flex Quatro, which plugs into the aerial and the router. A USB tuner is cheaper, but it won't work with most NAS units. [Hardware requirements](https://furey.github.io/freetvarr/guide/hardware-requirements) helps you choose. A Fetch Mighty with Freetvbox [works as a tuner too](https://furey.github.io/freetvarr/guide/freetvbox).
- **A computer that stays on**, such as a NAS (a small box of hard drives) or a mini PC.
- **[Docker with Compose v2](https://docs.docker.com/compose/)** on that computer.

You don't need Plex, though setup connects to it if you have it.

Linux is the easiest to set up, and that includes most NAS units. A Mac works, but you'll have to type in the address of a network tuner. I haven't tested Windows, and the install script doesn't run there.

Freetvarr should work anywhere TVHeadend does. I live in Sydney, so the examples in the docs are Australian, and you swap in your own time zone, channels and TV guide. I've tested it with TVHeadend `4.3` and the HDHomeRun, but not with other network or USB tuners.

## Quick start

1. Open a terminal on the computer that will run Freetvarr. For a NAS, sign in over SSH.
2. Go to the folder where you want Freetvarr to live, and run:

   ```sh
   curl -fsSL https://github.com/furey/freetvarr/releases/latest/download/install.sh | sh
   ```

   The script makes a `freetvarr` folder there and starts Freetvarr and TVHeadend. When it asks who should own the files, press `Enter` to accept its suggestion.
3. Open the address it gives you, and follow setup in the browser. It finds your tuner and channels, and loads the TV guide.
4. Open the TV guide, press a programme, and press **Record**.

[Getting started](https://furey.github.io/freetvarr/guide/getting-started) goes through each step, with a video. It also covers a NAS with no SSH, a TVHeadend you already have, and how to [install without the script](https://furey.github.io/freetvarr/guide/getting-started#install-by-hand).

To update, run these in the `freetvarr` folder:

```sh
docker compose pull
docker compose up -d
```

Read [Updating Freetvarr](https://furey.github.io/freetvarr/guide/updating) first. It shows how to back up, and lists the versions that need an extra step.

## If you get stuck

Settings → SYSTEM → **Health** checks the whole setup and tells you what to fix. [Troubleshooting](https://furey.github.io/freetvarr/guide/troubleshooting) covers the common problems, and [Configuration](https://furey.github.io/freetvarr/guide/configuration) has the ports, folders and `.env` settings.

You can also ask in [Discussions](https://github.com/furey/freetvarr/discussions).

## Security

Freetvarr has no password until you turn on [Sign-in](https://furey.github.io/freetvarr/guide/sign-in). Until then, anyone on your home network can open it and change its settings, including the logins it holds for TVHeadend, Sonarr and Radarr.

> [!WARNING]<br>
> Don't port-forward Freetvarr, and don't put it on the internet without a sign-in in front of it. To use it while you're out, set up a private network such as Tailscale. See [Away from home](https://furey.github.io/freetvarr/guide/away-from-home).

[SECURITY.md](SECURITY.md) explains how to report a vulnerability, and lists the known risks.

## Why I made it

I wrote [Fetcharr](https://github.com/furey/fetcharr) to copy recordings from my Fetch TV box into Plex. When Fetch announced a levy on those boxes, I bought a tuner and swapped the Fetch parts for TVHeadend, and that became Freetvarr. Only then did I notice that my Plex Pass already came with a recorder.

I've written software for 20 years, and I build this one for fun. TVHeadend [on its own](https://furey.github.io/freetvarr/guide/#without-freetvarr), Plex or another project might suit you better, and that's fine. Use Freetvarr, copy it, or change it to suit yourself.

If you ran Fetcharr, see [From Fetcharr](https://furey.github.io/freetvarr/guide/from-fetcharr).

## Disclaimer

This project:

- Is licensed under the [GNU GPLv3 License](./LICENSE).
- Is not affiliated with or endorsed by [SiliconDust](https://www.silicondust.com/), TVHeadend, Plex, Sonarr, Radarr, or Fetch TV.
- Shows titles and artwork in its screenshots and videos that belong to their owners and appear for demonstration only. It is not affiliated with any broadcaster, studio, or Fetch TV. This product uses the [TMDB](https://www.themoviedb.org) API but is not endorsed or certified by TMDB.
- Began as a fork of [Fetcharr](https://github.com/furey/fetcharr), with the Fetch TV backend replaced by TVHeadend.
- Is written with the assistance of AI and may contain errors.
- Is intended for educational and experimental purposes only.
- Is provided as-is with no warranty; use at your own risk.

## Contributing

If you hit a problem or want to compare notes, start a thread in [Discussions](https://github.com/furey/freetvarr/discussions).

## Support

If you'd like to support my work on Freetvarr:

[Buy Me a Coffee](https://www.buymeacoffee.com/furey) | [GitHub Sponsorship](https://github.com/sponsors/furey)

## Licence

GPL-3.0-or-later. See [LICENSE](LICENSE).
