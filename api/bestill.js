/* =============================================================================
   BARE KYLLING — BESTILLING (Vercel-funksjon)

   GET  /api/bestill
     → 200 { status: 'apen' | 'stengt' | 'utsolgt', betaling, test }
           betaling = Stripe er koblet til, test = nøkkelen er en testnøkkel
   GET  /api/bestill?ordre=cs_…
     → 200 { ok: true, antall, smak, levering, sum }   kvitteringen på /takk
     → 404 { feil: 'ukjent-ordre' }                    ikke funnet eller ikke fullført
           Adresse, navn og telefon sendes aldri tilbake herfra.
   POST /api/bestill { antall, saltPepper, levering, gate?, leilighet?, postnr?, nettside? }
     → 200 { url }                         adressen til Stripes betalingsside
     → 400 { feil: 'antall' | 'smak' | 'levering' | 'gate' | 'postnr' | 'omrade' }
     → 409 { feil: 'stengt' | 'utsolgt' }
     → 503 { feil: 'ikke-koblet' }         STRIPE_SECRET_KEY mangler

   Priser, størrelser, leveringsområde og hovedbryteren ligger i
   bare-kylling/js/content.js, den samme fila som siden bruker. Summen regnes
   alltid ut her. Det nettleseren viser, har ingenting å si for beløpet.

   Beløpet reserveres ved bestilling (capture_method: manual) og trekkes når
   Lars trykker «Capture» i Stripe på leveringsdagen. Forbrukertilsynets
   standardvilkår sier at kortet belastes samme dag som varen sendes.

   Vi lagrer ingenting selv. Bestillingen, adressen og kontaktinfoen ligger i
   Stripe, på betalingen, under «Metadata».

   Miljøvariabler (Vercel → Settings → Environment Variables):
     STRIPE_SECRET_KEY    sk_test_… i Preview, sk_live_… i Production.
                          En live-nøkkel virker bare på den ekte siden, så en
                          prøveside aldri kan ta imot ekte penger.
   ============================================================================= */
'use strict';

const crypto = require('crypto');
const BK = require('../bare-kylling/js/content.js');

const STRIPE = 'https://api.stripe.com/v1/checkout/sessions';
const STRIPE_VERSJON = '2026-12-16.endive';
const GRENSE = { antall: 20, vindu: 600 };
const SMAKER = { sp: 'Salt & Pepper', cl: 'Chili & Lime' };

function stripeNokkel(env) {
  const n = env.STRIPE_SECRET_KEY || '';
  if (/^(sk|rk)_test_/.test(n)) { return { nokkel: n, test: true }; }
  if (/^(sk|rk)_live_/.test(n) && env.VERCEL_ENV === 'production') { return { nokkel: n, test: false }; }
  return null;
}

/* Upstash (valgfritt) – samme oppslag som i venteliste.js */
function upstash(env) {
  const kandidater = Object.keys(env)
    .filter((k) => /(^|_)(KV_REST_API|UPSTASH_REDIS_REST)_URL$/.test(k))
    .sort((a, b) => a.length - b.length);
  for (const k of kandidater) {
    const t = k.replace(/_URL$/, '_TOKEN');
    if (env[k] && env[t]) { return { url: env[k].replace(/\/$/, ''), token: env[t] }; }
  }
  return null;
}

/* true når grensen er nådd. Feiler Upstash, slipper vi forespørselen gjennom. */
async function forMange(redis, req) {
  if (!redis) { return false; }
  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'ukjent';
  const hash = crypto.createHash('sha256').update('bk-bestill:' + redis.token + ':' + ip).digest('hex').slice(0, 20);
  const k = `bk:bestill:fart:${hash}:${Math.floor(Date.now() / 1000 / GRENSE.vindu)}`;
  try {
    const svar = await fetch(redis.url + '/pipeline', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + redis.token, 'Content-Type': 'application/json' },
      body: JSON.stringify([['SET', k, '0', 'EX', String(GRENSE.vindu + 5), 'NX'], ['INCR', k]])
    });
    if (!svar.ok) { return false; }
    const data = await svar.json();
    return Number(data[1] && data[1].result) > GRENSE.antall;
  } catch (e) {
    return false;
  }
}

function send(res, status, data) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(data));
}

