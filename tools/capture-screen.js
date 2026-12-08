// Re-shoots the pages shown on the laptop screen in the home intro.
//
//   npm run build:screen        (needs Playwright: npm i --no-save playwright && npx playwright install chromium)
//
// It never touches the real database: it copies data/mentorshipmatch.db to a temp
// file, adds a short chat thread to Maya's upcoming chat session, starts a second
// copy of the site on that file, and walks through the real flow as Maya (demo
// mentee): Find Mentors -> top match -> send a request -> Sessions -> chat.
// Output: public/img/screen/*.webp and src/home3d/screen-pages.json (where each
// clickable thing is, so the scripted cursor in src/home3d/screen.js lands on it).
// Run `npm run build:3d` afterwards.
const path = require('path');
const fs = require('fs');
const os = require('os');
const { spawn } = require('child_process');
const { DatabaseSync } = require('node:sqlite');
let chromium;
try { ({ chromium } = require('playwright')); } catch {
  console.error('Playwright is not installed. Run: npm i --no-save playwright && npx playwright install chromium'); process.exit(1);
}

const ROOT = path.join(__dirname, '..');
const IMG = path.join(ROOT, 'public/img/screen');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'mm-screen-'));
const DB = path.join(TMP, 'copy.db');
const PORT = 3999, B = `http://localhost:${PORT}`;
const VW = 1280, VH = 711, SCALE = 0.9, Q = 0.8;
const MENTEE = 'maya@demo.mentorshipmatch.org', PASSWORD = 'Demo1234';
const MENTOR = 'naomi@demo.mentorshipmatch.org';   // the mentee's top match, who she sends a request to

// ---- a throwaway copy of the database with a chat thread to show
const src = new DatabaseSync(path.join(ROOT, 'data/mentorshipmatch.db'));
src.exec(`VACUUM INTO '${DB.replace(/'/g, "''")}'`);
src.close();
const db = new DatabaseSync(DB);
const id = (email) => db.prepare('SELECT id FROM users WHERE email = ?').get(email).id;
const me = id(MENTEE), mentor = id(MENTOR);
const chat = db.prepare(`SELECT id, mentor_id FROM sessions WHERE mentee_id = ? AND format = 'chat' AND status = 'scheduled' ORDER BY scheduled_at LIMIT 1`).get(me);
if (!chat) throw new Error('The demo mentee needs an upcoming chat session (run npm run seed).');
db.prepare('DELETE FROM session_messages WHERE session_id = ?').run(chat.id);
db.prepare('DELETE FROM mentorship_requests WHERE mentee_id = ? AND mentor_id = ?').run(me, mentor);
const say = db.prepare('INSERT INTO session_messages (session_id, sender_id, body, created_at) VALUES (?, ?, ?, ?)');
say.run(chat.id, chat.mentor_id, 'Hi Maya! I read your draft essay for the lab application. Strong start.', '2026-12-06 17:02');
say.run(chat.id, me, 'Thank you! I wasn’t sure if I should lead with my hospital volunteering.', '2026-12-06 17:05');
say.run(chat.id, chat.mentor_id, 'Lead with the moment that made you want to do research. Volunteering can come second.', '2026-12-06 17:07');
db.close();

