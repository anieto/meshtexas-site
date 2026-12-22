---
title: Getting Started with MeshCore
description: New to MeshCore? Here's how to get a radio flashed, paired, and
  sending your first message on the mesh.
order: 1
---
MeshCore turns a small, inexpensive LoRa radio into a long-range messenger — no cell service, no internet, no monthly bill. Here's the fastest path from "radio in a box" to your first message on the mesh.

## 1. Get a radio

Any MeshCore-compatible LoRa device works — popular options include the Heltec V3, RAK4631, and LilyGo T-Echo. Handheld all-in-one units and pocket-sized companion radios both work fine; the main thing to decide is whether you want a screen-and-buttons device or a small companion radio that pairs with your phone. Most hardware ships with Meshtastic firmware pre-installed, which is fine — you'll flash over it in the next step. (Wondering how the two differ? See [MeshCore vs. Meshtastic](/learn/meshcore-vs-meshtastic).)

## 2. Flash and set up your radio

The quickest way is [Lasso](/lasso/), MeshTexas's setup tool. Plug the radio into a computer, open Lasso in Chrome, Edge or Opera, and pick your board and what the radio will be (a companion is the right choice for a first device). In one pass it flashes MeshCore, applies the [Texas settings](/settings), and adds your region's [channels and rooms](/channels). It shows everything it will change before it writes anything.

Prefer the official tool? [flasher.meshcore.io](https://flasher.meshcore.io) installs the firmware the same way, and then you enter the [Texas settings](/settings) yourself in the next step.

Only have a phone? Neither flasher works from a phone, but many radios already ship with MeshCore. If yours does, skip to the next step and enter the settings in the app.

## 3. Pair the app

Install the MeshCore app ([iOS](https://apps.apple.com/us/app/meshcore/id6742354151), Android, or the web app at [app.meshcore.nz](https://app.meshcore.nz)) and pair it with your radio over Bluetooth or USB.

If you used Lasso, the radio already has its name, radio settings and channels, so you're done once it's paired. Otherwise, give it a name and enter the radio settings from [Texas settings](/settings): 910.525 MHz, 62.5 kHz bandwidth, spreading factor 7, coding rate 5.

## 4. Send your first message

If you used Lasso, your region's channels are already in the app. Otherwise, add the statewide and regional ones listed on [Channels and rooms](/channels). Join one and say hello. You'll see direct messages, channel traffic, and repeater relays arrive in real time — a good way to get a feel for how the mesh actually moves your packets around.

Not sure anyone heard you? Send a flood advert, then run a [Node Check](/node-check) to see which observers across Texas picked it up.

## 5. Find your Texas community

Find a [local group](/communities) to confirm settings and exchange a test message. Use [Node Check](/node-check) to see which participating observers have heard your node. Its results depend on what reaches an observer.

If you want to help feed the map and analyzer, [connect an observer](/observers). That is a separate contribution from setting up your personal radio.

---

Curious about the terms above — companion, repeater, hop, dBm? Check the [Glossary](/learn/glossary). Thinking about a fixed installation? See [Antennas](/learn/antennas), [Repeaters](/learn/repeaters), or [Room Servers](/learn/room-servers).

*Thanks to [mesh101.com](https://mesh101.com/) for putting together a genuinely useful, hardware-focused guide to this ecosystem — worth a look if you want more detail on device options.*
