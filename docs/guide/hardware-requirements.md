---
title: Hardware requirements
description: >-
  What tuner and computer to buy for free-to-air TV, what they cost in
  Australia, and how to connect them to the aerial you already have.
---

# Hardware requirements

You need a TV tuner, and a computer that stays on to run Freetvarr.

Any tuner that works with [TVHeadend](https://tvheadend.org/) (the free software that drives the tuner and records) will do: a network tuner, a USB stick, a PCIe card or a satellite tuner. If you're buying one, get a network tuner. It plugs into your aerial and your router, so it works with any computer in the house, including a NAS. I use an [HDHomeRun](https://www.silicondust.com/hdhomerun/) Flex Quatro, and it's the only tuner I've tested.

If you have a Fetch Mighty (model `M616T`), you already own a tuner. Close your Fetch account, [put Freetvbox on the box](/guide/leaving-fetch#keep-your-fetch-box-install-freetvbox), and Freetvarr can use its four tuners. Then you only need [the computer](#the-computer).

## The tuner

Each tuner inside the box receives one frequency at a time, so four tuners let you record three shows while you watch a fourth.

The right model depends on how TV is broadcast where you live:

| Where you live                                   | HDHomeRun model                                                    |
| ------------------------------------------------ | ------------------------------------------------------------------ |
| Australia, New Zealand, UK and Europe (DVB-T/T2) | Flex Quatro `HDFX-4DT`                                             |
| Europe, unencrypted cable (DVB-C)                | Flex Quatro `HDFX-4DT`, or the older Connect Quatro `HDHR5-4DT`    |
| United States and Canada (ATSC)                  | Flex Quatro `HDFX-4US`, Connect Quatro `HDHR5-4US`, or the Flex 4K |

> [!WARNING]<br>
> In Australia, buy only a model with `DT` in the number. Anything with `US` in the number, any Flex Duo, and anything branded 4K is made for American TV and won't receive a single Australian channel. Most HDHomeRun listings on Amazon AU and eBay AU are these American models.

### USB tuners {#why-not-a-usb-tuner}

A USB tuner is cheaper, but it has to plug into the computer that runs TVHeadend, and that computer needs Linux with DVB drivers. Most NAS units, Synology and QNAP included, don't have those drivers, so TVHeadend can't see the tuner at all. A mini PC with Linux is a better home for a USB tuner.

<div class="product-shot">
  <img src="../img/hardware/hauppauge-usb-tuner.webp" alt="A Hauppauge WinTV USB tuner stick with its case removed, showing the aerial socket at one end and the USB plug at the other" width="1000" height="563" loading="lazy">
  <p>A USB tuner, the Hauppauge WinTV MiniStick, with its case off.<br><em>Photo: <a href="https://commons.wikimedia.org/wiki/File:Hauppauge_WinTV_MiniStick-1202.jpg">Raimond Spekking</a>, <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>, via Wikimedia Commons;&nbsp;resized.</em></p>
</div>

## The computer

Freetvarr and TVHeadend run together in [Docker](https://docs.docker.com/) on one computer that never sleeps. Recording takes very little effort, because TVHeadend just saves the broadcast as it arrives. Watching live TV in a browser is what needs a better processor, because Freetvarr has to [convert](#video-conversion) the picture as you watch.

| Part      | Minimum                                 | Better                                      |
| --------- | --------------------------------------- | ------------------------------------------- |
| Processor | 64-bit Intel, AMD or ARM, with 2 cores  | Intel with Quick Sync, or AMD with graphics |
| Memory    | 2GB                                     | 4GB or more                                 |
| Storage   | About 3GB an hour for HD, 3.5GB for SD  | 4TB or more, about 1,300 hours of HD        |
| Network   | A network cable, on the tuner's network | The same                                    |
| System    | Linux with Docker and `docker compose`  | The same, on a NAS or mini PC               |

- **A NAS** holds the drives as well, so it's one box for everything. Look for an Intel processor, such as the one in the Synology DS225+.
- **A mini PC** with an Intel N100 or N150 usually costs less than a NAS, and it can take a USB tuner.
- **An old laptop or desktop** with Linux on it is fine too. Many Intel processors have Quick Sync, a built-in video converter.
- **A Raspberry Pi 5** or another ARM board should run Freetvarr, but I haven't tried one, and it can't use hardware conversion.
- **A Mac** works, but Docker on a Mac can't find a network tuner by itself or use the graphics chip. **Windows** is [untested](/guide/windows).

With a graphics chip that Freetvarr can use, you can have up to four live streams at once (and no more than your tuner count). Without one, expect one stream with a softer picture. Freetvarr measures what your computer can manage and sets [Live streams at once](/guide/player#live-streams-at-once) to suit.

[Ad removal](/guide/ad-removal) is the other job that takes a while. On a 2-core Celeron, it takes about 30 minutes to scan a 75-minute recording. The better [For you](/guide/for-you) suggestions need 400MB of memory free.

If the disk fills up, recordings fail. [Health](/guide/doctor) shows how many hours still fit, and warns you when less than 20GB is free or the next week's recordings won't fit.

## Shopping list

These are Australian prices from October 2026, and they change often. Some of the links are affiliate links: as an Amazon Associate I earn from qualifying purchases, at no extra cost to you.

### Tuner and leads

| What to buy                                                             | Price and shops                                                                                                                                                                                                                                                   |
| ----------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **HDHomeRun Flex Quatro** (`HDFX-4DT`), the tuner                       | US$199.99 from [SiliconDust](https://shop.silicondust.com/shop/product/hdfx-4dt/), about $280–330 with GST. $370–400 from [Standard Computers](https://www.standard.com.au/silicondust-hd-homerun-quatro-flex-tv-tuner-hdfx-4dt-au-aussie-version/product-detail) |
| **The same tuner, refurbished** (`HDFX-4DT-R`), with a 90-day warranty  | US$174.99 from [SiliconDust](https://shop.silicondust.com/shop/product/dvb-t-t2-c-hdhomerun-flex-quatro-hdfx-4dt-r/), when it's in stock                                                                                                                          |
| **F-to-PAL adapter**, only if the tuner comes without one               | $4–6 from [Jaycar (`PA3672`)](https://www.jaycar.com.au/f-59-plug-to-pal-tv-socket/p/PA3672)                                                                                                                                                                      |
| **5-port network switch**, only if your router has no free network port | $23–29 from [Amazon AU (`TL-SG105`)](https://www.amazon.com.au/dp/B00A128S24?tag=freetvarr-22) or [Umart](https://www.umart.com.au/product/tp-link-5-port-steel-gigabit-switch-tl-sg105-25339)                                                                    |

> [!IMPORTANT]<br>
> When you order from SiliconDust, ask in the order notes for the AU/NZ power adapter and an F-to-PAL aerial adapter. I got both that way. The aerial adapter isn't a listed item, so check that it's in the box.

I bought mine direct for $281.56 with GST. Shipping is free but takes about a week from the US.

<div class="product-shot">
  <img src="https://shop.silicondust.com/shop/wp-content/uploads/2020/11/UK-Quatro-for-shopsite.jpg" alt="A black HDHomeRun Flex Quatro network tuner, a small square box" width="400" height="400" loading="lazy" referrerpolicy="no-referrer">
  <p>The HDHomeRun Flex Quatro.<br><em>Image: <a href="https://shop.silicondust.com/shop/product/hdfx-4dt/">SiliconDust</a>, shown from silicondust.com.</em></p>
</div>

### Computer and drives

You can skip this part if you have a computer that can stay on.

| What to buy                                                     | Price and shops                                                                                                                                                                       |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Synology DS225+**, a NAS that can convert live TV in hardware | $549–620 without drives, from [Amazon AU](https://www.amazon.com.au/dp/B0FC2888KF?tag=freetvarr-22) or [Umart](https://www.umart.com.au/brand/synology-271)                           |
| **NAS hard drive, 4TB**, for about 1,300 hours of HD            | $330–360 from [Scorptec](https://www.scorptec.com.au/brand/seagate) (Seagate IronWolf)                                                                                                |
| **NAS hard drive, 8TB**, for twice that                         | $590–640 from [Scorptec](https://www.scorptec.com.au/brand/seagate) (Seagate IronWolf)                                                                                                |
| **Or a mini PC** with an Intel N100 or N150                     | About $290–370 from Amazon AU: [Beelink EQ14](https://www.amazon.com.au/dp/B0G1M7C1V9?tag=freetvarr-22) or [GMKtec G3 Plus](https://www.amazon.com.au/dp/B0FKYPD8JR?tag=freetvarr-22) |
| **USB tuner for the mini PC**, in place of the HDHomeRun        | $100–190, such as the [Hauppauge WinTV-dualHD at PB Tech](https://www.pbtech.com/au/product/TVNHGR1590/Hauppauge-WinTV-dualHD-Dual-Tuner-DVB-TT2C-Digital)                            |

My own Freetvarr runs on a Synology DS220+, an older NAS that's no longer sold, alongside [Plex](https://www.plex.tv/) and a few other things.

## Wiring it up

Plug your aerial lead into the tuner, then run a network cable from the tuner to your router. It uses the same aerial as your old TV or recorder.

### The connector

Australian aerial leads have a push-on PAL plug, and the HDHomeRun has a threaded F socket, so you need the F-to-PAL adapter between them. A fly lead with a PAL plug at one end and an F plug at the other works too.

<div class="product-shot">
  <img src="../img/hardware/pal-and-f-plugs.webp" alt="Two aerial leads side by side: a PAL plug with a plain metal barrel on the left, and a smaller threaded F plug with a bare centre wire on the right" width="1000" height="644" loading="lazy">
  <p>Left: the PAL plug on an Australian aerial lead. Right: an F plug, the type that fits the tuner.<br><em>Photo: <a href="https://commons.wikimedia.org/wiki/File:TV_antenna_connectors.jpg">Sajad-HasanAhmadi</a>, <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>, via Wikimedia Commons;&nbsp;resized.</em></p>
</div>

### Two boxes on one aerial lead

To keep an old box running while you try the tuner, use a two-way TV splitter. Each side gets less signal, so skip it if your reception is already weak.

If there's an amplifier power injector on your aerial lead, put the splitter after it, on its TV port, so the amplifier keeps its power:

```mermaid
flowchart LR
  subgraph wall["At the wall"]
    plate["Aerial wall socket"]
    inj["Power injector<br>(only if fitted)"]
  end
  subgraph test["While you test"]
    split["Two-way splitter"]
    old["Old box"]
    tuner["Network tuner"]
  end
  plate --> inj -->|"TV port"| split
  split --> old
  split --> tuner
```

### With a masthead amplifier

Some aerials have an amplifier on the roof, powered through the aerial lead by a small box at the wall called a power injector. Mine has one, a Kingray `PSK02`. The lead from the wall goes into its `ANTENNA` port, and the tuner connects to its `TELEVISION` port.

```mermaid
flowchart LR
  subgraph roof["Roof"]
    ant["Aerial"]
    amp["Masthead amplifier"]
  end
  subgraph wall["Wall"]
    inj["Power injector"]
  end
  subgraph rack["Near the router"]
    adapt["F-to-PAL adapter"]
    hdhr["Network tuner"]
    router["Router"]
  end
  ant --> amp --> inj
  inj -->|"TELEVISION port"| adapt --> hdhr --> router
```

> [!WARNING]<br>
> If you have an injector, keep it in the chain. Run a lead from the wall straight to the tuner and the masthead amplifier loses its power, so almost no signal arrives and the tuner finds nothing.

### Direct to a spare NAS port

If your NAS has a second network port, you can plug the tuner straight into it. TVHeadend still finds it, but nothing on that cable hands out addresses, so the tuner gets one that starts with `169.254` and it may change. The tuner also won't show up in your router's list, and only the NAS can open its status page. Use the router or a switch if you can.

## Checking the signal

Find the tuner's IP address in your router's list of devices, then open `http://<tuner-address>/tuners.html` in a browser. On an HDHomeRun, that page shows the signal strength and quality of each tuner.

- **The tuner drops out or restarts.** It's often a tired power supply. Try another 5V supply rated at 2–3A.
- **The signal is strong but the quality is poor.** If you have a masthead amplifier, it may be too strong for the tuner. Try a 12dB inline attenuator between the adapter and the tuner.
- **The readings look strange and you have a power injector.** It may be passing a few volts to the tuner. An inline DC block, such as Jaycar's `LT3068`, stops that. Fit it between the adapter and the tuner.

### Reception in recordings

Bad reception shows up in a recording as blocky patches, frozen frames or skips in the sound. If a recording has a lot of damage, its details say `Reception problems during this recording.` A few dozen errors an hour are normal, so Freetvarr doesn't mention those.

[Health](/guide/doctor#tvh-reception) warns you when the same channel has had problems on 2 or more of the last 7 days. Check the aerial lead and its plugs first. Bad weather can cause a one-off problem, while one channel that's bad every day usually has a weak signal on its frequency.

## Video conversion

A lot of HD TV, Australia's included, is broadcast as interlaced video, where each frame arrives as two halves. Safari can play that but Chrome can't, and no browser plays the MPEG-2 video that many SD channels use. So Freetvarr converts the picture whenever you watch in a browser. This doesn't change your saved recordings.

A graphics chip does the job with almost no load on the processor. Without one, Freetvarr converts in software and makes the picture smaller to keep up:

| Channel     | With a graphics chip | In software |
| ----------- | -------------------- | ----------- |
| HD          | Up to 720 lines      | 540 lines   |
| 4K (HEVC)   | Up to 1080 lines     | 540 lines   |
| SD (MPEG-2) | 576 lines            | 576 lines   |

Freetvarr tests the chip when it starts and uses it if the test works. To choose for yourself, set `LIVE_TV_TRANSCODE` in the `.env` file ([Configuration](/guide/configuration)):

| Value      | What it does                                                                                               |
| ---------- | ---------------------------------------------------------------------------------------------------------- |
| `auto`     | Uses the graphics chip if it works, and software if not. This is the default, and `hardware` does the same |
| `software` | Always uses software                                                                                       |
| `copy`     | Sends H.264 channels through as they are. Fine in Safari, but interlaced channels won't play in Chrome     |

## Hardware transcoding

Transcoding is another word for this conversion. To let Freetvarr use the graphics chip, you have to pass it through to the Docker container. This works with Intel Quick Sync and AMD graphics on Linux. NVIDIA isn't supported.

> [!WARNING]<br>
> Do not follow these steps on a computer that does not have `/dev/dri`. The Freetvarr container then fails to start.

1. In a terminal on the computer that runs Freetvarr, find the number of the group that owns the graphics device:

   ```sh
   stat -c %g /dev/dri/renderD128
   ```

2. Add that number to the `.env` file in your `freetvarr` folder, such as `RENDER_GID=937`.
3. In the `freetvarr` folder, download the extra Docker Compose file. Docker Compose loads it by itself:

   ```sh
   curl -fsSL https://github.com/furey/freetvarr/releases/latest/download/docker-compose.hwaccel.example.yml -o docker-compose.override.yml
   ```

   In a NAS container app, add the `devices` and `group_add` lines from [that file](https://github.com/furey/freetvarr/releases/latest/download/docker-compose.hwaccel.example.yml) to the `freetvarr` service of your project instead.
4. Restart the containers:

   ```sh
   docker compose up -d
   ```

5. Check that it worked:

   ```sh
   docker compose logs freetvarr | grep "\[live\] video"
   ```

   The line says `hardware (VAAPI` when Freetvarr uses the chip. If it says `software`, it gives the reason.

If your graphics device isn't `/dev/dri/renderD128`, set `LIVE_TV_VAAPI_DEVICE` in the `.env` file to its path, such as `/dev/dri/renderD129`.

Once the tuner is connected and the computer is ready, [install Freetvarr](/guide/getting-started).
