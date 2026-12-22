#!/usr/bin/env node
/* Tester for api/bestill.js uten ekte Stripe: fetch byttes ut med en falsk.
   Kjør: node tools/test-bestill.js */
'use strict';

const assert = require('assert');
const path = require('path');
const BK = require('../bare-kylling/js/content.js');
const bestill = require(path.join(__dirname, '..', 'api', 'bestill.js'));

let kall, stripeSvar, redis;
global.fetch = async (url, opts = {}) => {
  if (url.endsWith('/pipeline')) { redis += 1; return { ok: true, json: async () => [{}, { result: redis }] }; }
  kall.push({ url, opts, p: new URLSearchParams(opts.body || '') });
  return stripeSvar;
};
const OK = { ok: true, status: 200, json: async () => ({ url: 'https://checkout.stripe.com/c/pay/cs_test_x' }) };

function kjor({ method = 'POST', url = '/api/bestill', body, headers = {}, env = { STRIPE_SECRET_KEY: 'sk_test_abc' } } = {}) {
  ['STRIPE_SECRET_KEY', 'VERCEL_ENV', 'KV_REST_API_URL', 'KV_REST_API_TOKEN'].forEach((k) => delete process.env[k]);
  Object.assign(process.env, env);
  kall = []; stripeSvar = kjor.svar || OK;
  return new Promise((ok) => {
    const res = { statusCode: 0, setHeader() {}, end(t) { ok({ status: this.statusCode, data: JSON.parse(t) }); } };
    bestill({ method, url, body, headers: { host: 'barekylling.no', origin: 'https://barekylling.no', 'x-forwarded-for': '1.2.3.4', ...headers } }, res);
  });
}
const HJEM = { antall: 6, saltPepper: 4, levering: 'hjem', gate: 'Kong Oscars gate 12', leilighet: '2. etg', postnr: '5017' };
const HENT = { antall: 10, saltPepper: 5, levering: 'hent' };
const tester = [];
const test = (navn, fn) => tester.push([navn, fn]);

test('levering: riktig sum, adresse og frakt sendes til Stripe', async () => {
  const r = await kjor({ body: HJEM });
  assert.deepStrictEqual(r, { status: 200, data: { url: 'https://checkout.stripe.com/c/pay/cs_test_x' } });
  const p = kall[0].p;
  assert.strictEqual(p.get('line_items[0][price_data][unit_amount]'), '37900');
  assert.strictEqual(p.get('line_items[1][price_data][unit_amount]'), '2900');
  assert.strictEqual(p.get('metadata[adresse]'), 'Kong Oscars gate 12, 2. etg, 5017');
  assert.strictEqual(p.get('payment_intent_data[metadata][smak]'), '4 Salt & Pepper + 2 Chili & Lime');
  assert.strictEqual(p.get('success_url'), 'https://barekylling.no/takk?ordre={CHECKOUT_SESSION_ID}');
});
test('beløpet reserveres, det trekkes ikke med en gang', async () => {
  await kjor({ body: HJEM });
  assert.strictEqual(kall[0].p.get('payment_intent_data[capture_method]'), 'manual');
});
test('gratis levering fra 8 pakker', async () => {
  await kjor({ body: { ...HJEM, antall: 10, saltPepper: 0 } });
  assert.strictEqual(kall[0].p.get('line_items[0][price_data][unit_amount]'), '59900');
  assert.strictEqual(kall[0].p.get('line_items[1][quantity]'), null);
  assert.strictEqual(kall[0].p.get('metadata[smak]'), '10 Chili & Lime');
});
test('henting: ingen frakt, og adressen er hentestedet', async () => {
  await kjor({ body: HENT });
  assert.strictEqual(kall[0].p.get('line_items[1][quantity]'), null);
  assert.strictEqual(kall[0].p.get('metadata[adresse]'), BK.bestilling.hentested);
});
test('prisen fra nettleseren blir ignorert', async () => {
  await kjor({ body: { ...HENT, pris: 1, totalt: 1 } });
  assert.strictEqual(kall[0].p.get('line_items[0][price_data][unit_amount]'), '59900');
});
[['antall', { antall: 4 }], ['antall', { antall: '6' }], ['smak', { saltPepper: 7 }], ['smak', { saltPepper: -1 }], ['smak', { saltPepper: 1.5 }],
  ['levering', { levering: 'drone' }], ['gate', { gate: ' ' }], ['postnr', { postnr: '50' }], ['omrade', { postnr: '0150' }], ['omrade', { postnr: '5200' }]]
  .forEach(([feil, endring]) => test('avviser ' + JSON.stringify(endring), async () => {
    const r = await kjor({ body: { ...HJEM, ...endring } });
    assert.deepStrictEqual([r.status, r.data.feil, kall.length], [400, feil, 0]);
  }));
