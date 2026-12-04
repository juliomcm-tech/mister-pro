import test from 'node:test'; import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
import { justo, analisar, escolher, stake, banca, acharEspn, semelhanca, oddsDe, COND } from '../robo/lib.mjs';

const P = o => ({ players: { 0: { price: o, active: true } } });
const bk = (m) => ({ bookmakerIsActive: true, markets: Object.fromEntries(Object.entries(m).map(([k, v]) => [k, { outcomes: Object.fromEntries(Object.entries(v).map(([o, x]) => [o, P(x)])) }])) });
const pinA = bk({ 101: { 101: 1.943, 102: 3.5, 103: 4.3 }, 1010: { 1010: 2.14, 1011: 1.769 }, 108: { 108: 1.359, 109: 3.27 } });
const bwA = bk({ 101: { 101: 2.05, 102: 3.4, 103: 3.7 } });
const betA = bk({ 101: { 101: 2.10, 102: 3.3, 103: 3.85 }, 1010: { 1010: 1.93, 1011: 1.65 }, 101902: { 101902: 1.28, 101903: 1.33, 101904: 1.85 } });

test('preço justo sem margem e dupla hipótese a partir do 1X2', () => {
  const { J, margem } = justo(oddsDe(pinA));
  assert.ok(Math.abs(J['1'] + J.X + J['2'] - 1) < 1e-3);
  assert.ok(Math.abs(J['1X'] - (J['1'] + J.X)) < 1e-3);
  assert.ok(margem > 0.02 && margem < 0.05);
  assert.ok(Math.abs(J['O2.5'] + J['U2.5'] - 1) < 1e-3);
});
test('valor da Betano e escolha do Pro', () => {
  const A = analisar({}, pinA, betA);
  assert.ok(A.val['1'] > 0.02, 'casa a 2.10 contra justo ~1.99 tem valor');
  assert.ok(A.val['O2.5'] < 0);
  const j = { ...A, t: new Date(Date.now() + 5 * 3600e3).toISOString() };
  const e = escolher(j, Date.now()); assert.equal(e.sel, '1'); assert.equal(e.bk, 'betano.pt');
  assert.equal(escolher({ ...j, t: new Date(Date.now() + 10 * 60e3).toISOString() }, Date.now()), null, 'perto do início não aposta');
  const s = stake(100, e.odd, e.p); assert.ok(s >= 0.5 && s <= 3);
});
test('banca, ROI e CLV', () => {
  const B = banca([{ quando: '2026-12-01', stake: 2, odd: 2.1, res: 'ganhou', fecho: 0.5 }, { quando: '2026-12-02', stake: 2, odd: 3, res: 'perdeu' }, { quando: '2026-12-03', stake: 1, odd: 2 }]);
  assert.equal(B.atual, 100.2); assert.equal(B.abertas, 1); assert.equal(B.livre, 99.2); assert.equal(B.clv, 0.05);
});
test('nomes ESPN', () => {
  assert.ok(semelhanca('Sporting CP', 'Sporting CP') === 1);
  assert.ok(semelhanca('Maritimo Madeira', 'Marítimo') >= 0.5);
  assert.ok(semelhanca('Arminia Bielefeld', 'Dynamo Dresden') === 0);
  const ev = [{ date: '2026-12-04T20:15Z', competitions: [{ status: { type: { completed: true, name: 'STATUS_FULL_TIME' } }, competitors: [{ homeAway: 'home', score: '3', team: { displayName: 'Sporting CP' } }, { homeAway: 'away', score: '0', team: { displayName: 'Marítimo' } }] }] }];
  const r = acharEspn(ev, 'Sporting CP', 'Maritimo Madeira', '2026-12-04T20:15:00.000Z');
  assert.deepEqual([r.i, r.j, r.fim], [3, 0, true]);
  assert.equal(acharEspn(ev, 'Benfica', 'Porto', '2026-12-04T20:15:00.000Z'), null);
  assert.ok(COND.X2(0, 0) && !COND['O2.5'](1, 1));
});

