// Everything in this file runs *inside the web page* (once in each frame), not
// in the popup. popup.js hands countImages to chrome.scripting.executeScript,
// which sends only the function's source text to the page, so the function must
// be self-contained: no imports, and nothing used from outside its own body.

/**
 * Finds and counts the images in the current frame, and outlines them on request.
 *
 * Each element is counted at most once, as one of:
 *   img: <img> elements (including those inside <picture>) and <input type="image">
 *   svg: inline <svg> graphics (only the outermost <svg> of a nested group)
 *   css: elements that paint an image file through CSS (background-image,
 *        mask-image or content: url()) on themselves or their ::before/::after.
 *        Backgrounds on inline text, like the arrow after external links, are
 *        decoration and don't count.
 * Images inside open and closed shadow roots are included.
 *
 * @param {boolean | null} highlight true outlines the visible images, false removes
 *   the outlines, null keeps whatever this frame is currently showing.
 * @returns {{ visible: { img: number, svg: number, css: number }, hidden: number, highlighted: boolean }}
 */
export function countImages(highlight) {
  // Keep in sync with --img, --svg and --css in popup.css.
  const COLORS = { img: '#ff2e88', svg: '#2f7bff', css: '#ffa600' };
  const SKIP_TAGS = new Set(['head', 'script', 'style', 'noscript', 'template', 'link', 'meta', 'title']);
  // url(...) pointing at an image file. url(#id) is left out: it references an
  // SVG <mask> or <filter> elsewhere in the page, not an image.
  const IMAGE_URL = /url\((?!["']?#)/;

  // The extension's isolated world keeps its globals for as long as the page
  // stays loaded, so the highlight state survives the popup closing and reopening.
  const state = (globalThis.__countPictures ??= { highlighted: false, outlined: new Map() });
  highlight ??= state.highlighted;

  // Undo the previous scan's outlines, restoring the page's own inline values.
  for (const [el, saved] of state.outlined) {
    for (const [prop, value, priority] of saved) el.style.setProperty(prop, value, priority);
  }
  state.outlined.clear();

  const paintsImage = (style) =>
    IMAGE_URL.test(style.content) ||
    (style.display !== 'inline' &&
      (IMAGE_URL.test(style.backgroundImage) ||
        IMAGE_URL.test(style.getPropertyValue('mask-image') || style.getPropertyValue('-webkit-mask-image'))));

  const kindOf = (el) => {
    const tag = el.localName;
    if (tag === 'img' || (tag === 'input' && el.type === 'image')) return 'img';
    if (tag === 'svg') return 'svg';
    if (paintsImage(getComputedStyle(el))) return 'css';
    for (const pseudo of ['::before', '::after']) {
      const style = getComputedStyle(el, pseudo);
      // A pseudo-element without content isn't rendered, whatever its background says.
      if (style.content !== 'none' && style.content !== 'normal' && paintsImage(style)) return 'css';
    }
    return null;
  };

  const shadowRootOf = (el) => {
    if (el.shadowRoot) return el.shadowRoot;
    // Closed shadow roots are hidden from the page's own scripts, but extensions
    // can open them. In practice only custom elements (<my-widget>) have them.
    if (!el.localName.includes('-')) return null;
    try {
      return globalThis.chrome?.dom?.openOrClosedShadowRoot(el) ?? null;
    } catch {
      return null;
    }
  };

  const found = [];
  const walk = (root) => {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT, (el) =>
      // Skip non-visual tags, and the inside of every <svg>: the <svg> itself is the image.
      SKIP_TAGS.has(el.localName) || el.ownerSVGElement ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT,
    );
    while (walker.nextNode()) {
      const el = walker.currentNode;
      const kind = kindOf(el);
      if (kind) found.push([el, kind]);
      const shadowRoot = shadowRootOf(el);
      if (shadowRoot) walk(shadowRoot);
    }
  };
  walk(document);

  // Hidden means in the page but not shown: display: none, visibility: hidden,
  // opacity: 0 (on it or an ancestor), or no bigger than 1×1 px (tracking pixels).
  const isVisible = (el) => {
    const shown = el.checkVisibility?.({
      opacityProperty: true, visibilityProperty: true, // Chrome 121+
      checkOpacity: true, checkVisibilityCSS: true, // older names for the same options
    });
    if (shown === false) return false;
    const { width, height } = el.getBoundingClientRect();
    return width > 1 && height > 1;
  };

  // Drawn just inside the element's edge, so parents with overflow: hidden can't clip it.
  const outline = (el, color) => {
    const { style } = el;
    const props = { 'outline-style': 'solid', 'outline-width': '3px', 'outline-offset': '-3px', 'outline-color': color };
    state.outlined.set(el, Object.keys(props).map((prop) => [prop, style.getPropertyValue(prop), style.getPropertyPriority(prop)]));
    for (const [prop, value] of Object.entries(props)) style.setProperty(prop, value, 'important');
  };

  const visible = { img: 0, svg: 0, css: 0 };
  let hidden = 0;
  for (const [el, kind] of found) {
    if (!isVisible(el)) {
      hidden++;
      continue;
    }
    visible[kind]++;
    if (highlight) outline(el, COLORS[kind]);
  }
  state.highlighted = highlight;
  return { visible, hidden, highlighted: highlight };
}
