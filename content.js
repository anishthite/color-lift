// Collect distinct colors from the current page and respond to popup requests.
(() => {
  const props = [
    'color',
    'backgroundColor',
    'borderTopColor',
    'borderRightColor',
    'borderBottomColor',
    'borderLeftColor',
    'outlineColor',
    'fill',
    'stroke'
  ];

  const bgColorPattern = /(rgb[a]?\([^\)]+\)|hsl[a]?\([^\)]+\)|#(?:[0-9a-fA-F]{3,8}))/g;
  const converter = document.createElement('div');
  converter.style.position = 'fixed';
  converter.style.left = '-9999px';
  document.documentElement.appendChild(converter);

  const toHex = (value) => {
    if (!value) return null;
    const lower = value.toLowerCase();
    if (lower === 'transparent' || lower === 'currentcolor') return null;

    converter.style.color = value;
    const computed = getComputedStyle(converter).color;
    if (!computed) return null;

    const match = computed.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
    if (!match) return null;

    const r = parseInt(match[1], 10);
    const g = parseInt(match[2], 10);
    const b = parseInt(match[3], 10);
    const a = match[4] !== undefined ? parseFloat(match[4]) : 1;
    if (a === 0) return null;

    const toHexPair = (n) => n.toString(16).padStart(2, '0');
    return `#${toHexPair(r)}${toHexPair(g)}${toHexPair(b)}`.toUpperCase();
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

  const collectColors = () => {
    const colorCounts = new Map();
    const elements = document.querySelectorAll('*');

    const bump = (hex, source) => {
      if (!hex) return;
      const entry = colorCounts.get(hex) || { count: 0, props: new Set() };
      entry.count += 1;
      if (source) entry.props.add(source);
      colorCounts.set(hex, entry);
    };

    for (const el of elements) {
      const cs = getComputedStyle(el);
      for (const prop of props) {
        bump(toHex(cs[prop]), prop);
      }
      if (cs.backgroundImage && cs.backgroundImage !== 'none') {
        const matches = cs.backgroundImage.match(bgColorPattern) || [];
        for (const m of matches) {
          bump(toHex(m), 'backgroundImage');
        }
      }
    }

    const colors = Array.from(colorCounts.entries()).map(([hex, data]) => ({
      hex,
      count: data.count,
      props: Array.from(data.props)
    }));

    colors.sort((a, b) => b.count - a.count);
    const maxCount = colors[0]?.count || 0;

    const hslSorted = [...colors].sort((a, b) => {
      const ha = hexToHsl(a.hex);
      const hb = hexToHsl(b.hex);
      if (ha.h === hb.h) return ha.l - hb.l;
      return ha.h - hb.h;
    });

    return { colors, maxCount, totalScanned: elements.length, hslSorted };
  };

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg && msg.type === 'GET_COLORS') {
      sendResponse(collectColors());
    }
    return false;
  });
})();
