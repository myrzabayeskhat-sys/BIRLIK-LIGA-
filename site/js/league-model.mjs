/**
 * Public BIRLIK LIGA data assembly.
 * The modeled-stat formula is the one shipped on astanabl.kz (FNV-1a + the same offsets).
 * Values are not re-tuned. They stay labeled as modeled, separate from recorded events.
 */

export const MAP_2GIS = 'https://2gis.kz/astana/geo/70000001085680339';
export const YT_CHANNEL = 'https://www.youtube.com/@posttrue600';
export const IG = 'https://www.instagram.com/birlik_liga?obrf=bDk3dXhncHc0enpu';
export const OFFICIAL_ORIGIN = 'https://astanabl.kz';
export const MODEL_NOTE = 'Модельдік көрсеткіштер. Ресми сайттағы қолданыстағы модель. Нақты өлшеу емес.';

export const MONTHS = ['қаңтар', 'ақпан', 'наурыз', 'сәуір', 'мамыр', 'маусым', 'шілде', 'тамыз', 'қыркүйек', 'қазан', 'қараша', 'желтоқсан'];

export const POSITIONS = {
  GK: 'Қақпашы',
  DF: 'Қорғаушы',
  MF: 'Жартылай қорғаушы',
  FW: 'Шабуылшы',
  UNSPECIFIED: '—'
};

const KICKOFFS = ['21:00', '21:35', '22:10', '22:45', '23:20', '23:55'];

export function simulation(seed) {
  let n = 2166136261;
  for (const c of seed) n = Math.imul(n ^ c.charCodeAt(0), 16777619);
  return (n >>> 0) / 4294967295;
}

export function modeledStats(match) {
  const x = simulation(`${match.r}|${match.a}|${match.b}`);
  const z = 35 + Math.floor(x * 31);
  const score = match.score;
  return [
    ['Допты иелену', z, 100 - z, '%'],
    ['Соққылар', score[0] + 7 + Math.floor(x * 9), score[1] + 8 + Math.floor((1 - x) * 8), ''],
    ['Қақпаға соққылар', score[0] + 3, score[1] + 4, ''],
    ['Бұрыштық', 2 + Math.floor(x * 6), 2 + Math.floor((1 - x) * 6), ''],
    ['Пас дәлдігі', 70 + Math.floor(x * 20), 70 + Math.floor((1 - x) * 20), '%']
  ];
}

export function prettyDate(s) {
  if (!/^\d{4}-\d\d-\d\d$/.test(s || '')) return 'Күні нақтыланады';
  const [, m, d] = s.split('-').map(Number);
  return `${d} ${MONTHS[m - 1]}`;
}

