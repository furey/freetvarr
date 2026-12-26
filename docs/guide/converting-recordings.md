---
title: Convert recordings to MP4
description: >-
  Turn .ts recordings into MP4 files for a phone, TV or app that won't play
  them, with HandBrake or FFmpeg.
---

# Convert recordings to MP4

[Fetch My Recordings](/guide/saving-fetch-recordings) saves `.ts` files, which hold the show just as it was broadcast. Freetvarr does too, unless you've turned on [Save as MKV with chapters](/guide/ad-removal#save-as-mkv-with-chapters). You may never need to convert them, because VLC, Plex, Jellyfin and Kodi all play them. If your phone, TV or video app won't, an MP4 usually works.

> [!WARNING]<br>
> Renaming a `.ts` file to `.mp4` doesn't convert it. The video stays the same, and QuickTime Player won't open it.

## Play them as they are

On a computer, use [VLC](https://www.videolan.org), a free video player. On an Apple TV, iPhone or iPad, VLC or [Infuse](https://firecore.com/infuse) can play them from a shared folder on your computer or NAS. For Plex, Jellyfin or Kodi, [add them to your media library](/guide/saving-fetch-recordings#adding-recordings-to-your-media-library).

Many TVs also play them [from a USB drive](https://github.com/furey/fetch-my-recordings#watch-on-your-tv-from-a-usb-drive). You may have to format the drive first, which erases everything on it.

## Choose how to convert {#convert}

|                 | HandBrake                              | FFmpeg                                                        |
| --------------- | -------------------------------------- | ------------------------------------------------------------- |
| How you use it  | An app with buttons                    | Commands in a terminal                                        |
| An hour of HD   | Several minutes to an hour or more     | Under a minute for a fast copy, or about as long as HandBrake |
| Picture quality | Makes a new picture, with a small loss | A fast copy keeps the original picture                        |

> [!WARNING]<br>
> Only download these from the official sites linked on this page. Searches for a "free video converter" turn up ads and copycat sites that can put unwanted software or malware on your computer.

## Convert via HandBrake

1. Download HandBrake from [handbrake.fr](https://handbrake.fr) and install it.
2. Press **Open Source** and choose a recording.
3. Under **Preset**, open **General**. Choose **Fast 1080p30** for HD, or **Fast 576p25** for SD. If you aren't sure which you have, look at the size under **Source**: `1920x1080` is HD and `720x576` is SD.
4. Check the name in **Save As** and the folder in **To**.
5. Press **Start**.

To convert a lot of recordings, open a folder in step 2 and add them all to the [queue](https://handbrake.fr/docs/en/latest/advanced/queue.html). HandBrake doesn't look in the folders inside it, so do each `Season` folder in turn.

## Convert via command line

[FFmpeg](https://ffmpeg.org/) can do a fast copy, which puts the same picture and sound in an MP4 file. That's the one to try first for HD. A full convert makes a new picture and new sound, so it takes much longer, but the result plays on almost anything.

On my 2019 MacBook Pro, an hour of HD took under a minute as a fast copy and 30–40 minutes as a full convert. It takes longer if the files are on a NAS.

### Install FFmpeg {#getting-ready}

**On a Mac**, install [Homebrew](https://brew.sh) with the command on its home page, then run this in **Terminal**. Homebrew supports macOS 15 and later. On an older Mac, HandBrake is the easier way.

```sh
brew install ffmpeg
```

**On Windows**, run this in **Command Prompt**, then close the window and open a new one. If [`winget`](https://learn.microsoft.com/en-us/windows/package-manager/winget/) asks you to agree to its terms, type `Y`.

```sh
winget install Gyan.FFmpeg
```

**On Debian or Ubuntu**, run `sudo apt install ffmpeg`. **On Fedora**, turn on [RPM Fusion](https://rpmfusion.org/Configuration), then run `sudo dnf swap ffmpeg-free ffmpeg --allowerasing`, because Fedora's own version can't do the full convert.

### Open your recordings folder

In the terminal, type `cd` and a space (`cd /d` in Command Prompt), drag the folder onto the terminal window and press Enter. If the folder is on a NAS and its path starts with `\\`, use PowerShell, because Command Prompt can't open it.

### One recording

Put your file's name in place of the example, at both ends of the command, and keep the quotation marks.

A fast copy:

```sh
ffmpeg -fflags +genpts -i "Gogglebox Australia - S20E08.ts" -map 0:v:0 -map 0:a -c copy -sn -dn -ignore_unknown -movflags +faststart "Gogglebox Australia - S20E08.mp4"
```

If it won't open, or you get sound with no picture, do a full convert. SD channels usually need this, because they use an older kind of video.

```sh
ffmpeg -fflags +genpts -i "Gogglebox Australia - S20E08.ts" -map 0:v:0 -map 0:a -vf bwdif=mode=send_frame -c:v libx264 -crf 20 -preset medium -pix_fmt yuv420p -c:a aac -b:a 192k -ac 2 -sn -dn -movflags +faststart "Gogglebox Australia - S20E08.mp4"
```

If you get a picture but the sound is missing, this converts only the sound, so it's much faster than a full convert:

```sh
ffmpeg -fflags +genpts -i "Gogglebox Australia - S20E08.ts" -map 0:v:0 -map 0:a -c:v copy -c:a aac -b:a 192k -ac 2 -sn -dn -ignore_unknown -movflags +faststart "Gogglebox Australia - S20E08.mp4"
```

> [!NOTE]<br>
> The MP4 won't have captions. If you use them, keep the `.ts` file.

> [!TIP]<br>
> On a Mac, a full convert is about four times faster on the video chip. Use `-c:v h264_videotoolbox -b:v 6M` in place of `-c:v libx264 -crf 20 -preset medium`. Each hour then takes about 2.8GB.

### A whole folder

These convert every recording in the folder you're in, and in all the folders inside it. Each MP4 goes next to its `.ts` file, so you need room for both.

> [!WARNING]<br>
> Play a few of the MP4 files, and check the sound, before you delete any `.ts` files.

A fast copy of everything:

::: code-group

```sh [Mac/Linux]
find . -type f -name '*.ts' -print0 | while IFS= read -r -d '' f; do ffmpeg -nostdin -n -fflags +genpts -i "$f" -map 0:v:0 -map 0:a -c copy -sn -dn -ignore_unknown -movflags +faststart "${f%.ts}.mp4"; done
```

```powershell [PowerShell]
Get-ChildItem -Recurse -File -Filter *.ts | ForEach-Object { ffmpeg -nostdin -n -fflags +genpts -i $_.FullName -map 0:v:0 -map 0:a -c copy -sn -dn -ignore_unknown -movflags +faststart ([IO.Path]::ChangeExtension($_.FullName, 'mp4')) }
```

```cmd [Command Prompt]
for /r %I in (*.ts) do ffmpeg -nostdin -n -fflags +genpts -i "%I" -map 0:v:0 -map 0:a -c copy -sn -dn -ignore_unknown -movflags +faststart "%~dpnI.mp4"
```

:::

A full convert of everything:

::: code-group

```sh [Mac/Linux]
find . -type f -name '*.ts' -print0 | while IFS= read -r -d '' f; do ffmpeg -nostdin -n -fflags +genpts -i "$f" -map 0:v:0 -map 0:a -vf bwdif=mode=send_frame -c:v libx264 -crf 20 -preset medium -pix_fmt yuv420p -c:a aac -b:a 192k -ac 2 -sn -dn -movflags +faststart "${f%.ts}.mp4"; done
```

```powershell [PowerShell]
Get-ChildItem -Recurse -File -Filter *.ts | ForEach-Object { ffmpeg -nostdin -n -fflags +genpts -i $_.FullName -map 0:v:0 -map 0:a -vf bwdif=mode=send_frame -c:v libx264 -crf 20 -preset medium -pix_fmt yuv420p -c:a aac -b:a 192k -ac 2 -sn -dn -movflags +faststart ([IO.Path]::ChangeExtension($_.FullName, 'mp4')) }
```

```cmd [Command Prompt]
for /r %I in (*.ts) do ffmpeg -nostdin -n -fflags +genpts -i "%I" -map 0:v:0 -map 0:a -vf bwdif=mode=send_frame -c:v libx264 -crf 20 -preset medium -pix_fmt yuv420p -c:a aac -b:a 192k -ac 2 -sn -dn -movflags +faststart "%~dpnI.mp4"
```

:::

In a `.bat` file, write `%%I` and `%%~dpnI` in place of `%I` and `%~dpnI`.

To stop, press Control-C. On Linux you may have to press it again for each recording that starts, or close the window. Delete the last MP4 it was making, because that one is incomplete. When you run the command again, it skips the recordings that already have an MP4.

If the folder is in your media library, you'll see two files for each episode until you delete one of them.
