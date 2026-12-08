// Builds the doodle wallpaper behind every page (public/img/doodles-*.svg).
//
// A seamless square tile of small line drawings: school, careers and space
// things, plus a tiny Em. Icons are placed by dart-throwing with wrap-around
// spacing, and any icon near an edge is drawn again on the opposite side, so
// the tile repeats without seams. All drawings are our own, in a 24x24 box.
//
// Run with: node tools/build-doodles.js
const fs = require('fs');
const path = require('path');

const TILE = 520;
const ICONS = {
  rocket: '<path d="M12 2c3 2.2 5 6 5 10l-2 4H9l-2-4c0-4 2-7.8 5-10z"/><path d="M9 16l-2 3.5h3M15 16l2 3.5h-3"/><circle cx="12" cy="9.5" r="1.8"/>',
  star: '<path d="M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6-5.3-3-5.3 3 1.2-6-4.5-4.1 6-.7z"/>',
  cap: '<path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11v5c3 2 9 2 12 0v-5M22 9v6"/>',
  book: '<path d="M3 5.5c3-1.2 6-1.2 9 1 3-2.2 6-2.2 9-1v13c-3-1.2-6-1.2-9 1-3-2.2-6-2.2-9-1z"/><path d="M12 6.5v13"/>',
  bulb: '<path d="M9 18h6M10 21h4"/><path d="M8.5 14.5C6.5 13 6 11 6 9.5a6 6 0 0 1 12 0c0 1.5-.5 3.5-2.5 5-.8.7-1 1.6-1 3.5h-5c0-1.9-.2-2.8-1-3.5z"/>',
  chat: '<path d="M4 5h16v10H11l-5 4v-4H4z"/><path d="M8 9h8M8 12h5"/>',
  pencil: '<path d="M4 20l1.2-4.8L16 4.4 19.6 8 8.8 18.8z"/><path d="M14 6.4L17.6 10"/>',
  planet: '<circle cx="12" cy="12" r="5"/><path d="M4.5 15.5c-2-1.6 1.2-4.6 7-6.6s10.5-1.6 9.4.6"/>',
  heart: '<path d="M12 20s-7-4.4-8.5-9C2.6 7.6 5 5 7.6 5c2 0 3.4 1.4 4.4 3 1-1.6 2.4-3 4.4-3C19 5 21.4 7.6 20.5 11 19 15.6 12 20 12 20z"/>',
  atom: '<ellipse cx="12" cy="12" rx="10" ry="4"/><ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(60 12 12)"/><ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(120 12 12)"/><circle cx="12" cy="12" r="1"/>',
  plane: '<path d="M3 11l18-8-6 18-3.2-7.2z"/><path d="M11.8 13.8L21 3"/>',
  compass: '<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>',
  briefcase: '<rect x="3" y="7.5" width="18" height="12" rx="2"/><path d="M8.5 7.5V5h7v2.5M3 13h18"/>',
  stetho: '<path d="M6 3v6a4 4 0 0 0 8 0V3"/><path d="M10 13v3a4 4 0 0 0 8 0v-2"/><circle cx="18" cy="12" r="2"/>',
  note: '<path d="M9 18V5l10-2v13"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/>',
  ruler: '<path d="M3 17L17 3l4 4L7 21z"/><path d="M7 13l2 2M10 10l2 2M13 7l2 2"/>',
  code: '<path d="M8 7l-5 5 5 5M16 7l5 5-5 5M14 4l-4 16"/>',
  trophy: '<path d="M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M7 6H4c0 3 1.5 4.5 3.5 4.5M17 6h3c0 3-1.5 4.5-3.5 4.5M12 14v3M8 20.5h8M9.5 17h5"/>',
  sparkle: '<path d="M12 3c.8 4.5 4.5 8.2 9 9-4.5.8-8.2 4.5-9 9-.8-4.5-4.5-8.2-9-9 4.5-.8 8.2-4.5 9-9z"/>',
  search: '<circle cx="10" cy="10" r="6"/><path d="M14.5 14.5L21 21"/>',
  calendar: '<rect x="4" y="5.5" width="16" height="15" rx="2"/><path d="M4 10h16M8 3v5M16 3v5"/>',
  flask: '<path d="M9 3h6M10 3v6l-5 9c-1 2 0 3 2 3h10c2 0 3-1 2-3l-5-9V3M7.5 15h9"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18"/>',
  palette: '<path d="M12 3a9 9 0 0 0 0 18c1.5 0 2-1 1.5-2.2-.6-1.4.2-2.8 1.8-2.8H18a3 3 0 0 0 3-3C21 7 17 3 12 3z"/><circle cx="7.5" cy="11" r="1.2"/><circle cx="10" cy="7" r="1.2"/><circle cx="15" cy="7.5" r="1.2"/>',
  em: '<circle cx="12" cy="13" r="8"/><path d="M7.5 13.5c0-2.4 2-3.5 4.5-3.5s4.5 1.1 4.5 3.5-2 3.5-4.5 3.5-4.5-1.1-4.5-3.5z"/><path d="M10.3 12.6v1.4M13.7 12.6v1.4M9 5.6L7 2.5M15 5.6l2-3.1"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M6 11a6 6 0 0 0 12 0M12 17v4M9 21h6"/>',
  gear: '<circle cx="12" cy="12" r="3.2"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>',
  ball: '<circle cx="12" cy="12" r="9"/><path d="M3.5 9.5c5 1 12 1 17 0M3.5 14.5c5-1 12-1 17 0M12 3c-2 5-2 13 0 18"/>',
};
const FILL = {
  dot: '<circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none"/>',
  ring: '<circle cx="12" cy="12" r="3"/>',
  plus: '<path d="M12 8v8M8 12h8"/>',
  wave: '<path d="M5 12c1.5-2 3-2 4.5 0s3 2 4.5 0 3-2 4.5 0"/>',
};