export function formatMoney(n) {
  return String(Math.trunc(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

/** Confirmed club-to-club transfers only. No “virtual” wording, value unchanged. */
export function feeLine(entry) {
  if (!entry || entry.type !== 'transfer') return null;
  const fee = entry.simulatedContract && entry.simulatedContract.transferFee;
  if (typeof fee !== 'number' || !Number.isFinite(fee)) return null;
  const currency = entry.simulatedContract.currency || 'USD';
  return `Трансфер құны: ${formatMoney(fee)} ${currency}`;
}

function cleanPart(value) {
  return String(value ?? '').trim();
}

function knownSurname(s) {
  if (/^\p{Lu}\.$/u.test(s)) return true;
  return /^\p{L}{2,}$/u.test(s);
}

function surnameInitial(s) {
  if (/^\p{Lu}\.$/u.test(s)) return s;
  const ch = Array.from(s)[0];
  return `${ch.toLocaleUpperCase('kk')}.`;
}

/**
 * «Аты + тегінің бас әрпі.» only when given name and surname are both known fields.
 * A published single name, or a name that already includes an initial, is left as recorded.
 */
export function displayName(person) {
  if (!person) return '';
  const given = cleanPart(person.givenName || person.given);
  const surname = cleanPart(person.surname || person.familyName);
  if (given && surname && knownSurname(surname)) return `${given} ${surnameInitial(surname)}`;
  return person.name || given || '';
}

export function videoUrl(video) {
  if (video?.url && /youtu(\.be|be\.com)/.test(video.url)) return video.url;
  if (video?.videoId && /^[A-Za-z0-9_-]{11}$/.test(video.videoId)) return `https://youtu.be/${video.videoId}`;
  return '';
}

export function avatarPath(profile) {
  const key = profile?.avatar;
  if (!/^[0-9a-f-]{36}$/i.test(key || '')) return '';
  return `/api/players/avatar/${key}`;
}

export function findRecordedPlayer(directory, rosters, team, name, number, id) {
  if (id) return directory.find(p => p.id === id) || null;
  if (number == null || !team) return null;
  const matches = [];
  (rosters[team] || []).forEach((p, i) => {
    if (p.name === name && String(p.number) === String(number)) {
      const prof = directory.find(d => d.baselineTeam === team && d.baselineSlot === i);
      if (prof) matches.push(prof);
    }
  });
  return matches.length === 1 ? matches[0] : null;
}

export function buildRecords(D) {
  const records = [];
  let idx = 0;
  const completed = D.completedRound;
  D.rounds.forEach((pairs, i) => {
    const r = i + 1;
    const part = D.games.slice(idx, idx + pairs.length);
    idx += pairs.length;
    const official = (D.schedule || []).find(x => x.round === r);
    records[r] = pairs.map((p, j) => {
      const [a, b] = [...p].map(c => D.names[c.charCodeAt(0) - 65]);
      const n = part.findIndex(g => g.slice(0, 2).includes(a) && g.slice(0, 2).includes(b));
      const g = n < 0 ? null : part[n];
      const reverse = !!g && g[0] !== a;
      const raw = g ? D.events[String(r)]?.slice(n * 2, n * 2 + 2) : null;
      const sus = (D.suspensions || []).filter(x => x.round === r && [a, b].includes(x.team) && [a, b].includes(x.opponent));
      const v = (D.matchVideos || []).find(x => x.round === r && x.teams.includes(a) && x.teams.includes(b));
      return {
        r,
        j,
        a,
        b,
        score: g ? (reverse ? [g[3], g[2]] : [g[2], g[3]]) : null,
        e: reverse ? raw?.slice().reverse() : raw,
        s: official?.starts?.[j] || D.roundSchedules?.[r]?.starts?.[j] || D.roundSchedules?.[String(r)]?.starts?.[j] || (r <= completed ? KICKOFFS[j] : '—'),
        sus,
        v,
        date: official?.date || (r === completed ? D.updatedAt : '')
      };
    });
  });
  return records;
}

export function timeline(match) {
  if (!match?.score || !match.e) return [];
  const items = [];
  match.e.forEach((lines, side) => {
    const team = side ? match.b : match.a;
    for (const raw of lines || []) {
      const line = String(raw);
      const mins = [...line.matchAll(/(\d+)′/g)].map(m => Number(m[1]));
      const own = /автогол/i.test(line);
      const red = !own && (line.includes('🟥') || /қызыл қағаз/i.test(line));
      const card = !own && !red && (line.includes('🟨') || /сары қағаз/i.test(line));
      const goal = !own && !red && !card && (line.includes('⚽') || /гол/i.test(line));
      const kind = own ? 'own' : red ? 'red' : card ? 'card' : goal ? 'goal' : 'note';
      let text = line.replace(/^[⚽🟨🟥]\s*/, '').replace(/\s*·\s*\d+′/g, '').trim();
      if (own) {
        const bits = text.split('·').map(s => s.trim()).filter(Boolean);
        const name = bits.find(b => /#\d+/.test(b)) || '';
        text = name ? `Автогол · ${name}` : 'Автогол';
      }
      for (const min of (mins.length ? mins : [null])) items.push({ min, kind, text, team });
    }
  });
  items.sort((a, b) => (a.min ?? 999) - (b.min ?? 999));
  return items;
}

export function roundFacts(records, round) {
  const ms = records[round] || [];
  let goals = 0;
  let yellows = 0;
  for (const m of ms) {
    if (m.score) goals += Number(m.score[0]) + Number(m.score[1]);
    yellows += timeline(m).filter(e => e.kind === 'card').length;
  }
  return { matches: ms.length, goals, yellows, date: ms.find(m => m.date)?.date || '' };
}

export function tiedClubs(standings) {
  const groups = new Map();
  for (const row of standings) {
    const pts = row[10];
    if (!groups.has(pts)) groups.set(pts, []);
    groups.get(pts).push(row[1]);
  }
  return [...groups.entries()].filter(([, names]) => names.length > 1).map(([pts, names]) => ({ pts, names }));
}

export function squadPlayer(directory, rosters, team, index) {
  const raw = rosters[team]?.[index];
  if (!raw) return null;
  const profile = directory.find(d => d.baselineTeam === team && d.baselineSlot === index)
    || directory.find(d => d.team === team && d.name === raw.name && String(d.number ?? '') === String(raw.number ?? ''));
  return {
    ...raw,
    id: profile?.id,
    avatar: profile?.avatar || '',
    captain: !!profile?.captain,
    position: profile?.position || raw.position || '',
    team,
    display: displayName(profile ? { ...profile, name: profile.name || raw.name } : raw)
  };
}

export function assemble({ league, calendar, movements, engagement, profiles, market }) {
  const events = {};
  for (const [key, value] of Object.entries(league)) {
    const found = /^round(\d+)Events$/.exec(key);
    if (found) events[found[1]] = value;
  }
  const rosters = Object.fromEntries(league.names.map(name => [name, league.rosters[name].players.map(p => ({ ...p }))]));
  const directory = (profiles.players || []).map(p => ({ ...p }));
  const D = {
    names: league.names,
    rounds: league.rounds,
    games: league.games,
    events,
    schedule: calendar.schedules || [],
    roundSchedules: league.roundSchedules || {},
    suspensions: league.suspensions || [],
    matchVideos: league.matchVideos || [],
    completedRound: league.completedRound,
    updatedAt: league.updatedAt,
    standings: league.standings,
    scorers: league.scorers,
    formations: league.formations || {},
    roundVenues: league.roundVenues || {}
  };
  const records = buildRecords(D);
  const transfer = [...(movements.entries || []), ...(league.transferUpdates?.entries || [])].filter(x => x.type !== 'departure');
  return {
    ...D,
    rosters,
    directory,
    transfer,
    market: {
      signedIn: !!market?.signedIn,
      reviewer: !!market?.reviewer,
      teams: market?.teams || [],
      entries: market?.entries || []
    },
    bestLineup: engagement?.bestLineup || null,
    records,
    fixture: !!(league._previewFixture || calendar._previewFixture)
  };
}

export function mapLink(state, round) {
  const venue = state.roundVenues?.[String(round)] || state.roundVenues?.[round];
  const href = venue?.twoGis;
  if (typeof href === 'string' && href.startsWith('https://2gis.kz/')) return href;
  return MAP_2GIS;
}
