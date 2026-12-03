/* Descoberta (uma vez): nomes dos mercados de futebol na OddsPapi (1 pedido). Guarda em verificacao/mercados.json. */
import fs from 'node:fs';
const K = process.env.ODDSPAPI_KEY;
if (!K) { console.log('FALTA A CHAVE ODDSPAPI_KEY'); process.exit(1); }
const r = await fetch(`https://api.oddspapi.io/v4/markets?sportId=10&apiKey=${K}`);
const M = await r.json();
const L = (Array.isArray(M) ? M : M.markets || M.data || []).filter(m => m.sportId == null || m.sportId === 10);
const keep = L.filter(m => m.period === 'fulltime' && !m.playerProp && /1x2|double|total|both|btts|draw/i.test((m.marketType || '') + ' ' + (m.marketName || '')) && !/corner|card|booking|home|away|team|exact|range|odd|even|minute|interval/i.test(m.marketName || ''))
  .map(m => ({ id: m.marketId, nome: m.marketName, tipo: m.marketType, h: m.handicap, o: (m.outcomes || []).map(o => o.outcomeId + ':' + o.outcomeName).join(' ') }));
fs.mkdirSync('verificacao', { recursive: true });
fs.writeFileSync('verificacao/mercados.json', JSON.stringify({ quando: new Date().toISOString(), total: L.length, mercados: keep }, null, 1));
console.log(keep.length, 'mercados guardados');
