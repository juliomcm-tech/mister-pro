/* Mister Pro — contas puras (sem rede), para poderem ser testadas.
   Preço justo = odds da Pinnacle sem a margem. Valor = odd da Betano × probabilidade justa − 1. */

export const LIGAS = {
  238: { n: 'Liga Portugal', espn: 'por.1', b: 'A' }, 239: { n: 'Liga Portugal 2', espn: 'por.2', b: 'A' },
  17: { n: 'Premier League', espn: 'eng.1', b: 'A' }, 8: { n: 'LaLiga', espn: 'esp.1', b: 'A' }, 23: { n: 'Serie A', espn: 'ita.1', b: 'A' },
  35: { n: 'Bundesliga', espn: 'ger.1', b: 'B' }, 34: { n: 'Ligue 1', espn: 'fra.1', b: 'B' }, 7: { n: 'Liga dos Campeões', espn: 'uefa.champions', b: 'B' },
  679: { n: 'Liga Europa', espn: 'uefa.europa', b: 'B' }, 18: { n: 'Championship', espn: 'eng.2', b: 'B' }
};
/* casas portuguesas: a Betano (feed .pt) conta para as apostas; a Bwin (licenciada em Portugal) entra para estudo:
   a OddsPapi só tem o feed internacional da Bwin, que pode diferir um pouco do bwin.pt */
export const CASAS = [{ slug: 'betano.pt', n: 'Betano', aposta: true }, { slug: 'bwin', n: 'Bwin', aposta: false }];
export const LOTES = ['A', 'B'].map(b => Object.keys(LIGAS).filter(k => LIGAS[k].b === b).join(','));

// mercados da OddsPapi (futebol): id do mercado → [ids dos resultados] e nomes das seleções (como no Zé/Boss)
export const MERCADOS = {
  '101': { o: ['101', '102', '103'], s: ['1', 'X', '2'] },
  '101902': { o: ['101902', '101903', '101904'], s: ['1X', '12', 'X2'] },
  '108': { o: ['108', '109'], s: ['O1.5', 'U1.5'] },
  '1010': { o: ['1010', '1011'], s: ['O2.5', 'U2.5'] },
  '1012': { o: ['1012', '1013'], s: ['O3.5', 'U3.5'] }
};
export const SEL_NOME = { '1': 'vitória da casa', X: 'empate', '2': 'vitória de fora', '1X': 'casa ou empate', '12': 'sem empate', X2: 'fora ou empate',
  'O1.5': 'mais de 1,5 golos', 'U1.5': 'menos de 1,5 golos', 'O2.5': 'mais de 2,5 golos', 'U2.5': 'menos de 2,5 golos', 'O3.5': 'mais de 3,5 golos', 'U3.5': 'menos de 3,5 golos' };

export const r4 = x => Math.round(x * 1e4) / 1e4;
export const r2 = x => Math.round(x * 100) / 100;

/* odd de um resultado (só se estiver ativo) */
export function price(bk, m, o) {
  try { const x = bk.markets[m].outcomes[o]; const p = x.players ? x.players['0'] : x; return p && p.active !== false && p.price > 1 ? p.price : null; } catch (e) { return null; }
}
/* a casa dentro de bookmakerOdds (a chave pode vir como «pinnacle» ou «pinnacle+30») */
export const casa = (fx, slug) => { const o = (fx && fx.bookmakerOdds) || {}; const k = Object.keys(o).find(k => k === slug || k.split('+')[0] === slug); return k ? o[k] : null; };

/* odds de todas as seleções que conhecemos */
export function oddsDe(bk) {
  const out = {}; if (!bk || bk.bookmakerIsActive === false || bk.suspended) return out;
  Object.entries(MERCADOS).forEach(([m, d]) => { const O = d.o.map(o => price(bk, m, o)); if (O.every(Boolean)) d.s.forEach((s, i) => { out[s] = O[i]; }); });
  return out;
}
/* sem margem (proporcional) */
export const semMargem = O => { const inv = O.reduce((s, x) => s + 1 / x, 0); return { p: O.map(x => (1 / x) / inv), m: inv - 1 }; };