async function lesKropp(req) {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) { return req.body; }
  let tekst = typeof req.body === 'string' ? req.body : Buffer.isBuffer(req.body) ? req.body.toString('utf8') : null;
  if (tekst === null) {
    tekst = await new Promise((ok, nei) => {
      let s = '';
      req.on('data', (b) => { s += b; if (s.length > 4000) { nei(new Error('for stor')); } });
      req.on('end', () => ok(s));
      req.on('error', nei);
    });
  }
  if (tekst.length > 4000) { throw new Error('for stor'); }
  return JSON.parse(tekst || '{}');
}

function status() {
  if (!BK.config.butikkAktiv) { return 'stengt'; }
  return BK.bestilling.utsolgt ? 'utsolgt' : 'apen';
}

/* Én linje ren tekst: ingen linjeskift eller styretegn, og en øvre lengde */
function rens(verdi, maks) {
  return typeof verdi === 'string' ? verdi.replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, maks) : '';
}

function iBergen(postnr) {
  const n = Number(postnr);
  return BK.bestilling.omrader.some(([fra, til]) => n >= fra && n <= til);
}

/* Gjør om det nettleseren sendte til en ordre, eller { feil } */
function lagOrdre(kropp) {
  const b = BK.bestilling;
  const storrelse = b.storrelser.find((s) => s.antall === kropp.antall);
  if (!storrelse) { return { feil: 'antall' }; }
  const sp = kropp.saltPepper;
  if (!Number.isInteger(sp) || sp < 0 || sp > storrelse.antall) { return { feil: 'smak' }; }
  const cl = storrelse.antall - sp;
  const smak = [[sp, SMAKER.sp], [cl, SMAKER.cl]].filter((d) => d[0] > 0).map((d) => d[0] + ' ' + d[1]).join(' + ');

  const ordre = { antall: storrelse.antall, pris: storrelse.pris, smak, levering: kropp.levering, frakt: 0, adresse: '' };
  if (kropp.levering === 'hent') { return ordre; }
  if (kropp.levering !== 'hjem') { return { feil: 'levering' }; }

  const gate = rens(kropp.gate, 120);
  const leilighet = rens(kropp.leilighet, 60);
  const postnr = rens(kropp.postnr, 4);
  if (gate.length < 3) { return { feil: 'gate' }; }
  if (!/^\d{4}$/.test(postnr)) { return { feil: 'postnr' }; }
  if (!iBergen(postnr)) { return { feil: 'omrade' }; }
  ordre.adresse = gate + (leilighet ? ', ' + leilighet : '') + ', ' + postnr;
  ordre.frakt = ordre.antall >= b.levering.gratisFra ? 0 : b.levering.pris;
  return ordre;
}

function stripeSkjema(ordre, rot) {
  const b = BK.bestilling;
  const hjem = ordre.levering === 'hjem';
  const p = new URLSearchParams();
  const linje = (i, navn, beskrivelse, kroner) => {
    p.set(`line_items[${i}][quantity]`, '1');
    p.set(`line_items[${i}][price_data][currency]`, 'nok');
    p.set(`line_items[${i}][price_data][unit_amount]`, String(kroner * 100));
    p.set(`line_items[${i}][price_data][product_data][name]`, navn);
    p.set(`line_items[${i}][price_data][product_data][description]`, beskrivelse);
  };
  p.set('mode', 'payment');
  p.set('locale', 'nb');
  linje(0, `${ordre.antall} pakker Bare Kylling`, `${ordre.smak}, ${BK.pakkevekt} g per pakke`, ordre.pris);
  if (ordre.frakt) { linje(1, 'Levering på døra', 'Til ' + ordre.adresse, ordre.frakt); }

  p.set('phone_number_collection[enabled]', 'true');
  p.set('custom_fields[0][key]', 'navn');
  p.set('custom_fields[0][type]', 'text');
  p.set('custom_fields[0][label][type]', 'custom');
  p.set('custom_fields[0][label][custom]', hjem ? 'Navn på ringeklokka' : 'Navnet ditt');
  p.set('custom_text[submit][message]', 'Beløpet reserveres nå og trekkes den dagen du får kyllingen.');

  p.set('payment_intent_data[capture_method]', 'manual');
  p.set('payment_intent_data[description]', `${b.drop}: ${ordre.smak}, ${hjem ? ordre.adresse : 'hentes'}`);
  const data = {
    drop: b.drop,
    antall: String(ordre.antall),
    smak: ordre.smak,
    levering: ordre.levering,
    adresse: hjem ? ordre.adresse : b.hentested
  };
  Object.keys(data).forEach((k) => {
    p.set(`metadata[${k}]`, data[k]);
    p.set(`payment_intent_data[metadata][${k}]`, data[k]);
  });

  /* Betalingssiden lukker etter en time, så ingen betaler lenge etter fristen */
  p.set('expires_at', String(Math.floor(Date.now() / 1000) + 3600));
  p.set('success_url', rot + '/takk?ordre={CHECKOUT_SESSION_ID}');
  p.set('cancel_url', rot + '/bestill?avbrutt=1');
  return p;
}