test('robô completo com a rede simulada (manhã, tarde e conferência)', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pro-'));
  const t1 = new Date(Date.now() + 6 * 3600e3).toISOString();
  const fx = { fixtureId: 'f1', tournamentId: 238, statusId: 0, startTime: t1 };
  const mock = path.join(dir, 'mock.mjs');
  fs.writeFileSync(mock, `
    const pin = ${JSON.stringify(pinA)}, bet = ${JSON.stringify(betA)}, bw = ${JSON.stringify(bwA)}, fx = ${JSON.stringify(fx)};
    globalThis.__n = 0;
    globalThis.fetch = async (u) => { u = String(u); globalThis.__n++;
      const R = b => ({ ok: true, status: 200, text: async () => JSON.stringify(b), json: async () => b });
      if (u.includes('/fixtures')) return R([{ fixtureId: 'f1', tournamentId: 238, participant1Name: 'Sporting CP', participant2Name: 'Maritimo Madeira', startTime: fx.startTime }]);
      if (u.includes('bookmaker=pinnacle')) return R(u.includes('238') ? [{ ...fx, bookmakerOdds: { pinnacle: pin } }] : []);
      if (u.includes('bookmaker=betano.pt')) return R(u.includes('238') ? [{ ...fx, bookmakerOdds: { 'betano.pt': bet } }] : []);
      if (u.includes('bookmaker=bwin')) return R(u.includes('238') ? [{ ...fx, bookmakerOdds: { bwin: bw } }] : []);
      if (u.includes('espn')) return R({ events: process.env.ESPN_T ? [{ date: process.env.ESPN_T, competitions: [{ status: { type: { completed: true } }, competitors: [{ homeAway: 'home', score: '2', team: { displayName: 'Sporting CP', logo: 'https://a.espncdn.com/i/teamlogos/soccer/500/2250.png' } }, { homeAway: 'away', score: '0', team: { displayName: 'Marítimo', logo: 'https://a.espncdn.com/i/teamlogos/soccer/500/2247.png' } }] }] }] : [] });
      return { ok: false, status: 404, text: async () => 'x' };
    };`);
  const run = (m, x = {}) => execFileSync(process.execPath, ['--import', mock, 'robo/pro.mjs', m], { env: { ...process.env, ODDSPAPI_KEY: 'k', DADOS: dir, FORCAR: '1', ...x }, encoding: 'utf8' });
  const o1 = run('manha');
  assert.match(o1, /pedidos nesta ronda: 7/);
  let pro = JSON.parse(fs.readFileSync(path.join(dir, 'pro.json')));
  assert.equal(pro.jogos.length, 1); assert.equal(pro.jogos[0].casa, 'Sporting CP');
  assert.equal(pro.apostas.length, 1); assert.equal(pro.apostas[0].sel, '1'); assert.equal(pro.uso.pedidos, 7);
  assert.equal(pro.jogos[0].bk.bwin.o['1'], 2.05); assert.ok(pro.fiscal.casas.bwin.comuns >= 3); assert.equal(pro.fiscal.casas.bwin.pior, 2); assert.equal(pro.fiscal.casas.bwin.melhor, 1);
  assert.ok(pro.fiscal.margem > 0.03);
  const o2 = run('tarde', { ESPN_T: t1 }); assert.match(o2, /pedidos nesta ronda: 1/); assert.match(o2, /símbolos novos/);
  pro = JSON.parse(fs.readFileSync(path.join(dir, 'pro.json')));
  assert.ok(pro.apostas[0].fecho > 0, 'fecho registado');
  assert.equal(pro.apostas.length, 1, 'a tarde não aposta');
  assert.match(pro.jogos[0].lc, /2250/); assert.match(pro.jogos[0].lf, /2247/);
  // poupança: mês quase cheio → tarde salta
  const E = JSON.parse(fs.readFileSync(path.join(dir, 'estado.json'))); E.uso[new Date().toISOString().slice(0, 7)] = 210; fs.writeFileSync(path.join(dir, 'estado.json'), JSON.stringify(E));
  assert.match(run('tarde'), /poupança/);
  // o jogo acaba: confere a aposta, guarda no arquivo e publica o resultado
  const E2 = JSON.parse(fs.readFileSync(path.join(dir, 'estado.json'))); const past = new Date(Date.now() - 4 * 3600e3).toISOString();
  E2.jogos.f1.t = past; E2.apostas[0].t = past; fs.writeFileSync(path.join(dir, 'estado.json'), JSON.stringify(E2));
  const o4 = run('tarde', { ESPN_T: past }); assert.match(o4, /arquivo/);
  pro = JSON.parse(fs.readFileSync(path.join(dir, 'pro.json')));
  assert.equal(pro.apostas[0].res, 'ganhou'); assert.equal(pro.apostas[0].placar, '2-0');
  assert.deepEqual(pro.resultados.f1, [2, 0]); assert.equal(pro.arquivo[0].jogos, 1);
  const arq = JSON.parse(fs.readFileSync(path.join(dir, 'arquivo', past.slice(0, 7) + '.json'))); assert.equal(arq[0].casa, 'Sporting CP'); assert.ok(arq[0].abre && arq[0].bet);
  run('tarde', { ESPN_T: past }); assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'arquivo', past.slice(0, 7) + '.json'))).length, 1, 'sem duplicados');
  assert.ok(pro.banca.atual > 100);
  // sem FORCAR: a mesma ronda da manhã repetida em menos de 4 h não gasta pedidos
  const o5 = run('manha', { FORCAR: '' }); assert.match(o5, /já foi feita/); assert.match(o5, /pedidos nesta ronda: 0/);
  assert.ok(JSON.parse(fs.readFileSync(path.join(dir, 'pro.json'))).rondas.manha);
});