/* probabilidades justas a partir das odds da Pinnacle. A dupla hipótese sai do 1X2 (mais líquido) */
export function justo(pin) {
  const J = {}; let margem = null;
  if (pin['1'] && pin.X && pin['2']) {
    const { p, m } = semMargem([pin['1'], pin.X, pin['2']]); margem = m;
    J['1'] = p[0]; J.X = p[1]; J['2'] = p[2]; J['1X'] = p[0] + p[1]; J['12'] = p[0] + p[2]; J.X2 = p[1] + p[2];
  }
  [['O1.5', 'U1.5'], ['O2.5', 'U2.5'], ['O3.5', 'U3.5']].forEach(([a, b]) => { if (pin[a] && pin[b]) { const { p } = semMargem([pin[a], pin[b]]); J[a] = p[0]; J[b] = p[1]; } });
  Object.keys(J).forEach(k => { J[k] = r4(J[k]); });
  return { J, margem };
}
export const margem1x2 = O => (O && O['1'] && O.X && O['2']) ? r4(1 / O['1'] + 1 / O.X + 1 / O['2'] - 1) : null;

/* valor de cada seleção de uma casa contra o preço justo */
export function valores(o, J) { const v = {}; Object.keys(J).forEach(s => { if (o && o[s]) v[s] = r4(o[s] * J[s] - 1); }); return v; }
/* um jogo: preço justo, odds da Betano (e das outras casas) e o valor de cada seleção */
export function analisar(fx, pinBk, betBk, outras = {}) {
  const pin = oddsDe(pinBk), { J, margem } = justo(pin);
  if (!Object.keys(J).length) return null;
  const bet = oddsDe(betBk), val = valores(bet, J), bk = {};
  Object.entries(outras).forEach(([slug, b]) => { const o = oddsDe(b); if (Object.keys(o).length) bk[slug] = { o, m: margem1x2(o), v: valores(o, J) }; });
  return { pin, J, mpin: margem != null ? r4(margem) : null, bet, mbet: margem1x2(bet), val, bk };
}

/* critério do apostador profissional (simulação) */
export const REGRA = { valMin: 0.02, pMin: 0.20, pMax: 0.95, minAntes: 30, maxHoras: 48, kelly: 0.25, tetoBanca: 0.03, minAposta: 0.5, banca0: 100 };
export function escolher(j, agora, R = REGRA) {
  const t = Date.parse(j.t); if (!(t > agora + R.minAntes * 60e3) || t > agora + R.maxHoras * 3600e3) return null;
  // procura em todas as casas em que o Pro pode apostar e fica com a que paga mais acima do justo
  let best = null;
  const ver = (slug, o, val) => Object.entries(val || {}).forEach(([s, v]) => { const p = j.J[s]; if (o && o[s] && v >= R.valMin && p >= R.pMin && p <= R.pMax && (!best || v > best.val)) best = { sel: s, odd: o[s], p, val: v, bk: slug }; });
  CASAS.filter(c => c.aposta).forEach(c => { if (c.slug === 'betano.pt') ver(c.slug, j.bet, j.val); else { const b = j.bk && j.bk[c.slug]; if (b) ver(c.slug, b.o, b.v); } });
  return best;
}
/* quanto apostar: ¼ de Kelly, no máximo 3% da banca */
export function stake(banca, odd, p, R = REGRA) {
  const b = odd - 1, f = (b * p - (1 - p)) / b; if (!(f > 0)) return 0;
  return Math.max(R.minAposta, r2(banca * Math.min(R.tetoBanca, f * R.kelly)));
}
/* a seleção ganhou? (golos da casa i, de fora j) */
export const COND = { '1': (i, j) => i > j, X: (i, j) => i === j, '2': (i, j) => i < j, '1X': (i, j) => i >= j, '12': (i, j) => i !== j, X2: (i, j) => i <= j,
  'O1.5': (i, j) => i + j > 1.5, 'U1.5': (i, j) => i + j < 1.5, 'O2.5': (i, j) => i + j > 2.5, 'U2.5': (i, j) => i + j < 2.5, 'O3.5': (i, j) => i + j > 3.5, 'U3.5': (i, j) => i + j < 3.5 };