test('leverer i alle deler av Bergen', async () => {
  for (const postnr of ['5003', '5099', '5184', '5221', '5268']) {
    assert.strictEqual((await kjor({ body: { ...HJEM, postnr } })).status, 200, postnr);
  }
});
test('linjeskift og tagger i adressen fjernes', async () => {
  await kjor({ body: { ...HJEM, gate: 'Gata 1\n<b>x</b>' } });
  assert.ok(!/[<>\n]/.test(kall[0].p.get('metadata[adresse]')));
});
test('uten nøkkel: 503, og GET sier at betalingen ikke er koblet til', async () => {
  assert.strictEqual((await kjor({ body: HENT, env: {} })).status, 503);
  assert.deepStrictEqual((await kjor({ method: 'GET', env: {} })).data, { status: 'apen', betaling: false, test: false });
});
test('live-nøkkel virker bare på den ekte siden', async () => {
  assert.strictEqual((await kjor({ body: HENT, env: { STRIPE_SECRET_KEY: 'sk_live_abc', VERCEL_ENV: 'preview' } })).status, 503);
  assert.strictEqual((await kjor({ body: HENT, env: { STRIPE_SECRET_KEY: 'sk_live_abc', VERCEL_ENV: 'production' } })).status, 200);
});
test('stengt og utsolgt gir 409', async () => {
  BK.config.butikkAktiv = false;
  assert.deepStrictEqual((await kjor({ body: HENT })).data, { feil: 'stengt' });
  BK.config.butikkAktiv = true; BK.bestilling.utsolgt = true;
  assert.deepStrictEqual((await kjor({ body: HENT })).data, { feil: 'utsolgt' });
  BK.bestilling.utsolgt = false;
});
test('andre nettsteder og kall uten opphav avvises', async () => {
  assert.strictEqual((await kjor({ body: HENT, headers: { origin: 'https://ond.no' } })).status, 403);
  assert.strictEqual((await kjor({ body: HENT, headers: { origin: undefined } })).status, 403);
});
test('robotfeltet stopper bestillingen', async () => {
  assert.strictEqual((await kjor({ body: { ...HENT, nettside: 'x' } })).status, 400);
  assert.strictEqual(kall.length, 0);
});
test('for mange forsøk gir 429', async () => {
  redis = 20;
  assert.strictEqual((await kjor({ body: HENT, env: { STRIPE_SECRET_KEY: 'sk_test_abc', KV_REST_API_URL: 'https://r', KV_REST_API_TOKEN: 't' } })).status, 429);
});
test('feil fra Stripe gir 502 uten detaljer til kunden', async () => {
  kjor.svar = { ok: false, status: 400, json: async () => ({ error: { type: 'x', message: 'hemmelig' } }) };
  const r = await kjor({ body: HENT }); kjor.svar = null;
  assert.deepStrictEqual(r, { status: 502, data: { feil: 'stripe' } });
});
const ID = 'cs_test_a1b2c3d4e5f6g7';
test('kvittering: bare fullførte ordre, og aldri adresse eller navn', async () => {
  const o = { status: 'complete', payment_status: 'unpaid', amount_total: 40800, customer_details: { email: 'a@b.no' },
    metadata: { antall: '6', smak: '4 Salt & Pepper + 2 Chili & Lime', levering: 'hjem', adresse: 'Gata 1' } };
  kjor.svar = { ok: true, status: 200, json: async () => o };
  assert.deepStrictEqual((await kjor({ method: 'GET', url: '/api/bestill?ordre=' + ID })).data,
    { ok: true, antall: 6, smak: '4 Salt & Pepper + 2 Chili & Lime', levering: 'hjem', sum: 408 });
  o.status = 'open';
  assert.strictEqual((await kjor({ method: 'GET', url: '/api/bestill?ordre=' + ID })).status, 404);
  kjor.svar = null;
});
test('kvittering: ugyldig id sendes aldri videre til Stripe', async () => {
  assert.strictEqual((await kjor({ method: 'GET', url: '/api/bestill?ordre=../../customers' })).status, 404);
  assert.strictEqual(kall.length, 0);
});

(async () => {
  const stille = console.error; console.error = () => {};
  let feilet = 0;
  for (const [navn, fn] of tester) {
    try { await fn(); console.log('ok    ' + navn); } catch (e) { feilet += 1; console.log('FEIL  ' + navn + '\n      ' + e.message); }
  }
  console.error = stille;
  console.log(`\n${tester.length - feilet} av ${tester.length} tester gikk`);
  process.exit(feilet ? 1 : 0);
})();
