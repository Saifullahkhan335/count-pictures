# Count Pictures

A Chrome extension that finds and counts the images on the page you're looking at. Click its toolbar button to get:

- **How many images the page shows**, broken down into `<img>` tags, inline SVG graphics and CSS images.
- **Hidden images, counted separately**: these are in the page but not shown right now, for example inside a closed menu.
- **Highlight on page**: outlines every visible image, color-coded to match the popup (pink `<img>`, blue SVG, amber CSS).
- **A badge** on the toolbar icon with the same count, so you can still see it after the popup closes.

It only runs when you click it, and installing it shows no permission warnings. It uses just `activeTab` and `scripting`.

## Install (developer mode)

1. Open `chrome://extensions`.
2. Turn on **Developer mode** (top right).
3. Click **Load unpacked** and select this folder (the one containing `manifest.json`).
4. Click the puzzle-piece icon in the toolbar and pin **Count Pictures**.

Other Chromium browsers (Edge, Brave, Opera, Arc) work the same way from their own extensions page.

## Use

Open any website and click the **Count Pictures** button. The popup counts right away.

- **Highlight on page** outlines the images. The outlines stay after the popup closes. To clear them, open the popup and click **Remove highlights**, or reload the page.
- **Recount** scans again, for example after scrolling has loaded more images.
- To open the popup with a keyboard shortcut, set one at `chrome://extensions/shortcuts`.

## What counts as an image

| Kind         | Counted                                                                                                         |
| ------------ | --------------------------------------------------------------------------------------------------------------- |
| Image tags   | `<img>` elements (including those inside `<picture>`) and `<input type="image">`                                |
| SVG graphics | Inline `<svg>` elements (an `<svg>` nested inside another counts as part of its parent)                         |
| CSS images   | Elements whose CSS paints an image file (`background-image`, `mask-image` or `content: url()`), including `::before` / `::after` |

Each element is counted once. The scan also searches shadow DOM (open and closed) and iframes from the same site.

**Hidden** means the image is in the page but not shown right now: `display: none`, `visibility: hidden`, `opacity: 0`, or a 1×1 px tracking pixel. Hidden images aren't included in the main count; the popup shows how many there are on a separate line. Images further down the page are shown, so they count.

Not counted:

- CSS backgrounds on inline text, such as the little arrow after external links. Those are decoration, not pictures.
- Gradients and other CSS images without a `url()`.
- Images inside iframes from other sites (ads, YouTube embeds). Chrome only gives the extension access to the page's own site.
- `<video>` posters, `<canvas>` drawings and favicons.
- Images the page hasn't added yet, such as infinite-scroll content. Scroll down, then click **Recount**.

**Pages it can't scan:** Chrome blocks extensions on `chrome://` pages, the Chrome Web Store and other extensions' pages. Local `file://` pages work when the extension is loaded unpacked. If you install it another way, open its **Details** in `chrome://extensions` and turn on **Allow access to file URLs**.

## Project structure

```
Count Pictures/
├── manifest.json          Extension manifest (Manifest V3)
├── icons/
│   ├── icon.svg           Icon source for the 32, 48 and 128 px PNGs
│   ├── icon16.svg         Simplified, pixel-aligned source for the 16 px PNG
│   └── icon16.png … icon128.png
└── src/
    ├── popup.html         The popup that opens when you click the toolbar button
    ├── popup.css
    ├── popup.js           Runs the scan in the current tab and shows the results
    └── count-images.js    The scan itself, which runs inside the web page
```

Clicking the toolbar button opens `popup.html`. `popup.js` uses `chrome.scripting.executeScript` to run `countImages()` (from `count-images.js`) in every frame of the current tab. It then adds up the per-frame results, shows them and sets the badge. There is no background service worker and no content script, so nothing runs until you click.

## Development

There is no build step. Edit the files, then:

- Click the reload icon (↻) on the extension's card in `chrome://extensions`, then reopen the popup.
- Debug the popup: right-click the toolbar button → **Inspect popup**.
- `countImages()` runs inside the page, so its `console.log` output appears in that page's DevTools console.
- `countImages()` is sent to the page as source text, so it has to stay self-contained: no imports, and no variables from outside the function.
- After editing the icon SVGs, regenerate the PNGs (needs `brew install librsvg`):

  ```sh
  for s in 32 48 128; do rsvg-convert -w $s -h $s icons/icon.svg -o icons/icon$s.png; done
  rsvg-convert -w 16 -h 16 icons/icon16.svg -o icons/icon16.png
  ```

## Publish to the Chrome Web Store

Bump `"version"` in `manifest.json`, zip the extension with `manifest.json` at the root of the zip, and upload the zip in the [Chrome Web Store Developer Dashboard](https://chrome.google.com/webstore/devconsole):

```sh
zip -r count-pictures.zip manifest.json icons/*.png src
```
