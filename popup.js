const statusLabel = document.getElementById('status-label');
const paletteEl = document.getElementById('palette');
const hueEl = document.getElementById('palette-hue');
const copyAllBtn = document.getElementById('copy-all');
const refreshBtn = document.getElementById('refresh');
const swatchTemplate = document.getElementById('swatch-template');

const setStatus = (text) => { statusLabel.textContent = text; };

const showToast = (text) => {
  let toast = document.querySelector('.toast');
  if (!toast) {
    toast = document.createElement('div');
    toast.className = 'toast';
    document.body.appendChild(toast);
  }
  toast.textContent = text;
  toast.classList.add('show');
  setTimeout(() => toast.classList.remove('show'), 1400);
};

const classifyTone = (h, s, l) => {
  if (s < 0.15) return 'base';
  if (l < 0.15 || l > 0.85) return 'base';
  if (s > 0.35) return 'accent';
  return 'support';
};

const hexToHsl = (hex) => {
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;
  const d = max - min;
  if (d !== 0) {
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0);
        break;
      case g:
        h = (b - r) / d + 2;
        break;
      case b:
        h = (r - g) / d + 4;
        break;
    }
    h /= 6;
  }
  return { h, s, l };
};

const renderSection = (targetEl, colors, maxCount) => {
  targetEl.innerHTML = '';
  if (!colors || colors.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'empty';
    empty.textContent = 'No colors found on this page. Try reloading and rescanning.';
    targetEl.appendChild(empty);
    copyAllBtn.disabled = true;
    return;
  }

  const frag = document.createDocumentFragment();
  for (const { hex, count } of colors) {
    const { h, s, l } = hexToHsl(hex);
    const tone = classifyTone(h, s, l);
    const clone = swatchTemplate.content.firstElementChild.cloneNode(true);
    clone.dataset.hex = hex;
    clone.querySelector('.swatch__color').style.background = hex;
    clone.querySelector('.swatch__hex').textContent = hex;
    const bar = clone.querySelector('.swatch__bar');
    bar.style.width = `${Math.max(8, (count / maxCount) * 100)}%`;
    clone.querySelector('.swatch__meta').textContent = `${count} hits · ${tone}`;
    frag.appendChild(clone);
  }
  targetEl.appendChild(frag);
  copyAllBtn.disabled = false;
};

const copyText = async (text) => {
  try {
    await navigator.clipboard.writeText(text);
    showToast('Copied');
  } catch (err) {
    console.error('Clipboard error', err);
    showToast('Clipboard blocked');
  }
};

const getActiveTabId = async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab?.id;
};

const requestColors = async () => {
  setStatus('Scanning…');
  paletteEl.innerHTML = '<div class="empty">Scanning this page…</div>';
  hueEl.innerHTML = '';
  copyAllBtn.disabled = true;

  try {
    const tabId = await getActiveTabId();
    if (!tabId) throw new Error('No active tab');

    const response = await chrome.tabs.sendMessage(tabId, { type: 'GET_COLORS' });
    if (!response) throw new Error('No response from content script');

    const { colors, totalScanned, maxCount, hslSorted } = response;
    setStatus(`Found ${colors.length} colors after scanning ${totalScanned} elements.`);
    renderSection(paletteEl, colors, maxCount);
    renderSection(hueEl, hslSorted, maxCount);
  } catch (err) {
    console.error(err);
    setStatus('Cannot read this page (maybe a Chrome page).');
    paletteEl.innerHTML = '<div class="empty">Chrome restricts some pages. Try another site or grant access.</div>';
    hueEl.innerHTML = '';
  }
};

copyAllBtn.addEventListener('click', async () => {
  const swatches = [...paletteEl.querySelectorAll('.swatch')];
  if (!swatches.length) return;
  const colors = swatches.map((el) => el.dataset.hex);
  await copyText(colors.join('\n'));
});

refreshBtn.addEventListener('click', requestColors);
paletteEl.addEventListener('click', (e) => {
  const swatch = e.target.closest('.swatch');
  if (!swatch) return;
  copyText(swatch.dataset.hex);
});

document.addEventListener('DOMContentLoaded', () => {
  requestColors();
});
