#!/usr/bin/env node
/*
 * Builds public/css/dark.css, the dark theme, from style.css and motion.css.
 *
 *   node tools/build-dark-css.js
 *
 * The light theme is the source of truth. This script reads every rule and
 * writes a dark override for the colors that would look wrong on a dark page:
 *   - backgrounds: white becomes a dark surface, pale tints become dark tints
 *     of the same hue, bright accents (lime, cobalt) stay as they are
 *   - text: dark text becomes light, link blue becomes a lighter blue
 *   - borders and button edges: light lines become dark lines
 * Every override is scoped to html[data-theme="dark"], which theme.js sets.
 * Hand-tuned fixes go in the MANUAL block at the bottom of this file.
 */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const SOURCES = ['public/css/style.css', 'public/css/motion.css'];
const OUT = 'public/css/dark.css';
const D = 'html[data-theme="dark"]';

// The dark palette. Tokens that most rules read through var(), so most of
// the site flips just by changing these.
const TOKENS = `
  color-scheme: dark;
  --surface: #151A2A; --cream: #0D111D; --page-alt: #111626;
  --ink: #E7EBF5; --violet-ink: #E7EBF5; --charcoal: #E7EBF5; --charcoal-2: #C3CADB;
  --slate: #A6AFC3; --violet-muted: #A6AFC3; --gray-500: #8890A6;
  --line: #262E45; --line-strong: #34405E;
  --ice: #1A2440; --violet-wash: #1A2440; --ice-2: #22305A; --violet-tint: #22305A; --ice-3: #2E4380;
  --orange-tint: #2D3A12; --orange-wash: #222B0E; --lime-wash: #222B0E;
  --green-tint: #173126; --danger-wash: #3A1616;
  --on-orange: #1E2026; --orange-ink: #D4F76A;
  --shadow: 0 1px 2px rgba(0,0,0,.4), 0 6px 18px rgba(0,0,0,.35);
  --shadow-lg: 0 18px 50px rgba(0,0,0,.55);
  --vignette: radial-gradient(120% 100% at 50% 45%, rgba(0, 0, 0, 0) 58%, rgba(0, 0, 0, .42) 100%);`;

// Light values of the tokens, so var() colors can be judged like literals.
const LIGHT = {
  '--violet': '#1E4FD8', '--cobalt': '#1E4FD8', '--cobalt-600': '#1741B8', '--cobalt-edge': '#0E2A78',
  '--violet-ink': '#1E2026', '--ink': '#1E2026', '--charcoal': '#1E2026', '--charcoal-2': '#3A3D45',
  '--slate': '#5B6170', '--violet-muted': '#5B6170', '--gray-500': '#8A8996',
  '--violet-tint': '#DCE8FF', '--violet-wash': '#EEF4FF', '--ice': '#EEF4FF', '--ice-2': '#DCE8FF', '--ice-3': '#B9CFFA', '--ice-cobalt': '#6E9BF5',
  '--orange': '#C6F432', '--lime': '#C6F432', '--green': '#C6F432', '--orange-hover': '#B6E51E', '--lime-edge': '#8DB40F',
  '--orange-ink': '#3F5A00', '--orange-tint': '#E6F9B0', '--orange-wash': '#F2FCD6', '--lime-wash': '#F2FCD6', '--on-orange': '#1E2026',
  '--green-ink': '#2F7A46', '--green-tint': '#DCF3E5',
  '--cream': '#FFFFFF', '--surface': '#FFFFFF', '--page-alt': '#F4F7FD', '--line': '#E3E8F2', '--line-strong': '#C9D3E6',
  '--danger': '#B3261E', '--danger-wash': '#FCE8E6',
};
// Tokens the TOKENS block changes (a rule reading these flips on its own).
const FLIPS = new Set(TOKENS.match(/--[a-z0-9-]+(?=:)/g));

