/* Símbolos das equipas para todos os Misters (Mi, Zé, Boss, Pro…): lista das equipas de cada liga na ESPN (grátis, sem chave).
   Corre uma vez por semana e grava dados/simbolos.json:  { t: { football: { "<nome normalizado>": "/i/teamlogos/…png" }, basketball: {…}, … } }
   As apps procuram o nome da equipa (com a mesma normalização) e mostram https://a.espncdn.com/combiner/i?img=<caminho>&w=80&h=80 */
import fs from 'node:fs';

const DIR = process.env.DADOS || 'dados';
// por ordem de prioridade: se dois clubes dão o mesmo nome, fica o da liga que aparece primeiro
const LIGAS = {
  football: ['por.1', 'por.2', 'por.taca.portugal', 'eng.1', 'esp.1', 'ita.1', 'ger.1', 'fra.1', 'uefa.champions', 'uefa.europa', 'uefa.europa.conf',
    'eng.2', 'eng.3', 'eng.4', 'sco.1', 'esp.2', 'ita.2', 'ger.2', 'fra.2', 'ned.1', 'ned.2', 'bel.1', 'tur.1', 'gre.1', 'aut.1', 'sui.1', 'den.1', 'nor.1', 'swe.1',
    'rus.1', 'ukr.1', 'cze.1', 'pol.1', 'rou.1', 'cro.1', 'srb.1', 'cyp.1', 'isr.1', 'ksa.1', 'usa.1', 'mex.1', 'bra.1', 'arg.1', 'jpn.1', 'aus.1', 'chn.1',
    'conmebol.libertadores', 'eng.fa', 'eng.league_cup', 'esp.copa_del_rey', 'ita.coppa_italia', 'ger.dfb_pokal', 'fra.coupe_de_france', 'uefa.nations', 'fifa.world', 'fifa.worldq.uefa'],
  basketball: ['nba', 'wnba'], hockey: ['nhl'], american_football: ['nfl'], baseball: ['mlb']
};
const ESPN_SPORT = { football: 'soccer', basketball: 'basketball', hockey: 'hockey', american_football: 'football', baseball: 'baseball' };
const sleep = ms => new Promise(r => setTimeout(r, ms));
/* normalização — TEM de ser igual nas apps (função simNorm) */
const STOP = new Set('fc cf sc ac as cd sd ud sad club clube de da do del la le the afc ssc us rc rcd ca cp sl vfb vfl tsg sv fk bk if calcio futebol football futbol 1 04 05 sk cs hsc ss uc ce usl fsv gf bc sfk fco foot'.split(' '));
const ALIAS = { man: 'manchester', utd: 'united' };
export const simNorm = s => { const t = String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(Boolean).map(w => ALIAS[w] || w);
  const k = t.filter(w => !STOP.has(w) && !/^(18|19|20)\d\d$/.test(w)); return (k.length ? k : t).join(' '); };
const chave = simNorm;

// endereços completos (base vazia): a app junta «&w=80&h=80», que o combiner da ESPN usa e o TheSportsDB ignora
const ESPN_IMG = 'https://a.espncdn.com/combiner/i?img=';
const out = { v: 3, atualizado: new Date().toISOString(), base: '', ligas: [], falhas: [], fontes: { espn: 0, thesportsdb: 0 }, t: {} };
for (const [sport, ligas] of Object.entries(LIGAS)) {
  const T = out.t[sport] = {};
  for (const lg of ligas) {
    await sleep(250);
    try {
      const r = await fetch(`https://site.api.espn.com/apis/site/v2/sports/${ESPN_SPORT[sport]}/${lg}/teams?limit=500`);
      if (!r.ok) { out.falhas.push(lg); continue; }
      const j = await r.json();
      const teams = ((((j.sports || [])[0] || {}).leagues || [])[0] || {}).teams || [];
      let n = 0;
      teams.forEach(({ team: t }) => {
        const href = t && (t.logos || [])[0] && t.logos[0].href; if (!href) return;
        const path = ESPN_IMG + href.replace(/^https?:\/\/[^/]+/, '');
        const nomes = [t.displayName, t.shortDisplayName, t.name, t.location && t.name && t.location !== t.name ? `${t.location} ${t.name}` : null];
        if (sport !== 'football') nomes.push(t.nickname, t.abbreviation);   // NBA/NHL/NFL: «Lakers», «LAL»
        nomes.filter(Boolean).forEach(nm => { const k = chave(nm); if (k && !(k in T)) { T[k] = path; n++; } });
      });
      if (n) out.ligas.push(`${lg}:${teams.length}`); else out.falhas.push(lg + '(vazia)');
    } catch (e) { out.falhas.push(lg + '(' + e.message + ')'); }
  }
}
/* equipas que a ESPN não tem (Liga Portugal 2, Euroliga…): procura nome a nome no TheSportsDB (base aberta e grátis, chave pública de teste).
   Só procura os nomes que as apps mostram mesmo (jogos do Pro e do Mi) e guarda o que encontrou para as semanas seguintes. */
