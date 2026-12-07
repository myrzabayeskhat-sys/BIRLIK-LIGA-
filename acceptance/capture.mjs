/**
 * Local acceptance pass for the Golos preview.
 * Requires Chrome and puppeteer-core:
 *   PUPPETEER_MODULE=/path/to/puppeteer-core.js node acceptance/capture.mjs
 */
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const puppeteer = await import(process.env.PUPPETEER_MODULE || 'puppeteer-core');
const launch = puppeteer.default?.launch || puppeteer.launch;
const outDir = path.resolve('acceptance/screenshots');
await mkdir(outDir, { recursive: true });

const browser = await launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome',
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--hide-scrollbars']
});

const report = { views: [], problems: [] };

function note(problem) {
  report.problems.push(problem);
  console.error('PROBLEM', problem);
}

async function prepare(page) {
  const errors = [];
  page.on('pageerror', (err) => errors.push(String(err)));
  page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text()); });
  await page.goto('http://127.0.0.1:8193/', { waitUntil: 'networkidle0', timeout: 30000 });
  await page.waitForSelector('body[data-ready="1"]', { timeout: 15000 });
  await page.evaluate(() => document.fonts.ready);
  return errors;
}

async function shot(page, name) {
  const file = path.join(outDir, `${name}.jpg`);
  await page.screenshot({ path: file, type: 'jpeg', quality: 70, fullPage: name.startsWith('home-') });
  return file;
}

async function openHash(page, hash) {
  await page.evaluate((h) => { location.hash = h; }, hash);
  await page.waitForFunction((h) => location.hash === h, {}, hash);
  await new Promise(r => setTimeout(r, 250));
}

