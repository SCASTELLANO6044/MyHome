# MyHome

<!-- impeccable:product-schema 1 -->

## Platform
ios

## Stack
React Native with Expo and TypeScript. The user has Windows and an iPhone, with no Mac; testing must work on the iPhone from Windows. A local Python bridge handles Android TV Remote v2 connections. Native distribution remains a separate signing step.

The user subsequently requested installed, PC-independent use and explicitly chose a completely free Home Screen web app. They approved installing and pairing the separate TV companion. The Android companion now serves the production phone UI and controls its own stick locally; the Python/Expo workflow remains the PC-based native preview. Native iPhone signing was not purchased or initiated.

## Users and purpose
One household controls multiple home devices from an iPhone. The first implemented module controls the existing Google TV stick attached to a non-smart television. Other device categories need their own adapters before they can be added.

## Confirmed device
The user confirmed the stick from the existing Smart TV project. Its saved inventory identifies a realme / SkyworthDigital 4K Google TV Stick running Android 14. The saved address is 10.0.1.10; discovery or manual entry must accommodate address changes. Installed app shortcuts originate from that inventory, not from assumptions about subscriptions.

## Capabilities and constraints
Provide navigation, held buttons, playback, text input, voice, app launching, settings, and device management. The physical television is not smart. Infrared power, volume and source controls cannot be reproduced by an iPhone without an IR accessory; CEC commands depend on the television and stick configuration. No claim of complete hardware equivalence before real-device checks. Do not change the existing launcher, apps, firmware, or developer settings.

## Operating context
The phone, Windows computer and stick share a trusted private network. The computer must remain on while using the bridge. Ordinary Android TV Remote v2 controls use on-screen pairing. App shortcuts and opening system Settings on this stick use its existing authorized debugging connection because package-name links lack a handler and the standard Settings key is ignored; no debugging settings or TV apps are changed. The initial local bridge uses an authenticated HTTP connection on the home LAN, not a public service. Voice is sent to the stick, whose assistant may use its usual online services.

## Visual commitment
The user requested a luxury black-and-silver palette with Apple Liquid Glass. Preserve the existing working device-details button and vibration-only press feedback. Use real native glass when supported, with a readable frosted/opaque fallback for other systems and Reduce Transparency.

The free Home Screen version uses browser frosted glass; it does not claim native Liquid Glass, microphone recording on local HTTP, or native iPhone haptics. Phone installation is Safari's Add to Home Screen flow, while the paired controller and its new key remain on the TV stick. No PC control credential is exported to the companion.
