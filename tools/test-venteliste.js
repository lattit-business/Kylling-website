#!/usr/bin/env node
/* Tester for api/venteliste.js uten ekte Supabase: fetch byttes ut med en
   liten falsk tabell i minnet. Kjør: node tools/test-venteliste.js */
'use strict';

const assert = require('assert');
const path = require('path');

const FIL = path.join(__dirname, '..', 'api', 'venteliste.js');

/* Falsk Supabase (+ valgfri Upstash for grensen per IP) */
let rader, kall, redis, supabaseNede, utenSamtykkeKolonner, utenPakker;
function nullstill() {
  rader = new Map(); kall = []; redis = new Map();
  supabaseNede = false; utenSamtykkeKolonner = false; utenPakker = false;
}

global.fetch = async (url, opts) => {
  kall.push({ url, opts });
  if (url.includes('/rest/v1/venteliste')) {
    if (supabaseNede) { return { ok: false, status: 500, text: async () => 'nede' }; }
    if (opts.method === 'HEAD') {
      const m = url.match(/[?&]pakker=eq\.(\d+)/);
      if (m && utenPakker) { return { ok: false, status: 400, headers: { get: () => null }, text: async () => '' }; }
      const n = m ? [...rader.values()].filter((r) => r.pakker === Number(m[1])).length : rader.size;
      return { ok: true, status: 200, headers: { get: (k) => (k === 'content-range' ? '*/' + n : null) }, text: async () => '' };
    }
    if (opts.method === 'PATCH') {
      if (utenPakker) {
        return { ok: false, status: 400, text: async () => '{"code":"PGRST204","message":"Could not find the \'pakker\' column"}' };
      }
      const rad = rader.get(decodeURIComponent(url.split('telefon=eq.')[1]));
      if (rad) { Object.assign(rad, JSON.parse(opts.body)); }
      return { ok: true, status: 204, text: async () => '' };
    }
    if (opts.method === 'DELETE') {
      const nr = decodeURIComponent(url.split('telefon=eq.')[1]);
      rader.delete(nr);
      return { ok: true, status: 204, text: async () => '' };
    }
    const kropp = JSON.parse(opts.body);
    if (utenSamtykkeKolonner && 'samtykke_tid' in kropp) {
      return { ok: false, status: 400, text: async () => '{"code":"PGRST204","message":"Could not find the \'samtykke_tid\' column"}' };
    }
    /* return=representation: bare rader som faktisk ble lagt inn kommer tilbake */
    const ny = !rader.has(kropp.telefon);
    if (ny) { rader.set(kropp.telefon, kropp); }
    return { ok: true, status: 201, text: async () => '', json: async () => (ny ? [kropp] : []) };
  }
  if (url.endsWith('/pipeline')) {
    const [[, k]] = JSON.parse(opts.body);
    redis.set(k, (redis.get(k) || 0) + 1);
    return { ok: true, json: async () => [{ result: 'OK' }, { result: redis.get(k) }] };
  }
  throw new Error('uventet kall ' + url);
};

function last(env) {
  for (const k of ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'SUPABASE_SECRET_KEY', 'KV_REST_API_URL', 'KV_REST_API_TOKEN']) {
    delete process.env[k];
  }
  Object.assign(process.env, env);
  delete require.cache[require.resolve(FIL)];
  return require(FIL);
}

function kjor(fn, { method = 'POST', body = {}, headers = {} } = {}) {
  return new Promise((ok) => {
    const res = {
      statusCode: 0, hoder: {},
      setHeader(k, v) { this.hoder[k.toLowerCase()] = v; },
      end(tekst) { ok({ status: this.statusCode, data: JSON.parse(tekst), hoder: this.hoder }); }
    };
    const req = { method, body, headers: { host: 'barekylling.no', 'x-forwarded-for': '1.2.3.4', ...headers } };
    fn(req, res);
  });
}

const ENV = { SUPABASE_URL: 'https://abc.supabase.co/', SUPABASE_SERVICE_ROLE_KEY: 'eyJtest' };