async function kvittering(res, stripe, id) {
  if (!stripe || !/^cs_(test|live)_[A-Za-z0-9]{10,200}$/.test(id)) { return send(res, 404, { feil: 'ukjent-ordre' }); }
  try {
    const svar = await fetch(STRIPE + '/' + id, {
      headers: { Authorization: 'Bearer ' + stripe.nokkel, 'Stripe-Version': STRIPE_VERSJON }
    });
    const o = svar.ok ? await svar.json() : null;
    /* Med reservasjon er payment_status «unpaid» til beløpet trekkes, så det er
       status «complete» som sier at bestillingen er gjennomført. */
    if (!o || o.status !== 'complete' || !o.metadata || !o.metadata.antall) { return send(res, 404, { feil: 'ukjent-ordre' }); }
    return send(res, 200, {
      ok: true,
      antall: Number(o.metadata.antall),
      smak: o.metadata.smak,
      levering: o.metadata.levering,
      sum: o.amount_total / 100
    });
  } catch (e) {
    console.error('bestill: kvittering feilet, ' + e.message);
    return send(res, 502, { feil: 'stripe' });
  }
}

module.exports = async function bestill(req, res) {
  const stripe = stripeNokkel(process.env);

  if (req.method === 'GET') {
    const ordre = new URL(req.url, 'http://x').searchParams.get('ordre');
    if (ordre !== null) { return kvittering(res, stripe, ordre); }
    return send(res, 200, { status: status(), betaling: !!stripe, test: !!(stripe && stripe.test) });
  }
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    return send(res, 405, { feil: 'metode' });
  }

  /* Bare fra egen side. Adressen Stripe sender kunden tilbake til, bygges av samme vert. */
  const vert = req.headers['x-forwarded-host'] || req.headers.host;
  let opphav = null;
  try { opphav = new URL(req.headers.origin); } catch (e) { /* mangler eller ugyldig */ }
  if (!opphav || opphav.host !== vert) { return send(res, 403, { feil: 'opphav' }); }

  let kropp;
  try {
    kropp = await lesKropp(req);
  } catch (e) {
    return send(res, /stor/.test(e.message) ? 413 : 400, { feil: 'kropp' });
  }
  if (!kropp || typeof kropp !== 'object') { return send(res, 400, { feil: 'kropp' }); }

  /* Skjult felt: roboter fyller det ut, mennesker ser det ikke */
  if (kropp.nettside) { return send(res, 400, { feil: 'kropp' }); }

  const na = status();
  if (na !== 'apen') { return send(res, 409, { feil: na }); }

  const ordre = lagOrdre(kropp);
  if (ordre.feil) { return send(res, 400, ordre); }
  if (!stripe) { return send(res, 503, { feil: 'ikke-koblet' }); }
  if (await forMange(upstash(process.env), req)) { return send(res, 429, { feil: 'for-mange' }); }

  try {
    const svar = await fetch(STRIPE, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + stripe.nokkel,
        'Stripe-Version': STRIPE_VERSJON,
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      body: stripeSkjema(ordre, opphav.origin).toString()
    });
    const data = await svar.json().catch(() => ({}));
    if (!svar.ok || !data.url) {
      const f = data.error || {};
      console.error('bestill: Stripe svarte ' + svar.status + ' ' + (f.type || '') + ' ' + (f.param || '') + ' ' + (f.message || ''));
      return send(res, 502, { feil: 'stripe' });
    }
    return send(res, 200, { url: data.url });
  } catch (e) {
    console.error('bestill: ' + e.message);
    return send(res, 502, { feil: 'stripe' });
  }
};