// Already-dark parts of the home page (space intro, photo explorer, quote
// card) are designed for both themes; leave them alone.
const SKIP_SEL = /\.(h3d|ed\b|em-scroll|m-eyebrow(?!-dark)|m-stats|m-quote|fx|t-tilt-glare|cele|obx)/;

/* ---------------- tiny CSS parser: rules, @media/@supports blocks ---------------- */
function parse(css) {
  css = css.replace(/\/\*[\s\S]*?\*\//g, '');
  let i = 0;
  function block() {
    const out = [];
    while (i < css.length) {
      const close = css.indexOf('}', i), open = css.indexOf('{', i);
      if (close !== -1 && (open === -1 || close < open)) { i = close + 1; return out; }
      if (open === -1) { i = css.length; return out; }
      const head = css.slice(i, open).trim();
      i = open + 1;
      if (/^@(media|supports|layer|container)/.test(head)) out.push({ at: head, rules: block() });
      else if (head.startsWith('@')) skip();
      else {
        const end = css.indexOf('}', i);
        out.push({ sel: head, body: css.slice(i, end) });
        i = end + 1;
      }
    }
    return out;
  }
  function skip() { let depth = 1; while (i < css.length && depth) { if (css[i] === '{') depth++; else if (css[i] === '}') depth--; i++; } }
  return block();
}
function decls(body) {
  const out = []; let depth = 0, start = 0;
  for (let k = 0; k <= body.length; k++) {
    const c = body[k];
    if (c === '(') depth++; else if (c === ')') depth--;
    if ((c === ';' || k === body.length) && depth === 0) {
      const d = body.slice(start, k).trim(); start = k + 1;
      const colon = d.indexOf(':'); if (colon < 1) continue;
      out.push({ prop: d.slice(0, colon).trim().toLowerCase(), val: d.slice(colon + 1).trim() });
    }
  }
  return out;
}
function splitTop(s, ch) {
  const out = []; let depth = 0, start = 0;
  for (let k = 0; k < s.length; k++) {
    if (s[k] === '(' || s[k] === '[') depth++; else if (s[k] === ')' || s[k] === ']') depth--;
    else if (s[k] === ch && depth === 0) { out.push(s.slice(start, k)); start = k + 1; }
  }
  out.push(s.slice(start)); return out.map(x => x.trim()).filter(Boolean);
}

/* ---------------- colors ---------------- */
const NAMED = { white: [255, 255, 255, 1], black: [0, 0, 0, 1] };
const COLOR_RE = /#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)|\bwhite\b|\bblack\b|var\(--[a-z0-9-]+\)/g;
function parseColor(s) {
  if (NAMED[s]) return NAMED[s].slice();
  if (s[0] === '#') {
    let h = s.slice(1);
    if (h.length === 3 || h.length === 4) h = h.split('').map(c => c + c).join('');
    if (h.length !== 6 && h.length !== 8) return null;
    const n = parseInt(h.slice(0, 6), 16);
    return [n >> 16 & 255, n >> 8 & 255, n & 255, h.length === 8 ? parseInt(h.slice(6), 16) / 255 : 1];
  }
  const m = s.match(/rgba?\(([^)]*)\)/);
  if (m) {
    const p = m[1].split(/[\s,/]+/).filter(Boolean).map(x => x.endsWith('%') ? parseFloat(x) / 100 : parseFloat(x));
    if (p.length < 3 || p.some(Number.isNaN)) return null;
    return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1];
  }
  return null;
}
function hsl([r, g, b]) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min, s = l > .5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}
function fromHsl(h, s, l, a = 1) {
  const f = (n) => { const k = (n + h / 30) % 12, x = s * Math.min(l, 1 - l); return Math.round(255 * (l - x * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); };
  return css([f(0), f(8), f(4), a]);
}
function css([r, g, b, a]) {
  const hex = '#' + [r, g, b].map(v => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase();
  return a >= 1 ? hex : `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, ${+a.toFixed(3)})`;
}
// WCAG relative luminance (0 black .. 1 white)
function luminance([r, g, b]) {
  const f = (v) => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; };
  return .2126 * f(r) + .7152 * f(g) + .0722 * f(b);
}
const varName = (s) => (s.match(/var\((--[a-z0-9-]+)\)/) || [])[1];

// What a background color becomes in the dark theme (null = keep).
function darkBg(c) {
  const [h, s, l] = hsl(c), a = c[3];
  if (a === 0) return null;
  if (a < .4 && l < .35) return css([255, 255, 255, Math.min(a * 1.3, .3)]);        // dark film on white -> light film
  if (a < .5 && l > .9) return null;                                                 // faint white film: fine on dark too
  if (a < 1 && l > .9) return css([21, 26, 42, a]);                                  // frosted white -> frosted dark
  if (l > .985 || (l > .93 && s < .12)) return '#151A2A';                            // white / off-white
  if (l > .8 && s < .3) return '#1E2436';                                            // light gray
  if (l > .78) return fromHsl(h, Math.min(s, .42), Math.max(.1, Math.min(.24, .1 + (1 - l) * .55)), a); // pale tint
  return null;                                                                        // accents and dark fills stay
}
// What a text color becomes (null = keep).
function darkText(c) {
  const [h, s, l] = hsl(c);
  if (l > .62) return null;
  if (s < .22) return l < .32 ? '#E7EBF5' : '#A6AFC3';
  if (l < .16) return '#E7EBF5';
  if (h > 200 && h < 250) return '#7FA2FF';                                          // link blue / navy
  if (h > 120 && h < 170) return '#7BD69A';                                          // green ink
  if (h < 15 || h > 340) return '#FF8A80';                                           // danger
  if (h > 60 && h < 100) return '#D4F76A';                                           // olive / lime ink
  return fromHsl(h, Math.min(s, .8), .74);
}
// Lines: borders and the hard "3D button" edge shadows.
function darkLine(c) {
  const [h, s, l] = hsl(c), a = c[3];
  if (a === 0 || l < .7) return null;
  if (s < .3 || l > .93) return a < 1 ? css([255, 255, 255, Math.min(a, .14)]) : '#2A3148';
  return fromHsl(h, Math.min(s, .4), .27, a);
}
function darkShadow(val) {
  return val.replace(COLOR_RE, (m) => {
    const v = varName(m); if (v) return m;
    const c = parseColor(m); if (!c) return m;
    const [, , l] = hsl(c);
    if (l < .35 && c[3] < 1) return css([0, 0, 0, Math.min(c[3] * 2.4, .6)]);
    return darkLine(c) || m;
  });
}

/* ---------------- per rule ---------------- */
const BG = new Set(['background', 'background-color', 'background-image']);
const BORDER = /^(border(-(top|right|bottom|left|block|inline)(-(start|end))?)?(-color)?|outline-color|column-rule(-color)?)$/;
const DARK_FILL_VARS = new Set(['--charcoal', '--ink', '--violet-ink', '--charcoal-2', '--slate']);
const TEXT_VAR = { '--violet': '#7FA2FF', '--cobalt': '#7FA2FF', '--cobalt-600': '#7FA2FF', '--cobalt-edge': '#9DB7FF', '--danger': '#FF8A80', '--green-ink': '#7BD69A', '--lime-edge': '#B9E04A' };

// Which cascade "slot" a property fights over (shorthands and longhands together).
function group(prop) {
  if (BG.has(prop)) return 'bg';
  if (prop === 'color' || prop === '-webkit-text-fill-color') return 'color';
  if (prop === 'caret-color') return 'caret';
  if (BORDER.test(prop)) return 'border:' + (prop.match(/top|right|bottom|left|block|inline|outline|column/) || ['all'])[0];
  if (prop === 'box-shadow') return 'shadow';
  return null;
}

// The dark value for one declaration, or null if it can stay as it is.
function darkValue(prop, v0, keepsLightBg) {
  if (BG.has(prop)) {
    return v0.replace(COLOR_RE, (m) => {
      const v = varName(m);
      if (v) return DARK_FILL_VARS.has(v) ? '#262F4A' : m;
      const c = parseColor(m); return (c && darkBg(c)) || m;
    });
  }
  if (prop === 'color' || prop === 'caret-color' || prop === '-webkit-text-fill-color') {
    const v = varName(v0);
    if (v && v0.trim() === `var(${v})`) {
      const light = LIGHT[v] && parseColor(LIGHT[v]);
      if (keepsLightBg) return FLIPS.has(v) ? LIGHT[v] : null;                       // keep the light-theme ink on lime
      if (FLIPS.has(v) && light && hsl(light)[2] > .62) return LIGHT[v];             // light text (on a dark band) stays light
      return TEXT_VAR[v] || null;
    }
    if (keepsLightBg) return null;
    const c = parseColor(v0.trim()); return c ? darkText(c) : null;
  }
  if (BORDER.test(prop)) return v0.replace(COLOR_RE, (m) => { if (varName(m)) return m; const c = parseColor(m); return (c && darkLine(c)) || m; });
  if (prop === 'box-shadow' && !keepsLightBg) return darkShadow(v0);
  return null;
}

// Selector specificity as a sortable string ("a,b,c").
function specificity(sel) {
  let a = 0, b = 0, c = 0;
  sel = sel.replace(/:where\((?:[^()]|\([^()]*\))*\)/g, '');
  sel = sel.replace(/:(is|not|has|matches)\(((?:[^()]|\([^()]*\))*)\)/g, (_, f, inner) => {
    const best = splitTop(inner, ',').map(specificity).sort().pop() || '0,0,0';
    const [x, y, z] = best.split(',').map(Number); a += x; b += y; c += z; return '';
  });
  sel = sel.replace(/\[[^\]]*\]/g, () => { b++; return ''; });
  a += (sel.match(/#[\w-]+/g) || []).length;
  b += (sel.match(/\.[\w-]+/g) || []).length;
  c += (sel.match(/::?(before|after|first-line|first-letter|placeholder|selection|marker|backdrop|-webkit-[\w-]+|-moz-[\w-]+)\b/g) || []).length;
  sel = sel.replace(/::?(before|after|first-line|first-letter|placeholder|selection|marker|backdrop|-webkit-[\w-]+|-moz-[\w-]+)\b/g, '');
  b += (sel.match(/:[\w-]+(\([^)]*\))?/g) || []).length;
  sel = sel.replace(/:[\w-]+(\([^)]*\))?/g, '').replace(/[#.][\w-]+/g, '');
  c += (sel.match(/(^|[\s>+~])[a-zA-Z][\w-]*/g) || []).length;
  return [a, b, c].map(n => String(n).padStart(2, '0')).join(',');
}

// Overrides keep the light rule's specificity (the theme test sits in :where), so
// the dark cascade runs in the same order as the light one. When a dark override
// would tie with a later light rule it used to lose to, that light rule is
// repeated here too ("mirrored") so it still wins.
const seen = new Set();
function convertRule(sel, body) {
  const ds = decls(body); if (!ds.length) return null;
  let keepsLightBg = false;
  for (const d of ds) {
    if (!BG.has(d.prop)) continue;
    for (const m of d.val.match(COLOR_RE) || []) {
      const v = varName(m);
      const lightVal = v ? LIGHT[v] : m; if (!lightVal) continue;
      const c = parseColor(lightVal); if (!c || c[3] < .5) continue;
      if (v && FLIPS.has(v)) continue;
      if (!v && darkBg(c)) continue;
      if (luminance(c) > .45) keepsLightBg = true;
    }
  }
  const items = [];
  for (const { prop, val } of ds) {
    const g = !prop.startsWith('--') && group(prop); if (!g) continue;
    const imp = /!important\s*$/.test(val) ? ' !important' : '';
    const v0 = val.replace(/\s*!important\s*$/, '');
    const nv = darkValue(prop, v0, keepsLightBg);
    items.push({ prop, v0, nv: nv && nv !== v0 ? nv : null, imp, g });
  }
  if (!items.length) return null;
  const bySel = new Map();
  for (const one of splitTop(sel, ',')) {
    const skip = SKIP_SEL.test(one), sp = specificity(one), out = [];
    for (const it of items) {
      const key = `${it.g}|${sp}|${it.imp}`;
      if (it.nv && !skip) { out.push(`${it.prop}: ${it.nv}${it.imp};`); seen.add(key); }
      else if (seen.has(key)) out.push(`${it.prop}: ${it.v0}${it.imp};`);
    }
    if (!out.length) continue;
    const k = out.join(' ');
    if (!bySel.has(k)) bySel.set(k, []);
    bySel.get(k).push(scope(one));
  }
  if (!bySel.size) return null;
  return [...bySel].map(([d, sels]) => `${sels.join(',\n')} { ${d} }`).join('\n');
}
const W = ':where([data-theme="dark"])';
function scope(s) {
  if (/^:root\b/.test(s)) return ':root' + W + s.slice(5);
  if (/^html\b/.test(s)) return 'html' + W + s.slice(4);
  return `:where(${D}) ${s}`;
}
function walk(nodes, indent = '') {
  const out = [];
  for (const n of nodes) {
    if (n.at) { const inner = walk(n.rules, indent + '  '); if (inner.length) out.push(`${indent}${n.at} {\n${inner.join('\n')}\n${indent}}`); }
    else { const r = convertRule(n.sel, n.body); if (r) out.push(indent + r.replace(/\n/g, '\n' + indent)); }
  }
  return out;
}

// Hand-tuned fixes after looking at screenshots.
const MANUAL = `
${D} body { background-color: var(--cream); background-image: url(/img/doodles-dark.svg); color: var(--ink); }
${D} img:not([src$=".svg"]) { filter: brightness(.94); }
${D} .em-launch { background: #1E2640; box-shadow: 0 4px 0 #0B0F1A, 0 10px 30px rgba(0,0,0,.45); }
${D} .em-panel { background: var(--surface); box-shadow: 0 24px 60px rgba(0,0,0,.55), 0 0 0 1px var(--line); }
${D} .em-msg.me { background: #2C55C9; }
${D} .em-form input:focus { background: var(--surface); }
${D} input, ${D} select, ${D} textarea { background-color: #10152A; color: var(--ink); border-color: var(--line-strong); }
${D} .nav-search input { background-color: transparent; }   /* the pill is the field; the input inside stays see-through */
${D} input::placeholder, ${D} textarea::placeholder { color: #6F7892; }
${D} .m-em-prompts button[aria-pressed="true"] { background: #2C6CB0; border-color: #2C6CB0; }
${D} .m-eyebrow-dark::before { background: #7FA2FF; }
${D} .m-h2 em, ${D} .app .page-head h1 em { color: #7FA2FF; }
${D} ::selection { background: #2E4380; color: #fff; }
${D} .t-error-msg, ${D} .check.t-input.is-error, ${D} label.t-input.is-error { color: #FF8A80; }
${D} .t-input.is-error { border-color: #FF8A80 !important; box-shadow: 0 0 0 3px rgba(255, 138, 128, .18); }
`;

let outCss = `/* Dark theme. Generated by tools/build-dark-css.js from style.css and motion.css:
   edit those (or the MANUAL block in the script) and run "npm run build:dark". */
${D} {${TOKENS}
}
`;
for (const f of SOURCES) {
  const rules = walk(parse(fs.readFileSync(path.join(ROOT, f), 'utf8')));
  outCss += `\n/* ---- from ${f} ---- */\n` + rules.join('\n') + '\n';
}
outCss += '\n/* ---- hand-tuned ---- */' + MANUAL;
fs.writeFileSync(path.join(ROOT, OUT), outCss);
console.log(`${OUT}: ${outCss.split('\n').length} lines, ${(outCss.length / 1024).toFixed(1)} KB`);