(async () => {
  const server = spawn(process.execPath, ['server.js'], { cwd: ROOT, env: { ...process.env, DB_PATH: DB, PORT: String(PORT) }, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((ok, fail) => { server.stdout.on('data', (d) => /running at/.test(d) && ok()); server.on('exit', fail); });
  const browser = await chromium.launch();
  try {
    await run(browser);
  } finally {
    await browser.close(); server.kill(); fs.rmSync(TMP, { recursive: true, force: true });
  }
})().catch((e) => { console.error(e); process.exit(1); });

async function run(browser) {
  fs.mkdirSync(IMG, { recursive: true });
  const ctx = await browser.newContext({ viewport: { width: VW, height: VH }, reducedMotion: 'reduce', deviceScaleFactor: 1 });
  await ctx.addInitScript(() => {
    localStorage.setItem('mm-theme', 'light');
    sessionStorage.setItem('mm-em-greeted', '1');
    document.addEventListener('DOMContentLoaded', () => {
      const s = document.createElement('style');      // the screen draws its own Em; hide the floating one
      s.textContent = '.em-dock{display:none!important} *{caret-color:transparent!important}';
      document.head.appendChild(s);
    });
  });
  const page = await ctx.newPage();
  await page.goto(B + '/login', { waitUntil: 'load' });
  await page.fill('#li-email', MENTEE);
  await page.fill('#li-pw', PASSWORD);
  await Promise.all([page.waitForNavigation(), page.click('form.form2 button[type=submit]')]);

  const pages = [];
  const rect = (loc) => loc.evaluate((el) => { const b = el.getBoundingClientRect(); return [b.x, b.y + scrollY, b.width, b.height].map(Math.round); });
  // where typed text sits inside an input/textarea, and its font
  const textBox = (loc) => loc.evaluate((el) => {
    const b = el.getBoundingClientRect(), cs = getComputedStyle(el);
    const pl = parseFloat(cs.paddingLeft) + parseFloat(cs.borderLeftWidth), pt = parseFloat(cs.paddingTop) + parseFloat(cs.borderTopWidth);
    const lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.4;
    return { x: Math.round(b.x + pl), y: Math.round(b.y + scrollY + (el.tagName === 'INPUT' ? b.height / 2 : pt + lh / 2)),
      size: parseFloat(cs.fontSize), weight: cs.fontWeight, color: cs.color, box: [b.x, b.y + scrollY, b.width, b.height].map(Math.round) };
  });
  async function shot(pid, tall) {
    await page.waitForTimeout(500);
    const p = { id: pid, url: new URL(page.url()).pathname, scrollY: await page.evaluate(() => Math.round(scrollY)) };
    const png = await page.screenshot({ fullPage: !!tall, clip: { x: 0, y: 0, width: VW, height: tall || VH } });
    pages.push(p); p.png = png;
    console.log('captured', pid, p.url);
    return p;
  }
  const side = (name) => page.locator('.sb-nav a.sb-item').filter({ hasText: name }).first();
  const reveal = (loc, top) => loc.evaluate((el, top) => { const b = el.getBoundingClientRect(); if (b.bottom > innerHeight - 60 || b.top < 90) scrollBy(0, top == null ? b.bottom - innerHeight + 60 : b.top - top); }, top);

  // 1. dashboard
  await page.goto(B + '/dashboard', { waitUntil: 'load' });
  let p = await shot('dash');
  p.targets = { find: await rect(side('Find Mentors')) };

  // 2. Find Mentors, tall: the screen scrolls down to the best matches
  await page.goto(B + '/mentors', { waitUntil: 'load' });
  const cardR = await rect(page.locator(`main a[href="/users/${mentor}"]`).first());
  const scrollTo = Math.max(0, cardR[1] - 150);
  p = await shot('mentors', VH + scrollTo);
  p.scroll = [0, scrollTo];
  p.targets = { card: cardR };
  // the header and sidebar stay put while the page scrolls: the screen redraws them from the top of the shot
  p.fixed = await page.evaluate(() => ['.site-header', '#sidebar'].map((s) => {
    const b = document.querySelector(s).getBoundingClientRect();
    return [b.x, b.y, b.width, Math.min(b.height, innerHeight - b.y)].map(Math.round);
  }));

  // 3. the mentor's profile
  await page.goto(`${B}/users/${mentor}`, { waitUntil: 'load' });
  p = await shot('profile');
  p.targets = { request: await rect(page.locator('a[href="#tab-request"]').first()) };

  // 4. request tab
  await page.locator('a[href="#tab-request"]').first().click();
  await page.waitForTimeout(700);
  const ta = page.locator('#tab-request textarea[name=message]');
  await reveal(ta, 260);
  p = await shot('request');
  p.targets = { field: await rect(ta), send: await rect(page.locator('#tab-request button[type=submit]')) };
  p.type = { ...(await textBox(ta)), text: 'Hi Naomi! I’m pre-med and curious about pediatric nursing.' };

  // 5. request sent
  await ta.fill('Hi Naomi! I’m pre-med and curious about pediatric nursing. Could we talk about how you chose the ICU?');
  await Promise.all([page.waitForNavigation(), page.locator('#tab-request button[type=submit]').click()]);
  await page.evaluate(() => scrollTo(0, 0));
  p = await shot('sent');
  p.targets = { sessions: await rect(side('Sessions')) };

  // 6. sessions list
  await page.goto(B + '/sessions', { waitUntil: 'load' });
  p = await shot('sessions');
  p.targets = { open: await rect(page.locator(`main a[href="/sessions/${chat.id}"]`).last()) };

  // 7. the chat session
  await page.goto(`${B}/sessions/${chat.id}`, { waitUntil: 'load' });
  p = await shot('session');
  p.targets = { chat: await rect(page.locator('a[href="#tab-chat"]').first()) };

  // 8. chat tab
  await page.locator('a[href="#tab-chat"]').first().click();
  await page.waitForTimeout(800);
  const inp = page.locator('#chat-input');
  await reveal(inp);
  p = await shot('chat');
  p.targets = { field: await rect(inp), send: await rect(page.locator('.chat-form button[type=submit]')) };
  p.type = { ...(await textBox(inp)), text: 'That helps a lot, thank you! See you Thursday.' };

  // 9. message sent
  await inp.fill('That helps a lot, thank you! See you Thursday.');
  await page.locator('.chat-form button[type=submit]').click();
  await page.waitForTimeout(1200);
  await reveal(inp);
  await shot('chat-sent');

  // ---- WebP at SCALE, encoded by the browser
  const enc = await ctx.newPage();
  for (const pg of pages) {
    const out = await enc.evaluate(async ({ b64, s, q }) => {
      const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
      const c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
      const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, c.width, c.height);
      return c.toDataURL('image/webp', q).split(',')[1];
    }, { b64: pg.png.toString('base64'), s: SCALE, q: Q });
    fs.writeFileSync(path.join(IMG, pg.id + '.webp'), Buffer.from(out, 'base64'));
    delete pg.png;
  }
  fs.writeFileSync(path.join(ROOT, 'src/home3d/screen-pages.json'), JSON.stringify({ viewport: [VW, VH], scale: SCALE, pages }, null, 1) + '\n');
  console.log(`wrote ${pages.length} pages to public/img/screen/`);
}
