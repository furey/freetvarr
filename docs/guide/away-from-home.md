---
title: Away from home
description: >-
  Use Freetvarr from your phone or laptop when you're out, over Tailscale or a
  Cloudflare Tunnel, and give it an HTTPS address of its own.
---

# Away from home

If you hear about a show while you're out, you can still set it to record. For most people the way to do that is [Tailscale](https://tailscale.com/), which is free for personal use. It gives your own devices a private, encrypted link to each other, so your phone can reach Freetvarr from anywhere and the rest of the internet can't.

<a id="port-forwarding"></a>

> [!WARNING]<br>
> Never forward a port on your router to Freetvarr, and never put it on a public address without a separate sign-in in front. Anyone who finds the address could watch, record and change your settings, and use the [TVHeadend](https://tvheadend.org/), Sonarr and Radarr logins that Freetvarr holds. Freetvarr's own [password](/guide/sign-in) is for your home network. It isn't enough for a public address.

In the examples, `nas` is the computer that runs Freetvarr, `3733` is its port, and `tail1234.ts.net` is your Tailscale network. Use your own instead.

## Tailscale

1. Make a [Tailscale account](https://login.tailscale.com/start).
2. Install Tailscale on the computer that runs Freetvarr. Many NAS units have it in their app store ([on a Synology](https://tailscale.com/docs/integrations/synology)), and there's a [download](https://tailscale.com/download) for everything else.
3. Sign in to Tailscale on that computer.
4. Install Tailscale on your phone, tablet or laptop, and sign in with the same account.
5. On that device, open `http://nas:3733`.

The name to use in step 5 is the one on the [Machines page](https://login.tailscale.com/admin/machines) of your Tailscale account. If it doesn't open, use the address beside it, such as `http://100.64.0.10:3733`, or turn on [MagicDNS](https://tailscale.com/docs/features/magicdns), which is what makes the names work.

Your usual home address, such as `http://192.168.1.10:3733`, won't work while you're out. If you have a Home Screen icon that uses it, add another one from the Tailscale address.

That's all most people need. The link is already private and encrypted, even though the address starts with `http`.

## Tailscale with an HTTPS name

If you'd like an address such as `https://freetvarr.tail1234.ts.net`, with no "Not secure" warning in the browser and one icon that works at home and away, you can run a small Tailscale container beside Freetvarr. Only devices on your tailnet (your private Tailscale network) can open it, plus anyone you share the `freetvarr` device with. They can also reach the other services on the same computer through that device, such as TVHeadend, so share it only with people you trust with all of them.

It's a separate [Docker Compose](https://docs.docker.com/compose/) project, so you can start, stop or update it without touching Freetvarr. The computer doesn't need Tailscale itself.

### HTTPS name: Prerequisites

Before you start:

- Make a [Tailscale account](https://login.tailscale.com/start).
- Install Tailscale on your phone, tablet or laptop, and sign in.
- Open a terminal on the computer that runs Freetvarr. On a NAS, sign in over SSH, and you may need `sudo` before each `docker` command.

### 1. Turn on HTTPS certificates

> [!WARNING]<br>
> Every HTTPS certificate goes in a public log, so the names `freetvarr` and `tail1234` become public. Freetvarr itself stays private, because the address still only works on your tailnet.

1. Open the [DNS page](https://login.tailscale.com/admin/dns) of your Tailscale account. It also shows your tailnet's name.
2. Turn on **MagicDNS**.
3. Turn on **HTTPS Certificates**.

### 2. Create the folders

Go to the folder that holds your `freetvarr` folder, then run:

```sh
mkdir -p freetvarr-tailscale/state freetvarr-tailscale/config
cd freetvarr-tailscale
```

Don't skip this on a Synology, because Container Manager won't start a project if its folders don't exist.

### 3. Write the Docker Compose file

In `freetvarr-tailscale`, create `docker-compose.yml`:

```yaml
services:
  freetvarr-tailscale:
    image: tailscale/tailscale:v1.104.1
    container_name: freetvarr-tailscale
    network_mode: host
    environment:
      - TS_AUTH_ONCE=true
      - TS_HOSTNAME=freetvarr
      - TS_STATE_DIR=/var/lib/tailscale
      - TS_USERSPACE=true
      - TS_SERVE_CONFIG=/config/serve.json
      - TS_TAILSCALED_EXTRA_ARGS=--port=41642
    volumes:
      - ./state:/var/lib/tailscale
      - ./config:/config
    restart: unless-stopped
```

The `--port=41642` part stops it clashing with a Tailscale that's already on the computer. If there isn't one, it does no harm. Tailscale has a page on [the other settings](https://tailscale.com/docs/features/containers/docker). To update the container later, change the version in `image:`, then run `docker compose up -d` in this folder.

### 4. Write the serve settings

In `freetvarr-tailscale/config`, create `serve.json`:

```json
{
  "TCP": { "443": { "HTTPS": true } },
  "Web": {
    "${TS_CERT_DOMAIN}:443": {
      "Handlers": { "/": { "Proxy": "http://127.0.0.1:3733" } }
    }
  }
}
```

Leave `${TS_CERT_DOMAIN}` exactly as it is, because the container fills it in. If you changed Freetvarr's port, change `3733`.

### 5. Allow the name in Freetvarr

Freetvarr refuses names it doesn't know, so add this one first:

1. Open Freetvarr by its home address, such as `http://192.168.1.10:3733`.
2. Open Settings → SYSTEM → Setup → **Allowed hostnames**.
3. Type the full name, such as `freetvarr.tail1234.ts.net`, and press **Add**.

### 6. Start the container

In `freetvarr-tailscale`, run:

```sh
docker compose up -d
```

### 7. Approve the device

1. Show the container's log:

   ```sh
   docker logs freetvarr-tailscale
   ```

2. Open the link that starts with `https://login.tailscale.com/`.
3. Sign in, and approve the `freetvarr` device.

### 8. Open the address

On a device with Tailscale turned on, open `https://freetvarr.tail1234.ts.net`. The first certificate takes about a minute, so if it doesn't open, wait and try again. Then you can [save it as an app](/guide/getting-started#_4-save-it-as-an-app).

### HTTPS name: Key expiry

By default Tailscale signs a device out after 180 days, and your address would stop working. To prevent that, open the [Machines page](https://login.tailscale.com/admin/machines), open the menu for the `freetvarr` device, and [turn off key expiry](https://tailscale.com/docs/features/access-control/key-expiry).

### HTTPS name: Skip the password

If you use Freetvarr's [password](/guide/sign-in), people on your tailnet can skip it: pick **Tailscale** in Settings → SYSTEM → **Manage sign-in** → **Trust the sign-in of**.

> [!WARNING]<br>
> Don't do this if a Cloudflare Tunnel or another proxy to Freetvarr runs on the same computer, or if Freetvarr runs on a Mac or a Windows PC. Somebody could then get in without the password. [Sign-in proxy](/guide/sign-in#sign-in-proxy) explains why.

### HTTPS name: Undo

1. In `freetvarr-tailscale`, run `docker compose down`.
2. On the [Machines page](https://login.tailscale.com/admin/machines), remove the `freetvarr` device.
3. Delete the `freetvarr-tailscale` folder.
4. If you picked **Tailscale** under **Trust the sign-in of**, set it back to **Nobody**.
5. Remove the name from Settings → SYSTEM → Setup → **Allowed hostnames**.

## Tailscale Serve on the computer

If the computer already runs Tailscale and nothing else on it uses Tailscale Serve, there's a shorter way to get an HTTPS address. It uses the computer's name, such as `https://nas.tail1234.ts.net`. The certificate makes that name public too.

1. [Turn on HTTPS certificates](#_1-turn-on-https-certificates).
2. Add the full name, such as `nas.tail1234.ts.net`, to Settings → SYSTEM → Setup → **Allowed hostnames**.
3. On the computer, run:

   ```sh
   sudo tailscale serve --bg --https=443 http://127.0.0.1:3733
   ```

4. Open `https://nas.tail1234.ts.net` on a device with Tailscale turned on.

To stop it, run `sudo tailscale serve --https=443 off`.

## Cloudflare Tunnel with a sign-in

A [Cloudflare Tunnel](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/) gives Freetvarr a public address on a domain you own, such as `https://tv.example.com`. Use it only if you need Freetvarr on a device that can't run Tailscale.

> [!WARNING]<br>
> A tunnel puts Freetvarr on the public internet. Set up [Cloudflare Access](https://developers.cloudflare.com/cloudflare-one/access-controls/policies/) first, so that people sign in with Cloudflare before anything reaches Freetvarr. Don't rely on Freetvarr's own password instead.

1. Create the Cloudflare Access application and its sign-in rule for the name, such as `tv.example.com`.
2. In Freetvarr, set **Trust the sign-in of** to **Nobody** in Settings → SYSTEM → **Manage sign-in**, if you use sign-in. Otherwise cloudflared (the program that runs the tunnel) can pass on a made-up header that skips the password.
3. Add the name to Settings → SYSTEM → Setup → **Allowed hostnames**.
4. Create the tunnel to Freetvarr's address.
5. Open the name in a private window, and check that Cloudflare asks you to sign in.

It isn't a good way to watch a lot of TV. All the video goes out over your home upload, and Cloudflare's [terms](https://www.cloudflare.com/service-specific-terms-application-services/) let it limit or cut off people who serve video through its network without paying for one of its video products.

## AirPlay

With [AirPlay](/guide/player#airplay), the TV fetches the video itself, from the address you have open in Safari, so the TV has to be able to reach that address too.

- At your home address, such as `http://192.168.1.10:3733`, it works on any TV on your home network.
- At a Tailscale address, [install Tailscale on the Apple TV](https://tailscale.com/docs/install/appletv) and sign in with the same account. Otherwise the TV shows an error.
- At a Cloudflare Tunnel address it won't work, because the TV can't get past the Cloudflare sign-in. At home, use the home address.