// tiny seeded random so the tile is the same on every build
let seed = 20261207;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);

function place(count, r, existing) {
  const out = [];
  let tries = 0;
  while (out.length < count && tries++ < 20000) {
    const x = rnd() * TILE, y = rnd() * TILE;
    const ok = [...existing, ...out].every((p) => {
      let dx = Math.abs(p.x - x), dy = Math.abs(p.y - y);
      dx = Math.min(dx, TILE - dx); dy = Math.min(dy, TILE - dy);
      return Math.hypot(dx, dy) >= p.r + r;
    });
    if (ok) out.push({ x, y, r });
  }
  return out;
}

const names = Object.keys(ICONS);
const big = place(34, 33, []);
const small = place(40, 11, big);
const parts = [];
function draw(body, x, y, size, rot) {
  const s = size / 24;
  for (const ox of [-TILE, 0, TILE]) {
    for (const oy of [-TILE, 0, TILE]) {
      const X = x + ox, Y = y + oy;
      if (X < -size || X > TILE + size || Y < -size || Y > TILE + size) continue;
      parts.push(`<g transform="translate(${X.toFixed(1)} ${Y.toFixed(1)}) rotate(${rot.toFixed(0)}) scale(${s.toFixed(3)}) translate(-12 -12)" stroke-width="${(1.5 / s).toFixed(2)}">${body}</g>`);
    }
  }
}
// shuffle icon order so neighbours differ
const order = names.slice().sort(() => rnd() - 0.5);
big.forEach((p, i) => draw(ICONS[order[i % order.length]], p.x, p.y, 28 + rnd() * 8, (rnd() - 0.5) * 50));
const fills = Object.keys(FILL);
small.forEach((p) => draw(FILL[fills[Math.floor(rnd() * fills.length)]], p.x, p.y, 14 + rnd() * 6, rnd() * 360));

function svg(color, opacity) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${TILE}" height="${TILE}" viewBox="0 0 ${TILE} ${TILE}">` +
    `<g fill="none" stroke="${color}" color="${color}" stroke-linecap="round" stroke-linejoin="round" opacity="${opacity}">${parts.join('')}</g></svg>\n`;
}
const out = path.join(__dirname, '..', 'public', 'img');
fs.writeFileSync(path.join(out, 'doodles-light.svg'), svg('#1E4FD8', 0.11));
fs.writeFileSync(path.join(out, 'doodles-dark.svg'), svg('#AFC4FF', 0.075));
console.log(`doodles: ${big.length} icons, ${small.length} fillers, ${(fs.statSync(path.join(out, 'doodles-light.svg')).size / 1024).toFixed(1)} KB`);
