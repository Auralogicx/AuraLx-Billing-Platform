/* Theme engine tests: node --test "packages/design-system/tests/*.test.js" */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as th from '../src/theme.js';

const tokens = JSON.parse(readFileSync(fileURLToPath(new URL('../tokens/tokens.json', import.meta.url)), 'utf8'));

test('varName: dotted path to CSS variable, trailing "default" dropped', () => {
  assert.equal(th.varName('color.brand.default'), '--color-brand');
  assert.equal(th.varName('color.blue.500'), '--color-blue-500');
  assert.equal(th.varName(['space', '2-5']), '--space-2-5');
});

test('refToCss and resolve follow {references}; cycles and unknown refs are safe', () => {
  assert.equal(th.refToCss('{color.slate.50}'), 'var(--color-slate-50)');
  const map = th.valueMap(tokens, {}, 'light');
  assert.equal(th.resolve(map, map['color.brand.default']), '#0a6fc4');
  assert.equal(th.resolve({ a: '{b}', b: '{a}' }, '{a}'), '');
  assert.equal(th.resolve({}, '{nope}'), '');
});

test('valueMap: overrides win; dark set differs from light', () => {
  const ov = { ...th.emptyOverrides(), global: { 'color.blue.600': '#123456' } };
  assert.equal(th.resolve(th.valueMap(tokens, ov, 'light'), '{color.brand.default}'), '#123456');
  const dark = th.valueMap(tokens, {}, 'dark');
  assert.equal(th.resolve(dark, dark['color.bg.canvas']), '#20262f');
});

