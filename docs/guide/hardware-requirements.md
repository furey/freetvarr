---
title: Hardware requirements
description: >-
  What tuner and computer to buy for free-to-air, how to match the tuner to
  your broadcast standard, and how it wires into the aerial you already have.
---

# Hardware requirements

<Illustration name="hardware" />

You need one [TVHeadend](https://tvheadend.org/)-compatible tuner, and any type works: a network tuner, a USB DVB-T/T2/C/S2 stick, a PCIe card, SAT>IP (a satellite tuner that sends its signal over your network), or IPTV. IPTV also adds channels you make yourself from video files ([Custom channels](/guide/custom-channels)). Freetvarr talks only to TVHeadend and the recordings folder, so the tuner type makes no difference to it. The author recommends the [HDHomeRun](https://www.silicondust.com/hdhomerun/) Flex Quatro, and it is the only tuner Freetvarr has been tested with. On a NAS a network tuner is the easiest choice, because there is no USB passthrough to arrange (most NAS kernels ship no DVB drivers, so a USB stick gives you no `/dev/dvb` to pass in).

The broadcast standard where you live decides the model: DVB-T/T2 in Australia, New Zealand, the UK, and Europe; ATSC in North America; DVB-C on cable. An HDHomeRun model exists for each, and TVHeadend drives them all the same way. For the computer that runs Freetvarr, see [The computer](#the-computer).

| Region                             | Standard       | HDHomeRun model                                                    |
| ---------------------------------- | -------------- | ------------------------------------------------------------------ |
| Australia, New Zealand, UK, Europe | DVB-T/T2       | `HDFX-4DT` Flex Quatro                                             |
| Europe, cable                      | DVB-C          | `HDFX-4DT` Flex Quatro, or `HDHR5-4DT` Connect Quatro (T/T2/C)     |
| United States, Canada              | ATSC 1.0 / 3.0 | `HDFX-4US` Flex Quatro, `HDHR5-4US` Connect Quatro, or the Flex 4K |

The wiring, the connector, and the signal checks below are the same for every model. Only the model number and the TV guide source change (see [Outside Australia](/guide/tvheadend-by-hand#outside-australia) on [TVHeadend by hand](/guide/tvheadend-by-hand) for the TV guide).

## The tuner

This section is the author's own setup, in Australia. Read it as a worked example and substitute your own region's model and retailer.

The author's tuner is an **HDHomeRun Flex Quatro**, model `HDFX-4DT`, bought direct from [SiliconDust](https://shop.silicondust.com/shop/product/hdfx-4dt/). It's `US$199.99`, receives DVB-T, DVB-T2, and unencrypted DVB-C, and carries four tuners, so four things can record at once (or three record while you watch a fourth live).

It is a network tuner: it plugs into your router, or a switch on your home network, with a network (ethernet) cable, and serves its tuners over your home network. Nothing plugs into the NAS. The author's router has a single LAN port, so a `TP-Link TL-SG105` five-port switch connects the router, the NAS, and the tuner.

> [!IMPORTANT]<br>
> In the order notes, ask for the AU/NZ power adapter and an F-to-PAL aerial adapter (a small adapter between the Australian PAL wall plug and the tuner's F socket; see [The connector](#the-connector)). SiliconDust has power adapters for the US, UK, EU, and AU/NZ. The author asked for both in the order notes, and both came in the box.

Few Australian retailers stock a DVB-T HDHomeRun, so buying direct from SiliconDust is the usual route, and shipping to Australia is free.

<div class="product-shot">
  <img src="https://shop.silicondust.com/shop/wp-content/uploads/2020/11/UK-Quatro-for-shopsite.jpg" alt="A black HDHomeRun Flex Quatro network tuner, a small square box" width="400" height="400" loading="lazy" referrerpolicy="no-referrer">
  <p>The HDHomeRun Flex Quatro: four tuners, an aerial socket, and a network port.<br><em>Image: <a href="https://shop.silicondust.com/shop/product/hdfx-4dt/">SiliconDust</a>, shown from silicondust.com.</em></p>
</div>

### Direct to a spare NAS port

A NAS with a second ethernet port can take the tuner directly, with no router in between. It works, with two catches. Nothing on that link hands out addresses, so the tuner and the NAS port fall back to link-local addresses (`169.254.x.x`). TVHeadend under host networking (the [Docker](https://docs.docker.com/) compose file runs every service on the host's network) still finds the tuner by broadcast on that port. But the tuner no longer appears in your router's client list, and its status page answers only from the NAS itself. Plug the tuner into the router or a switch on your home network if you can.

### Models that work in Australia

| Model                                | Standard   | Tuners | Note                                                                                   |
| ------------------------------------ | ---------- | ------ | -------------------------------------------------------------------------------------- |
| `HDFX-4DT` Flex Quatro               | DVB-T/T2/C | 4      | The current model. `2 year` warranty                                                   |
| `HDFX-4DT-R` Flex Quatro refurbished | DVB-T/T2/C | 4      | Cheaper, `90 day` warranty, stock comes and goes                                       |
| `HDHR5-4DT` Connect Quatro           | DVB-T/T2/C | 4      | The older model. Works, but usually dearer through AU resellers than a new Flex direct |

### Models that do not work in Australia

Anything with `-US` in the model number, and anything branded 4K, is an ATSC tuner for the American standard. It will not tune a single Australian channel. Most Amazon AU and eBay AU HDHomeRun listings are these. Check the model number before you buy.

### Why not a USB tuner

A `A$20` Xbox One or Hauppauge USB tuner works on a normal Linux computer. It does not work on most NAS units (Synology and QNAP among them): their kernels ship no DVB drivers, so there is no `/dev/dvb` to pass into the TVHeadend Docker container and nothing for TVHeadend to find. A network tuner needs no driver on the NAS. To use a USB tuner anyway, run TVHeadend on another computer, such as a Raspberry Pi or a mini PC, and write its recordings to a NAS share.

<div class="product-shot">
  <img src="../img/hardware/hauppauge-usb-tuner.webp" alt="A Hauppauge WinTV USB tuner stick with its case removed, showing the aerial socket at one end and the USB plug at the other" width="1000" height="563" loading="lazy">
  <p>A USB tuner (Hauppauge WinTV MiniStick). It needs a computer with DVB drivers, such as a Raspberry Pi or a mini PC running Linux.<br><em>Photo: <a href="https://commons.wikimedia.org/wiki/File:Hauppauge_WinTV_MiniStick-1202.jpg">Raimond Spekking</a>, <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>, via Wikimedia Commons;&nbsp;resized.</em></p>
</div>

<div class="product-shot">
  <img src="../img/hardware/raspberry-pi-tv-hat.webp" alt="A Raspberry Pi 4 in a clear case with a small TV tuner board fitted on top and an aerial socket at its edge" width="1000" height="750" loading="lazy">
  <p>A Raspberry Pi 4 with the Raspberry Pi TV µHAT, a DVB-T/T2 tuner board. TVHeadend drives it the same way as a USB tuner.<br><em>Photo: <a href="https://commons.wikimedia.org/wiki/File:Raspberry_Pi_4B_DVB_TV_%CE%BCHat_(angle).jpg">Multicherry</a>, <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>, via Wikimedia Commons;&nbsp;resized.</em></p>
</div>

## Shopping list

Some links below are affiliate links: as an Amazon Associate I earn from qualifying purchases, at no extra cost to you.

Prices are in Australian dollars, as of October 2026, and change often. Check the model number before you buy.

### Shopping list: The tuner

| Item                                              | Why                                                                                                                                  | Price                                                                                | Where to buy                                                                                                                                                                                                |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| HDHomeRun Flex Quatro (`HDFX-4DT`)                | The tuner. It has four tuners inside, so it receives four channels at once                                                           | `US$199.99` direct (about `A$280–330` with GST), `A$370–400` from Australian sellers | [SiliconDust](https://shop.silicondust.com/shop/product/hdfx-4dt/), [Standard Computers](https://www.standard.com.au/silicondust-hd-homerun-quatro-flex-tv-tuner-hdfx-4dt-au-aussie-version/product-detail) |
| HDHomeRun Flex Quatro, refurbished (`HDFX-4DT-R`) | The same tuner, cheaper, with a `90 day` warranty; not always in stock                                                               | `US$174.99` direct                                                                   | [SiliconDust](https://shop.silicondust.com/shop/product/dvb-t-t2-c-hdhomerun-flex-quatro-hdfx-4dt-r/)                                                                                                       |
| F-to-PAL adapter                                  | Australian aerial leads have a PAL plug; the tuner has an F socket. Ask for one in the order notes; buy one only if it does not come | `A$4–6`                                                                              | [Jaycar `PA3672`](https://www.jaycar.com.au/f-59-plug-to-pal-tv-socket/p/PA3672)                                                                                                                            |
| 5-port network switch                             | Only if your router has no free network (ethernet) port                                                                              | `A$23–29`                                                                            | [Amazon AU `TL-SG105`](https://www.amazon.com.au/dp/B00A128S24?tag=freetvarr-22), [Umart](https://www.umart.com.au/product/tp-link-5-port-steel-gigabit-switch-tl-sg105-25339)                              |

<div class="product-shot">
  <img src="../img/hardware/pal-and-f-plugs.webp" alt="Two aerial leads side by side: a PAL plug with a plain metal barrel on the left, and a smaller threaded F plug with a bare centre wire on the right" width="1000" height="644" loading="lazy">
  <p>Left: the PAL plug on an Australian aerial lead. Right: an F plug, the type the tuner takes. The F-to-PAL adapter joins the two.<br><em>Photo: <a href="https://commons.wikimedia.org/wiki/File:TV_antenna_connectors.jpg">Sajad-HasanAhmadi</a>, <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>, via Wikimedia Commons;&nbsp;resized.</em></p>
</div>

Buy only a `DT` model. Anything with `US` in the model number, any Flex Duo, and anything branded 4K is built for American TV and cannot receive Australian channels. Most HDHomeRun listings on Amazon AU and eBay AU are these American models. When you order from SiliconDust, write in the order notes that you need the AU/NZ power adapter and an F-to-PAL aerial adapter. SiliconDust has power adapters for the US, UK, EU, and AU/NZ. The author asked for both in the order notes, and both came in the box. Shipping from the US takes about a week, so order early.

### Shopping list: The computer

To record as well, you also need an always-on computer and somewhere to store recordings:

| Item                                     | Why                                                                                                                                                          | Price                  | Where to buy                                                                                                                                                               |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Synology DS225+ NAS                      | Runs TVHeadend, Freetvarr, and Plex, and holds the recordings. Its Intel graphics chip converts live TV for the browser and leaves the processor almost idle | `A$549–620`, no drives | [Amazon AU](https://www.amazon.com.au/dp/B0FC2888KF?tag=freetvarr-22), [Umart](https://www.umart.com.au/brand/synology-271)                                                |
| NAS hard drive, 4TB                      | Room for about `650–1,300` hours of HD                                                                                                                       | `A$330–360`            | [Scorptec, Seagate IronWolf](https://www.scorptec.com.au/brand/seagate)                                                                                                    |
| NAS hard drive, 8TB                      | Twice that                                                                                                                                                   | `A$590–640`            | [Scorptec, Seagate IronWolf](https://www.scorptec.com.au/brand/seagate)                                                                                                    |
| Or: a mini PC with an Intel N150 or N100 | Cheaper than a NAS. Runs Linux and Docker; its Intel graphics chip converts live TV for the browser                                                          | about `A$290–370`      | [Amazon AU, Beelink EQ14](https://www.amazon.com.au/dp/B0G1M7C1V9?tag=freetvarr-22), [Amazon AU, GMKtec G3 Plus](https://www.amazon.com.au/dp/B0FKYPD8JR?tag=freetvarr-22) |
| Or, with a mini PC: a USB tuner          | Cheaper than a network tuner, but it works only plugged into the Linux computer that runs TVHeadend, not a NAS                                               | `A$100–190`            | [PB Tech, Hauppauge WinTV-dualHD](https://www.pbtech.com/au/product/TVNHGR1590/Hauppauge-WinTV-dualHD-Dual-Tuner-DVB-TT2C-Digital)                                         |

An hour of HD free-to-air takes about `3–6GB` on disk, and SD about half that. Plex is free for watching your own media library at home; see [Plex's plans](https://www.plex.tv/en-au/plans/) for what its paid tier adds.

> [!NOTE]<br>
> The author's own hardware: an HDHomeRun Flex Quatro bought direct from SiliconDust (`A$281.56` with GST, September 2026), a Synology DS220+ NAS that was already at home, and a TP-Link `TL-SG105` switch. The DS220+ is no longer sold; the DS225+ above is the current model with a similar Intel chip. The author also added a `16GB` memory module to the DS220+ (see [Memory upgrade](#the-computer-memory-upgrade)); it is optional. Most always-on computers that run Docker will do; [The computer](#the-computer) gives minimum and recommended specs.

## Wiring it up

<div class="product-shot">
  <img src="../img/hardware/rooftop-uhf-aerials.webp" alt="Three long UHF TV aerials and an older VHF aerial on one mast against a blue sky" width="1000" height="700" loading="lazy">
  <p>Rooftop TV aerials. Most Australian homes already have one; the tuner uses the same aerial and lead as the old TV or recorder.<br><em>Photo: Serge Nueffer, public domain, via <a href="https://commons.wikimedia.org/wiki/File:Three_UHF_Yagi_television_antennas.jpg">Wikimedia Commons</a>; cropped and&nbsp;resized.</em></p>
</div>

The tuner takes the place of whatever box was on the end of your aerial lead. Nothing else in the chain changes. For most homes the chain is the aerial lead into the tuner and an ethernet lead into the router:

```mermaid
flowchart LR
  subgraph roof["Roof"]
    ant["Antenna"]
  end
  subgraph rack["Rack"]
    hdhr["Network tuner<br>e.g. HDHomeRun"]
    router["Router"]
  end
  ant -->|"wall plate"| hdhr --> router
```

> [!NOTE]<br>
> The masthead amplifier, the power injector, and the F-to-PAL adapter below are the author's own installation. None of them is required by Freetvarr or TVHeadend. Skip this section unless your aerial already has an amplifier or your wall plate does not fit the tuner's socket.

### Two boxes on one aerial lead

To keep an old box running while you try the tuner, use a two-way TV splitter: it connects both boxes to one aerial lead. Each side gets less signal, so skip it if your reception is already weak. If your home has an amplifier power injector, put the splitter after it, on its TV port, so the amplifier keeps its power:

```mermaid
flowchart LR
  subgraph wall["At the wall"]
    plate["Aerial wall socket"]
    inj["Power injector<br>(only if fitted)"]
  end
  subgraph test["While you test"]
    split["Two-way splitter"]
    fetch["Old box"]
    tuner["Network tuner"]
  end
  plate --> inj -->|"TV port"| split
  split --> fetch
  split --> tuner
```

### With a masthead amplifier (author's setup)

If a masthead amplifier sits at the antenna, a small box at the wall powers it by sending mains-derived voltage back up the coax. A Kingray `PSK02` is a common one in Australia: the lead from the wall plate plugs into its `ANTENNA` port, and the tuner connects to its `TELEVISION` port.

```mermaid
flowchart LR
  subgraph roof["Roof"]
    ant["Antenna"]
    amp["Masthead amplifier"]
  end
  subgraph wall["Wall"]
    inj["Power injector<br>e.g. Kingray PSK02"]
  end
  subgraph rack["Rack"]
    adapt["F-to-PAL adapter"]
    hdhr["HDHomeRun Flex Quatro"]
    router["Router"]
  end
  ant --> amp --> inj
  inj -->|"TELEVISION port"| adapt --> hdhr --> router
```

> [!WARNING]<br>
> If you have an injector, keep it in the chain. Run a lead from the wall straight to the tuner and the masthead amplifier loses its power, so almost no signal arrives and the tuner finds nothing.

### The connector

The HDHomeRun's antenna input is an F-type threaded socket. Whether your wall plate needs an adapter depends on your country's plug standard. In Australia it does: Australian wall plates and leads use a PAL (Belling-Lee) push-on plug, so the two do not meet. Ask for an F-to-PAL adapter in the order notes, as above. Buyers on the HDHomeRun thread of Whirlpool (an Australian forum) report that it comes in the box. If it's missing, buy one: an F plug that screws onto the tuner with a PAL socket that takes your existing lead. One option is Jaycar `PA3672`, at about `$6`; another is a fly lead with a PAL plug on one end and an F plug on the other.

<div class="product-shot">
  <img src="../img/hardware/pal-and-f-plugs.webp" alt="Two aerial leads side by side: a PAL plug with a plain metal barrel on the left, and a smaller threaded F plug with a bare centre wire on the right" width="1000" height="644" loading="lazy">
  <p>Left: a PAL (Belling-Lee) plug, which pushes on. Right: an F plug, which screws on. The tuner has an F socket.<br><em>Photo: <a href="https://commons.wikimedia.org/wiki/File:TV_antenna_connectors.jpg">Sajad-HasanAhmadi</a>, <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>, via Wikimedia Commons;&nbsp;resized.</em></p>
</div>

> [!NOTE]<br>
> SiliconDust's product page lists only the power adapter as in the box. The F-to-PAL adapter is not a listed item, so a future order could arrive without it.

## Checking the signal

Once the tuner has power and a network cable, find its IP address in your router's list of connected devices, then open `http://<hdhr-ip>/tuners.html` in a browser. That page reports signal strength, signal quality, and symbol quality per tuner. Read it before you blame the tuner for anything.

The common faults:

- **Dropouts and reboots.** The usual cause is a tired `5 V` power supply, not reception. Swap in a `2–3 A` `5 V` supply and re-test.
- **Strong signal, poor quality.** Only with a masthead amplifier: the amplifier plus a short cable run can overload the front end. A `12 dB` inline attenuator between the adapter and the tuner is the first thing to try.

Only with a power injector: if its `TELEVISION` port is not fully isolated it can pass a few volts AC through to the tuner. Tuners tolerate this, but if the readings look strange, a `$5` inline DC block (Jaycar `LT3068`, or any F-type DC block) between the adapter and the tuner removes it.

### Reception in recordings

TVHeadend counts the damaged pieces of broadcast data (data errors) in each recording. Freetvarr reads the count at each sync. A recording with at least `100` data errors, and at least `100` for each hour of the recording file (padding included), shows `Reception problems during this recording.` in its Info sheet and in its details in the recording log. Damaged data shows as blocky patches, frozen frames, or skips in the sound.

A few dozen data errors in an hour are normal, and Freetvarr shows nothing for them. When one channel has reception problems on `2` or more days in the last `7` days, [Health](/guide/doctor#tvh-reception) warns and names the channel. Several damaged recordings on one evening count as one day.

These errors come from the signal; Freetvarr only counts them. Check the readings above for the channel's frequency, then check the aerial lead and its plugs. Bad weather and a loose plug cause short problems. A problem on one channel every day points to a weak signal on that channel's frequency.

## The computer

Freetvarr runs in Docker on one computer that stays on: a NAS (such as a Synology or a QNAP), a mini PC, or an old laptop or desktop. The install runs TVHeadend on the same computer, in its own Docker container. Recording takes almost no processor time, because TVHeadend saves the broadcast to disk as it arrives, with no conversion. The processor and graphics chip matter for [live TV](/guide/live-tv) in a browser, [ad removal](/guide/ad-removal), and the [For you](/guide/for-you) suggestions.

| Part             | Minimum                                                                          | Recommended                                                                                                                                                   | What it changes                                                                                                                                                                                         |
| ---------------- | -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Processor        | Any 64-bit `x86-64` or `ARM64` processor with `2` cores                          | An Intel processor with Quick Sync (the video encoder inside many Intel processors), or an AMD processor with graphics (e.g. Intel Celeron J4025, Intel N100) | Quick Sync or AMD graphics converts live TV with almost no processor time (see [Hardware transcoding](#hardware-transcoding))                                                                           |
| Memory (RAM)     | `2GB`                                                                            | `4GB` or more                                                                                                                                                 | For you ([suggestion levels](/guide/for-you#suggestion-level) Standard and Plus) and face-aware picture crops (crops that keep faces in frame) need `400MB` free; with less, they wait or stay at Basic |
| Storage          | Room for the recordings you keep: `2–3 GB` an hour for HD, about `3.5 GB` for SD | `4 TB` or more (about `1,300–2,000` hours of HD)                                                                                                              | [Health](/guide/doctor) shows the hours of recording that fit, warns under `20 GB` free or when the next 7 days of recordings will not fit, and recordings fail when the disk fills                     |
| Operating system | Linux with Docker and [Compose v2](https://docs.docker.com/compose/)             | The same, on a NAS or a mini PC that stays on                                                                                                                 | A Mac runs Freetvarr, but Docker on a Mac cannot find a network tuner by itself or use the graphics chip. Windows is untested ([Windows](/guide/windows))                                               |
| Network          | Wired network on the same part of the network as the tuner                       | The same                                                                                                                                                      | TVHeadend finds a network tuner by broadcast, which does not cross between subnets                                                                                                                      |

At startup, Freetvarr measures how many live streams this computer converts smoothly. The result sets the default for **Live streams at once**. When `LIVE_TV_MAX_SESSIONS` is set in the `.env` (Freetvarr's settings file; see [Configuration](/guide/configuration)), its value is the default and the upper limit instead (see [Live streams at once](/guide/player#live-streams-at-once)). For the suggestion level, see [Suggestion level](/guide/for-you#suggestion-level).

With the minimum, Freetvarr still records, imports, and serves every page, with these limits:

- **Live TV in the browser:** usually `1` live stream at a time, at `540` lines. Without a graphics chip, Freetvarr converts in software, which needs both cores. The startup measurement sets **Live streams at once**; if streams stutter, choose a lower number in Settings → WATCHING → Playback.
- **Multiview:** [Multiview](/guide/player#multiview) shows several channels on one screen. Each picture needs a live stream, so Multiview shows only as many pictures as **Live streams at once** allows.
- **Ad removal:** a scan takes about `30` minutes per `75`-minute recording on a `2`-core Celeron, and longer on a slower processor.
- **For you:** Freetvarr picks **Basic** when the nightly work with the language model would take more than `5` minutes, or when less than `400MB` of memory is free.

With the recommended computer, you get these:

- **Live TV in the browser:** up to `4` live streams at once at `720` lines (limited also by your tuner count), and so `4` pictures in Multiview on a tablet or computer. The startup measurement sets the default; on the author's Synology DS220+ it measured `4`.
- **Ad removal:** scans that finish sooner on a faster processor, at low priority so imports still run at full speed.
- **For you:** **Standard**, or **Plus** on a fast processor.

### The computer: Examples

- **A Synology Plus-series NAS with an Intel Celeron**, such as the DS225+. Its Quick Sync chip converts live TV, and the drives hold the recordings.
- **A mini PC with an Intel N100 or N150.** It's usually cheaper than a NAS and has Quick Sync. It also takes a USB tuner, which most NAS units cannot use (see [Why not a USB tuner](#why-not-a-usb-tuner)).
- **An old laptop or desktop that runs Linux.** Many Intel processors with built-in graphics have Quick Sync; the log check in [Hardware transcoding](#hardware-transcoding) shows whether Freetvarr can use it. Without it, live TV converts in software, with the limits above.
- **A Raspberry Pi 5 or another ARM board.** The Freetvarr Docker image is built for `ARM64`, but the author has not tested it on an ARM board. Freetvarr's hardware path uses [VAAPI](https://github.com/intel/libva) (the Linux interface to the graphics chip's video engine), which Raspberry Pi boards do not offer, so live TV converts in software.

> [!NOTE]<br>
> The author's computer is a Synology DS220+: an Intel Celeron J4025 with `2` cores, Intel UHD 600 graphics with Quick Sync, and `18GB` of memory after the upgrade in [The computer: Memory upgrade](#the-computer-memory-upgrade) (`6GB` before). It also runs [Plex](https://www.plex.tv/) and other Docker containers. The startup check measured `4` smooth live streams in hardware. For you picked Standard (about `64` seconds a day for `510` new descriptions). Face detection takes about `74ms` per picture. Freetvarr and TVHeadend together use about `450MB` of memory when idle.

### The computer: Memory upgrade

Some Synology Plus-series NAS units take one extra memory module, and the author fitted one to the DS220+ that runs Freetvarr. On `2026-10-27` the author added a Timetec `16GB` DDR4-2666 SO-DIMM (dual rank, part `76TT26NUS2R8-16G`, [Amazon AU](https://www.amazon.com.au/dp/B07H4XNNXK?tag=freetvarr-22)). The DS220+ has `2GB` soldered on and one slot. The new module replaced the `4GB` module in that slot, so the total went from `6GB` to `18GB`.

Before the upgrade, the NAS reported `5.8GB` of memory. Another Docker project on the same NAS (a camera system) used about `2.2GB`, and more than half of that sat in compressed swap (zram), which is memory squeezed into a smaller space. Freetvarr's stall monitor (`GET /api/health/loop`), which records each time the Freetvarr server pauses, recorded `47` pauses of `100ms` or longer over `8.4` hours, the worst `1.0s`.

After the upgrade, `free -m` on the NAS reports `17836MB` in total, `13774MB` available, and about `62MB` of swap in use. The stall monitor recorded `23` pauses of `100ms` or longer in the first `2` hours after Freetvarr restarted, the worst `1.1s`. The restart itself (guide load, first sync) causes some of them, so that count says nothing yet about a settled day.

Synology lists a `4GB` module (`D4NESO-2666-4G`) for the DS220+, DS420+, DS720+, and DS920+, and a larger module is not on its list. DSM `7.3.2` (Synology's operating system) on the author's NAS accepted the `16GB` module with no warning, and reports the full `18GB`. Synology does not support memory that is not on its list. Check your model's memory page on Synology's site before you buy.

Fitting a module means shutting the NAS down, opening the memory cover on the underside, and clicking the module into the slot. Freetvarr needs none of this: it runs with `4GB` or less.

> [!NOTE]<br>
> The Amazon link is an affiliate link: as an Amazon Associate I earn from qualifying purchases, at no extra cost to you.

## Hardware transcoding

Live TV in the browser re-encodes H.264 so that Chrome can play interlaced channels (see [Video handling](/guide/live-tv#video-handling)). A graphics chip does this work with almost no CPU. Freetvarr supports Intel Quick Sync and AMD through VAAPI. NVIDIA (NVENC) is not supported. A host without a supported chip needs no setup: Freetvarr uses software and caps the video at `540` lines.

1. In a terminal on the host, find the render group ID:

   ```sh
   stat -c %g /dev/dri/renderD128
   ```

2. Add that number to the `.env` in the `freetvarr` folder (the folder that [the install](/guide/getting-started#_1-install) creates): `RENDER_GID=<number>`.
3. Download `docker-compose.hwaccel.example.yml` from the latest release (`https://github.com/furey/freetvarr/releases/latest/download/docker-compose.hwaccel.example.yml`) and save it as `docker-compose.override.yml` beside `docker-compose.yml`. Docker Compose loads the override file by itself. To download it in a terminal in the `freetvarr` folder, run:

   ```sh
   curl -fsSL https://github.com/furey/freetvarr/releases/latest/download/docker-compose.hwaccel.example.yml -o docker-compose.override.yml
   ```

   In a NAS container app, add the `devices` and `group_add` lines from that file to the project instead.
4. Recreate the Docker containers. In the `freetvarr` folder, run:

   ```sh
   docker compose up -d
   ```

5. Check Freetvarr's log:

   ```sh
   docker compose logs freetvarr | grep "\[live\] video"
   ```

   The line says `hardware (VAAPI` when it works.

The override file passes `/dev/dri` into the Freetvarr Docker container and adds `RENDER_GID` as a group. Never put `/dev/dri` in the main Docker Compose file on a host that lacks it. The Freetvarr Docker container then fails to start. If the render node is not `/dev/dri/renderD128`, set `LIVE_TV_VAAPI_DEVICE` in the `.env` to its path, such as `/dev/dri/renderD129`.

> [!NOTE]<br>
> The author's NAS is a Synology DS220+ (Intel Celeron J4025, UHD 600 graphics) with render group `937`. Hardware `1080i` to `720p` ran at about `6.5x` real time, using about `5%` of one core. Software `720p` ran at only `1.36x` real time on both cores.

## Where next

- **[Getting started](/guide/getting-started)**: install Freetvarr. Its [setup](/guide/getting-started#_2-run-setup) finds the tuner and scans for channels.
- **[Live TV](/guide/live-tv)**: watch the tuner directly, with no recording involved.