function auditHome() {
  const brand = document.getElementById('brandName');
  const links = [...document.querySelectorAll('.site-nav a')];
  const nav = document.querySelector('.site-nav');
  const dots = [...document.querySelectorAll('#dots button')].map(b => {
    const r = b.getBoundingClientRect();
    return { label: b.getAttribute('aria-label'), w: Math.round(r.width), h: Math.round(r.height) };
  });
  const tiny = [];
  for (const el of document.querySelectorAll('body *')) {
    if (el.closest('script,style')) continue;
    const text = [...el.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join('').replace(/\s+/g, ' ').trim();
    if (!text) continue;
    const size = parseFloat(getComputedStyle(el).fontSize);
    if (size < 11.9) tiny.push(`${size}px ${el.tagName}.${el.className} «${text.slice(0, 48)}»`);
  }
  const third = links[2];
  const thirdBox = third.getBoundingClientRect();
  const navStart = nav.getBoundingClientRect();
  const thirdInView = thirdBox.right <= navStart.right + 1 && thirdBox.left >= navStart.left - 1;
  const saved = nav.scrollLeft;
  nav.scrollLeft = nav.scrollWidth;
  const last = links[links.length - 1].getBoundingClientRect();
  const navBox = nav.getBoundingClientRect();
  nav.scrollLeft = saved;
  return {
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    brandLines: brand.getClientRects().length,
    brandText: brand.textContent,
    thirdText: third.textContent,
    thirdClipped: third.scrollWidth > third.clientWidth + 1,
    thirdInView,
    navMinH: Math.min(...links.map(a => Math.round(a.getBoundingClientRect().height))),
    lastFullyVisible: last.right <= navBox.right + 1 && last.left >= navBox.left - 1,
    lastText: links[links.length - 1].textContent,
    dots,
    tiny,
    yandex: /yandex/i.test(document.documentElement.innerHTML),
    font: getComputedStyle(document.body).fontFamily,
    golosLoaded: document.fonts.check('16px "Golos Text"'),
    kazakh: document.querySelector('.fontproof')?.textContent || '',
    swiperClass: document.querySelector('#cardSwiper')?.className || '',
    autoplay: !!document.querySelector('#cardSwiper')?.swiper?.autoplay?.running,
    source: document.body.dataset.source
  };
}

const widths = [320, 390, 1280];
const page = await browser.newPage();
const errors = await prepare(page);

for (const width of widths) {
  await page.setViewport({ width, height: width >= 1000 ? 900 : 780, deviceScaleFactor: 1 });
  await openHash(page, '#home');
  await new Promise(r => setTimeout(r, 200));
  const home = await page.evaluate(auditHome);
  report.views.push({ width, home });
  if (home.overflow > 1) note(`${width} home page overflow ${home.overflow}`);
  if (home.brandLines !== 1) note(`${width} brand wraps (${home.brandLines} lines)`);
  if (home.thirdText !== 'Турнирлік кесте' || home.thirdClipped || !home.thirdInView) note(`${width} third nav clipped: ${home.thirdText} inView=${home.thirdInView}`);
  if (!home.lastFullyVisible || home.lastText !== 'Трансфер') note(`${width} Трансфер not fully visible`);
  if (home.navMinH < 44) note(`${width} nav height ${home.navMinH}`);
  for (const d of home.dots) if (d.w < 44 || d.h < 44) note(`${width} dot ${d.label} ${d.w}x${d.h}`);
  if (home.tiny.length) note(`${width} tiny text ${home.tiny.join(' | ')}`);
  if (home.yandex) note(`${width} yandex present`);
  if (!home.golosLoaded) note(`${width} Golos Text not loaded`);
  if (!/Golos Text/.test(home.font)) note(`${width} body font ${home.font}`);
  if (!home.swiperClass.includes('swiper-cards') && width === 1280) note('cards effect missing');
  await shot(page, `home-${width}`);

  await openHash(page, '#fixtures?r=12');
  await page.waitForSelector('#fullSchedule[open] .suspLine');
  const schedule = await page.evaluate(() => ({
    text: document.querySelector('#allGames').innerText,
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth
  }));
  if (!schedule.text.includes('21:00') || !schedule.text.includes('Болат')) note(`${width} schedule missing time or suspension`);
  if (schedule.overflow > 1) note(`${width} schedule overflow ${schedule.overflow}`);
  await shot(page, `schedule-${width}`);

  await openHash(page, '#match?r=10&j=4');
  await page.waitForSelector('#sheet[open]');
  await page.click('#matchTab-stats');
  const stats = await page.evaluate(() => document.querySelector('#centerPane').innerText);
  if (!stats.includes('46') || !stats.includes('54') || !stats.includes('13') || !stats.includes('17')) note(`${width} modeled stats missing`);
  if (!stats.includes('Модельдік көрсеткіштер') || !stats.includes('Нақты өлшеу емес')) note(`${width} model label missing`);
  await page.click('#matchTab-overview');
  const watch = await page.evaluate(() => document.querySelector('a.watch')?.href || '');
  if (!watch.includes('youtu.be/40y4F_LIoTw')) note(`${width} youtube ${watch}`);
  if (/yandex/i.test(await page.evaluate(() => document.querySelector('#sheet').innerHTML))) note(`${width} yandex in match`);
  await shot(page, `match-${width}`);
  await page.click('#matchTab-lineup');
  const lineup = await page.evaluate(() => document.querySelector('#centerPane').innerText);
  if (!lineup.includes('Осы матчтың расталған бастапқы құрамы емес')) note(`${width} demo lineup label missing`);
  if (!lineup.includes('Қосалқы ойыншылар')) note(`${width} bench missing`);

  await openHash(page, '#match?r=11&j=4');
  await page.waitForSelector('#sheet[open] .events');
  const own = await page.evaluate(() => document.querySelector('#centerPane').innerText);
  if (!own.includes('16′') || !own.includes('Автогол')) note(`${width} own goal missing: ${own.slice(0, 180)}`);

  await openHash(page, '#standings');
  await page.waitForSelector('#rankDialog[open]');
  const tabs = await page.evaluate(() => {
    const box = document.querySelector('#rankTabs').getBoundingClientRect();
    const buttons = [...document.querySelectorAll('#rankTabs button')].map(b => {
      const r = b.getBoundingClientRect();
      return { t: b.textContent, x: Math.round(r.x), r: Math.round(r.right), w: Math.round(r.width), h: Math.round(r.height), clipped: r.left < box.left - 1 || r.right > box.right + 1 };
    });
    let overlap = false;
    for (let i = 1; i < buttons.length; i++) if (buttons[i].x < buttons[i - 1].r - 1) overlap = true;
    const headers = [...document.querySelectorAll('#rankRows th')].map(th => th.textContent);
    return { buttons, overlap, tiny: buttons.some(b => b.h < 44), headers };
  });
  if (tabs.overlap) note(`${width} rank tabs overlap ${JSON.stringify(tabs.buttons)}`);
  if (tabs.tiny) note(`${width} rank tab under 44`);
  if (tabs.buttons.some(b => b.clipped)) note(`${width} rank tab clipped ${JSON.stringify(tabs.buttons)}`);
  if (!tabs.headers.includes('Ұпай') || !tabs.headers.includes('±')) note(`${width} key columns ${tabs.headers.join(',')}`);
  await shot(page, `standings-${width}`);
  const wideAlready = await page.$('.abTable.wide');
  if (!wideAlready) await page.click('#statsCols');
  const sticky = await page.evaluate(() => {
    const cell = document.querySelector('.abTable.wide td.teamcol');
    const head = document.querySelector('.abTable.wide th.teamcol');
    return {
      pos: cell && getComputedStyle(cell).position,
      head: head && getComputedStyle(head).position,
      teams: document.querySelectorAll('.abTable tbody tr').length,
      text: document.querySelector('#rankRows').innerText.slice(0, 400)
    };
  });
  if (sticky.pos !== 'sticky') note(`${width} team column not sticky (${sticky.pos})`);
  if (sticky.teams !== 9) note(`${width} standings rows ${sticky.teams}`);
  if (!sticky.text.includes('SAUR') || !sticky.text.includes('29') || !sticky.text.includes('Тең ұпай')) note(`${width} standings text`);

  await openHash(page, '#scorers');
  await page.waitForSelector('#rankSearch');
  const beforeSearch = await page.evaluate(() => ({
    rows: document.querySelectorAll('#rankRows tbody tr').length,
    dup: [...document.querySelectorAll('#rankRows td.badgecell')].some(td => /[A-Z]{3,}/.test(td.textContent))
  }));
  if (beforeSearch.rows !== 15) note(`${width} scorers rows ${beforeSearch.rows}`);
  if (beforeSearch.dup) note(`${width} team name repeated beside badge`);
  await shot(page, `scorers-${width}`);
  const found = await page.evaluate(() => {
    const search = document.querySelector('#rankSearch');
    search.value = 'Ұлан';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    return document.querySelector('#rankRows').innerText.includes('Ұлан');
  });
  if (!found) note(`${width} scorer search missed Ұлан`);

  await openHash(page, '#journal?v=report');
  await page.waitForSelector('#featureDialog[open] .magStats');
  const mag = await page.evaluate(() => document.querySelector('.magStats').textContent);
  if (mag !== '5 матч · 28 гол · 6 сары қағаз') note(`${width} magazine «${mag}»`);
  await shot(page, `journal-${width}`);

  await openHash(page, '#transfer?v=official');
  await page.waitForSelector('#featureDialog[open] .fee');
  const fee = await page.evaluate(() => document.querySelector('.fee').textContent);
  if (fee !== 'Трансфер құны: 23 720 000 USD') note(`${width} fee «${fee}»`);
  if (/виртуал|үлгілік|simulated/i.test(fee)) note(`${width} fee wording`);
  await shot(page, `transfers-${width}`);

  await openHash(page, '#transfer?v=player');
  const seek = await page.evaluate(() => document.querySelector('#featurePane').innerText);
  if (/Трансфер құны|USD/.test(seek)) note(`${width} seeking card shows a fee`);
}

const index = await page.evaluate(() => document.querySelector('#cardSwiper').swiper?.activeIndex);
await new Promise(r => setTimeout(r, 2500));
const later = await page.evaluate(() => document.querySelector('#cardSwiper').swiper?.activeIndex);
if (index !== later) note(`autoplay moved ${index} -> ${later}`);

await browser.close();

const reducedBrowser = await launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome',
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage']
});
const rp = await reducedBrowser.newPage();
await rp.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
await rp.setViewport({ width: 390, height: 780 });
await rp.goto('http://127.0.0.1:8193/', { waitUntil: 'networkidle0' });
await rp.waitForSelector('body[data-ready="1"]');
const motion = await rp.evaluate(() => {
  const glow = document.querySelector('.pitch-glow');
  const trace = document.querySelector('.crest-trace');
  const cls = document.querySelector('#cardSwiper').className;
  return {
    glow: glow ? getComputedStyle(glow).display : 'missing',
    trace: trace ? getComputedStyle(trace).display : 'missing',
    cards: cls.includes('swiper-cards'),
    slide: cls.includes('swiper-slide') || cls.includes('swiper')
  };
});
report.reducedMotion = motion;
if (motion.glow !== 'none' || motion.trace !== 'none') note(`reduced motion still showing glow ${motion.glow} ${motion.trace}`);
if (motion.cards) note('reduced motion still uses cards effect');
const before = await rp.evaluate(() => document.querySelector('#cardSwiper').swiper.activeIndex);
await rp.click('#deckNext');
const after = await rp.evaluate(() => document.querySelector('#cardSwiper').swiper.activeIndex);
if (after === before) note('reduced motion next arrow did not move');
await reducedBrowser.close();

report.consoleErrors = errors;
if (errors.length) note(`console/page errors: ${errors.join(' || ')}`);

await writeFile('acceptance/report.json', JSON.stringify(report, null, 2));
console.log(JSON.stringify({ problems: report.problems, reduced: motion, errors }, null, 2));
process.exit(report.problems.length ? 1 : 0);
