# Curator extension changelog

## 1.1.3 — 2026-12-07

Clearer connection error messages.

### Errors

- **Offline messages** — When Curator can't be reached, the panel now says "Can't reach Curator. Check your connection and try again." instead of developer setup instructions. If the extension was updated while a page was open, it asks you to reload the page.

### Build

- **Type checking** — `pnpm build` now runs a TypeScript check before building and stops on type errors. Fixed the 6 existing type errors; no behavior change.

### Store listing update (Chrome Web Store)

Suggested paragraph to add at the bottom of your description:

> **v1.1.3** — Clearer messages when Curator can't connect.

---

## 1.1.2 — 2026-10-29

Panel crossfades no longer blur.

### Panel transitions

- **Enter** — Incoming content fades in on the same timing as before, without the 3px blur. Tab switches still slide 16px.
- **Exit** — Unchanged: fade out, and tab switches still slide 16px the other way.

### Store listing update (Chrome Web Store)

Suggested paragraph to add at the bottom of your description:

> **v1.1.2** — Panel transitions fade and slide without the enter blur.

---

## 1.1.1 — 2026-10-22

Directional tab motion and a tighter collection picker.

### Panel transitions

- **URL ↔ Image** — Incoming content still fades in and unblurs. It also slides 16px in from the destination tab’s side, and outgoing content fades while sliding 16px the other way (URL → Image exits left; Image → URL exits right).
- **Empty canvas ↔ image stack** and **save → success** — Unchanged: fade out, then blur-and-fade in, with no lateral slide.

### Collection picker

- **Five visible rows** — The collection dropdown shows five options, then scrolls.
- **Newest first** — Collections are listed newest to oldest.

### Store listing update (Chrome Web Store)

Suggested paragraph to add at the bottom of your description:

> **v1.1.1** — URL and Image tabs now slide with the toggle. The collection list shows five rows at a time, newest first, and scrolls for the rest.

---

## 1.1.0 — 2026-10-13

Refined panel crossfades so outgoing content fades only, and incoming content fades in with a short blur.

### Panel transitions

- **URL ↔ Image** — Exiting tab content stays on top and fades out. Incoming content sits underneath, fades in after 60ms, and sharpens from a 3px blur.
- **Empty canvas ↔ image stack** — Same fade-out / fade-in-and-blur motion. The image stack stays above the placeholder so photos land on top when the first image is added.
- **Timing** — Fade out 120ms; fade in 200ms starting at 60ms; unblur 220ms starting at 120ms.

### Store listing update (Chrome Web Store)

Suggested paragraph to add at the bottom of your description:

> **v1.1.0** — Smoother URL/Image tab and image-stack transitions: outgoing content fades out, incoming content fades in with a brief blur.

---

## 1.0.9 — 2026-08-28

Same blur-and-fade motion after a successful save as when switching URL and Image tabs before saving.

### Panel transitions

- **Save → success** — After a URL or image save, the form blurs and fades into the success message with the same timing as tab switches.
- **Post-save tab switch** — Toggling URL ↔ Image after a save uses that same blur-and-fade, including when one tab is still a form and the other is a success state.

### Store listing update (Chrome Web Store)

Suggested paragraph to add at the bottom of your description:

> **v1.0.9** — Smoother transitions after saving: the success message and URL/Image tab switches now use the same blur-and-fade as the rest of the panel.

---

## 1.0.8 — 2026-08-17

Improved text wrapping on short centered messages in the extension panel.

### Typography

- **Balanced line breaks** — Success, empty-state, and no-collections copy now uses balanced text wrapping for more even line lengths.

### Store listing update (Chrome Web Store)

Suggested paragraph to add at the bottom of your description:

> **v1.0.8** — Improved text wrapping on panel messages for a cleaner, more balanced layout.

---

## 1.0.7 — 2026-08-04

Bug fix for CTA button label sizing on sites that set a non-default root font size.

### CTA buttons

- **Consistent label size** — Save, sign-in, and other CTA labels now use px-based typography (`16px` / `24px` line-height) instead of `rem`, so host pages cannot shrink button text inside the extension shadow panel.

### Store listing update (Chrome Web Store)

There is no separate “What’s new” field for extension updates. Append release notes to the **Detailed description** on the **Store listing** tab before you submit. Google’s docs describe this as the place for “update logs” alongside your main listing copy.

Suggested paragraph to add at the bottom of your description:

> **v1.0.7** — Fixed save button text rendering too small on some websites.

---

## 1.0.6 — 2026-07-22

CTA visual polish to match updated dashboard button gloss.

### CTA buttons

- **Stronger gloss shadows** — Inset highlight and depth shadows on squircle CTAs tuned to match the web app.

### Store listing update (Chrome Web Store)

Suggested paragraph to add at the bottom of your description:

> **v1.0.6** — Refined button gloss to match the Curator web app.

---

## 1.0.5 — 2026-07-14

Visual polish to match the Curator web app design system.

### CTA buttons

- **Squircle CTAs** — Sign in, Add URL, Add images, and other primary actions now use the same glossy squircle buttons as the web app (via Lisse smooth corners).
- **Hover and press states** — Gradient transitions, press scale, and disabled/loading opacity match the dashboard and auth flows.
- **No square flash on load** — Pill fallback radius and Lisse pending-state masking prevent squared-edge flicker when the panel opens.

### Branding

- **Logo depth restored** — The sign-in lockup SVG again includes highlight and stroke layers so the mark matches the web app’s 3D appearance.

### Store listing update (Chrome Web Store)

There is no separate “What’s new” field for extension updates. Append release notes to the **Detailed description** on the **Store listing** tab before you submit. Google’s docs describe this as the place for “update logs” alongside your main listing copy.

Suggested paragraph to add at the bottom of your description:

> **v1.0.5** — Updated buttons and sign-in logo to match the Curator web app, with smoother loading and no corner flash on open.

---

## 1.0.4 — 2026-07-09

Panel and image-pick motion polish for a smoother save flow.

### Panel transitions

- **URL ↔ Image tab crossfade** — Switching tabs now uses a brief blur-and-fade instead of an instant swap.
- **Empty canvas ↔ image stack** — The placeholder and populated image view crossfade when the first image is selected or the last is cleared.
- **Save controls entrance** — Collection picker and save button blur-fade in when the first image is added.
- **Smoother height changes** — Panel layout uses eased timing instead of spring overshoot when content height changes.
- **Stable tab height** — URL and image tabs share a consistent minimum content height to prevent layout jumps during transitions.

### Image stack

- **Remove fade-out** — Deselecting a non-last image fades the card out in the stack, whether you remove it from the panel or by clicking the image on the page.
- **Cursor-following remove badge** — The remove control on hovered stack cards follows the pointer with a subtle spring.
- **Reliable stack hover** — Hover and remove targets resolve to the topmost card under the pointer, including across shadow DOM boundaries.

### Store listing update (Chrome Web Store)

There is no separate “What’s new” field for extension updates. Append release notes to the **Detailed description** on the **Store listing** tab before you submit. Google’s docs describe this as the place for “update logs” alongside your main listing copy.

Suggested paragraph to add at the bottom of your description:

> **v1.0.4** — Smoother panel animations when switching tabs and selecting images, plus fade-out when removing images from your selection.

---

## 1.0.3

Internal iteration on panel motion (superseded by 1.0.4).

## 1.0.2

- Faster promo toast dismiss transitions.
- Promo toast auto-dismiss when the extension is installed.

## 1.0.1

- Extension promo toast on the Curator web app.

## 1.0.0

Initial Chrome Web Store release: URL save, multi-image pick mode, connect-from-tab auth, and bulk image save.