const TSDB = 'https://www.thesportsdb.com/api/v1/json/123';
const MAX_TSDB = 60;
const antigo = (() => { try { return JSON.parse(fs.readFileSync(`${DIR}/simbolos.json`, 'utf8')); } catch (e) { return null; } })();
const extra = {};                                         // { "football|nome": url ou "" (não encontrado) }
if (antigo && antigo.extra) Object.entries(antigo.extra).forEach(([k, v]) => { if (v || antigo.v === out.v) extra[k] = v; });   // versão nova: volta a procurar os que falharam
out.extra = extra;
const TSDB_SPORT = { football: 'Soccer', basketball: 'Basketball' };
const procurar = new Map();                                  // chave → [desporto, nome, país]
try { const E = JSON.parse(fs.readFileSync(`${DIR}/estado.json`, 'utf8')); Object.values(E.nomes || {}).concat(Object.values(E.jogos || {}).map(j => ({ c: j.casa, f: j.fora, l: j.liga })))
  .forEach(x => [x.c, x.f].forEach(n => { if (n) procurar.set('football|' + chave(n), ['football', n, x.l === 238 || x.l === 239 ? 'Portugal' : null]); })); } catch (e) {}
try { const r = await fetch('https://raw.githubusercontent.com/juliomcm-tech/mister-mi/data/polymarket.json'); const P = r.ok ? await r.json() : {};
  (P.games || []).forEach(g => { if (TSDB_SPORT[g.sport]) (g.teams || []).forEach(n => { const k = g.sport + '|' + chave(n); if (!procurar.has(k)) procurar.set(k, [g.sport, n, null]); }); }); } catch (e) {}
/* a mesma procura que as apps fazem (simLogo): se a app já encontra, não vale a pena perguntar ao TheSportsDB */
const GEN = new Set('united city real athletic atletico sporting town county rovers wanderers albion deportivo sport racing olympique stade union inter internacional nacional dynamo dinamo lisboa'.split(' '));
function appEncontra(T, name) {
  const n = chave(name); if (T[n]) return true;
  const A = n.split(' '), eq = (w, x) => w === x || (w.length >= 5 && x.length >= 5 && (x.startsWith(w) || w.startsWith(x)));
  for (const key in T) { const B = key.split(' ');
    if (A.every(w => B.some(x => eq(w, x))) && B.length - A.length <= 1 && !(A.length === 1 && GEN.has(A[0]))) return true;
    if (B.every(x => A.some(w => eq(w, x))) && B.length >= 2 && A.length - B.length <= 1) return true; }
  return new Set(A.filter(w => w.length >= 5 && !GEN.has(w) && T[w]).map(w => T[w])).size === 1;
}
let feitos = 0;
for (const [k, [sport, nome, pais]] of procurar) {
  const T = out.t[sport] = out.t[sport] || {}, ck = chave(nome);
  if (appEncontra(T, nome)) continue;                        // a ESPN já tem (ou a app encontra)
  if (k in extra) { if (extra[k]) T[ck] = extra[k]; continue; }   // já procurado noutra semana
  if (feitos >= MAX_TSDB) continue;
  // tenta o nome completo, depois o nome sem siglas e, por fim, a palavra mais própria do nome (ex.: «Académica de Coimbra» → «academica»)
  const palavras = ck.split(' '), propria = palavras.filter(w => w.length >= 5 && !GEN.has(w))[0];
  const tentativas = [...new Set([nome, ck, propria].filter(Boolean))];
  let url = '';
  for (const q of tentativas) {
    if (feitos >= MAX_TSDB) break;
    feitos++; await sleep(2200);
    try {
      const r = await fetch(`${TSDB}/searchteams.php?t=${encodeURIComponent(q)}`); const J = r.ok ? await r.json() : null;
      const L = ((J && J.teams) || []).filter(t => t.strSport === TSDB_SPORT[sport] && t.strBadge && (!pais || t.strCountry === pais) && !/women|feminin|u19|u21|u23/i.test(t.strTeam + ' ' + (t.strLeague || '')));
      // «Porto B»: só aceita uma equipa B se o nome pedido também for B
      const isB = / b$/.test(ck), t = L.find(x => / b$/i.test(chave(x.strTeam)) === isB);
      if (t) { url = t.strBadge.replace(/^http:/, 'https:') + '/small?s=1'; break; }
    } catch (e) { out.falhas.push('tsdb:' + q); }
  }
  extra[k] = url;
  if (url) { T[ck] = url; out.fontes.thesportsdb++; }
}
out.tsdb_procurados = feitos;
// confirmar que a imagem abre com o «&w=80&h=80» que a app junta; se não abrir, tenta outras formas do endereço
{
  const base = u => u.replace(/\/(small|tiny|medium)\?s=1$/, '').replace(/\?s=1$/, '');
  const formas = [b => b + '/small?s=1', b => b + '/tiny?s=1', b => b + '?s=1'];
  const u0 = Object.values(extra).find(Boolean); let ok = null; out.tsdb_teste = [];
  if (u0) for (const f of formas) { try { const r = await fetch(f(base(u0)) + '&w=80&h=80'); out.tsdb_teste.push(`${r.status} ${r.headers.get('content-type')}`); if (r.ok && /image/.test(r.headers.get('content-type') || '')) { ok = f; break; } } catch (e) { out.tsdb_teste.push('falhou'); } }
  if (u0) {
    const fix = u => u && !u.startsWith(ESPN_IMG) ? (ok ? ok(base(u)) : '') : u;
    Object.keys(extra).forEach(k => { extra[k] = fix(extra[k]); });
    Object.values(out.t).forEach(T => Object.keys(T).forEach(k => { const v = fix(T[k]); if (v) T[k] = v; else delete T[k]; }));
  }
}
out.fontes.espn = Object.values(out.t).reduce((s, T) => s + Object.values(T).filter(u => u.startsWith(ESPN_IMG)).length, 0);

