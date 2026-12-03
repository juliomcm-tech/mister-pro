/* Verificação única: há valor nas casas portuguesas? Lê a OddsPapi (no máximo 10 pedidos), compara cada casa
   com o preço justo da Pinnacle (sem margem) no 1X2 e guarda tudo em verificacao/resultado.json. Não aposta nada. */
import fs from 'node:fs';
const K = process.env.ODDSPAPI_KEY, B = 'https://api.oddspapi.io/v4', MAX = 7;
const sleep = ms => new Promise(r => setTimeout(r, ms));
if (!K) { console.log('FALTA A CHAVE: cria o segredo ODDSPAPI_KEY em Settings → Secrets and variables → Actions.'); process.exit(1); }
let n = 0;
const get = async (p, q = {}) => {
  if (n >= MAX) throw new Error('limite de pedidos desta verificação');
  if (n) await sleep(1500);                                  // a OddsPapi limita a velocidade por endpoint
  n++; const u = new URL(B + p); Object.entries({ ...q, apiKey: K }).forEach(([k, v]) => u.searchParams.set(k, v));
  const r = await fetch(u); const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch (e) {}
  if (!r.ok) throw new Error(`${p} → ${r.status} ${t.slice(0, 200).replaceAll(K, '***')}`);
  return j;
};
const price = (bk, m, o) => { try { const x = bk.markets[m].outcomes[o].players['0']; return x && x.active !== false && x.price > 1 ? x.price : null; } catch (e) { return null; } };
// casas com licença em Portugal: domínio .pt ou marca portuguesa (as versões de outros países não contam)
const PT = /(\.pt$|^betclic$|^solverde|^placard|^lebull|^esconline|^casinoportugal|^nossaaposta|^retabet|^goldenpark)/i;
const d = k => new Date(Date.now() + k * 864e5).toISOString().slice(0, 10);
const out = { quando: new Date().toISOString(), pedidos: 0, jogos: [], casas_vistas: {}, notas: [] };
try {
  const F = await get('/fixtures', { sportId: 10, from: d(0), to: d(2) });
  const L = (Array.isArray(F) ? F : (F && (F.fixtures || F.data)) || []).filter(x => x.hasOdds && Date.parse(x.startTime) > Date.now() + 30 * 60e3);
  const top = x => /^(portugal|england|spain|italy|germany|france|netherlands)$/i.test(x.categorySlug || '') && !/women|-w$|friendly|youth|u19|u21|u23|reserve/i.test(x.tournamentSlug || '');
  const pri = x => (/portugal/i.test(x.categorySlug || '') ? 2 : 0) + (top(x) ? 1 : 0);
  L.sort((a, b) => (pri(b) - pri(a)) || (Date.parse(a.startTime) - Date.parse(b.startTime)));
  out.notas.push(`jogos com odds nos próximos 2 dias: ${L.length}`);
  for (const fx of L.slice(0, MAX - 1)) {
    const r = await get('/odds', { fixtureId: fx.fixtureId || fx.id });
    const bo = (r && (r.bookmakerOdds || r.bookmakers)) || {};
    Object.keys(bo).forEach(k => { out.casas_vistas[k] = (out.casas_vistas[k] || 0) + 1; });
    const pin = bo.pinnacle, P = pin ? ['101', '102', '103'].map(o => price(pin, '101', o)) : null;
    const row = { jogo: `${fx.participant1Name} – ${fx.participant2Name}`, liga: `${fx.categorySlug}/${fx.tournamentSlug}`, hora: fx.startTime, casas: Object.keys(bo).length };
    if (!P || P.some(x => !x)) { row.falta = 'sem 1X2 da Pinnacle'; out.jogos.push(row); continue; }
    const inv = P.reduce((s, x) => s + 1 / x, 0), justo = P.map(x => (1 / x) / inv);
    row.pinnacle = P; row.justo = justo.map(x => +x.toFixed(4)); row.margem_pinnacle = +(inv - 1).toFixed(4);
    row.pt = {};
    Object.entries(bo).filter(([k]) => PT.test(k)).forEach(([k, bk]) => {
      const O = ['101', '102', '103'].map(o => price(bk, '101', o)); if (O.some(x => !x)) return;
      row.pt[k] = { odds: O, margem: +(O.reduce((s, x) => s + 1 / x, 0) - 1).toFixed(4), valor: O.map((x, i) => +(x * justo[i] - 1).toFixed(4)) };
    });
    // melhor odd portuguesa em cada resultado
    row.melhor_pt = [0, 1, 2].map(i => { let best = null; Object.entries(row.pt).forEach(([k, v]) => { if (!best || v.odds[i] > best.odd) best = { casa: k, odd: v.odds[i], valor: v.valor[i] }; }); return best; });
    out.jogos.push(row);
  }
} catch (e) { out.notas.push('parou: ' + e.message); }
out.pedidos = n;
// resumo
const res = out.jogos.filter(j => j.melhor_pt);
const vals = res.flatMap(j => j.melhor_pt.filter(Boolean).map(b => b.valor));
const casasPT = {}; res.forEach(j => Object.entries(j.pt).forEach(([k, v]) => { const c = casasPT[k] = casasPT[k] || { jogos: 0, margem: 0, acima3: 0, acima0: 0 }; c.jogos++; c.margem += v.margem; v.valor.forEach(x => { if (x >= 0.03) c.acima3++; if (x >= 0) c.acima0++; }); }));
Object.values(casasPT).forEach(c => { c.margem = +(c.margem / c.jogos).toFixed(4); });
out.resumo = { jogos_medidos: res.length, resultados: vals.length, melhor_pt_acima_0: vals.filter(x => x >= 0).length, melhor_pt_acima_3: vals.filter(x => x >= 0.03).length, por_casa: casasPT };
fs.mkdirSync('verificacao', { recursive: true });
fs.writeFileSync('verificacao/resultado.json', JSON.stringify(out, null, 1));
console.log('pedidos usados:', n); console.log(out.notas.join('\n')); console.log('resumo:', JSON.stringify(out.resumo, null, 1));
console.log('casas portuguesas encontradas:', Object.keys(casasPT).join(', ') || 'nenhuma');
console.log('casas com «pt» ou marcas portuguesas:', Object.keys(out.casas_vistas).filter(k => /pt|betclic|solverde|placard|lebull|esc|nossa|retabet|golden|luckia|bacana|moosh|betseven/i.test(k)).sort().join(', '));
console.log('total de casas diferentes:', Object.keys(out.casas_vistas).length);
