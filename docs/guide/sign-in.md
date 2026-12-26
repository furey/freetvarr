---
title: Sign-in
description: >-
  Put a household password on Freetvarr, get back in if you forget it, and let
  Tailscale or another sign-in proxy skip it safely.
---

# Sign-in

Freetvarr has no password to begin with. Anyone who can reach it on your network can watch, record and change its settings, including its [TVHeadend](https://tvheadend.org/) login. If you don't want guests on your Wi-Fi doing that, turn on sign-in. There's one password for the whole household, and no separate accounts.

> [!WARNING]<br>
> Don't forward a port on your router to Freetvarr, even with a password on it. The password is for your home network. To use Freetvarr when you're out, set up a private network such as Tailscale ([Away from home](/guide/away-from-home)).

## Turn on sign-in

1. Open Settings → SYSTEM → **Manage sign-in**.
2. Turn on **Ask for a password**.
3. Type a password of at least 8 characters, then type it again.
4. Press **Save password**.

Each browser and Home Screen app asks for the password once, then stays signed in for 180 days after you last use it. To change the password later, type a new one on the same page and press **Change password**. You'll need the current one, and every other device has to sign in again.

## Forgotten password

You can get back in from the computer that runs Freetvarr. Open a terminal there (on a NAS, sign in over SSH) and run:

```sh
docker exec freetvarr rm /config/login
docker restart freetvarr
```

Freetvarr now opens without a password, so set a new one straight away. This also deletes the [API key](#api-key) and turns off the [sign-in proxy](#sign-in-proxy), if you use them.

### Keep the API key and proxy

To keep those, turn sign-in off while you set a new password. Anyone on your network can use Freetvarr in the meantime.

1. Add the line `FREETVARR_LOGIN=off` to the `.env` file next to `docker-compose.yml`.
2. In that folder, run `docker compose up -d freetvarr`.
3. Set a new password in Settings → SYSTEM → **Manage sign-in**.
4. Remove the line from `.env`.
5. Run `docker compose up -d freetvarr` again.

If Freetvarr still asks for the password after step 2, your `docker-compose.yml` is from before `3.5.0` and doesn't pass the setting on. Add this line under `environment:` of the `freetvarr` service, then run step 2 again:

```yaml
      - FREETVARR_LOGIN=${FREETVARR_LOGIN:-}
```

### Too many tries

You get 5 tries a minute from each network address, which usually means each device. Freetvarr also counts wrong passwords from everywhere together, and after 100 in the last 60 minutes it refuses every sign-in, even with the right password. You can sign in again as soon as fewer than 100 of them are from the last 60 minutes. Devices that are already signed in aren't affected.

To clear the count straight away, run `docker restart freetvarr`. If the wrong passwords didn't come from your household, find out who can reach Freetvarr.

## Sign out

If you lose a phone, press **Sign out other devices** in Settings → SYSTEM → **Manage sign-in**. It signs out everything except the device you're using. To sign that one out, press **Sign out** at the bottom of the Settings list.

## Turn off sign-in

Turn off **Ask for a password**, type the current password, and press **Turn off sign-in**. That deletes the password and the API key, and turns off the sign-in proxy. [Resetting Freetvarr](/guide/settings) leaves the password in place.

## Sign-in proxy

If you already sign in to something in front of Freetvarr, such as Tailscale, it can tell Freetvarr who you are so you don't have to type the password as well. Pick it under **Trust the sign-in of**. It's on **Nobody** until you do.

| Choice          | Use it with                                                                                                                                            |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Tailscale**   | [Tailscale Serve](https://tailscale.com/docs/features/tailscale-serve), including the [HTTPS name](/guide/away-from-home#tailscale-with-an-https-name) |
| **Remote-User** | A sign-in page you run yourself, such as [Authelia](https://www.authelia.com/) or [Authentik](https://goauthentik.io/)                                 |

The proxy adds your name to each request, in a header called `Tailscale-User-Login` or `Remote-User`. Freetvarr only accepts it on a request that comes from the computer it runs on, or from an address you listed in `FREETVARR_TRUSTED_PROXIES` ([Configuration](/guide/configuration)). It throws the header away on any other request. So on a NAS or a Linux computer you can still open Freetvarr at its home address, and a guest on your Wi-Fi can't fake their way past the password.

> [!WARNING]<br>
> Leave this on **Nobody** if any of these is true. Each one can let somebody in without the password.
>
> - Another proxy or tunnel to Freetvarr runs on the same computer, or at an address you listed. Examples are cloudflared, the reverse proxy in Synology's DSM, Caddy, and Tailscale if you pick **Remote-User**. It can pass on a header that a visitor made up.
> - Freetvarr runs on a Mac or a Windows PC, or in Docker Desktop on Linux. Docker there can make a request from another device look as if it came from the computer itself.
> - You turned on [Tailscale Funnel](https://tailscale.com/docs/features/tailscale-funnel) for Freetvarr, which opens it to the internet.
> - There's a program you don't trust on that computer, or at an address you listed. It can send the header itself.

With **Tailscale**, anyone who can reach that computer over Tailscale can get in without the password. That's everyone on your tailnet (your private Tailscale network), and anyone you've [shared the device with](https://tailscale.com/kb/1084/sharing).

With **Remote-User**, set up your proxy to remove any `Remote-User` header that a browser sends, on every address that leads to Freetvarr.

Cloudflare Access isn't a choice here. If you use a Cloudflare Tunnel, leave this on **Nobody** and keep the password on as well, so people sign in to Cloudflare first and then to Freetvarr ([how to set that up](/guide/away-from-home#cloudflare-tunnel-with-a-sign-in)).

## API key

An app that can't show the sign-in page can use a key instead. Press **Make an API key**, type the current password, and copy the key into the app. You'll only see it once. **Make a new key** replaces it, and **Delete key** removes it; either way the old key stops working.

If you're writing the app, send the key as `Authorization: Bearer <key>`. A key can do everything except change sign-in.

## What stays open

With sign-in on, these addresses still work without it, because whatever uses them can't sign in:

| Address                              | Used by                                                   |
| ------------------------------------ | --------------------------------------------------------- |
| `/guide/xmltv.xml`                   | TVHeadend, to read the [TV guide](/guide/tv-guide)        |
| The video of a stream that's playing | A TV that plays it with [AirPlay](/guide/player#airplay)  |
| `/healthz`                           | Docker, to check that Freetvarr is running                |
| The sign-in page and the app's files | Your browser; the files are the same as the public source |

Each stream gets a long random address of its own, and it stops working soon after the stream ends.