/* nomes que as fontes (Polymarket, Zé, Betano…) escrevem de outra maneira */
const OUTROS = { football: { 'inter milan': 'internazionale', 'inter': 'internazionale', 'bayern munchen': 'bayern munich', 'bayern': 'bayern munich', 'psg': 'paris saint germain',
  'spurs': 'tottenham hotspur', 'tottenham': 'tottenham hotspur', 'wolves': 'wolverhampton wanderers', 'wolverhampton': 'wolverhampton wanderers', 'newcastle': 'newcastle united', 'west ham': 'west ham united',
  'brighton': 'brighton hove albion', 'nottm forest': 'nottingham forest', 'leicester': 'leicester city', 'leeds': 'leeds united', 'sheffield utd': 'sheffield united', 'man united': 'manchester united',
  'man city': 'manchester city', 'atletico': 'atletico madrid', 'atleti': 'atletico madrid', 'barca': 'barcelona', 'guimaraes': 'vitoria guimaraes', 'vitoria': 'vitoria guimaraes', 'sporting braga': 'braga',
  'koln': 'koln', 'cologne': 'koln', 'monchengladbach': 'borussia monchengladbach', 'gladbach': 'borussia monchengladbach', 'dortmund': 'borussia dortmund', 'leverkusen': 'bayer leverkusen',
  'frankfurt': 'eintracht frankfurt', 'roma': 'as roma', 'lazio': 'lazio', 'olympique marseille': 'marseille', 'olympique lyonnais': 'lyon', 'olympique lyon': 'lyon', 'saint etienne': 'st etienne', 'sport lisboa benfica': 'benfica', 'espanyol barcelona': 'espanyol', 'koln': 'cologne', 'real racing': 'racing santander',
  'deportivo coruna': 'deportivo', 'deportivo a coruna': 'deportivo', 'altach': 'rheindorf altach', 'basaksehir': 'istanbul basaksehir', 'rams basaksehir': 'istanbul basaksehir', 'al qadisiyah': 'al qadsiah' } };
Object.entries(OUTROS).forEach(([sport, M]) => { const T = out.t[sport] || {}; Object.entries(M).forEach(([a, b]) => { const kb = chave(b), ka = chave(a); if (T[kb] && !(ka in T)) T[ka] = T[kb]; }); });
out.n = Object.values(out.t).reduce((s, T) => s + Object.keys(T).length, 0);
fs.mkdirSync(DIR, { recursive: true });
if (out.n > 500) fs.writeFileSync(`${DIR}/simbolos.json`, JSON.stringify(out));
console.log(`teste imagem TheSportsDB: ${(out.tsdb_teste || []).join(' | ') || '—'}`);
console.log(`símbolos: ${out.n} nomes · ligas ok ${out.ligas.length} · falhas: ${out.falhas.join(', ') || 'nenhuma'}`);