/* nomes de equipas: tirar acentos e palavras que não distinguem */
const STOP = new Set(['fc', 'cf', 'sc', 'ac', 'as', 'cd', 'sd', 'ud', 'sad', 'club', 'clube', 'de', 'da', 'do', 'del', 'la', 'le', 'the', 'afc', 'ssc', 'us', 'rc', 'rcd', 'ca', 'vfb', 'vfl', 'tsg', 'sv', 'fk', 'bk', 'calcio', 'futebol', 'football', 'futbol', '1907', '1909', '1913', '1899', '1846', '1860', '04', '05', '96', '98', '1', 'e']);
const ALIAS = { 'man': 'manchester', 'utd': 'united', 'wolves': 'wolverhampton', 'spurs': 'tottenham', 'inter': 'internazionale', 'psg': 'paris', 'atletico': 'atletico', 'gladbach': 'monchengladbach', 'leverkusen': 'leverkusen', 'sporting': 'sporting', 'braga': 'braga', 'guimaraes': 'guimaraes' };
export function toks(s) {
  const t = String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(Boolean).map(w => ALIAS[w] || w);
  const k = t.filter(w => !STOP.has(w)); return k.length ? k : t;
}
export function semelhanca(a, b) {
  const A = toks(a), Bt = toks(b); if (!A.length || !Bt.length) return 0;
  let n = 0; A.forEach(w => { if (Bt.some(x => x === w || (w.length >= 4 && x.length >= 4 && (x.startsWith(w) || w.startsWith(x))))) n++; });
  return n / Math.min(A.length, Bt.length);
}
export const logoDe = t => (t && (t.logo || (t.logos && t.logos[0] && t.logos[0].href))) || null;
export const chaveNome = n => toks(n).join(' ');
/* encontrar o jogo na ESPN: mesmas equipas e hora próxima (±3 h) */
export function acharEspn(ev, casaN, foraN, t) {
  let best = null;
  (ev || []).forEach(e => {
    const c = (e.competitions || [])[0]; if (!c) return;
    const h = (c.competitors || []).find(x => x.homeAway === 'home'), a = (c.competitors || []).find(x => x.homeAway === 'away'); if (!h || !a) return;
    if (Math.abs(Date.parse(e.date) - Date.parse(t)) > 3 * 3600e3) return;
    const nm = x => (x.team && (x.team.displayName || x.team.name || x.team.shortDisplayName)) || '';
    const s = Math.min(semelhanca(casaN, nm(h)), semelhanca(foraN, nm(a)));
    if (s >= 0.5 && (!best || s > best.s)) best = { s, fim: !!(c.status && c.status.type && c.status.type.completed), i: +h.score, j: +a.score, estado: c.status && c.status.type && c.status.type.name, lc: logoDe(h.team), lf: logoDe(a.team) };
  });
  return best;
}

/* resumo da banca simulada */
export function banca(apostas, R = REGRA) {
  let b = R.banca0, n = 0, g = 0, p = 0, ap = 0, lucro = 0, clv = [], abertas = 0, emJogo = 0;
  [...apostas].sort((x, y) => Date.parse(x.quando) - Date.parse(y.quando)).forEach(a => {
    if (a.res === 'ganhou') { n++; g++; ap += a.stake; lucro += a.stake * (a.odd - 1); }
    else if (a.res === 'perdeu') { n++; p++; ap += a.stake; lucro -= a.stake; }
    else if (!a.res) { abertas++; emJogo += a.stake; }
    if (a.fecho) clv.push(a.odd * a.fecho - 1);
  });
  b = R.banca0 + lucro;
  return { inicio: R.banca0, atual: r2(b), livre: r2(b - emJogo), lucro: r2(lucro), apostado: r2(ap), roi: ap ? r4(lucro / ap) : null, n, ganhas: g, perdidas: p, abertas,
    clv: clv.length ? r4(clv.reduce((s, x) => s + x, 0) / clv.length) : null, clvN: clv.length };
}