(async () => {
  /* Normalisering */
  const { normaliserTelefon: n } = last(ENV);
  assert.strictEqual(n('912 34 567'), '+4791234567');
  assert.strictEqual(n('+47 412-34-567'), '+4741234567');
  assert.strictEqual(n('0047 91234567'), '+4791234567');
  assert.strictEqual(n('(+47) 912.34.567'), '+4791234567');
  assert.strictEqual(n('22 33 44 55'), null, 'fasttelefon');
  assert.strictEqual(n('9123456'), null, '7 siffer');
  assert.strictEqual(n('912345678'), null, '9 siffer');
  assert.strictEqual(n('+46 70 123 45 67'), null, 'utenlandsk');
  assert.strictEqual(n(91234567), null, 'ikke tekst');
  assert.strictEqual(n('9'.repeat(40)), null, 'for lang');

  /* Uten Supabase: 503 */
  nullstill();
  let fn = last({});
  let r = await kjor(fn, { body: { samtykke: true, telefon: '91234567' } });
  assert.strictEqual(r.status, 503);
  assert.strictEqual(kall.length, 0);

  /* Lagring med gammel JWT-nøkkel */
  nullstill();
  fn = last(ENV);
  r = await kjor(fn, { body: { samtykke: true, telefon: '912 34 567', kilde: 'cta' }, headers: { origin: 'https://barekylling.no' } });
  assert.strictEqual(r.status, 200);
  assert.deepStrictEqual(r.data, { ok: true, ny: true, mine: 1 });
  assert.strictEqual(r.hoder['cache-control'], 'no-store');
  assert.strictEqual(kall[0].url, 'https://abc.supabase.co/rest/v1/venteliste?on_conflict=telefon');
  assert.strictEqual(kall[0].opts.headers.apikey, 'eyJtest');
  assert.strictEqual(kall[0].opts.headers.Authorization, 'Bearer eyJtest');
  assert.match(kall[0].opts.headers.Prefer, /ignore-duplicates/);
  const lagret = JSON.parse(kall[0].opts.body);
  assert.strictEqual(lagret.telefon, '+4791234567');
  assert.strictEqual(lagret.kilde, 'cta');
  assert.strictEqual(lagret.samtykke_versjon, 'sms-drop1-boks-2026-12-06b');
  assert.ok(!isNaN(Date.parse(lagret.samtykke_tid)), 'samtykketidspunkt lagres');

  /* Samme nummer to ganger: ok, én rad */
  r = await kjor(fn, { body: { samtykke: true, telefon: '+4791234567' } });
  assert.strictEqual(r.status, 200);
  assert.strictEqual(r.data.ny, false, 'sto der fra før');
  assert.strictEqual(rader.size, 1);

  /* Maks 2 numre per nettleser. Kapselen holder hasher, aldri numre. */
  nullstill();
  const kapsel = (svar) => svar.hoder['set-cookie'].split(';')[0];
  r = await kjor(fn, { body: { samtykke: true, telefon: '91234567' } });
  assert.match(r.hoder['set-cookie'], /HttpOnly; Secure; SameSite=Lax/);
  assert.ok(!r.hoder['set-cookie'].includes('91234567'), 'nummeret står ikke i kapselen');
  r = await kjor(fn, { body: { samtykke: true, telefon: '91234568' }, headers: { cookie: kapsel(r) } });
  assert.strictEqual(r.data.mine, 2);
  const toNumre = kapsel(r);
  r = await kjor(fn, { body: { samtykke: true, telefon: '91234569' }, headers: { cookie: toNumre } });
  assert.strictEqual(r.status, 409);
  r = await kjor(fn, { body: { samtykke: true, telefon: '91234567' }, headers: { cookie: toNumre } });
  assert.strictEqual(r.status, 200, 'eget nummer på nytt er greit');

  /* Hvor mange pakker: lagres på nummeret, og nytt svar erstatter det gamle */
  const svarPakker = (telefon, pakker, cookie) => kjor(fn, { body: { handling: 'antall', telefon, pakker }, headers: cookie ? { cookie } : {} });
  r = await svarPakker('912 34 567', 6, toNumre);
  assert.deepStrictEqual([r.status, r.data], [200, { ok: true }]);
  assert.strictEqual(rader.get('+4791234567').pakker, 6);
  assert.strictEqual(kall[kall.length - 1].opts.method, 'PATCH');
  assert.deepStrictEqual(JSON.parse(kall[kall.length - 1].opts.body), { pakker: 6 }, 'bare antallet endres');
  await svarPakker('91234567', 10, toNumre);
  await svarPakker('91234568', 0, toNumre);
  assert.strictEqual(rader.get('+4791234567').pakker, 10);
  assert.strictEqual(rader.get('+4791234568').pakker, 0, '0 = for dyrt');
  assert.ok(rader.get('+4791234567').samtykke_tid, 'samtykket står urørt');

  /* Summen er offentlig, numrene er det ikke, og svaret mellomlagres */
  r = await kjor(fn, { method: 'GET' });
  assert.deepStrictEqual(r.data, { antall: 2, svar: 2, pakker: 10 });
  assert.match(r.hoder['cache-control'], /s-maxage=60/);

  /* Avvises: ugyldig antall, andres nummer, fremmed side */
  for (const ugyldig of [1, 5, 1000, -3, '6', null, undefined, 6.5]) {
    r = await svarPakker('91234567', ugyldig, toNumre);
    assert.strictEqual(r.status, 400, 'antall ' + ugyldig);
  }
  r = await svarPakker('91234567', 6);
  assert.strictEqual(r.status, 403, 'uten kapsel');
  r = await svarPakker('98765432', 6, toNumre);
  assert.strictEqual(r.status, 403, 'nummer fra en annen nettleser');
  r = await kjor(fn, { body: { handling: 'antall', telefon: '91234567', pakker: 6 }, headers: { cookie: toNumre, origin: 'https://ond.example' } });
  assert.strictEqual(r.status, 403);
  assert.strictEqual(rader.get('+4791234567').pakker, 10, 'ingenting ble endret');

  /* Kolonnen finnes ikke ennå: påmelding og telling virker, spørsmålet utelates */
  utenPakker = true;
  r = await kjor(fn, { method: 'GET' });
  assert.deepStrictEqual(r.data, { antall: 2 });
  r = await svarPakker('91234567', 6, toNumre);
  assert.deepStrictEqual([r.status, r.data.feil], [503, 'ikke-klar']);
  utenPakker = false;
  supabaseNede = true;
  r = await svarPakker('91234567', 6, toNumre);
  assert.strictEqual(r.status, 502);
  r = await kjor(fn, { method: 'GET' });
  assert.strictEqual(r.status, 502);

  /* Ny nøkkeltype (sb_secret_…): bare apikey */
  nullstill();
  fn = last({ SUPABASE_URL: 'https://abc.supabase.co', SUPABASE_SECRET_KEY: 'sb_secret_x' });
  r = await kjor(fn, { body: { samtykke: true, telefon: '41234567' } });
  assert.strictEqual(r.status, 200);
  assert.strictEqual(kall[0].opts.headers.apikey, 'sb_secret_x');
  assert.strictEqual(kall[0].opts.headers.Authorization, undefined);

  /* Ugyldig nummer, feil metode, feil opphav, robotfelle */
  nullstill();
  fn = last(ENV);
  r = await kjor(fn, { body: { samtykke: true, telefon: '12345678' } });
  assert.strictEqual(r.status, 400);
  r = await kjor(fn, { body: { email: 'a@b.no' } });
  assert.strictEqual(r.status, 400, 'e-post godtas ikke lenger');
  r = await kjor(fn, { method: 'GET' });
  assert.strictEqual(r.status, 200);
  assert.strictEqual(typeof r.data.antall, 'number', 'GET gir antall påmeldte');
  assert.ok(!('telefon' in r.data), 'GET gir aldri ut numre');
  r = await kjor(fn, { method: 'PUT' });
  assert.strictEqual(r.status, 405);
  r = await kjor(fn, { body: { samtykke: true, telefon: '91234567' }, headers: { origin: 'https://ond.example' } });
  assert.strictEqual(r.status, 403);
  r = await kjor(fn, { body: { samtykke: true, telefon: '91234567', nettside: 'http://spam' } });
  assert.strictEqual(r.status, 200);
  assert.strictEqual(rader.size, 0, 'robotfella lagrer ikke');

  /* Supabase feiler: 502 */
  supabaseNede = true;
  r = await kjor(fn, { body: { samtykke: true, telefon: '91234567' } });
  assert.strictEqual(r.status, 502);

  /* Grense per IP når Upstash finnes */
  nullstill();
  fn = last({ ...ENV, KV_REST_API_URL: 'https://redis.example', KV_REST_API_TOKEN: 't' });
  for (let i = 0; i < 10; i++) {
    r = await kjor(fn, { body: { samtykke: true, telefon: '9123456' + (i % 10) } });
    assert.strictEqual(r.status, 200, 'forsøk ' + (i + 1));
  }
  r = await kjor(fn, { body: { samtykke: true, telefon: '91234500' } });
  assert.strictEqual(r.status, 429);
  r = await kjor(fn, { body: { samtykke: true, telefon: '91234500' }, headers: { 'x-forwarded-for': '5.6.7.8' } });
  assert.strictEqual(r.status, 200, 'annen IP');
  /* Svarene har egen teller: full påmeldingsgrense stopper dem ikke */
  r = await kjor(fn, { body: { samtykke: true, telefon: '91234501' }, headers: { 'x-forwarded-for': '9.9.9.9' } });
  r = await kjor(fn, { body: { handling: 'antall', telefon: '91234501', pakker: 3 }, headers: { cookie: kapsel(r) } });
  assert.strictEqual(r.status, 200, 'egen teller for svar');

  /* Uten samtykke: 400, ingenting lagres */
  nullstill();
  fn = last(ENV);
  r = await kjor(fn, { body: { telefon: '91234567' } });
  assert.strictEqual(r.status, 400);
  assert.strictEqual(r.data.feil, 'samtykke-mangler');
  r = await kjor(fn, { body: { telefon: '91234567', samtykke: 'true' } });
  assert.strictEqual(r.status, 400, 'bare ekte true teller');
  assert.strictEqual(rader.size, 0);
  assert.strictEqual(kall.length, 0, 'Supabase kalles ikke uten samtykke');

  /* Robotfella virker fortsatt, også uten samtykke */
  r = await kjor(fn, { body: { telefon: '91234567', nettside: 'x' } });
  assert.strictEqual(r.status, 200);
  assert.strictEqual(kall.length, 0);

  /* Samtykkekolonnene mangler i Supabase: lagres likevel, uten dem */
  nullstill();
  utenSamtykkeKolonner = true;
  fn = last(ENV);
  r = await kjor(fn, { body: { telefon: '91234567', samtykke: true } });
  assert.strictEqual(r.status, 200);
  assert.strictEqual(rader.size, 1);
  assert.deepStrictEqual(JSON.parse(kall[1].opts.body), { telefon: '+4791234567', kilde: 'venteliste' });

  /* Avmelding: raden slettes, samme svar om nummeret ikke fantes */
  nullstill();
  fn = last(ENV);
  await kjor(fn, { body: { telefon: '91234567', samtykke: true } });
  assert.strictEqual(rader.size, 1);
  r = await kjor(fn, { body: { handling: 'avmeld', telefon: '912 34 567' }, headers: { origin: 'https://barekylling.no' } });
  assert.strictEqual(r.status, 200);
  assert.strictEqual(rader.size, 0, 'nummeret er slettet');
  assert.strictEqual(kall[1].opts.method, 'DELETE');
  assert.strictEqual(kall[1].url, 'https://abc.supabase.co/rest/v1/venteliste?telefon=eq.%2B4791234567');
  r = await kjor(fn, { body: { handling: 'avmeld', telefon: '41234567' } });
  assert.strictEqual(r.status, 200, 'samme svar når nummeret ikke sto der');
  r = await kjor(fn, { body: { handling: 'avmeld', telefon: '123' } });
  assert.strictEqual(r.status, 400);
  r = await kjor(fn, { body: { handling: 'avmeld', telefon: '91234567' }, headers: { origin: 'https://ond.example' } });
  assert.strictEqual(r.status, 403, 'avmelding bare fra egen side');
  supabaseNede = true;
  r = await kjor(fn, { body: { handling: 'avmeld', telefon: '91234567' } });
  assert.strictEqual(r.status, 502);

  console.log('venteliste: alle tester bestått');
})().catch((e) => { console.error(e); process.exit(1); });
