/* Notificações do Mister Pro (Web Push), sem servidor:
   - a app, quando ligas as notificações, deixa a inscrição numa "caixa de correio" pública do ntfy.sh (só o endereço do telemóvel;
     ninguém consegue enviar notificações sem a chave privada VAPID, que fica só no segredo VAPID_PRIVATE do GitHub)
   - o robô, em cada ronda, recolhe as inscrições novas e guarda-as cifradas (dados/subs.enc)
   - quando há apostas novas ou resultados, envia a notificação */
import fs from 'node:fs';
import crypto from 'node:crypto';

export const VAPID_PUBLIC = 'BL2JK8rFxzOlIUZ095Vir_37EnBljV-aefLen5KO1bbrU66nhRgFVjwX-dcnWyy0daGA47LoFrTvFfXcqrU3RVE';
export const CAIXA = 'mister-pro-jmcm-inscricoes-7f3k9q';
const chave = priv => crypto.createHash('sha256').update('mister-pro|' + priv).digest();

function lerCifrado(file, priv) {
  try {
    const b = Buffer.from(fs.readFileSync(file, 'utf8'), 'base64'), iv = b.subarray(0, 12), tag = b.subarray(12, 28), data = b.subarray(28);
    const d = crypto.createDecipheriv('aes-256-gcm', chave(priv), iv); d.setAuthTag(tag);
    return JSON.parse(Buffer.concat([d.update(data), d.final()]).toString('utf8'));
  } catch (e) { return []; }
}
function gravarCifrado(file, priv, obj) {
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', chave(priv), iv);
  const data = Buffer.concat([c.update(JSON.stringify(obj), 'utf8'), c.final()]);
  fs.writeFileSync(file, Buffer.concat([iv, c.getAuthTag(), data]).toString('base64'));
}

/* texto das notificações a partir do que aconteceu nesta ronda */
export function mensagens(ev, selTxt) {
  const M = [];
  const odd = x => x.toFixed(2).replace('.', ',');
  if (ev.novas && ev.novas.length) {
    const a = ev.novas;
    M.push({ title: a.length === 1 ? '💎 O Mister Pro apostou' : `💎 O Mister Pro fez ${a.length} apostas`,
      body: a.slice(0, 3).map(x => `${selTxt(x)} @ ${odd(x.odd)} (${x.bk === 'bwin' ? 'Bwin' : 'Betano'}) · ${x.casa} – ${x.fora}`).join('\n') + (a.length > 3 ? `\n+${a.length - 3}…` : ''),
      url: './#apostas', tag: 'pro-apostas' });
  }
  if (ev.fechadas && ev.fechadas.length) {
    const g = ev.fechadas.filter(x => x.res === 'ganhou'), lucro = ev.fechadas.reduce((s, x) => s + (x.res === 'ganhou' ? x.stake * (x.odd - 1) : x.res === 'perdeu' ? -x.stake : 0), 0);
    M.push({ title: `${lucro >= 0 ? '✅' : '❌'} Resultados do Mister Pro`, body: `${g.length} de ${ev.fechadas.length} ganhas · ${lucro >= 0 ? '+' : '−'}${Math.abs(lucro).toFixed(2).replace('.', ',')} €`, url: './#apostas', tag: 'pro-resultados' });
  }
  return M;
}

export async function notificar(DIR, ev, selTxt, nota, deps = {}) {
  const priv = deps.priv || process.env.VAPID_PRIVATE;
  if (!priv) { if ((ev.novas || []).length) nota('notificações: falta o segredo VAPID_PRIVATE'); return null; }
  let webpush = deps.webpush; try { webpush = webpush || (await import('web-push')).default; } catch (e) { nota('notificações: biblioteca web-push em falta'); return null; }
  webpush.setVapidDetails('mailto:juliomcm@hotmail.com', VAPID_PUBLIC, priv);
  const file = `${DIR}/subs.enc`; let subs = lerCifrado(file, priv), mudou = false;
  // inscrições novas (e pedidos para desligar) deixados pela app na caixa do ntfy (guarda 12 h; o robô passa de 4 em 4 a 8 em 8 h)
  const novas = [], testes = [];
  try {
    const r = await (deps.fetch || fetch)(`https://ntfy.sh/${CAIXA}/json?poll=1&since=all`);
    const t = r.ok ? await r.text() : '';
    t.split('\n').filter(Boolean).forEach(l => { try { const m = JSON.parse(l); if (m.event !== 'message') return; const x = JSON.parse(m.message);
      if (x.teste) testes.push(x.teste);
      if (x.off) { const n0 = subs.length; subs = subs.filter(s => s.endpoint !== x.off); if (subs.length !== n0) mudou = true; return; }
      if (x.sub && x.sub.endpoint && x.sub.keys && !subs.some(s => s.endpoint === x.sub.endpoint)) { subs.push(x.sub); novas.push(x.sub); mudou = true; } } catch (e) {} });
  } catch (e) { nota('notificações: caixa do ntfy sem resposta'); }
  const envia = async (s, msg) => {
    try { await webpush.sendNotification(s, JSON.stringify(msg), { TTL: 12 * 3600, urgency: 'high' }); return true; }
    catch (e) { if (e.statusCode === 404 || e.statusCode === 410) { subs = subs.filter(x => x.endpoint !== s.endpoint); mudou = true; } return false; }
  };
  for (const s of novas) await envia(s, { title: '🔔 Notificações do Mister Pro ligadas', body: 'Vais receber um aviso quando o Pro apostar e quando houver resultados.', url: './#inicio', tag: 'pro-ok' });
  for (const ep of [...new Set(testes)]) { const s = subs.find(x => x.endpoint === ep); if (s) await envia(s, { title: '🔔 Teste do robô do Mister Pro', body: 'Chegou! As notificações deste telemóvel estão a funcionar ✅', url: './#inicio', tag: 'pro-teste-robo' }); }
  const M = mensagens(ev, selTxt); let ok = 0;
  for (const msg of M) for (const s of [...subs]) if (await envia(s, msg)) ok++;
  if (mudou) gravarCifrado(file, priv, subs);
  if (novas.length || M.length) nota(`notificações: ${subs.length} telemóve${subs.length === 1 ? 'l' : 'is'}, ${novas.length} novo(s), ${ok} enviadas`);
  // para a app saber se o robô já tem este telemóvel: só um resumo curto do endereço (não dá para enviar nada com isto)
  return { n: subs.length, h: subs.map(s => resumo(s.endpoint)), quando: new Date().toISOString() };
}
export const resumo = ep => crypto.createHash('sha256').update(String(ep)).digest('hex').slice(0, 10);
