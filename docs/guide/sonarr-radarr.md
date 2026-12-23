---
title: Sonarr and Radarr
description: >-
  If you use Sonarr or Radarr, connect them so that an episode or film you delete
  in Freetvarr doesn't download again.
---

# Sonarr and Radarr

<Illustration name="sonarr-radarr" />

If you use [Sonarr](https://sonarr.tv/) or [Radarr](https://radarr.video/) to download shows and films, their files appear in Freetvarr's Recordings too, once [Plex](/guide/plex#your-whole-library) is connected. Connect Sonarr and Radarr here too, so that when you delete one of those files in Freetvarr, the app that downloaded it doesn't fetch it again. If you don't use either, you can skip this page.

> [!WARNING]<br>
> Connect Sonarr and Radarr before you delete anything they downloaded. Until then, Freetvarr can't tell their files from your own. It deletes the file from the disk, there's no recycle bin, and Sonarr or Radarr may download it again.

## Connect Sonarr and Radarr

<!-- markdownlint-disable MD033 -->
<BrowserFrame label="http://freetvarr.lan/#/settings/arr">
  <img src="../img/screenshot-arr.png" alt="Settings → RECORDING → Sonarr and Radarr, with both apps connected and both recycle bins off" width="2560" height="1872" loading="lazy">
</BrowserFrame>
<!-- markdownlint-enable MD033 -->

1. In Freetvarr, open Settings → RECORDING → Sonarr and Radarr.
2. Press **Find Sonarr and Radarr**. If it misses one, enter the address that you open the app at in a browser, for example `http://192.168.1.10:8989`.
3. In Sonarr or Radarr, open **Settings → General** and copy the **API Key**.
4. Paste it into **API key** in Freetvarr.
5. Press **Test connection** under each app.
6. Press **Save settings**.

The test also tells you whether the app's recycle bin is on. If it's off, you can't get a deleted file back. You turn it on in Sonarr or Radarr.

Sonarr and Radarr need to see your library at the same paths as Plex, or at paths that end in the same show and season folders. If they don't, Freetvarr treats their files as your own.

## When you delete

Before anything goes, Freetvarr lists what it will delete, and whether that happens through Sonarr, through Radarr or straight from the disk. If you have both a recording and a download of an episode, you choose which to delete, or both. That choice is only there for a single episode. When you delete several at once, both copies go.

<!-- markdownlint-disable MD033 -->
<BrowserFrame label="http://freetvarr.lan/#/recordings/show/ncis">
  <img src="../img/screenshot-delete.png" alt="The delete dialog for an NCIS episode with two copies, offering Both, Recording, or Sonarr copy" width="2560" height="1872" loading="lazy">
</BrowserFrame>
<!-- markdownlint-enable MD033 -->

> [!WARNING]<br>
> Files that you added yourself are deleted from the disk for good. For a single episode, the dialog shows the full path. For several, it shows only how many files and their size.

If Freetvarr knows that a file came from Sonarr or Radarr but that app has no API key or isn't answering, it won't delete the file. If you've stopped using the app, clear its address in Settings → RECORDING → Sonarr and Radarr. Freetvarr can then delete the file from the disk for good.

If Sonarr or Radarr can't delete a file, it stays where it is and the app goes on monitoring it.

New episodes still download after you delete old ones. To stop the whole show, choose **Delete all episodes** and tick **Remove the series from Sonarr too**. That also adds it to Sonarr's list of excluded series, so an import list won't bring it back.

To let deleted episodes and films download again, turn off **Stop downloading it again** in Settings → RECORDING → Sonarr and Radarr.

## API keys from config.xml {#read-the-api-keys-for-you}

If Sonarr and Radarr run on the same computer as Freetvarr, you can let Freetvarr read the keys from their settings files.

1. Add the path of each file to `.env` in the [folder with your `docker-compose.yml`](/guide/updating#the-compose-folder):

   ```ini
   SONARR_CONFIG_PATH=/path/to/sonarr/config.xml
   RADARR_CONFIG_PATH=/path/to/radarr/config.xml
   ```

2. In a terminal in that folder, run:

   ```sh
   docker compose up -d freetvarr
   ```

A key that you paste in Settings is used ahead of the one in the file.
