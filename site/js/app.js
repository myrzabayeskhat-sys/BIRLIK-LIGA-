import {
  IG, MODEL_NOTE, OFFICIAL_ORIGIN, POSITIONS, YT_CHANNEL,
  assemble, avatarPath, displayName, feeLine, findRecordedPlayer, mapLink,
  modeledStats, prettyDate, roundFacts, squadPlayer, tiedClubs, timeline, videoUrl
} from './league-model.mjs';

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const esc = (value) => String(value ?? '').replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[c]));

const PERSON = '<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="6.5" r="3"/><path d="M4 16c0-3 2.4-5 6-5s6 2 6 5"/></svg>';

let state = null;
let swiper = null;
let scheduleMode = 'next';
let rankMode = 'standings';
let rankTeam = '';
let rankQuery = '';
let rankWide = false;
let calendarRound = 12;
let featurePage = 'journal';
let featurePane = 'report';
const demoTimers = new Set();

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

function badge(team, klass = '') {
  return `<img class="crest ${klass}" src="assets/${esc(team)}.png" alt="" width="62" height="62">`;
}

function face(profile, large = false) {
  const src = avatarPath(profile);
  if (src) return `<span class="face ${large ? 'lg' : ''}"><img alt="" src="${esc(src)}"></span>`;
  return `<span class="face ${large ? 'lg' : ''}" aria-hidden="true">${PERSON}</span>`;
}

function pitchSvg() {
  return `<svg class="card-pitch" viewBox="0 0 320 210" preserveAspectRatio="none" aria-hidden="true">
    <g class="pitch-ink">
      <rect x="18" y="14" width="284" height="182" rx="10" pathLength="100"/>
      <path d="M18 105H302" pathLength="100"/>
      <circle cx="160" cy="105" r="28" pathLength="100"/>
      <path d="M18 70h36v70H18M302 70h-36v70h36" pathLength="100"/>
    </g>
    <g class="pitch-glow" stroke-width="3">
      <rect class="core" x="18" y="14" width="284" height="182" rx="10" pathLength="100"/>
      <path d="M18 105H302" pathLength="100"/>
      <circle class="circle" cx="160" cy="105" r="28" pathLength="100"/>
    </g>
  </svg>`;
}

function crestOrbit(team, away = false) {
  return `<span class="crest-orbit${away ? ' away' : ''}">${badge(team, 'large')}
    <svg class="crest-trace" viewBox="0 0 100 100" aria-hidden="true"><rect x="8" y="8" width="84" height="84" rx="22" pathLength="100"/></svg>
  </span>`;
}

function suspensionText(item) {
  return `${item.team} · №${item.number} ${item.player} · ${item.reason}`;
}

function matchBy(r, j) {
  return state.records[Number(r)]?.[Number(j)] || null;
}

function upcomingRound() {
  return state.completedRound + 1;
}

function hashFor(name, params) {
  const q = params instanceof URLSearchParams ? params : new URLSearchParams(params || {});
  const query = q.toString();
  if (!name || name === 'home') return '#home';
  return `#${name}${query ? `?${query}` : ''}`;
}

