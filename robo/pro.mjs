/* Mister Pro — robô (simulação, sem dinheiro real).
   manhã: nomes dos jogos + odds da Pinnacle, da Betano e da Bwin em 10 ligas (7 pedidos)
   tarde: só a Pinnacle e só nos lotes onde o Pro tem apostas por começar, para o preço de fecho (0 a 2 pedidos)
   conferir: nenhum pedido — só resultados e símbolos (ESPN)
   Guarda tudo em dados/ (ramo «dados»): estado.json (memória do robô) e pro.json (o que a app lê). */
import fs from 'node:fs';
import { notificar } from './notificar.mjs';
import { SEL_NOME, LIGAS, LOTES, CASAS, valores, analisar, casa, escolher, stake, banca, acharEspn, COND, REGRA, r4, r2, chaveNome } from './lib.mjs';

let MODO = ['tarde', 'conferir'].includes(process.argv[2]) ? process.argv[2] : 'manha';   // conferir: sem pedidos à OddsPapi (só ESPN)
const K = process.env.ODDSPAPI_KEY, B = 'https://api.oddspapi.io/v4', DIR = process.env.DADOS || 'dados';
const LIMITE_MES = 232, RESERVA_TARDE = 210;   // 250 grátis menos uma folga (pedidos de testes/descobertas não entram no contador)             // a tarde é a primeira a ser cortada se o mês apertar
const sleep = ms => new Promise(r => setTimeout(r, ms));
const agora = Date.now(), mes = new Date().toISOString().slice(0, 7);
const ler = (f, d) => { try { return JSON.parse(fs.readFileSync(`${DIR}/${f}`, 'utf8')); } catch (e) { return d; } };
const E = ler('estado.json', {});
E.jogos = E.jogos || {}; E.logos = E.logos || {}; E.apostas = E.apostas || []; E.nomes = E.nomes || {}; E.uso = E.uso || {}; E.dias = E.dias || {}; E.notas = [];
const nota = s => { console.log(s); E.notas.push(s); };
// não repetir a ronda da manhã/tarde (e os pedidos que gasta) se o relógio e o schedule a lançarem as duas vezes
E.rondas = E.rondas || {};
if (MODO !== 'conferir' && E.rondas[MODO] && agora - Date.parse(E.rondas[MODO]) < 4 * 3600e3 && !process.env.FORCAR) {
  nota(`a ronda da ${MODO} já foi feita às ${E.rondas[MODO].slice(11, 16)} UTC: agora só confiro`); MODO = 'conferir';
}
E.rondas[MODO] = new Date().toISOString();
const EV = { novas: [], fechadas: [] };
const selTxt = a => a.sel === '1' ? `${a.casa} ganha` : a.sel === '2' ? `${a.fora} ganha` : a.sel === '1X' ? `${a.casa} ou empate` : a.sel === 'X2' ? `${a.fora} ou empate` : a.sel === 'X' ? 'Empate' : a.sel === '12' ? 'Não há empate' : SEL_NOME[a.sel];

let n = 0;
const get = async (p, q = {}) => {
  if ((E.uso[mes] || 0) >= LIMITE_MES) throw new Error(`limite do mês atingido (${LIMITE_MES} pedidos)`);
  if (n) await sleep(2100);                                  // a OddsPapi limita a velocidade por endpoint
  n++; E.uso[mes] = (E.uso[mes] || 0) + 1;
  const u = new URL(B + p); Object.entries({ ...q, apiKey: K }).forEach(([k, v]) => u.searchParams.set(k, v));
  const r = await fetch(u); const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch (e) {}
  if (!r.ok) throw new Error(`${p} → ${r.status} ${t.slice(0, 200).replaceAll(K || '§', '***')}`);
  return j;
};
const lista = x => Array.isArray(x) ? x : (x && (x.fixtures || x.data)) || [];
const dia = k => new Date(agora + k * 864e5).toISOString().slice(0, 10);

