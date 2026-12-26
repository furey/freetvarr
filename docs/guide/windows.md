---
title: Windows (untested)
description: >-
  Nobody has tested Freetvarr on Windows. What should work, what won't, and
  the steps to try if a Windows PC is all you have.
---

# Windows (untested)

> [!WARNING]<br>
> I don't have a Windows PC, and I've never run Freetvarr on one. These steps come from Microsoft's and Docker's documentation and from forum posts, not from a working install. You'll probably have to troubleshoot, and some parts may not work at all.

If you're buying something, get [a NAS or a mini PC with Linux](/guide/hardware-requirements#the-computer) instead. If a Windows PC is what you have, this is what to expect:

- Recording should work, as long as you can connect a network tuner. **A USB tuner won't work.**
- Live TV in a browser can't use the graphics chip, so you'll get [a softer picture and fewer streams](/guide/hardware-requirements#video-conversion). Recordings aren't affected. Skip the [hardware transcoding](/guide/hardware-requirements#hardware-transcoding) steps.
- The PC has to stay on. It misses any recording that's due while it's asleep, off or restarting.

Freetvarr is a Linux program, so on Windows it runs inside [WSL](https://learn.microsoft.com/en-us/windows/wsl/), Microsoft's way to run Linux on a PC. Most of the trouble comes from getting your tuner and your phones to connect through it.

## The Windows PC

- **Windows:** Windows 11, version 22H2 or later. Windows 10 can't do the network setup below, so [Docker Desktop](#docker-desktop) is the only option there.
- **Processor:** 64-bit Intel or AMD, 4 cores or more.
- **Memory:** at least 8GB, though 16GB is better. WSL takes up to half.
- **Storage:** an SSD with room for your recordings, at about 3GB an hour for HD.
- **Network:** a cable, on the same network as the tuner.

## Setup steps

1. In the PC's BIOS or UEFI settings, turn on virtualisation. It's often called Intel VT-x, AMD-V or SVM.
2. Open PowerShell as an administrator and [install WSL](https://learn.microsoft.com/en-us/windows/wsl/install), which includes Ubuntu, a version of Linux:

   ```powershell
   wsl --install
   ```

3. Restart the PC, open Ubuntu from the Start menu, and create a username and password.
4. In File Explorer, go to your user folder (`C:\Users\<your name>`) and create a file called `.wslconfig` with these [settings](https://learn.microsoft.com/en-us/windows/wsl/wsl-config). They give Ubuntu the same network address as the PC, and keep it running when no window is open:

   ```ini
   [wsl2]
   networkingMode=mirrored

   [general]
   instanceIdleTimeout=-1
   ```

5. In PowerShell as an administrator, let other devices on your network [connect to WSL](https://learn.microsoft.com/en-us/windows/wsl/networking#mirrored-mode-networking):

   ```powershell
   Set-NetFirewallHyperVVMSetting -Name '{40E0AC32-46A5-438A-A0B2-2B479E8F2E90}' -DefaultInboundAction Allow
   ```

6. In Ubuntu, open the file `/etc/wsl.conf`:

   ```sh
   sudo nano /etc/wsl.conf
   ```

7. Make sure it has these lines, because Docker needs them to start by itself. Press `Ctrl+O` and `Enter` to save, then `Ctrl+X` to close:

   ```ini
   [boot]
   systemd=true
   ```

8. In PowerShell, stop WSL so the new settings apply, then open Ubuntu again:

   ```powershell
   wsl --shutdown
   ```

9. In Ubuntu, install Docker Engine from [Docker's instructions](https://docs.docker.com/engine/install/ubuntu/), then [add your user to the `docker` group](https://docs.docker.com/engine/install/linux-postinstall/).
10. In Ubuntu, go to your home folder:

    ```sh
    cd ~
    ```

11. Run the [install command](/guide/getting-started#_1-install) there. The script stops if you run it in Git Bash.
12. In PowerShell, find the PC's address. It's the IPv4 address of your wired connection:

    ```powershell
    ipconfig
    ```

13. On your phone or another computer, open `http://<pc-address>:3733` and run [setup](/guide/getting-started#_2-run-setup).
14. If setup can't find the tuner, press **Enter the tuner's address**. Enter the tuner's address and the PC's address, then press **Use this address**.

If the tuner is there but channels won't play, check that the Windows firewall lets UDP port `9983` through, because that's where the tuner sends its video.

## Your recordings

Keep the `freetvarr` folder in Ubuntu's own file system, not under `/mnt/c`. Files there are [slower for Linux to reach](https://learn.microsoft.com/en-us/windows/wsl/filesystems), and file ownership doesn't work the same way. By default, Ubuntu can use up to 1TB of the drive it's on.

To copy a recording to Windows, open `\\wsl$\Ubuntu\home\<linux username>\freetvarr\data` in File Explorer.

## Keeping it on

- Set the PC to never sleep, in Windows **Settings → System → Power**.
- Set **Active hours** under **Settings → Windows Update → Advanced options** to the hours you record most, so updates don't restart the PC then.
- After a restart, WSL doesn't start by itself. In Task Scheduler, make a task that runs `wsl.exe -d Ubuntu` when you sign in. You may still have to sign in after each restart before anything records.

## Docker Desktop

[Docker Desktop](https://docs.docker.com/desktop/) is easier to install, and it's [free for personal use](https://docs.docker.com/subscription/desktop-license/), but its network limits are worse. TVHeadend can't find the tuner by itself, and I don't know whether the tuner's channels or your phone can get through to it at all.

If you try it, turn on [host networking](https://docs.docker.com/engine/network/drivers/host/) in its settings, under **Resources → Network**, and turn on its WSL integration for Ubuntu. Then run the install command in Ubuntu, and enter the tuner's address in setup.
