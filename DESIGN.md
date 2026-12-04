---
name: MyHome
description: Black-and-silver native home-device controls with a glass TV remote.
colors:
  background: '#070708'
  surface: '#17181B'
  inset: '#26282D'
  field: '#101113'
  text: '#F3F4F6'
  secondary: '#B0B3BA'
  muted: '#797D85'
  line: '#34363C'
  edge: 'rgba(230,234,242,0.18)'
  tint: '#D9DDE4'
  tint-soft: '#292C32'
  on-tint: '#141518'
  danger: '#FFB4BB'
  success: '#BFD4C7'
typography:
  display: { fontFamily: system, fontSize: 34pt, fontWeight: 500, lineHeight: 40pt, letterSpacing: -0.6pt }
  heading: { fontFamily: system, fontSize: 22pt, fontWeight: 600, lineHeight: 29pt, letterSpacing: -0.3pt }
  body: { fontFamily: system, fontSize: 16pt, fontWeight: 400, lineHeight: 23pt }
  detail: { fontFamily: system, fontSize: 14pt, fontWeight: 400, lineHeight: 20pt }
  button: { fontFamily: system, fontSize: 17pt, fontWeight: 600 }
  segment: { fontFamily: system, fontSize: 15pt }
rounded:
  field: 16pt
  button: 16pt
  row: 16pt
  icon-button: 20pt
  segment: 12pt
  emblem: 24pt
  directional-pad: 132pt
  select: 46pt
spacing:
  small: 8pt
  group: 12pt
  control: 16pt
  page: 20pt
  section: 24pt
components:
  button-primary: { textColor: '{colors.on-tint}', rounded: '{rounded.button}', padding: 15pt 18pt }
  button-secondary: { textColor: '{colors.tint}', rounded: '{rounded.button}', padding: 15pt 18pt }
  button-danger: { textColor: '{colors.danger}', rounded: '{rounded.button}', padding: 15pt 18pt }
  field: { backgroundColor: '{colors.field}', textColor: '{colors.text}', rounded: '{rounded.field}', padding: 15pt }
  device-row: { textColor: '{colors.text}', rounded: '{rounded.row}', padding: 18pt }
  segment-selected: { backgroundColor: '{colors.tint}', textColor: '{colors.on-tint}', rounded: '{rounded.segment}', padding: 10pt }
---

## Overview

MyHome uses the user's requested luxury black-and-silver palette with Apple Liquid Glass. Near-black surroundings, graphite materials, platinum text and a silver center island give the remote a restrained physical presence. System type, SF Symbols and native navigation keep familiar controls recognizable.

The established screen composition and working Device details button remain in place. Palette primitives live in `mobile/src/theme.ts`; materials live in `mobile/src/materials.tsx`. Windows browser captures cover fallback rendering only. Native iPhone appearance remains unvalidated.

**Key Characteristics:**
- Dark optical surfaces with fine silver edges.
- Silver primary actions and a circular remote center.
- Scalable system type and thumb-sized controls.
- Haptic presses with a steady visual surface.

## Colors

One dark palette applies regardless of the phone's light/dark setting. Silver tint carries actions, icons and selection; ink on silver supplies contrast on bright controls. Near-black anchors the screen; graphite surface, inset and field support opaque fallbacks, disabled actions and readable inputs. Platinum, secondary and muted text distinguish content roles. Graphite lines and fine silver edges define boundaries. Soft red marks errors and destructive actions; quiet green marks connection status.

**The State in Words Rule.** Pair status colors with explicit connection text.

## Typography

Use the operating system font and allow text scaling. Display type belongs to the welcome message; headings introduce sections and native navigation owns screen titles. Body text stays readable; detail type supports status and guidance. Selected segments increase weight. Do not shrink content to force a fixed-height layout.

## Layout

Pages use the page inset and section rhythm from the frontmatter, a maximum content width of 620 pt and 40 pt bottom padding. The remote uses 20 pt between main groups. Forms and remotes scroll as screen size or text size requires; control rows wrap where implemented.

Five-way navigation uses a 264 pt circular surface, 64 pt directional targets and a 92 pt center button. Standard icon targets are at least 48 pt; shared actions have at least 54 pt height. Fields have at least 52 pt height, device rows 72 pt and segments 44 pt. These are minimums, not fixed text containers.

## Elevation & Depth

Depth comes from materials and gradients, with no custom drop-shadow vocabulary. The screen gradient runs diagonally from upper-right graphite (`#1A1B1E`) through near-black (`#0B0B0D`, at 42%) to black (`#050506`). Shared glass has a one-point silver edge and a restrained diagonal highlight. Silver fills run from `#F1F3F6` through `#BBC1CB` (at 58%) to `#DDE1E7`.

On iOS 26+ with the required native runtime support, both `isGlassEffectAPIAvailable()` and `isLiquidGlassAvailable()` must pass before using regular dark `GlassView`. Otherwise the implementation uses dark `BlurView` (intensity 45) over a translucent graphite base. Reduce Transparency replaces glass, blur and its highlight with an opaque graphite surface. The preference is observed on iOS, initially conservatively opaque until read. All backdrops are non-interactive and do not consume taps. Browser captures and sidecar previews do not reproduce native refraction.

## Shapes

Shared actions, fields, banners, device rows and the segment shell use rounded rectangular corners (16 pt). Icon controls use more generous curves (20 pt); selected segments nest inside their shell (12 pt), and the welcome emblem has larger corners (24 pt). The circular pad and silver OK island belong to the remote, not general content containers.

## Components

- **Buttons:** primary actions use a silver gradient with dark text. Secondary and destructive actions use glass with silver or soft-red foregrounds. Disabled primary actions use an inset solid fill and muted text. Explicit loading actions retain their spinner and busy state.
- **Inputs:** opaque dark fields with a one-point graphite border, dark keyboard appearance and persistent labels. Glass must not reduce input legibility.
- **Device rows:** glass, leading symbol, named device and explicit secondary status; actionable rows retain a trailing chevron.
- **Navigation:** native stack with a dark theme, silver back controls, light status bar and two home tabs over glass. The remote's glass selector groups Remote, Apps and More, using a solid silver selected segment.
- **Remote:** dark glass directional surface, plain directional icons and silver center. The labelled Device details action remains an ordinary content button. iOS uses SF Symbols; browser fallback uses Ionicons, with decorative icons hidden from accessibility.
- **Press behavior:** selection haptics for taps and medium impact for supported holds. Appearance stays steady during presses: no pressed color, opacity or scale flash. A held key suppresses an additional short press. Ordinary remote, text and app-launch commands keep the surface stable while pending; pairing, reconnecting and voice retain explicit progress states.

**The Steady Surface Rule.** Use haptics for press feedback; preserve the control's resting appearance during a press.

## Do's and Don'ts

- **Do** keep connection, offline and unpaired states explicit.
- **Do** preserve thumb-sized targets, scalable text and native back navigation.
- **Do** retain opaque input surfaces and the Reduce Transparency fallback.
- **Do** label demo and hardware-dependent controls; gate CEC actions behind device setup.
- **Don't** add press flashes or use opacity changes as tap feedback.
- **Don't** put transport or protocol details into routine product controls.
- **Don't** describe browser captures or sidecar previews as native iPhone validation.
