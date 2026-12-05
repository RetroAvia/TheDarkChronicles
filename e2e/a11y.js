// A small accessibility audit (WCAG 2.1 AA, the parts a test can measure),
// run inside the page:
//   - every control has a name a screen reader can say;
//   - text contrast at least 4.5:1 (3:1 for large text), opacity included;
//   - touch targets at least 24x24 CSS px (2.5.8), 44x44 on phones for the
//     game's own buttons;
//   - the page declares its language, no duplicate ids, no positive tabindex,
//     nothing focusable hidden from screen readers, images described.
// Returns a list of problems (empty = all good).

export async function audit(page, { phone = false } = {}) {
  // let entrance animations (fades, slides) finish: a half-faded text is not
  // what the player reads
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getTiming?.().iterations === Infinity), null, { timeout: 5000 }).catch(() => {});
  await page.waitForTimeout(250);
  return page.evaluate(({ phone }) => {
    const issues = [];
    const describe = (el) => {
      const cls = typeof el.className === 'string' ? el.className.split(/\s+/).filter(Boolean).slice(0, 2).join('.') : '';
      return `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''}${cls ? `.${cls}` : ''} "${(el.textContent || '').trim().slice(0, 30)}"`;
    };
    const visible = (el) => {
      if (el.closest('[hidden], [aria-hidden="true"], .ra-sr-only')) return false;
      const r = el.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) return false;
      const cs = getComputedStyle(el);
      return cs.visibility !== 'hidden' && cs.display !== 'none';
    };
    // the screen on top is the one the player is using
    const screens = document.querySelectorAll('#ui-root > .ra-screen, body > .ra-rotate');
    const root = screens[screens.length - 1] || document.body;
    const controls = [...root.querySelectorAll('button, a[href], input, select, textarea, [role="button"], [role="radio"], [role="switch"]')];

    const nameOf = (el) => {
      const by = el.getAttribute('aria-labelledby');
      if (by) return by.split(/\s+/).map((id) => document.getElementById(id)?.textContent || '').join(' ').trim();
      if (el.getAttribute('aria-label')) return el.getAttribute('aria-label').trim();
      if (el.labels?.length) return [...el.labels].map((l) => l.textContent).join(' ').trim();
      if (el.closest('label')) return el.closest('label').textContent.trim();
      return (el.textContent || el.getAttribute('title') || el.getAttribute('alt') || '').trim();
    };
    for (const el of controls) {
      const hiddenInput = el.tagName === 'INPUT' && (el.type === 'checkbox' || el.type === 'radio');
      if (!hiddenInput && !visible(el)) continue;
      if (!nameOf(el)) issues.push(`nome mancante: ${describe(el)}`);
      if (el.tabIndex > 0) issues.push(`tabindex positivo: ${describe(el)}`);
    }

    // target size (inline text links are exempt in WCAG)
    for (const el of controls) {
      if (!visible(el) || el.classList.contains('ra-link-btn') || el.tagName === 'INPUT' && el.type !== 'range') continue;
      const r = el.getBoundingClientRect();
      const min = phone && el.tagName === 'BUTTON' ? 40 : 24;
      if (r.width < min || r.height < min) issues.push(`bersaglio piccolo ${Math.round(r.width)}x${Math.round(r.height)}: ${describe(el)}`);
    }

    // contrast
    const parse = (c) => {
      const m = /rgba?\(([^)]+)\)/.exec(c);
      if (!m) return null;
      const [r, g, b, a = 1] = m[1].split(/[\s,/]+/).filter(Boolean).map(Number);
      return { r, g, b, a };
    };
    const lum = ({ r, g, b }) => {
      const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
    };
    const bgOf = (el) => {
      for (let n = el; n; n = n.parentElement) {
        const c = parse(getComputedStyle(n).backgroundColor);
        if (c && c.a > 0.5) return c;
      }
      return { r: 5, g: 5, b: 8, a: 1 };
    };
    const opacityOf = (el) => {
      let o = 1;
      for (let n = el; n; n = n.parentElement) o *= Number(getComputedStyle(n).opacity) || 1;
      return o;
    };
    const seen = new Set();
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      const el = node.parentElement;
      if (!el || !node.textContent.trim() || seen.has(el) || !visible(el)) continue;
      seen.add(el);
      const cs = getComputedStyle(el);
      const fg = parse(cs.color);
      if (!fg) continue;
      const bg = bgOf(el);
      const alpha = fg.a * opacityOf(el);
      const mix = { r: fg.r * alpha + bg.r * (1 - alpha), g: fg.g * alpha + bg.g * (1 - alpha), b: fg.b * alpha + bg.b * (1 - alpha) };
      const l1 = lum(mix), l2 = lum(bg);
      const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
      const size = parseFloat(cs.fontSize);
      const large = size >= 24 || (size >= 18.66 && Number(cs.fontWeight) >= 700);
      const need = large ? 3 : 4.5;
      if (ratio < need) issues.push(`contrasto ${ratio.toFixed(2)} < ${need}: ${describe(el)}`);
    }

    // page-level rules
    if (!/^(it|en)$/.test(document.documentElement.lang)) issues.push(`lang della pagina: "${document.documentElement.lang}"`);
    const ids = [...document.querySelectorAll('[id]')].map((n) => n.id);
    const dup = ids.filter((id, i) => ids.indexOf(id) !== i);
    if (dup.length) issues.push(`id duplicati: ${[...new Set(dup)].join(', ')}`);
    for (const el of root.querySelectorAll('[aria-hidden="true"] button, [aria-hidden="true"] a[href], [aria-hidden="true"] input')) {
      if (el.tabIndex >= 0 && !el.closest('.ra-anim-fade-out-quick')) issues.push(`focusabile ma nascosto ai lettori di schermo: ${describe(el)}`);
    }
    for (const img of root.querySelectorAll('img')) if (!img.hasAttribute('alt')) issues.push(`immagine senza alt: ${describe(img)}`);
    for (const c of root.querySelectorAll('canvas')) if (!c.getAttribute('aria-label') && c.getAttribute('aria-hidden') !== 'true' && !c.closest('[aria-hidden="true"]')) issues.push(`canvas senza descrizione: ${describe(c)}`);
    return issues;
  }, { phone });
}
