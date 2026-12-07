import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { assemble, displayName, feeLine, modeledStats, roundFacts, timeline } from '../site/js/league-model.mjs';

function load(name) {
  return JSON.parse(readFileSync(new URL(`../fixtures/${name}`, import.meta.url)));
}

const state = assemble({
  league: load('data.json'),
  calendar: load('schedule.json'),
  movements: load('transactions.json'),
  engagement: load('engagement.json'),
  profiles: load('players.json'),
  market: load('market.json')
});

test('standings stay the published nine-team table', () => {
  assert.equal(state.standings.length, 9);
  assert.deepEqual(state.standings.map(r => [r[1], r[10]]), [
    ['SAUR', 29], ['TURAN', 25], ['DOSTAR', 25], ['ESIL', 20], ['MUZTAU', 20],
    ['JEBE', 12], ['QOSSHY', 11], ['ULINGIR', 10], ['ZERDELI', 9]
  ]);
  assert.equal(state.standings[1][0], 2);
  assert.equal(state.standings[2][0], 3);
});

test('round 11 scores and round 12 kickoffs', () => {
  const r11 = state.records[11].map(m => [m.a, m.score.join(':'), m.b]);
  assert.deepEqual(r11, [
    ['QOSSHY', '0:1', 'ESIL'],
    ['ZERDELI', '1:7', 'TURAN'],
    ['MUZTAU', '2:4', 'DOSTAR'],
    ['JEBE', '1:4', 'SAUR'],
    ['ZERDELI', '5:3', 'ULINGIR']
  ]);
  const r12 = state.records[12].map(m => [m.a, m.s, m.b]);
  assert.deepEqual(r12, [
    ['ZERDELI', '21:00', 'SAUR'],
    ['TURAN', '21:35', 'ESIL'],
    ['QOSSHY', '22:10', 'MUZTAU'],
    ['DOSTAR', '22:45', 'ULINGIR'],
    ['JEBE', '23:20', 'ESIL']
  ]);
  const suspended = state.records[12].find(m => m.a === 'DOSTAR' && m.b === 'ULINGIR');
  assert.equal(suspended.sus[0].player, 'Болат');
  assert.equal(suspended.sus[0].number, 7);
});

test('SAUR 3:4 ESIL modeled stats are unchanged', () => {
  const match = state.records[10].find(m => m.a === 'SAUR' && m.b === 'ESIL');
  assert.deepEqual(match.score, [3, 4]);
  const rows = modeledStats(match);
  assert.deepEqual(rows, [
    ['Допты иелену', 46, 54, '%'],
    ['Соққылар', 13, 17, ''],
    ['Қақпаға соққылар', 6, 8, ''],
    ['Бұрыштық', 4, 5, ''],
    ['Пас дәлдігі', 77, 82, '%']
  ]);
});

test('round 11 own goal and magazine totals', () => {
  const match = state.records[11].find(m => m.a === 'ZERDELI' && m.b === 'ULINGIR');
  const own = timeline(match).find(e => e.min === 16);
  assert.ok(own);
  assert.equal(own.kind, 'own');
  assert.match(own.text, /Автогол/);
  const facts = roundFacts(state.records, 11);
  assert.deepEqual(facts, { matches: 5, goals: 28, yellows: 6, date: '2026-12-03' });
});

test('scorers keep published names and the top two share rank 1', () => {
  assert.equal(state.scorers.length >= 15, true);
  assert.equal(state.scorers[0][1], 'Ерсін');
  assert.equal(state.scorers[0][0], 1);
  assert.equal(state.scorers[1][1], 'Ұлан');
  assert.equal(state.scorers[1][0], 1);
});

test('names are not given invented initials', () => {
  assert.equal(displayName({ name: 'Ерсін' }), 'Ерсін');
  assert.equal(displayName({ name: 'Есхат' }), 'Есхат');
  assert.equal(displayName({ name: 'Қанат Ш.' }), 'Қанат Ш.');
  assert.equal(displayName({ name: 'Парланбек Мизамқан' }), 'Парланбек Мизамқан');
  assert.equal(displayName({ givenName: 'Есқат', surname: 'Мырзабай' }), 'Есқат М.');
  assert.equal(displayName({ givenName: 'Есқат', surname: 'М.' }), 'Есқат М.');
  assert.equal(displayName({ name: 'Есқат' }), 'Есқат');
});

test('transfer fee label only for the confirmed Жалын move', () => {
  const zhalyn = state.transfer.find(x => x.name === 'Жалын');
  assert.equal(feeLine(zhalyn), 'Трансфер құны: 23 720 000 USD');
  assert.doesNotMatch(feeLine(zhalyn), /виртуал|үлгі|simulated|virtual/i);
  const arrival = state.transfer.find(x => x.type === 'arrival');
  assert.equal(feeLine(arrival), null);
  assert.equal(state.transfer.some(x => x.type === 'departure'), false);
});

test('SAUR ESIL keeps the published YouTube id', () => {
  const match = state.records[10].find(m => m.a === 'SAUR' && m.b === 'ESIL');
  assert.equal(match.v.videoId, '40y4F_LIoTw');
  assert.match(match.v.url, /youtu\.be\/40y4F_LIoTw/);
});
