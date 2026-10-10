import { countImages } from './count-images.js';

const KINDS = ['img', 'svg', 'css'];
// Chrome never lets extensions run on its own pages or on the Web Store.
const RESTRICTED_URL =
  /^(chrome|chrome-extension|chrome-search|chrome-untrusted|devtools|edge|about|view-source):|^https:\/\/(chromewebstore\.google\.com|chrome\.google\.com\/webstore)/;

const $ = (id) => document.getElementById(id);
const compact = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 });

let highlighted = false;
// The tab the popup was opened on. Clicking the toolbar button grants the
// extension temporary access to this tab ("activeTab"), which is all it needs.
const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

$('page').textContent = describe(tab.url);
$('highlight').addEventListener('click', () => count(!highlighted));
$('recount').addEventListener('click', () => count(null));
count(null);

/**
 * Counts the images in every frame of the tab that the extension can access.
 * @param {boolean | null} highlight true/false turns the outlines on the page
 *   on/off; null leaves them as they are.
 */
async function count(highlight) {
  $('highlight').disabled = $('recount').disabled = true;
  try {
    const frames = await chrome.scripting.executeScript({
      target: { tabId: tab.id, allFrames: true },
      func: countImages,
      args: [highlight],
      injectImmediately: true,
    });
    const totals = addUp(frames.map((frame) => frame.result));
    render(totals);
    chrome.action.setBadgeBackgroundColor({ tabId: tab.id, color: '#6b55f5' });
    chrome.action.setBadgeText({ tabId: tab.id, text: compact.format(totals.visible) });
  } catch (error) {
    showError(error);
  }
}

// The per-kind counts are visible images only; hidden ones are just totalled.
function addUp(results) {
  const totals = { img: 0, svg: 0, css: 0, hidden: 0, highlighted: false };
  for (const result of results) {
    if (!result) continue;
    for (const kind of KINDS) totals[kind] += result.visible[kind];
    totals.hidden += result.hidden;
    totals.highlighted ||= result.highlighted;
  }
  return { ...totals, visible: totals.img + totals.svg + totals.css };
}

function render(totals) {
  highlighted = totals.highlighted;
  $('total').textContent = totals.visible.toLocaleString();
  $('total-label').textContent = totals.visible === 1 ? 'image on this page' : 'images on this page';
  for (const kind of KINDS) {
    $(`count-${kind}`).textContent = totals[kind].toLocaleString();
    $(`bar-${kind}`).style.flexGrow = totals[kind];
    $(`bar-${kind}`).hidden = totals[kind] === 0;
  }
  $('hidden-note').textContent = `Plus ${totals.hidden.toLocaleString()} hidden (in the page, but not shown)`;
  $('hidden-note').hidden = totals.hidden === 0;
  $('highlight').textContent = highlighted ? 'Remove highlights' : 'Highlight on page';
  $('highlight').disabled = !highlighted && totals.visible === 0;
  $('recount').disabled = false;
  $('status').hidden = true;
  $('result').hidden = false;
}

function showError(error) {
  // On pages that extensions may never touch, Chrome doesn't even reveal the URL.
  const url = tab.url ?? '';
  $('status').textContent = url.startsWith('file:')
    ? 'To count images in local files, open chrome://extensions, click Details under Count Pictures and turn on “Allow access to file URLs”.'
    : !url || RESTRICTED_URL.test(url)
      ? "Chrome doesn't allow extensions on this page. Open a regular website and try again."
      : `Couldn't scan this page: ${error.message}`;
  $('status').classList.add('error');
  $('status').hidden = false;
  $('result').hidden = true;
}

function describe(url = '') {
  try {
    const { protocol, hostname, pathname } = new URL(url);
    if (protocol === 'file:') return decodeURIComponent(pathname.split('/').pop());
    return protocol.startsWith('http') ? hostname : url;
  } catch {
    return url;
  }
}