test('tokensToCss: every token becomes a variable, three theme blocks', () => {
  const css = th.tokensToCss(tokens);
  assert.match(css, /:root \{[\s\S]*--color-brand: var\(--color-blue-600\);/);
  assert.match(css, /@media \(prefers-color-scheme: dark\)/);
  assert.match(css, /:root\[data-theme="dark"\]/);
  assert.match(css, /--component-button-height: var\(--size-control-md\);/);
  assert.match(css, /--component-button-primaryBg: var\(--color-brand\);/);
});

test('overridesToCss: only overridden tokens, per theme block', () => {
  assert.equal(th.overridesToCss(th.emptyOverrides()), '');
  const css = th.overridesToCss({ global: { 'color.blue.500': '#00aa00' }, light: { 'color.brand.default': '{color.green.600}' }, dark: { 'color.brand.default': '#88ff88' } });
  assert.match(css, /^:root \{\n  --color-blue-500: #00aa00;\n  --color-brand: var\(--color-green-600\);\n\}/);
  assert.match(css, /:root\[data-theme="dark"\] \{\n  --color-brand: #88ff88;/);
});

test('overridesToCss: rejects CSS injection and bad token names', () => {
  const css = th.overridesToCss({
    global: { 'a': 'red;}body{display:none', 'b': 'url(http://evil)', 'c c': '1', 'd': '</style><script>', 'e': '@import x', 'color.ok': '#fff', 'f': '{a}}' },
    light: { 'g': 'expression(alert(1))', 'h': '/* x */' },
  });
  assert.equal(css, ':root {\n  --color-ok: #fff;\n}\n');
  assert.ok(th.isSafeValue('0 1px 2px rgba(16,24,40,.05), 0 4px 12px rgba(16,24,40,.04)'));
  assert.ok(th.isSafeValue('Inter, "SF Pro Text", system-ui, sans-serif'));
  assert.ok(th.isSafeValue('{space.4}'));
});

test('applyOverrides + diffTokens round trip (export then import)', () => {
  const ov = { global: { 'color.blue.500': '#00aa00', 'radius.lg': '20px', 'nope.nothing': '1' }, light: { 'color.bg.canvas': '#fafafa' }, dark: {} };
  const exported = th.applyOverrides(tokens, ov);
  assert.equal(exported.global.color.blue['500'].value, '#00aa00');
  assert.equal(tokens.global.color.blue['500'].value, '#0d99ff', 'base not mutated');
  const back = th.diffTokens(tokens, exported);
  assert.deepEqual(back.global, { 'color.blue.500': '#00aa00', 'radius.lg': '20px' });
  assert.deepEqual(back.light, { 'color.bg.canvas': '#fafafa' });
  assert.equal(th.countOverrides(back), 3);
  assert.equal(th.countOverrides(th.diffTokens(tokens, tokens)), 0);
});

test('generateScale: base stays at 500, lighter below, darker above, monotonic luminance', () => {
  const keys = [50, 100, 200, 300, 400, 500, 600, 700, 800, 850, 900, 950];
  const s = th.generateScale('#0d99ff', keys);
  assert.equal(s[500], '#0d99ff');
  const lum = k => th.contrast(s[k], '#000000');
  for (let i = 1; i < keys.length; i++) assert.ok(lum(keys[i - 1]) >= lum(keys[i]), `step ${keys[i]} is darker than ${keys[i - 1]}`);
});

test('contrast: WCAG ratio, brand button text passes AA', () => {
  assert.equal(th.contrast('#000000', '#ffffff'), 21);
  assert.ok(th.contrast('#ffffff', '#0a6fc4') >= 4.5);
  assert.ok(th.isHex('#abc') && th.isHex('#AABBCC') && !th.isHex('red') && !th.isHex('{a}'));
});

test('tokens.json: every component token reference resolves in light and dark', () => {
  for (const mode of ['light', 'dark']) {
    const map = th.valueMap(tokens, {}, mode);
    for (const [p, v] of Object.entries(map)) {
      if (!p.startsWith('component.')) continue;
      assert.notEqual(th.resolve(map, v), '', `${mode}: ${p} = ${v} does not resolve`);
    }
  }
});

test('light and dark themes: chrome, page and card layers, faint shine, bold title, readable text', () => {
  const maps = ['light', 'dark'].map(m => th.valueMap(tokens, {}, m));
  const val = (m, p) => th.resolve(maps[m], maps[m][p]);
  const black = '#000000', L = x => th.contrast(x, black);               // 1 (black) .. 21 (white)
  const grey = x => { const n = [1, 3, 5].map(i => parseInt(x.slice(i, i + 2), 16)); return Math.max(...n) - Math.min(...n) < 40; };
  for (const m of [0, 1]) {
    const mode = ['light', 'dark'][m], V = p => val(m, p);
    const bf = V('component.topbar.from'), bt = V('component.topbar.to'), sf = V('component.sidebar.from'), st = V('component.sidebar.to');
    // title band: dark grey; darker in the dark theme
    if (m === 0) { assert.ok(L(bf) < 2.0 && L(bt) < 3.0 && th.contrast(bf, bt) >= 1.4, 'light: band is a visible dark grey gradient'); }
    else {
      assert.ok(L(bf) < 1.5 && L(bt) < 1.5 && th.contrast(bf, bt) >= 1.1, 'dark: band is a dark grey gradient');
      assert.ok(L(bf) <= L(val(0, 'component.topbar.from')) && L(bt) <= L(val(0, 'component.topbar.to')), 'dark band is not lighter than the light band');
    }
    // menu
    if (m === 0) {
      assert.ok(L(sf) > 1.8 && L(sf) < 5.5, 'light: menu is a medium charcoal'); assert.ok(th.contrast(sf, st) >= 1.3, 'light: menu gradient is visible');
    } else {
      assert.equal(sf, st, 'dark: menu is a flat colour, no gradient');
      assert.ok(L(sf) > 1.1 && L(sf) < 1.6, 'dark: menu is a dark grey');
      assert.equal(parseFloat(V('component.sidebar.shineStrength')), 0, 'dark: menu has no shine');
      assert.ok(th.contrast(V('component.sidebar.border'), sf) >= 1.2, 'dark: menu edge is visible');
    }
    // shine
    for (const [part, text] of [['topbar', 'component.topbar.text'], ['sidebar', 'component.nav.text']]) {
      const from = V('component.' + part + '.from'), strength = parseFloat(V('component.' + part + '.shineStrength')) / 100;
      assert.ok(strength >= 0 && strength <= (part === 'topbar' ? 0.08 : 0.06) && (part === 'topbar' ? strength > 0 : true), mode + ' ' + part + ': shine is faint');
      assert.ok(parseFloat(V('component.' + part + '.shineWidth')) <= 16, mode + ' ' + part + ': shine is slim');
      assert.ok(th.contrast(V(text), th.mix(from, V('component.' + part + '.shine'), strength)) >= 4.5, mode + ' ' + part + ': text readable on the shine');
    }
    // text on band and menu, selected item
    for (const [fg, bg] of [['topbar.text', 'topbar.from'], ['topbar.text', 'topbar.to'], ['topbar.textMuted', 'topbar.from'], ['topbar.textMuted', 'topbar.to'],
      ['nav.text', 'sidebar.from'], ['nav.text', 'sidebar.to'], ['nav.groupLabel', 'sidebar.from'], ['nav.groupLabel', 'sidebar.to'], ['nav.text', 'nav.hoverBg'], ['nav.activeText', 'nav.activeFrom']]) {
      const r = th.contrast(V('component.' + fg), V('component.' + bg));
      assert.ok(r >= 4.5, mode + ': ' + fg + ' on ' + bg + ' is ' + r);
    }
    const af = V('component.nav.activeFrom'), at = V('component.nav.activeTo');
    assert.ok(th.contrast(V('component.nav.activeText'), th.mix(af, at, 0.8)) >= 4.5, mode + ': selected menu text readable where the label ends');
    assert.ok(th.contrast(at, sf) >= 1.2, mode + ': selected menu item stands out from the menu');
    assert.ok(th.contrast(V('component.topbar.border'), bf) >= 1.3, mode + ': band controls have a visible outline');
    assert.ok(parseFloat(V('component.topbar.titleWeight')) >= 700, mode + ': title is bold');
    // page
    const pf = V('component.canvas.from'), pt = V('component.canvas.to');
    assert.ok(th.contrast(pf, pt) >= 1.04, mode + ': page gradient is visible');
    assert.ok(th.contrast(V('color.text.secondary'), pt) >= 4.5 && th.contrast(V('color.text.primary'), pt) >= 4.5, mode + ': text readable on the page');
    // cards
    const cf = V('component.card.from'), ct = V('component.card.to');
    for (const x of [cf, ct]) {
      assert.ok(th.contrast(V('color.text.primary'), x) >= 4.5 && th.contrast(V('color.text.secondary'), x) >= 4.5, mode + ': text readable on cards ' + x);
      assert.ok(th.contrast(V('color.danger.text'), x) >= 4.5 && th.contrast(V('color.brand.text'), x) >= 4.5, mode + ': error and link text readable on cards ' + x);
      if (m === 1) assert.ok(th.contrast(V('color.text.tertiary'), x) >= 3.5, mode + ': hints readable enough on cards ' + x);
    }
    assert.ok(th.contrast(V('component.input.bg'), ct) >= (m === 0 ? 1.0 : 1.2), mode + ': inputs stand out from cards');
    assert.ok(th.contrast(V('color.text.primary'), V('component.input.bg')) >= 4.5, mode + ': input text readable');
    if (m === 0) {
      assert.equal(cf, ct, 'light: cards are flat'); assert.ok(th.contrast(cf, '#ffffff') < 1.05, 'light: cards are white');
      assert.ok(th.contrast(pf, '#ffffff') < 1.2 && th.contrast(pt, '#ffffff') < 1.8, 'light: page is light grey');
    } else {
      assert.ok(th.contrast(cf, ct) >= 1.1 && grey(cf) && grey(ct), 'dark: cards are a visible grey gradient');
      assert.ok(L(cf) >= 1.5 && L(ct) < 3.0, 'dark: cards are medium dark');
      assert.ok(grey(pf) && grey(pt) && L(pf) < 1.6, 'dark: page is a dark grey');
      assert.ok(L(cf) > L(pf) && L(sf) < L(pf), 'dark layers: chrome darkest, page, then cards lightest');
    }
    // switches
    assert.ok(th.contrast(V('component.seg.activeBg'), V('component.seg.trackBg')) >= 1.1, mode + ': selected switch option is visible');
    assert.ok(th.contrast(V('component.seg.activeText'), V('component.seg.activeBg')) >= 4.5, mode + ': selected switch text readable');
  }
  const css = th.tokensToCss(tokens);
  assert.match(css, /--component-topbar-angle: 90deg;/); assert.match(css, /--component-canvas-angle: 165deg;/); assert.match(css, /--component-card-angle: 145deg;/);
});

test('status, link and hint text meet AA (4.5:1) on every surface they appear on, light and dark', () => {
  for (const mode of ['light', 'dark']) {
    const map = th.valueMap(tokens, {}, mode), V = p => th.resolve(map, map[p]);
    const surfaces = { surface: V('color.bg.surface'), 'card start': V('component.card.from'), 'card end': V('component.card.to'), 'page end': V('component.canvas.to') };
    for (const [name, bg] of Object.entries(surfaces)) {
      for (const t of ['text.primary', 'text.secondary', 'text.tertiary', 'brand.text', 'success.text', 'warning.text', 'danger.text']) {
        if (name === 'page end' && !['text.primary', 'text.secondary'].includes(t)) continue;     // status/hint text is not placed straight on the page
        assert.ok(th.contrast(V('color.' + t), bg) >= 4.5, mode + ': ' + t + ' on ' + name + ' is ' + th.contrast(V('color.' + t), bg));
      }
    }
    for (const s of ['brand', 'success', 'warning', 'danger'])
      assert.ok(th.contrast(V('color.' + s + '.text'), V('color.' + s + '.subtle')) >= 4.5, mode + ': ' + s + ' badge text on its tint is ' + th.contrast(V('color.' + s + '.text'), V('color.' + s + '.subtle')));
    assert.ok(th.contrast(V('color.text.on-brand'), V('color.brand.default')) >= 4.5, mode + ': text on the primary button');
  }
});

test('type and sizes scale with the user font setting: rem units, 12px minimum text', () => {
  const px = v => parseFloat(v) * (/rem$/.test(v) ? 16 : 1);
  const sizes = Object.values(tokens.global.font.size).map(x => x.value);
  assert.ok(sizes.every(v => /rem$/.test(v)), 'font sizes are rem: ' + sizes);
  assert.ok(sizes.every(v => px(v) >= 12), 'no text token below 12px: ' + sizes);
  for (const group of ['space', 'radius']) for (const [k, x] of Object.entries(tokens.global[group])) if (!['0', 'full'].includes(k)) assert.match(x.value, /rem$/, group + '.' + k + ' is rem');
  for (const k of ['sm', 'md', 'lg']) assert.match(tokens.global.size.control[k].value, /rem$/, 'control ' + k + ' is rem');
});

test('danger button and accent link text meet AA, light and dark', () => {
  for (const mode of ['light', 'dark']) {
    const map = th.valueMap(tokens, {}, mode), V = p => th.resolve(map, map[p]);
    for (const state of ['dangerBg', 'dangerHover'])
      assert.ok(th.contrast(V('component.button.dangerText'), V('component.button.' + state)) >= 4.5, mode + ': danger button text on ' + state + ' is ' + th.contrast(V('component.button.dangerText'), V('component.button.' + state)));
    for (const bg of [V('component.card.from'), V('component.card.to'), V('color.bg.surface')])
      for (const a of ['violet', 'teal', 'brand.text', 'success.text', 'warning.text', 'danger.text']) {
        const fg = a === 'violet' || a === 'teal' ? V('color.accent.' + a + '.text') : V('color.' + a);
        assert.ok(th.contrast(fg, bg) >= 4.5, mode + ': ' + a + ' link text on ' + bg + ' is ' + th.contrast(fg, bg));
      }
  }
});