async function recolher() {
  const OUTRAS = CASAS.filter(c => c.slug !== 'betano.pt').map(c => c.slug);
  // tarde: só vale a pena onde há apostas do Pro ainda por começar (é para o preço de fecho)
  const lotesTarde = LOTES.filter(l => E.apostas.some(a => !a.res && Date.parse(a.t) > agora && l.split(',').includes(String(a.liga))));
  const precisa = MODO === 'manha' ? 1 + 2 * (2 + OUTRAS.length) : lotesTarde.length, usado = E.uso[mes] || 0;
  if (!K) { nota('sem chave ODDSPAPI_KEY: só confiro resultados'); return; }
  if (MODO === 'tarde' && !lotesTarde.length) { nota('tarde: sem apostas por começar, não gasto pedidos'); return; }
  if (usado + precisa > (MODO === 'tarde' ? RESERVA_TARDE : LIMITE_MES)) { nota(`poupança: ${usado} pedidos este mês, salto a ronda da ${MODO}`); return; }
  // 1) nomes das equipas (a odds-by-tournaments só traz números)
  if (MODO === 'manha') {
    const F = lista(await get('/fixtures', { sportId: 10, from: dia(0), to: dia(3) }));
    F.forEach(f => { const id = f.fixtureId || f.id; if (id && LIGAS[f.tournamentId]) E.nomes[id] = { c: f.participant1Name, f: f.participant2Name, t: f.startTime, l: f.tournamentId }; });
    nota(`jogos das 10 ligas nos próximos dias: ${F.filter(f => LIGAS[f.tournamentId]).length}`);
  }
  // 2) odds: 1 pedido por casa e por lote de 5 ligas
  const odds = { pinnacle: {}, 'betano.pt': {} }; OUTRAS.forEach(s => { odds[s] = {}; });
  for (const bk of MODO === 'manha' ? ['pinnacle', 'betano.pt', ...OUTRAS] : ['pinnacle'])
    for (const lote of MODO === 'manha' ? LOTES : lotesTarde) {
      try { lista(await get('/odds-by-tournaments', { tournamentIds: lote, bookmaker: bk })).forEach(fx => { odds[bk][fx.fixtureId] = fx; }); }
      catch (e) { if (bk === 'pinnacle' || bk === 'betano.pt' || /limite/.test(e.message)) throw e; nota(`${bk}: ${e.message}`); }   // falhar uma casa de estudo não pára o resto
    }
  // 3) cada jogo ainda por começar
  let novos = 0, vistos = 0;
  Object.values(odds.pinnacle).forEach(fx => {
    const id = fx.fixtureId, t = fx.startTime, nm = E.nomes[id];
    if (fx.statusId && fx.statusId !== 0) return;
    if (!(Date.parse(t) > agora)) return;
    const old = E.jogos[id];
    if (!nm && !old) return;                                  // sem nomes não se percebe o jogo
    const betFx = odds['betano.pt'][id];
    const outras = {}; OUTRAS.forEach(s => { const f = odds[s][id]; if (f) outras[s] = casa(f, s); });
    const A = analisar(fx, casa(fx, 'pinnacle'), betFx ? casa(betFx, 'betano.pt') : null, outras); if (!A) return;
    vistos++;
    const j = old || { id, t, liga: fx.tournamentId, casa: nm.c, fora: nm.f, abre: A.J, abreEm: new Date().toISOString() };
    j.t = t; j.J = A.J; j.pin = A.pin; j.mpin = A.mpin; j.visto = new Date().toISOString();
    if (MODO === 'manha') { j.bet = A.bet; j.mbet = A.mbet; j.val = A.val; j.bk = A.bk; j.betEm = new Date().toISOString(); }
    // endereço do jogo na Betano (vem junto com as odds, não gasta pedidos): a Ada e o Boss usam-no no botão «Betano»
    const bl = betFx && betFx.bookmakerOdds && betFx.bookmakerOdds['betano.pt'] && betFx.bookmakerOdds['betano.pt'].fixturePath;
    if (typeof bl === 'string' && /^https:\/\/www\.betano\.pt\//.test(bl)) j.bl = bl;
    else { if (j.bet) j.val = valores(j.bet, j.J); Object.values(j.bk || {}).forEach(b => { b.v = valores(b.o, j.J); }); }   // odds da manhã contra o preço novo
    if (!old) novos++;
    E.jogos[id] = j;
  });
  nota(`${MODO}: ${vistos} jogos com preço justo (${novos} novos), ${n} pedidos`);
}

/* apostas do Pro: só com a Betano acabada de ler (manhã) */
function apostar() {
  if (MODO !== 'manha') return;
  const B0 = banca(E.apostas); let livre = B0.livre, feitas = 0;
  Object.values(E.jogos).forEach(j => {
    if (!j.betEm || Date.now() - Date.parse(j.betEm) > 3600e3) return;
    if (E.apostas.some(a => a.fx === j.id)) return;
    const e = escolher(j, agora); if (!e) return;
    const s = Math.min(stake(B0.atual, e.odd, e.p), r2(livre)); if (!(s >= REGRA.minAposta)) return;
    livre -= s; feitas++;
    EV.novas.push(E.apostas[E.apostas.push({ fx: j.id, t: j.t, liga: j.liga, casa: j.casa, fora: j.fora, sel: e.sel, odd: e.odd, bk: e.bk, p: r4(e.p), val: e.val, stake: s, quando: new Date().toISOString() }) - 1]);
  });
  if (feitas) nota(`apostas novas (simulação): ${feitas}`);
}

/* preço de fecho: o último preço justo visto antes do jogo */
function fecho() {
  E.apostas.forEach(a => { const j = E.jogos[a.fx]; if (j && j.J && j.J[a.sel] && Date.parse(j.visto) > Date.parse(a.quando) && Date.parse(j.visto) < Date.parse(a.t)) a.fecho = j.J[a.sel]; });
}

/* ESPN (grátis): resultados e símbolos das equipas */
const ESPN = {};
async function espnDia(slug, d) {
  const k = slug + d; if (ESPN[k]) return ESPN[k];
  try { const r = await fetch(`https://site.api.espn.com/apis/site/v2/sports/soccer/${slug}/scoreboard?dates=${d}`); ESPN[k] = r.ok ? ((await r.json()).events || []) : []; } catch (e) { ESPN[k] = []; }
  return ESPN[k];
}
const diasEspn = t => { const d0 = Date.parse(t); return [0, -1].map(k => new Date(d0 + k * 864e5).toISOString().slice(0, 10).replaceAll('-', '')); };
async function espnJogo(liga, casaN, foraN, t) {
  const L = LIGAS[liga]; if (!L) return null;
  let ev = []; for (const d of diasEspn(t)) ev = ev.concat(await espnDia(L.espn, d));
  return acharEspn(ev, casaN, foraN, t);
}
/* símbolos: primeiro os já conhecidos; para os que faltam, a ESPN do dia do jogo */
async function simbolos() {
  const faltam = Object.values(E.jogos).filter(j => Date.parse(j.t) > agora - 3 * 3600e3 && Date.parse(j.t) < agora + 4 * 864e5);
  let novos = 0;
  for (const j of faltam) {
    if (!j.lc) j.lc = E.logos[chaveNome(j.casa)] || null;
    if (!j.lf) j.lf = E.logos[chaveNome(j.fora)] || null;
    if (j.lc && j.lf) continue;
    const r = await espnJogo(j.liga, j.casa, j.fora, j.t); if (!r) continue;
    if (r.lc) { j.lc = j.lc || r.lc; E.logos[chaveNome(j.casa)] = r.lc; novos++; }
    if (r.lf) { j.lf = j.lf || r.lf; E.logos[chaveNome(j.fora)] = r.lf; novos++; }
  }
  if (novos) nota(`símbolos novos das equipas: ${novos}`);
}

/* conferir resultados na ESPN (grátis) */
async function conferir() {
  const pend = E.apostas.filter(a => !a.res && Date.parse(a.t) + 2.5 * 3600e3 < agora);
  const jogosPend = Object.values(E.jogos).filter(j => j.res == null && Date.parse(j.t) + 2.5 * 3600e3 < agora && Date.parse(j.t) > agora - 6 * 864e5);
  const resultado = espnJogo;
  for (const j of jogosPend) {
    const r = await resultado(j.liga, j.casa, j.fora, j.t);
    if (r && r.fim) j.res = [r.i, r.j];
    else if (Date.parse(j.t) < agora - 5 * 864e5) j.res = 'sem';
  }
  let fechadas = 0;
  for (const a of pend) {
    const j = E.jogos[a.fx]; let res = j && Array.isArray(j.res) ? j.res : null;
    if (!res) { const r = await resultado(a.liga, a.casa, a.fora, a.t); if (r && r.fim) res = [r.i, r.j]; }
    if (res) { a.res = COND[a.sel](res[0], res[1]) ? 'ganhou' : 'perdeu'; a.placar = res.join('-'); fechadas++; EV.fechadas.push(a); }
    else if (Date.parse(a.t) < agora - 5 * 864e5) { a.res = 'anulada'; a.placar = 'sem resultado'; }
  }
  if (pend.length) nota(`apostas conferidas: ${fechadas} de ${pend.length}`);
}

/* resumo do dia para o «fiscal»: quanto a Betano cobra */
function resumoDias() {
  const D = {};
  Object.values(E.jogos).forEach(j => {
    if (!j.bet || j.mbet == null) return;
    const d = (j.betEm || j.t).slice(0, 10), x = D[d] = D[d] || { jogos: 0, margem: 0, sel: 0, acima0: 0, acima2: 0, casas: {} };
    x.jogos++; x.margem += j.mbet; Object.values(j.val || {}).forEach(v => { x.sel++; if (v >= 0) x.acima0++; if (v >= 0.02) x.acima2++; });
    Object.entries(j.bk || {}).forEach(([slug, b]) => {
      const c = x.casas[slug] = x.casas[slug] || { jogos: 0, margem: 0, sel: 0, acima0: 0, acima2: 0, comuns: 0, melhor: 0, pior: 0 };
      if (b.m != null) { c.jogos++; c.margem += b.m; }
      Object.entries(b.v || {}).forEach(([s, v]) => { c.sel++; if (v >= 0) c.acima0++; if (v >= 0.02) c.acima2++; if (j.bet && j.bet[s]) { c.comuns++; if (b.o[s] > j.bet[s]) c.melhor++; else if (b.o[s] < j.bet[s]) c.pior++; } });
    });
  });
  Object.entries(D).forEach(([d, x]) => { x.margem = r4(x.margem / x.jogos); Object.values(x.casas).forEach(c => { c.margem = c.jogos ? r4(c.margem / c.jogos) : null; }); E.dias[d] = x; });
}

/* arquivo para análise: cada jogo, quando acaba, fica guardado de vez em arquivo/AAAA-MM.json */
function arquivar() {
  const novos = {};
  Object.values(E.jogos).forEach(j => {
    if (j.arq || j.res == null) return;
    const m = j.t.slice(0, 7); (novos[m] = novos[m] || []).push({ id: j.id, t: j.t, liga: (LIGAS[j.liga] || {}).n || j.liga, casa: j.casa, fora: j.fora,
      abre: j.abre || null, fecho: j.J || null, pin: j.pin || null, bet: j.bet || null, mbet: j.mbet ?? null, bk: j.bk || null, mpin: j.mpin ?? null, betEm: j.betEm || null, res: j.res });
    j.arq = 1;
  });
  Object.entries(novos).forEach(([m, L]) => {
    const f = `arquivo/${m}.json`, A = ler(f, []), ids = new Set(A.map(x => x.id));
    L.forEach(x => { if (!ids.has(x.id)) A.push(x); });
    fs.mkdirSync(`${DIR}/arquivo`, { recursive: true }); fs.writeFileSync(`${DIR}/${f}`, JSON.stringify(A));
    nota(`arquivo ${m}: +${L.length} jogos (total ${A.length})`);
  });
}
function indiceArquivo() {
  try { return fs.readdirSync(`${DIR}/arquivo`).filter(f => /^\d{4}-\d{2}\.json$/.test(f)).sort().map(f => ({ mes: f.slice(0, 7), jogos: ler(`arquivo/${f}`, []).length })); } catch (e) { return []; }
}

function arrumar() {
  const lim = agora - 8 * 864e5;
  Object.entries(E.jogos).forEach(([k, j]) => { if (Date.parse(j.t) < lim) delete E.jogos[k]; });
  Object.entries(E.nomes).forEach(([k, x]) => { if (Date.parse(x.t) < lim) delete E.nomes[k]; });
  const dk = Object.keys(E.dias).sort(); dk.slice(0, Math.max(0, dk.length - 120)).forEach(k => delete E.dias[k]);
  Object.keys(E.uso).sort().slice(0, -6).forEach(k => delete E.uso[k]);
  const lk = Object.keys(E.logos); if (lk.length > 1500) lk.slice(0, lk.length - 1500).forEach(k => delete E.logos[k]);
}

function publicar(NT) {
  const L = id => (LIGAS[id] || {}).n || '';
  const jogos = Object.values(E.jogos).filter(j => Date.parse(j.t) > agora - 3 * 3600e3 && Date.parse(j.t) < agora + 4 * 864e5)
    .sort((a, b) => Date.parse(a.t) - Date.parse(b.t))
    .map(j => ({ id: j.id, t: j.t, liga: L(j.liga), casa: j.casa, fora: j.fora, lc: j.lc || null, lf: j.lf || null, J: j.J, pin: j.pin, bet: j.bet || null, mbet: j.mbet, mpin: j.mpin, val: j.val || null, bk: j.bk || null, betEm: j.betEm || null, visto: j.visto, res: j.res || null, bl: j.bl || null }));
  const tot = Object.values(E.dias).reduce((s, x) => ({ jogos: s.jogos + x.jogos, m: s.m + x.margem * x.jogos, sel: s.sel + x.sel, a0: s.a0 + x.acima0, a2: s.a2 + x.acima2 }), { jogos: 0, m: 0, sel: 0, a0: 0, a2: 0 });
  const casasTot = {};
  Object.values(E.dias).forEach(x => Object.entries(x.casas || {}).forEach(([slug, c]) => { const t = casasTot[slug] = casasTot[slug] || { jogos: 0, m: 0, sel: 0, acima0: 0, acima2: 0, comuns: 0, melhor: 0, pior: 0 }; t.jogos += c.jogos; t.m += (c.margem || 0) * c.jogos; ['sel', 'acima0', 'acima2', 'comuns', 'melhor', 'pior'].forEach(k => { t[k] += c[k] || 0; }); }));
  Object.values(casasTot).forEach(t => { t.margem = t.jogos ? r4(t.m / t.jogos) : null; delete t.m; });
  const out = {
    atualizado: new Date().toISOString(), modo: MODO, rondas: E.rondas, notif: NT, regra: REGRA, casas: CASAS,
    uso: { mes, pedidos: E.uso[mes] || 0, limite: 250 },
    banca: banca(E.apostas),
    fiscal: { jogos: tot.jogos, margem: tot.jogos ? r4(tot.m / tot.jogos) : null, selecoes: tot.sel, acima0: tot.a0, acima2: tot.a2, casas: casasTot, dias: Object.entries(E.dias).sort().slice(-30).map(([d, x]) => ({ d, ...x })) },
    resultados: Object.fromEntries(Object.values(E.jogos).filter(j => j.res != null && Date.parse(j.t) > agora - 10 * 864e5).map(j => [j.id, j.res])),
    arquivo: indiceArquivo(),
    jogos, apostas: E.apostas.slice(-300).map(a => ({ ...a, liga: L(a.liga) })), notas: E.notas
  };
  fs.mkdirSync(DIR, { recursive: true });
  fs.writeFileSync(`${DIR}/estado.json`, JSON.stringify(E));
  fs.writeFileSync(`${DIR}/pro.json`, JSON.stringify(out));
}

try { if (MODO !== 'conferir') await recolher(); } catch (e) { nota('recolha parou: ' + e.message); }
try { apostar(); fecho(); await conferir(); await simbolos(); arquivar(); resumoDias(); arrumar(); } catch (e) { nota('erro: ' + e.message); }
let NT = null; try { NT = await notificar(DIR, EV, selTxt, nota); } catch (e) { nota('notificações: ' + e.message); }
publicar(NT);
console.log(`pedidos nesta ronda: ${n} · este mês: ${E.uso[mes] || 0}`);
