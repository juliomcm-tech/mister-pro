import test from 'node:test'; import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { notificar, mensagens, resumo } from '../robo/notificar.mjs';

const selTxt = a => a.sel + ' ' + a.casa;
test('textos das notificações', () => {
  const M = mensagens({ novas: [{ sel: '1', casa: 'Benfica', fora: 'Porto', odd: 2.1, bk: 'betano.pt' }], fechadas: [{ res: 'ganhou', stake: 2, odd: 2 }, { res: 'perdeu', stake: 1, odd: 3 }] }, selTxt);
  assert.equal(M.length, 2); assert.match(M[0].body, /2,10 \(Betano\)/); assert.match(M[1].body, /1 de 2 ganhas · \+1,00 €/);
  assert.equal(mensagens({ novas: [], fechadas: [] }, selTxt).length, 0);
});
test('inscrições da caixa, envio, cifra e desligar', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'notif-')), enviados = [], notas = [];
  const sub = { endpoint: 'https://push.exemplo/abc', keys: { p256dh: 'x', auth: 'y' } }, sub2 = { endpoint: 'https://push.exemplo/morto', keys: { p256dh: 'x', auth: 'y' } };
  let caixa = [{ event: 'message', message: JSON.stringify({ sub }) }, { event: 'message', message: JSON.stringify({ sub: sub2 }) }, { event: 'open' }];
  const deps = { priv: 'segredo-teste', fetch: async () => ({ ok: true, text: async () => caixa.map(x => JSON.stringify(x)).join('\n') }),
    webpush: { setVapidDetails() {}, async sendNotification(s, body) { if (s.endpoint.endsWith('morto')) { const e = new Error('gone'); e.statusCode = 410; throw e; } enviados.push([s.endpoint, JSON.parse(body).title]); } } };
  const R1 = await notificar(dir, { novas: [{ sel: '1', casa: 'A', fora: 'B', odd: 2, bk: 'betano.pt' }], fechadas: [] }, selTxt, s => notas.push(s), deps);
  assert.deepEqual(R1.h, [resumo(sub.endpoint)], 'resumo do telemóvel vivo (o morto saiu)');
  assert.ok(enviados.some(e => /ligadas/.test(e[1])), 'boas-vindas'); assert.ok(enviados.some(e => /apostou/.test(e[1])), 'aposta');
  const enc = fs.readFileSync(path.join(dir, 'subs.enc'), 'utf8'); assert.ok(!enc.includes('push.exemplo'), 'guardado cifrado');
  // segunda ronda: a caixa repete a mesma inscrição (não duplica) e depois pede para desligar
  enviados.length = 0; caixa = [{ event: 'message', message: JSON.stringify({ sub }) }];
  await notificar(dir, { novas: [], fechadas: [{ res: 'ganhou', stake: 1, odd: 2 }] }, selTxt, s => notas.push(s), deps);
  assert.deepEqual(enviados.map(e => e[1]), ['✅ Resultados do Mister Pro'], 'só uma inscrição viva, sem boas-vindas repetidas');
  enviados.length = 0; caixa = [{ event: 'message', message: JSON.stringify({ sub, teste: sub.endpoint }) }];
  await notificar(dir, { novas: [], fechadas: [] }, selTxt, s => notas.push(s), deps);
  assert.deepEqual(enviados.map(e => e[1]), ['🔔 Teste do robô do Mister Pro'], 'teste pedido pela app');
  enviados.length = 0; caixa = [{ event: 'message', message: JSON.stringify({ off: sub.endpoint }) }];
  await notificar(dir, { novas: [{ sel: 'X', casa: 'A', fora: 'B', odd: 3, bk: 'betano.pt' }], fechadas: [] }, selTxt, s => notas.push(s), deps);
  assert.equal(enviados.length, 0, 'desligado');
  // sem chave: não rebenta
  await notificar(dir, { novas: [{}], fechadas: [] }, selTxt, s => notas.push(s), {});
  assert.ok(notas.some(n => /VAPID_PRIVATE/.test(n)));
});
