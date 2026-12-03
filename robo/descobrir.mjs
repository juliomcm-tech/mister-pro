/* Descoberta (uma vez): lista completa de casas da OddsPapi (1 pedido) — procurar casas licenciadas em Portugal. */
import fs from 'node:fs';
const K = process.env.ODDSPAPI_KEY;
if (!K) { console.log('FALTA A CHAVE ODDSPAPI_KEY'); process.exit(1); }
const r = await fetch(`https://api.oddspapi.io/v4/bookmakers?apiKey=${K}`);
const t = await r.text(); let M = null; try { M = JSON.parse(t); } catch (e) {}
const L = Array.isArray(M) ? M : (M && (M.bookmakers || M.data)) || [];
const pt = L.filter(b => /pt|portugal|betclic|solverde|placard|lebull|esc|nossa|retabet|golden|luckia|bacana|moosh|betseven|bwin|pokerstars|888|betway|casino/i.test(JSON.stringify(b)));
fs.mkdirSync('verificacao', { recursive: true });
fs.writeFileSync('verificacao/casas.json', JSON.stringify({ quando: new Date().toISOString(), estado: r.status, total: L.length, exemplo: L[0], candidatas: pt }, null, 1));
console.log(r.status, L.length, 'casas;', pt.length, 'candidatas');
