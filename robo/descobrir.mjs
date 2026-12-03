/* Descoberta (uma vez): IDs dos torneios e dos mercados na OddsPapi + uma amostra de odds-by-tournaments.
   Usa no máximo 4 pedidos. Guarda em verificacao/descoberta.json. Não aposta nada. */
import fs from 'node:fs';
const K = process.env.ODDSPAPI_KEY, B = 'https://api.oddspapi.io/v4';
const sleep = ms => new Promise(r => setTimeout(r, ms));
if (!K) { console.log('FALTA A CHAVE ODDSPAPI_KEY'); process.exit(1); }
let n = 0;
const get = async (p, q = {}) => {
  if (n >= 4) throw new Error('limite');
  if (n) await sleep(2100); n++;
  const u = new URL(B + p); Object.entries({ ...q, apiKey: K }).forEach(([k, v]) => u.searchParams.set(k, v));
  const r = await fetch(u); const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch (e) {}
  if (!r.ok) throw new Error(`${p} → ${r.status} ${t.slice(0, 300).replaceAll(K, '***')}`);
  return j;
};
const out = { quando: new Date().toISOString(), notas: [] };
const WANT = /^(portugal\/(liga-portugal|liga-portugal-2|taca|primeira)|england\/(premier-league|championship)|spain\/(laliga|la-liga|primera)|italy\/serie-a|germany\/bundesliga|france\/ligue-1|netherlands\/eredivisie|international-clubs\/uefa-(champions|europa|conference))/i;
try {
  const T = await get('/tournaments', { sportId: 10 });
  const L = Array.isArray(T) ? T : (T && (T.tournaments || T.data)) || [];
  out.n_torneios = L.length; out.exemplo_torneio = L[0];
  out.torneios = L.filter(t => WANT.test(`${t.categorySlug}/${t.tournamentSlug}`)).map(t => ({ id: t.tournamentId, slug: `${t.categorySlug}/${t.tournamentSlug}`, nome: t.tournamentName, fut: t.futureFixtures, up: t.upcomingFixtures }));
  const M = await get('/markets', { sportId: 10 });
  const ML = Array.isArray(M) ? M : (M && (M.markets || M.data)) || [];
  out.n_mercados = ML.length; out.exemplo_mercado = ML[0];
  const txt = m => JSON.stringify(m).toLowerCase();
  out.mercados = ML.filter(m => (m.sportId == null || m.sportId === 10) && /1x2|double|total|over|both|btts/.test(txt(m)) && !/half|corner|card|booking|team total|period|minute|asian/.test(txt(m))).slice(0, 80);
  const pt = out.torneios.filter(t => /^portugal\/liga-portugal$|^england\/premier-league$|^spain\/laliga$/.test(t.slug)).map(t => t.id).slice(0, 3);
  if (pt.length) {
    for (const bk of ['pinnacle', 'betano.pt']) {
      const R = await get('/odds-by-tournaments', { tournamentIds: pt.join(','), bookmaker: bk });
      const A = Array.isArray(R) ? R : (R && (R.fixtures || R.data)) || [];
      const f = A[0];
      out['amostra_' + bk] = { n_jogos: A.length, chaves: f && Object.keys(f), primeiro: f && { ...f, bookmakerOdds: Object.fromEntries(Object.entries(f.bookmakerOdds || {}).map(([k, v]) => [k, { ...v, markets: Object.fromEntries(Object.entries(v.markets || {}).slice(0, 40).map(([mk, mv]) => [mk, { outcomes: Object.fromEntries(Object.entries(mv.outcomes || {}).map(([o, ov]) => [o, (ov.players || {})['0'] && { price: ov.players['0'].price, active: ov.players['0'].active, mainLine: ov.players['0'].mainLine }])) }])) }])) },
        mercados_vistos: [...new Set(A.flatMap(x => Object.values(x.bookmakerOdds || {}).flatMap(b => Object.keys(b.markets || {}))))].slice(0, 200),
        jogos: A.slice(0, 40).map(x => ({ id: x.fixtureId, t: x.startTime, p1: x.participant1Name, p2: x.participant2Name, tid: x.tournamentId, st: x.statusId })) };
    }
  }
} catch (e) { out.notas.push('parou: ' + e.message); }
out.pedidos = n;
fs.mkdirSync('verificacao', { recursive: true });
fs.writeFileSync('verificacao/descoberta.json', JSON.stringify(out, null, 1));
console.log('pedidos:', n, out.notas.join(' | '));
console.log(JSON.stringify(out.torneios, null, 1));