function readHash() {
  const raw = (location.hash || '#home').replace(/^#/, '');
  const [name, query] = raw.split('?');
  return { name: name || 'home', params: new URLSearchParams(query || '') };
}

function setNav(name) {
  const key = { match: 'fixtures', player: 'roster', journal: 'journal', transfer: 'transfer', actions: 'home', install: 'home' }[name] || name;
  $$('#siteNav a').forEach(a => {
    if (a.dataset.route === key) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
}

function closeOpenDialogs() {
  $$('dialog[open]').forEach(d => d.close());
}

function applyRoute(name, params) {
  if (!state) return;
  closeOpenDialogs();
  setNav(name);
  if (!name || name === 'home') {
    window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
    return;
  }
  if (name === 'fixtures') openCalendar(Number(params.get('r')) || calendarRound);
  else if (name === 'standings' || name === 'scorers' || name === 'roster') openRank(name === 'roster' ? 'roster' : name, params);
  else if (name === 'journal') openFeature('journal', params.get('v') || 'report');
  else if (name === 'transfer') openFeature('market', params.get('v') || 'player');
  else if (name === 'match') openMatch(matchBy(params.get('r'), params.get('j')));
  else if (name === 'player') openPlayer(params);
  else if (name === 'actions') openActions();
  else if (name === 'install') $('#installDialog').showModal();
}

function go(name, params = new URLSearchParams(), opts = {}) {
  const search = params instanceof URLSearchParams ? params : new URLSearchParams(params);
  if (name === 'home') {
    if (history.state?.abl === 'dialog') history.back();
    else applyRoute('home', search);
    return;
  }
  const hash = hashFor(name, search);
  const stateObj = { abl: 'dialog', name };
  if (opts.replace || history.state?.abl === 'dialog' && opts.stay) history.replaceState(stateObj, '', hash);
  else history.pushState(stateObj, '', hash);
  applyRoute(name, search);
}

function requestClose() {
  if (history.state?.abl === 'dialog') history.back();
  else {
    closeOpenDialogs();
    setNav('home');
  }
}

function renderSlides() {
  const round = upcomingRound();
  const cards = state.records[round] || [];
  $('#cardSlides').innerHTML = cards.map(m => `
    <div class="swiper-slide">
      <article class="hero">
        ${pitchSvg()}
        <span class="pill">КЕЛЕСІ МАТЧ</span>
        <div class="heroTeams">
          <div class="team">${crestOrbit(m.a)}<strong>${esc(m.a)}</strong></div>
          <div class="time">${esc(m.s)}<small>БАСТАЛУЫ</small></div>
          <div class="team">${crestOrbit(m.b, true)}<strong>${esc(m.b)}</strong></div>
        </div>
        <div class="heroBottom">
          <span>Ozen Arena · ${m.r}-тур</span>
          <button type="button" class="ablPrimary" data-open-match="${m.r}:${m.j}">Матчқа өту</button>
        </div>
        ${m.sus.length ? `<p class="cardSusp">${esc(suspensionText(m.sus[0]))}</p>` : ''}
      </article>
    </div>`).join('');
  $('#dots').innerHTML = cards.map((m, i) => `<button type="button" aria-label="${esc(m.a)} – ${esc(m.b)}" data-dot="${i}"></button>`).join('');
}

function syncDeck(sw) {
  const cards = state.records[upcomingRound()] || [];
  const a = sw.activeIndex || 0;
  $('#deckCount').textContent = cards.length ? `${a + 1} / ${cards.length}` : '';
  $('#deckPrev').disabled = a <= 0;
  $('#deckNext').disabled = a >= cards.length - 1;
  $$('#dots button').forEach((btn, i) => btn.setAttribute('aria-current', String(i === a)));
  sw.slides?.forEach((el, i) => {
    el.setAttribute('aria-hidden', String(i !== a));
    el.inert = i !== a;
  });
}

function initSwiper() {
  if (swiper) { swiper.destroy(true, true); swiper = null; }
  swiper = new window.Swiper('#cardSwiper', {
    effect: reduced ? 'slide' : 'cards',
    speed: reduced ? 0 : 340,
    autoplay: false,
    loop: false,
    rewind: false,
    threshold: 8,
    cardsEffect: { perSlideRotate: 2, perSlideOffset: 10, rotate: true, slideShadows: false },
    a11y: { enabled: true },
    on: { init(sw) { syncDeck(sw); }, slideChange(sw) { syncDeck(sw); } }
  });
}

function fixtureRow(m) {
  const done = !!m.score;
  const when = done ? `${m.score[0]}:${m.score[1]}` : m.s;
  return `<div class="fixtureWrap">
    <button type="button" class="fixture" data-open-match="${m.r}:${m.j}">
      <b class="when ${done ? 'score' : 'kick'}">${esc(when)}</b>
      <span class="clubs"><span>${badge(m.a, 'tiny')}${esc(m.a)}</span><span aria-hidden="true">–</span><span>${badge(m.b, 'tiny')}${esc(m.b)}</span></span>
      <span class="arr" aria-hidden="true">›</span>
    </button>
    ${m.sus.map(s => `<p class="suspLine">${esc(suspensionText(s))}</p>`).join('')}
  </div>`;
}

function renderList() {
  const done = scheduleMode === 'prev';
  const round = done ? state.completedRound : upcomingRound();
  const games = state.records[round] || [];
  const sample = games[0];
  $('#scheduleMode').dataset.mode = done ? 'prev' : 'next';
  $('#tabNext').setAttribute('aria-selected', String(!done));
  $('#tabPrev').setAttribute('aria-selected', String(done));
  $('#tabNext').tabIndex = done ? -1 : 0;
  $('#tabPrev').tabIndex = done ? 0 : -1;
  $('#listHeading').textContent = `${round}-тур · ${prettyDate(sample?.date)} · ${done ? 'Нәтижелер' : 'Барлық матчтар'}`;
  $('#list').innerHTML = games.map(fixtureRow).join('');
}

function renderHome() {
  const next = upcomingRound();
  const first = state.records[next]?.[0];
  $('#introKicker').textContent = `BIRLIK LIGA 2026 / ${next}-ТУР`;
  $('#introDate').textContent = `${prettyDate(first?.date)} · Ozen Arena · Астана уақыты`;
  const featured = state.records[state.completedRound]?.find(m => m.a === 'ZERDELI' && m.b === 'TURAN') || state.records[state.completedRound]?.[0];
  if (featured?.score) {
    $('#ribbonText').textContent = `${featured.r}-тур · ${featured.a} ${featured.score.join(':')} ${featured.b}`;
    $('#ribbonOpen').dataset.openMatch = `${featured.r}:${featured.j}`;
  }
  const classic = state.records[10]?.find(m => m.a === 'SAUR' && m.b === 'ESIL');
  if (classic) $('#exampleVideo').dataset.openMatch = `${classic.r}:${classic.j}`;
  renderSlides();
  renderList();
  initSwiper();
  const rounds = state.records.map((g, i) => g ? i : 0).filter(Boolean);
  $('#roundSelect').innerHTML = rounds.map(r => `<option value="${r}">${r}-тур</option>`).join('');
  calendarRound = next;
  rankTeam = state.names[0];
}

function openMatch(m) {
  if (!m) return;
  const done = !!m.score;
  $('#sheetLabel').textContent = `${m.r}-ТУР · ${done ? 'АЯҚТАЛДЫ' : 'АЛДАҒЫ МАТЧ'}`;
  $('#sheetTeams').innerHTML = `<span>${badge(m.a, 'large')}${esc(m.a)}</span><b>${esc(done ? m.score.join(':') : m.s)}<small>${done ? 'ҚОРЫТЫНДЫ ЕСЕП' : 'АСТАНА УАҚЫТЫ'}</small></b><span>${badge(m.b, 'large')}${esc(m.b)}</span>`;
  $('#centerMeta').textContent = `${prettyDate(m.date)} · Ozen Arena`;
  const watch = done && m.v && videoUrl(m.v);
  const tabs = [['overview', 'Шолу'], ['lineup', 'Құрам'], ['stats', 'Статистика']];
  let side = m.a;
  const body = $('#sheetBody');
  body.innerHTML = `
    <div class="matchActions ${watch ? 'hasVideo' : ''}">
      ${watch ? `<a class="ablPrimary watch" target="_blank" rel="noopener" href="${esc(videoUrl(m.v))}">Қайталауды көру</a>` : ''}
      <a class="ablSecondary" target="_blank" rel="noopener" href="${esc(mapLink(state, m.r))}">2GIS · Аренаға бару</a>
      <button type="button" class="ablSecondary" id="shareBtn" aria-expanded="false" aria-controls="sharePanel">Бөлісу</button>
    </div>
    <div id="sharePanel" class="centMenu" hidden>
      <button type="button" class="ablSecondary" id="copyMatch">Сілтемені көшіру</button>
      <input id="matchLink" readonly aria-label="Матч сілтемесі" value="${esc(`${location.origin}${location.pathname}#match?r=${m.r}&j=${m.j}`)}">
      <a class="ablSecondary" target="_blank" rel="noopener" href="${esc(`https://wa.me/?text=${encodeURIComponent(`${m.a} – ${m.b} ${OFFICIAL_ORIGIN}/#match?r=${m.r}&j=${m.j}`)}`)}">WhatsApp</a>
      <output id="shareStatus" class="out" aria-live="polite"></output>
    </div>
    <div class="centerTabs" role="tablist">${tabs.map(([k, label], i) => `<button type="button" role="tab" id="matchTab-${k}" data-pane="${k}" aria-selected="${i === 0}" tabindex="${i === 0 ? 0 : -1}">${label}</button>`).join('')}</div>
    <div id="centerPane" class="centerSection" role="tabpanel"></div>
    <a class="source" target="_blank" rel="noopener" href="${esc(`${OFFICIAL_ORIGIN}/#match?r=${m.r}&j=${m.j}`)}">Ресми матч беті</a>`;

  const events = timeline(m);
  function pane(key) {
    $$('.centerTabs button', body).forEach(t => {
      const on = t.dataset.pane === key;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
    });
    const paneEl = $('#centerPane', body);
    paneEl.setAttribute('aria-labelledby', `matchTab-${key}`);
    if (key === 'overview') {
      if (!done) {
        paneEl.innerHTML = `<h2>Матч алдындағы ақпарат</h2><p>${esc(prettyDate(m.date))} · ${esc(m.s)} · Ozen Arena</p><p>Матч әлі басталған жоқ.</p>${m.sus.map(s => `<p class="centAlert">${esc(suspensionText(s))}</p>`).join('')}`;
      } else if (!events.length) {
        paneEl.innerHTML = '<h2>Матч оқиғалары</h2><p>Оқиғалар әлі жарияланбаған.</p>';
      } else {
        paneEl.innerHTML = `<h2>Матч оқиғалары</h2><ul class="events">${events.map(e => `<li><strong>${e.min == null ? '—' : `${e.min}′`}</strong><span class="eventDot ${esc(e.kind === 'goal' ? '' : e.kind)}"></span><span>${esc(e.text)}</span><small>${esc(e.team)}</small></li>`).join('')}</ul>`;
      }
    } else if (key === 'lineup') {
      paneEl.innerHTML = renderLineup(m, side);
      $$('[data-side]', paneEl).forEach(btn => btn.addEventListener('click', () => { side = btn.dataset.side; pane('lineup'); }));
    } else {
      paneEl.innerHTML = renderStats(m, events);
    }
  }
  pane('overview');
  $$('.centerTabs button', body).forEach(t => t.addEventListener('click', () => pane(t.dataset.pane)));
  $('#shareBtn', body).addEventListener('click', () => {
    const panel = $('#sharePanel', body);
    panel.hidden = !panel.hidden;
    $('#shareBtn', body).setAttribute('aria-expanded', String(!panel.hidden));
  });
  $('#copyMatch', body).addEventListener('click', async () => {
    const url = $('#matchLink', body).value;
    const out = $('#shareStatus', body);
    try {
      await navigator.clipboard.writeText(url);
      out.dataset.state = 'done';
      out.textContent = 'Сілтеме көшірілді.';
    } catch {
      out.dataset.state = 'error';
      out.textContent = 'Сілтемені қолмен көшіріңіз.';
    }
  });
  if (!$('#sheet').open) $('#sheet').showModal();
}

function renderLineup(match, team) {
  const shape = state.formations[team];
  const starters = (shape?.starters || []).map(i => squadPlayer(state.directory, state.rosters, team, i)).filter(Boolean);
  const bench = (shape?.bench || []).map(i => squadPlayer(state.directory, state.rosters, team, i)).filter(Boolean);
  const switcher = `<div class="lineupSwitch" role="group" aria-label="Командалар">${[match.a, match.b].map(t => `<button type="button" class="ablSecondary" data-side="${esc(t)}" aria-pressed="${team === t}">${esc(t)}</button>`).join('')}</div>`;
  if (starters.length !== 5) return `${switcher}<p>Құрам жарияланбаған.</p>`;
  const [gk, d, w1, w2, f] = starters;
  const chip = p => `<a class="piece" href="#player?id=${esc(p.id || '')}" data-player="${esc(p.id || '')}" data-team="${esc(team)}" data-slot-name="${esc(p.name)}">${p.avatar ? `<img alt="" src="${esc(avatarPath(p))}">` : `<span class="kit">${esc(p.number ?? '—')}</span>`}<span>${esc(p.display)}</span></a>`;
  const rows = [[f], [w1, w2], [d], [gk]].map(row => `<div class="lineRow">${row.filter(Boolean).map(chip).join('')}</div>`).join('');
  const board = `<svg class="pitchBg" viewBox="0 0 280 250" preserveAspectRatio="none" aria-hidden="true"><g fill="none" stroke="#cfe8ce" stroke-opacity=".5" stroke-width="1.4"><rect x="16" y="12" width="248" height="226" rx="6"/><path d="M16 125H264M100 12v34h80V12M100 238v-34h80v34"/><circle cx="140" cy="125" r="26"/></g></svg>`;
  return `<h2>Құрам · ${esc(shape.shape || '1-2-1')}</h2>${switcher}
    <p class="modelNote">Ресми сайттағы нөмірлерге негізделген үлгі. Осы матчтың расталған бастапқы құрамы емес.</p>
    <div class="lineLayout"><div class="linePitch">${board}${rows}</div>
    <div><h2>Қосалқы ойыншылар</h2><div class="benchItems">${bench.length ? bench.map(chip).join('') : '<p>Тізім нақтыланады.</p>'}</div></div></div>`;
}

function renderStats(match, events) {
  if (!match.score) return '<h2>Статистика</h2><p>Статистика матчтан кейін көрсетіледі.</p>';
  const rows = modeledStats(match);
  const yellow = (team) => events.filter(e => e.kind === 'card' && e.team === team).length;
  const line = (label, a, b, unit = '') => `<div class="centStat"><b>${a}${unit}</b><span>${esc(label)}</span><b>${b}${unit}</b></div>`;
  const bar = (a, b) => `<div class="modelBar" aria-hidden="true"><i style="flex:${a}"></i><i style="flex:${b}"></i></div>`;
  return `<h2>Тіркелген көрсеткіштер</h2>
    ${line('Голдар', match.score[0], match.score[1])}
    ${line('Тіркелген сары қағаздар', yellow(match.a), yellow(match.b))}
    <h2>Модельдік көрсеткіштер</h2>
    <p class="modelNote">${esc(MODEL_NOTE)}</p>
    ${rows.map(([label, a, b, unit]) => line(label, a, b, unit) + bar(a, b)).join('')}`;
}

function openCalendar(round) {
  const rounds = [...$('#roundSelect').options].map(o => Number(o.value));
  calendarRound = rounds.includes(round) ? round : rounds[rounds.length - 1];
  renderCalendar();
  if (!$('#fullSchedule').open) $('#fullSchedule').showModal();
}

function renderCalendar() {
  $('#roundSelect').value = String(calendarRound);
  const games = state.records[calendarRound] || [];
  const rounds = [...$('#roundSelect').options].map(o => Number(o.value));
  $('#priorRound').disabled = calendarRound === rounds[0];
  $('#nextRound').disabled = calendarRound === rounds[rounds.length - 1];
  $('#roundNote').textContent = `${prettyDate(games.find(g => g.date)?.date)} · ${games.length} матч`;
  $('#allGames').innerHTML = games.map(m => {
    const done = !!m.score;
    return `<button type="button" class="fullGame ${done ? 'done' : 'pending'}" data-open-match="${m.r}:${m.j}">
      <small class="state">${done ? 'Аяқталды' : 'Алдағы матч'}</small>
      <span class="clubs"><span>${badge(m.a, 'tiny')}${esc(m.a)}</span><span>${badge(m.b, 'tiny')}${esc(m.b)}</span></span>
      <b class="${done ? 'final' : 'kick'}">${esc(done ? m.score.join(':') : m.s)}</b>
      ${m.sus.map(s => `<small class="suspLine">${esc(suspensionText(s))}</small>`).join('')}
    </button>`;
  }).join('');
}

function openRank(mode, params = new URLSearchParams()) {
  rankMode = mode === 'scorers' || mode === 'roster' ? mode : 'standings';
  if (params.get('t') && state.names.includes(params.get('t'))) rankTeam = params.get('t');
  rankQuery = params.get('q') || '';
  renderRank();
  if (!$('#rankDialog').open) $('#rankDialog').showModal();
}

function renderRank() {
  $$('#rankTabs button').forEach(btn => {
    const on = btn.dataset.pane === rankMode;
    btn.setAttribute('aria-selected', String(on));
    btn.tabIndex = on ? 0 : -1;
  });
  const title = rankMode === 'standings' ? 'Турнирлік кесте' : rankMode === 'scorers' ? 'Үздік 15 сұрмерген' : 'Команда құрамы';
  $('#rankIntro').innerHTML = `<h3>${title}</h3><span>${state.completedRound}-турдан кейін</span>`;
  const tools = $('#rankTools');
  if (rankMode === 'standings') {
    tools.innerHTML = `<button type="button" class="ablSecondary" id="statsCols" aria-expanded="${rankWide}">${rankWide ? 'Негізгі бағандар' : 'Барлық бағандар'}</button>`;
    $('#statsCols').addEventListener('click', () => { rankWide = !rankWide; renderRank(); $('#statsCols').focus(); });
  } else {
    const teamSelect = rankMode === 'roster' ? `<label for="rankTeam">Команда</label><select id="rankTeam">${state.names.map(t => `<option ${t === rankTeam ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>` : '';
    tools.innerHTML = `${teamSelect}<input id="rankSearch" type="search" aria-label="Ойыншыны іздеу" placeholder="Аты немесе нөмірі" value="${esc(rankQuery)}"><output id="rankCount" aria-live="polite"></output>`;
    $('#rankSearch').addEventListener('input', (e) => { rankQuery = e.target.value; renderRankRows(); });
    if (rankMode === 'roster') $('#rankTeam').addEventListener('change', (e) => { rankTeam = e.target.value; renderRankRows(); });
  }
  renderRankRows();
}

function table(head, rows, wide) {
  return `<div class="rankTableBox" tabindex="0"><table class="abTable ${wide ? 'wide' : ''}"><thead><tr>${head.map(([t, c]) => `<th scope="col" class="${c || ''}">${t}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
}

function renderRankRows() {
  const box = $('#rankRows');
  const q = rankQuery.toLocaleLowerCase('kk').trim();
  if (rankMode === 'standings') {
    const ties = tiedClubs(state.standings);
    const note = ties.length ? `<p class="tieNote">Тең ұпай: ${ties.map(t => `${t.names.join(' және ')} — ${t.pts}`).join('; ')}.</p>` : '';
    const head = rankWide
      ? [['№', 'rankcol'], ['Команда', 'teamcol'], ['О', ''], ['Ж', ''], ['Т', ''], ['Же', ''], ['Гол', ''], ['±', ''], ['СҚ', ''], ['ҚҚ', ''], ['Ұпай', 'pts']]
      : [['№', 'rankcol'], ['Команда', 'teamcol'], ['О', ''], ['±', ''], ['Ұпай', 'pts']];
    const pick = rankWide ? [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10] : [0, 1, 2, 7, 10];
    const rows = state.standings.map(row => `<tr>${pick.map(j => {
      if (j === 0) return `<td class="rankcol">${esc(row[j])}</td>`;
      if (j === 1) return `<td class="teamcol"><button type="button" class="rowteam" data-team="${esc(row[1])}">${badge(row[1], 'tiny')}<span>${esc(row[1])}</span></button></td>`;
      return `<td class="${j === 10 ? 'pts' : ''}">${esc(row[j])}</td>`;
    }).join('')}</tr>`);
    box.innerHTML = note + table(head, rows, rankWide);
    $$('[data-team]', box).forEach(btn => btn.addEventListener('click', () => {
      rankTeam = btn.dataset.team;
      rankQuery = '';
      go('roster', { t: rankTeam }, { replace: true, stay: true });
    }));
    return;
  }
  const search = (name, number, recorded) => !q || String(name).toLocaleLowerCase('kk').includes(q) || String(recorded || '').toLocaleLowerCase('kk').includes(q) || String(number ?? '') === q;
  if (rankMode === 'scorers') {
    const list = state.scorers.filter(s => search(s[1], s[3])).slice(0, 15);
    $('#rankCount').textContent = `${list.length} ойыншы`;
    if (!list.length) { box.innerHTML = '<div class="rankEmpty">Ойыншы табылмады.</div>'; return; }
    const head = [['№', 'rankcol'], ['Ойыншы', 'teamcol'], ['Клуб', ''], ['Жейде', ''], ['Гол', 'pts']];
    const rows = list.map(s => {
      const profile = findRecordedPlayer(state.directory, state.rosters, s[2], s[1], s[3]);
      const id = profile?.id || '';
      return `<tr><td class="rankcol">${esc(s[0])}</td><td class="teamcol"><a class="rowperson" href="#player?id=${esc(id)}" data-player="${esc(id)}" data-team="${esc(s[2])}" data-name="${esc(s[1])}" data-number="${esc(s[3])}">${face(profile)}<span>${esc(s[1])}</span></a></td><td class="badgecell"><span role="img" aria-label="${esc(s[2])}">${badge(s[2], 'tiny')}</span></td><td>${esc(s[3])}</td><td class="pts">${esc(s[4])}</td></tr>`;
    });
    box.innerHTML = table(head, rows, false);
  } else {
    const list = (state.rosters[rankTeam] || []).map((p, i) => squadPlayer(state.directory, state.rosters, rankTeam, i)).filter(p => p && search(p.display, p.number, p.name));
    $('#rankCount').textContent = `${list.length} ойыншы`;
    if (!list.length) { box.innerHTML = '<div class="rankEmpty">Ойыншы табылмады.</div>'; return; }
    const head = [['Жейде', 'rankcol'], ['Ойыншы', 'teamcol'], ['Позиция', '']];
    const rows = list.map(p => `<tr><td class="rankcol">${esc(p.number ?? '—')}</td><td class="teamcol"><a class="rowperson" href="#player?id=${esc(p.id || '')}" data-player="${esc(p.id || '')}" data-team="${esc(rankTeam)}" data-name="${esc(p.name)}" data-number="${esc(p.number ?? '')}">${face(p)}<span>${esc(p.display)}${p.captain ? ' · C' : ''}</span></a></td><td>${esc(POSITIONS[p.position] || p.position || '—')}</td></tr>`);
    box.innerHTML = table(head, rows, false);
  }
}

function openFeature(page, pane) {
  featurePage = page === 'market' ? 'market' : 'journal';
  featurePane = pane;
  renderFeature();
  if (!$('#featureDialog').open) $('#featureDialog').showModal();
}

function renderFeature() {
  const pages = featurePage === 'journal'
    ? [['report', 'Тур шолуы'], ['videos', 'Бейне']]
    : [['player', 'Команда іздеу'], ['team', 'Ойыншы іздеу'], ['official', 'Ресми ауысымдар']];
  if (!pages.some(([k]) => k === featurePane)) featurePane = pages[0][0];
  $('#featureTitle').textContent = featurePage === 'journal' ? 'Лига журналы' : 'Трансфер нарығы';
  $('#featureTabs').innerHTML = pages.map(([k, label]) => `<button type="button" role="tab" id="feature-tab-${k}" data-ft="${k}" aria-selected="${k === featurePane}" tabindex="${k === featurePane ? 0 : -1}">${label}</button>`).join('');
  $$('#featureTabs button').forEach(btn => btn.addEventListener('click', () => {
    const route = featurePage === 'journal' ? 'journal' : 'transfer';
    go(route, { v: btn.dataset.ft }, { replace: true, stay: true });
  }));
  const pane = $('#featurePane');
  pane.setAttribute('aria-labelledby', `feature-tab-${featurePane}`);
  if (featurePane === 'report') pane.innerHTML = journalReport();
  else if (featurePane === 'videos') pane.innerHTML = videoList();
  else if (featurePane === 'official') pane.innerHTML = officialMoves();
  else pane.innerHTML = marketCards(featurePane);
  $$('[data-open-match]', pane).forEach(el => el.addEventListener('click', (event) => {
    event.preventDefault();
    const [r, j] = el.dataset.openMatch.split(':').map(Number);
    go('match', { r, j });
  }));
}

function journalReport() {
  const facts = roundFacts(state.records, state.completedRound);
  const games = state.records[state.completedRound] || [];
  const five = state.bestLineup;
  const spot = (p, extra) => `<div>${badge(p.team, 'tiny')}<strong>${esc(p.name)}</strong><small>${esc(p.team)} · №${esc(p.number)} · ${esc(extra)}</small></div>`;
  const lineup = five?.keeper && five.outfield?.length === 4
    ? `<h3>${esc(five.round)}-тур · аптаның үздік құрамы</h3><div class="weekFive">${five.outfield.map(p => spot(p, `${p.goals} гол`)).join('')}${spot(five.keeper, `қақпашы · ${five.keeper.saves} сейв`)}</div>`
    : '';
  return `<article class="editorCover">
      <p class="kicker" style="color:#d7f58a">АЛАҢ ШЕЖІРЕСІ</p>
      <h3>${state.completedRound}-тур: бес матчтың қорытындысы</h3>
      <p class="magStats">${facts.matches} матч · ${facts.goals} гол · ${facts.yellows} сары қағаз</p>
      <p>${esc(prettyDate(facts.date))} · BIRLIK LIGA 2026 · Ozen Arena</p>
    </article>
    <div class="storyGrid">${games.map(m => `<button type="button" class="storyCard" data-open-match="${m.r}:${m.j}"><div class="pad"><strong>${esc(m.a)} ${esc(m.score.join(':'))} ${esc(m.b)}</strong><br><small>${m.r}-тур</small></div></button>`).join('')}</div>
    ${lineup}
    <p><img class="poster" src="assets/social/r11-ersin.jpg" alt="ZERDELI · №11 Ерсін"></p>
    <p><a class="ablPrimary" target="_blank" rel="noopener" href="${esc(YT_CHANNEL)}">YouTube арнасы</a></p>`;
}

function videoList() {
  const items = state.matchVideos.slice().reverse();
  return `<div class="vids">${items.map(v => {
    const href = videoUrl(v);
    return `<article class="vidCard"><a class="vidCover" href="${esc(href)}" target="_blank" rel="noopener">
        ${badge(v.teams[0], 'tiny')}<span class="playMark" aria-hidden="true">▶</span>${badge(v.teams[1], 'tiny')}
      </a><div class="pad"><strong>${esc(v.teams.join(' — '))}</strong><br><small>${v.round}-тур</small>
      <p><a class="ablPrimary" target="_blank" rel="noopener" href="${esc(href)}">Қайталауды көру</a></p></div></article>`;
  }).join('')}</div>`;
}

function marketCards(kind) {
  const seekingPlayer = kind === 'player';
  const apiKind = seekingPlayer ? 'players' : 'teams';
  const real = (state.market.entries || []).filter(r => r.kind === apiKind && r.state !== 'withdrawn');
  const cards = real.length ? real.map(r => ({
    title: r.name,
    position: r.position || '',
    desc: r.description || '',
    sample: false,
    contact: state.market.signedIn ? r.contact : ''
  })) : (seekingPlayer
    ? [{ title: 'Команда іздеймін', position: 'Қақпашы', desc: 'Ойыншы өз позициясын және ойнауға ыңғайлы уақытын көрсетеді.', sample: true }, { title: 'Команда іздеймін', position: 'Қорғаушы', desc: 'Команда ұсынысын қарастыруға дайын ойыншы.', sample: true }]
    : [{ title: 'Құрамаға ойыншы керек', position: 'Жартылай қорғаушы', desc: 'Команда іздеп отырған позициясын көрсетеді.', sample: true }, { title: 'Құрамаға ойыншы керек', position: 'Шабуылшы', desc: 'Команда талаптары мен жаттығу уақытын сипаттайды.', sample: true }]);
  return `<p class="marketIntro">${real.length ? 'Жарияланған хабарландырулар. Баға көрсетілмейді.' : 'Көрсетілім. Ресми жазба емес. Баға көрсетілмейді.'} Байланыс тек кірген пайдаланушыға ашылады.</p>
    <div class="marketDeck">${cards.map(c => `<article class="marketCard"><small>${c.sample ? 'КӨРСЕТІЛІМ' : 'ЖАРИЯЛАНДЫ'}</small><h3>${esc(c.title)}</h3>${c.position ? `<span class="marketPill">${esc(c.position)}</span>` : ''}<p>${esc(c.desc)}</p>${c.contact ? `<p>Байланыс · ${esc(c.contact)}</p>` : ''}</article>`).join('')}</div>
    <p><a class="ablSecondary" target="_blank" rel="noopener" href="${OFFICIAL_ORIGIN}/market.html">Ресми нарық</a></p>`;
}

function officialMoves() {
  const rows = state.transfer.map(x => {
    const fee = feeLine(x);
    const from = x.from || 'Жаңа ойыншы';
    const to = x.to || 'Командадан кетті';
    return `<article class="marketCard"><h3>${esc(x.name)}</h3><p>${x.from ? badge(x.from, 'tiny') : ''}${esc(from)} → ${x.to ? badge(x.to, 'tiny') : ''}${esc(to)}</p>${fee ? `<p class="fee">${esc(fee)}</p>` : ''}</article>`;
  }).join('');
  return `<p class="marketIntro">Лига бекіткен ауысымдар мен қосылған ойыншылар. Трансфер құны тек расталған клуб аралық ауысымда.</p><div class="marketDeck">${rows}</div>`;
}

function openPlayer(params) {
  const id = params.get('id');
  let profile = id ? state.directory.find(p => p.id === id) : null;
  if (!profile && params.get('t')) {
    profile = findRecordedPlayer(state.directory, state.rosters, params.get('t'), params.get('p') || params.get('name'), params.get('n') || params.get('number'));
  }
  const team = profile?.team || params.get('t') || '';
  const name = displayName(profile) || params.get('p') || params.get('name') || 'Ойыншы';
  const goals = state.scorers.filter(s => {
    const found = findRecordedPlayer(state.directory, state.rosters, s[2], s[1], s[3]);
    return (profile && found?.id === profile.id) || (!profile && s[1] === name && s[2] === team);
  }).reduce((sum, s) => sum + Number(s[4] || 0), 0);
  $('#playerTitle').textContent = name;
  const official = new URLSearchParams();
  if (team) official.set('t', team);
  official.set('p', profile?.name || name);
  if (profile?.number != null) official.set('n', profile.number);
  if (profile?.id) official.set('id', profile.id);
  $('#playerBody').innerHTML = `<div class="playerCard">${profile?.avatar ? `<img class="portrait" alt="" src="${esc(avatarPath(profile))}">` : `<span class="face lg">${PERSON}</span>`}
    <div>${team ? badge(team, 'tiny') : ''}<strong>${esc(team)}</strong>
    <p>№${esc(profile?.number ?? '—')} · ${esc(POSITIONS[profile?.position] || 'Позиция нақтыланады')}</p>
    <p>Гол: ${goals}</p>
    <p><a class="ablSecondary" target="_blank" rel="noopener" href="${esc(`${OFFICIAL_ORIGIN}/#player?${official}`)}">Ресми ойыншы беті</a></p></div></div>`;
  if (!$('#playerDialog').open) $('#playerDialog').showModal();
}

function openActions() {
  renderActionLab();
  if (!$('#actionLab').open) $('#actionLab').showModal();
}

function renderActionLab() {
  for (const t of demoTimers) clearTimeout(t);
  demoTimers.clear();
  const demos = [
    { key: 'login', title: 'Кіру', desc: 'Email коды осы беттен жіберілмейді.', ready: true, button: 'Код алу', busy: 'Код сұралуда…', done: 'Үлгі аяқталды', success: 'Сұрау сәтті өтті деген күй. Нақты код жіберілген жоқ.' },
    { key: 'publish', title: 'Хабарландыру', desc: 'Жариялау өндіріске кетпейді.', ready: false, button: 'Жариялау', busy: 'Дайындалуда…', done: 'Үлгі аяқталды', success: 'Жарияланды деген күй. Нақты жазба жасалған жоқ.' }
  ];
  $('#labGrid').innerHTML = demos.map(x => `<section class="labCard" data-demo="${x.key}"><h3>${esc(x.title)}</h3><p>${esc(x.desc)}</p>
    <div class="labChecks"><label><input type="checkbox" data-ready ${x.ready ? 'checked' : ''}> Дайын</label><label><input type="checkbox" data-error> Қате үлгісі</label></div>
    <button type="button" class="ablPrimary" data-submit>${esc(x.button)}</button>
    <button type="button" class="ablSecondary" data-reset>Қайталау</button>
    <output class="out" aria-live="polite"></output></section>`).join('');
  for (const x of demos) {
    const shell = $(`.labCard[data-demo="${x.key}"]`);
    const ready = $('[data-ready]', shell);
    const fail = $('[data-error]', shell);
    const submit = $('[data-submit]', shell);
    const reset = $('[data-reset]', shell);
    const out = $('output', shell);
    let phase = 'idle';
    let timer = 0;
    const set = (next, msg = '') => {
      phase = next;
      submit.dataset.state = next;
      submit.setAttribute('aria-busy', String(next === 'busy'));
      submit.disabled = !ready.checked || next === 'busy' || next === 'done';
      ready.disabled = fail.disabled = next === 'busy';
      submit.innerHTML = next === 'busy' ? `<span class="ablSpin" aria-hidden="true"></span>${esc(x.busy)}` : next === 'done' ? `✓ ${esc(x.done)}` : esc(x.button);
      out.dataset.state = next === 'done' ? 'success' : next;
      out.textContent = msg || (ready.checked ? 'Дайын. Нақты дерек жіберілмейді.' : 'Қажетті деректі белгілеңіз.');
    };
    ready.addEventListener('change', () => set('idle'));
    fail.addEventListener('change', () => set('idle'));
    reset.addEventListener('click', () => {
      clearTimeout(timer);
      demoTimers.delete(timer);
      ready.checked = x.ready;
      fail.checked = false;
      set('idle');
    });
    submit.addEventListener('click', () => {
      if (!ready.checked || phase === 'busy' || phase === 'done') return;
      set('busy', 'Үлгі орындалуда.');
      timer = setTimeout(() => {
        demoTimers.delete(timer);
        if (fail.checked) set('error', 'Үлгі қатесі. Қайта көріңіз.');
        else set('done', x.success);
      }, 700);
      demoTimers.add(timer);
    });
    set('idle');
  }
}

function bind() {
  document.addEventListener('click', (event) => {
    const routeEl = event.target.closest('[data-route]');
    if (routeEl && routeEl.dataset.route) {
      event.preventDefault();
      const name = routeEl.dataset.route;
      if (name === 'home') go('home');
      else if (name === 'fixtures') go('fixtures', { r: calendarRound });
      else go(name);
      return;
    }
    const matchEl = event.target.closest('[data-open-match]');
    if (matchEl?.dataset.openMatch) {
      const [r, j] = matchEl.dataset.openMatch.split(':').map(Number);
      go('match', { r, j });
      return;
    }
    const playerEl = event.target.closest('[data-player]');
    if (playerEl && event.target.closest('#centerPane, #rankRows, .benchItems, .linePitch')) {
      event.preventDefault();
      go('player', { id: playerEl.dataset.player || '', t: playerEl.dataset.team || '', p: playerEl.dataset.name || playerEl.dataset.slotName || '', n: playerEl.dataset.number || '' });
      return;
    }
    if (event.target.closest('[data-close]')) {
      event.preventDefault();
      requestClose();
    }
    const dot = event.target.closest('[data-dot]');
    if (dot && swiper) swiper.slideTo(Number(dot.dataset.dot));
  });
  $('#deckPrev').addEventListener('click', () => swiper?.slidePrev());
  $('#deckNext').addEventListener('click', () => swiper?.slideNext());
  $('#tabNext').addEventListener('click', () => { scheduleMode = 'next'; renderList(); });
  $('#tabPrev').addEventListener('click', () => { scheduleMode = 'prev'; renderList(); });
  $('#scheduleMode').addEventListener('keydown', (event) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    scheduleMode = (event.key === 'End' || event.key === 'ArrowRight') ? 'prev' : 'next';
    if (event.key === 'ArrowLeft') scheduleMode = 'next';
    if (event.key === 'ArrowRight') scheduleMode = 'prev';
    renderList();
    $(scheduleMode === 'prev' ? '#tabPrev' : '#tabNext').focus();
  });
  $('.deck').addEventListener('keydown', (event) => {
    if (event.key === 'ArrowLeft') { event.preventDefault(); swiper?.slidePrev(); }
    if (event.key === 'ArrowRight') { event.preventDefault(); swiper?.slideNext(); }
  });
  $('#roundSelect').addEventListener('change', (event) => {
    calendarRound = Number(event.target.value);
    renderCalendar();
    history.replaceState({ abl: 'dialog', name: 'fixtures' }, '', hashFor('fixtures', { r: calendarRound }));
  });
  $('#priorRound').addEventListener('click', () => { calendarRound -= 1; renderCalendar(); });
  $('#nextRound').addEventListener('click', () => { calendarRound += 1; renderCalendar(); });
  $$('#rankTabs button').forEach(btn => btn.addEventListener('click', () => {
    rankQuery = '';
    const pane = btn.dataset.pane;
    go(pane === 'standings' ? 'standings' : pane === 'scorers' ? 'scorers' : 'roster', pane === 'roster' ? { t: rankTeam } : {}, { replace: true, stay: true });
  }));
  $('#installOpen').addEventListener('click', () => go('install'));
  $$('dialog').forEach(d => {
    d.addEventListener('click', (event) => { if (event.target === d) requestClose(); });
    d.addEventListener('cancel', (event) => {
      event.preventDefault();
      requestClose();
    });
  });
  window.addEventListener('popstate', () => {
    const { name, params } = readHash();
    applyRoute(name, params);
  });
  window.addEventListener('hashchange', () => {
    const { name, params } = readHash();
    history.replaceState((!name || name === 'home') ? { abl: 'page' } : { abl: 'dialog', name }, '');
    applyRoute(name, params);
  });
}

async function loadBundle() {
  const get = async (url) => {
    const response = await fetch(url, { cache: 'no-store' });
    if (!response.ok) throw new Error(url);
    const data = await response.json();
    return { data, source: response.headers.get('X-ABL-Data-Source') || '' };
  };
  const [league, calendar, movements, engagement, profiles, market] = await Promise.all([
    get('/data.json'),
    get('/api/players/schedule'),
    get('/api/players/transactions'),
    get('/engagement.json'),
    get('/api/players/public'),
    get('/api/players/market').catch(() => ({ data: { signedIn: false, entries: [], teams: [] }, source: '' }))
  ]);
  state = assemble({
    league: league.data,
    calendar: calendar.data,
    movements: movements.data,
    engagement: engagement.data,
    profiles: profiles.data,
    market: market.data
  });
  state.dataSource = league.source || (state.fixture ? 'fixture' : 'live');
  return state;
}

function showError(message) {
  $('#status').hidden = false;
  $('#status').dataset.state = 'error';
  $('#status').innerHTML = `${esc(message)} <button type="button" class="ablPrimary" id="retry">Қайта көру</button>`;
  $('#app').hidden = true;
  $('#retry').addEventListener('click', () => boot());
}

async function boot() {
  $('#status').hidden = false;
  $('#status').dataset.state = 'busy';
  $('#status').textContent = 'Жүктелуде…';
  try {
    await loadBundle();
    renderHome();
    $('#status').hidden = true;
    $('#app').hidden = false;
    document.body.dataset.ready = '1';
    document.body.dataset.source = state.dataSource;
    const note = state.dataSource === 'fixture'
      ? 'Деректер: жергілікті алдын ала көшірме'
      : 'Деректер: astanabl.kz жария интерфейсі';
    $('#dataNote').textContent = `${note} · ${state.updatedAt}`;
    const route = readHash();
    if (route.name && route.name !== 'home') {
      const hash = location.hash;
      history.replaceState({ abl: 'page' }, '', `${location.pathname}${location.search}#home`);
      history.pushState({ abl: 'dialog', name: route.name }, '', hash);
      applyRoute(route.name, route.params);
    } else {
      history.replaceState({ abl: 'page' }, '', `${location.pathname}${location.search}#home`);
      setNav('home');
    }
  } catch (error) {
    console.error(error);
    showError('Лига деректері жүктелмеді.');
  }
}

bind();
boot();

document.documentElement.lang = 'kk';
