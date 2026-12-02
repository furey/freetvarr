# freetvarr-tvos

A native Apple TV app for Freetvarr. It plays live TV and recordings from your Freetvarr server.

> [!NOTE]<br>
> This is a development build. You install it on your own Apple TV from Xcode. It is not in the App Store.

## Contents

- [Requirements](#requirements)
- [Run it on an Apple TV](#run-it-on-an-apple-tv)
- [Connect to Freetvarr](#connect-to-freetvarr)
- [Run it in the simulator](#run-it-in-the-simulator)
- [Regenerate the icon and Top Shelf images](#regenerate-the-icon-and-top-shelf-images)
- [Limits](#limits)

## Requirements

- A Mac with an Xcode that supports the tvOS version on your Apple TV. Check the version on the Apple TV in Settings → General → About. Xcode 15.4 supports tvOS 17 only; tvOS 18 needs Xcode 16, and tvOS 26 needs Xcode 26 (which needs macOS Sequoia 15.6 or later).
- The tvOS platform for Xcode. If Xcode shows "tvOS is not installed", run `xcodebuild -downloadPlatform tvOS` in Terminal.
- An Apple TV with tvOS 17 or later, on the same network as the Mac.
- An Apple ID. A free Apple ID works.
- Freetvarr 3.5.0 or later.
- An internet connection on the Mac for the first build. Xcode downloads the [libwebp](https://github.com/SDWebImage/libwebp-Xcode) package, because tvOS cannot decode the WebP pictures that Freetvarr serves.

## Run it on an Apple TV

1. On the Apple TV, open Settings → Remotes and Devices → Remote App and Devices. Keep that screen open.
2. On the Mac, open `apps/tvos/Freetvarr.xcodeproj` in Xcode. Xcode downloads the libwebp package; wait until the status bar no longer shows "Resolving Package Graph".
3. In Xcode, open Window → Devices and Simulators.
4. Select the Apple TV under Discovered in the sidebar, then click Pair.
5. Enter the code that the Apple TV shows.
6. In Xcode, select the Freetvarr project, then the Freetvarr target, then Signing & Capabilities.
7. Tick "Automatically manage signing".
8. Set Team to your Apple ID. A free Apple ID shows as "Personal Team". If the list is empty, add the Apple ID in Xcode → Settings → Accounts.
9. Change Bundle Identifier from `com.example.freetvarr.tv` to a name of your own, for example `com.yourname.freetvarr.tv`. Apple refuses an identifier that another team already registered.
10. In the toolbar, set the run destination to your Apple TV.
11. Click Run. The first build to a new Apple TV takes a few minutes.
12. If the Apple TV asks you to trust the developer, open Settings → General on the Apple TV, find your Apple ID under Device Management or Privacy & Security, then select Trust. Click Run again.

> [!IMPORTANT]<br>
> An app signed with a free Personal Team stops opening after 7 days. Click Run in Xcode again to renew it. A free Apple ID can keep 3 such apps on a device at one time. A paid Apple Developer account removes both limits; its apps last one year.

## Connect to Freetvarr

The app asks for two values on first launch.

- **Server address**: the address you open Freetvarr at in a browser. Use your Tailscale address (`https://<machine>.<tailnet>.ts.net`) or a local address such as `http://192.168.1.10:3733`. A Tailscale address works only if the Tailscale app on the Apple TV is connected to your tailnet. A local `http` address must be an IP address, a one-word name such as `http://nas:3733`, or a `.local` name; tvOS refuses other `http` addresses.
- **API key**: in Freetvarr, open Settings → SYSTEM → Sign-in. Under API KEY, select "Make an API key", enter the current password, then select "Make an API key" in the dialog. Copy the key from "New API key"; Freetvarr shows it once. The API KEY group shows only when a password is set. Leave this field empty if sign-in is off on your server.

Select Test to check both values, then select Save. The Settings tab shows the same form later.

> [!TIP]<br>
> A long key is slow to type with the remote. When the Apple TV keyboard opens, your iPhone shows a notification; tap it to type or paste the key from the phone.

## Run it in the simulator

```sh
cd apps/tvos
xcodebuild -project Freetvarr.xcodeproj -scheme Freetvarr \
  -destination 'platform=tvOS Simulator,name=Apple TV 4K (3rd generation)' build
```

Launch arguments set the connection and the first screen, for screenshots and tests:

```sh
xcrun simctl launch booted com.example.freetvarr.tv \
  -server http://127.0.0.1:3811 -apiKey <key> -screen recordings
```

`-screen` takes `live`, `recordings`, `settings`, `setup`, `show:<show key>`, `play:<recording id>`, or `watch:<channel id>`.

Add `-focusContent YES` to move focus from the tab bar to the first card, poster, or episode. Do not use an API key that starts with `-`; the launch arguments read it as an option name.

## Regenerate the icon and Top Shelf images

`scripts/generate-brand-assets.mjs` writes `Freetvarr/Assets.xcassets`: the layered app icon, the Top Shelf images, the launch screen mark, and the accent colour. Run it from the repository root after `npm ci`, because it uses the `sharp` package of the repository. Do not edit the PNG files by hand.

```sh
node apps/tvos/scripts/generate-brand-assets.mjs
```

## Limits

- A recording resumes from the saved position. The app cannot seek to a point before that position. To start again, hold the select button on the episode, then select "Play from the beginning".
- The app does not skip ad breaks and has no guide.
- Live TV is not tested against a real tuner yet.
