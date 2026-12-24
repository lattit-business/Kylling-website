/* =============================================================================
   BARE KYLLING — VENTELISTE (Vercel-funksjon)

   POST /api/venteliste { telefon, samtykke: true, kilde?, nettside? }
     → 200 { ok: true }                    nummeret står på lista (også om det sto der fra før)
     → 400 { feil: 'ugyldig-nummer' }       ikke et norsk mobilnummer
     → 400 { feil: 'samtykke-mangler' }     samtykkeboksen er ikke krysset av
     → 409 { feil: 'allerede-paameldt' }    denne nettleseren har allerede meldt på
                                            2 andre numre (maks 2 per bruker)
   Svaret på en vellykket påmelding er { ok: true, ny, mine }, der ny er false
   når nummeret sto på lista fra før, og mine er hvor mange numre denne
   nettleseren har meldt på.
   GET  /api/venteliste
     → 200 { antall, svar?, pakker? }      hvor mange som står på lista (bare tall,
                                            ingen numre), mellomlagret i 60 sekunder.
                                            svar = hvor mange som har sagt hvor mye de
                                            ville kjøpt, pakker = summen. De to utelates
                                            til kolonnen «pakker» finnes i Supabase, og
                                            da stiller siden heller ikke spørsmålet.
   POST /api/venteliste { handling: 'antall', telefon, pakker }
     → 200 { ok: true }                    ønsket antall er lagret på nummeret (0, 3, 6 eller 10)
     → 400 { feil: 'pakker' }               ikke et gyldig antall
     → 403 { feil: 'ikke-paameldt' }        nummeret er ikke meldt på fra denne nettleseren
     → 503 { feil: 'ikke-klar' }            kolonnen «pakker» mangler
   POST /api/venteliste { handling: 'avmeld', telefon, nettside? }
     → 200 { ok: true }                    nummeret er slettet (samme svar om det
                                            ikke sto på lista, så ingen kan sjekke
                                            hvem som står der)
     → 403 / 405 / 413 / 429                feil opphav, metode, størrelse eller for mange forsøk
     → 503 { feil: 'ikke-koblet' }          Supabase er ikke satt opp

   Lagres i Supabase-tabellen «venteliste» (se supabase/venteliste.sql). Nummeret
   lagres som +47XXXXXXXX, og samme nummer lagres bare én gang.

   Samtykke (markedsføringsloven § 15 og GDPR art. 6 nr. 1 a): skjemaet har en
   uforhåndskrysset boks, og serveren lagrer ingenting uten samtykke: true.
   Tidspunktet og hvilken tekst som ble godtatt lagres i kolonnene
   samtykke_tid og samtykke_versjon. Mangler kolonnene (SQL-en i
   supabase/venteliste.sql er ikke kjørt på nytt), lagres nummeret uten dem,
   og loggen sier fra, så påmeldingen aldri stopper av den grunn.

   Miljøvariabler (Vercel → Settings → Environment Variables, eller automatisk
   fra Supabase-integrasjonen i Vercel Marketplace):
     SUPABASE_URL                     https://<prosjekt>.supabase.co
     SUPABASE_SERVICE_ROLE_KEY        hemmelig nøkkel (eller SUPABASE_SECRET_KEY)
   Nøkkelen brukes bare her på serveren og sendes aldri til nettleseren.
   Tabellen har Row Level Security på uten regler, så den offentlige
   anon-nøkkelen kan verken lese eller skrive.

   Vern mot misbruk:
   - Bare forespørsler fra egen side (Origin må være samme vert).
   - Et skjult felt («nettside») som bare roboter fyller ut. Fylles det ut,
     svarer vi ok, men lagrer ingenting.
   - Maks 2 numre per bruker: etter en påmelding setter serveren den
     nødvendige informasjonskapselen bk_paameldt (HttpOnly, 12 måneder) med en
     hash av hvert nummer, aldri selve numrene. Prøver samme nettleser et
     tredje nummer, svarer vi 409. Et nummer som står der fra før er greit.
     Avmelding tar nummeret ut av kapselen. Siden husker det samme i localStorage («bk-paameldt»).
   - Valgfri grense per IP-adresse hvis Upstash Redis er koblet til (samme
     database som topplista): 10 forsøk per 10 minutter. Bare en hash av
     adressen brukes, aldri selve adressen.
   ============================================================================= */
'use strict';

const crypto = require('crypto');

const TABELL = 'venteliste';
const GRENSE = { antall: 10, vindu: 600 };
/* Bytt når samtykketeksten i skjemaet endres, så vi vet hva hver enkelt sa ja til */
const SAMTYKKE_VERSJON = 'sms-drop1-boks-2026-12-06b';
/* Det folk kan svare på «Hvor mange ville du kjøpt først?». 0 = for dyrt.
   Endrer du disse, må sjekken i supabase/venteliste.sql endres også. */
const PAKKER = [0, 3, 6, 10];

function supabase(env) {
  const url = env.SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL || '';
  const nokkel = env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_SECRET_KEY || '';
  return { url: url.replace(/\/$/, ''), nokkel };
}

/* Upstash (valgfritt) – samme oppslag som i toppliste.js */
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

/* Norsk mobilnummer: 8 siffer som starter på 4 eller 9, med eller uten +47/0047.
   Mellomrom, bindestrek, punktum og parenteser tillates. Gir +47XXXXXXXX eller null. */
function normaliserTelefon(verdi) {
  if (typeof verdi !== 'string' || verdi.length > 30) { return null; }
  let s = verdi.replace(/[\s\-.()]/g, '');
  if (s.startsWith('+47')) { s = s.slice(3); } else if (s.startsWith('0047')) { s = s.slice(4); }
  return /^[49]\d{7}$/.test(s) ? '+47' + s : null;
}

/* Maks 2 numre per bruker (se toppen). Kapselen holder bare hasher. */
const KAPSEL = 'bk_paameldt';
const MAKS_PER_BRUKER = 2;
const KAPSEL_ALDER = 60 * 60 * 24 * 365;

function nummerHash(telefon, salt) {
  return crypto.createHash('sha256').update('bk-paameldt:' + salt + ':' + telefon).digest('hex').slice(0, 24);
}

/* Gir listen med hasher (tom liste hvis ingen kapsel) */
function lesKapsel(req) {
  const m = String(req.headers.cookie || '').match(new RegExp('(?:^|;\\s*)' + KAPSEL + '=([a-f0-9.]+)'));
  return m ? m[1].split('.').filter((h) => /^[a-f0-9]{24}$/.test(h)).slice(0, MAKS_PER_BRUKER) : [];
}

function settKapsel(res, hasher) {
  const verdi = hasher.join('.');
  res.setHeader('Set-Cookie', KAPSEL + '=' + verdi + '; Path=/; Max-Age=' + (verdi ? KAPSEL_ALDER : 0) +
    '; HttpOnly; Secure; SameSite=Lax');
}

function send(res, status, data, mellomlager) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', mellomlager || 'no-store');
  res.end(JSON.stringify(data));
}

async function lesKropp(req) {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) { return req.body; }
  let tekst = typeof req.body === 'string' ? req.body : Buffer.isBuffer(req.body) ? req.body.toString('utf8') : null;
  if (tekst === null) {
    tekst = await new Promise((ok, nei) => {
      let s = '';
      req.on('data', (b) => { s += b; if (s.length > 2000) { nei(new Error('for stor')); } });
      req.on('end', () => ok(s));
      req.on('error', nei);
    });
  }
  if (tekst.length > 2000) { throw new Error('for stor'); }
  return JSON.parse(tekst || '{}');
}

function ipHash(req, salt) {
  const fwd = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  const ip = fwd || String(req.headers['x-real-ip'] || '') || (req.socket && req.socket.remoteAddress) || 'ukjent';
  return crypto.createHash('sha256').update('bk-venteliste:' + salt + ':' + ip).digest('hex').slice(0, 20);
}

/* true når grensen er nådd. Feiler Upstash, slipper vi forespørselen gjennom. */
async function forMange(redis, ip, navn) {
  if (!redis) { return false; }
  const vindu = Math.floor(Date.now() / 1000 / GRENSE.vindu);
  const k = `bk:venteliste:${navn}:${ip}:${vindu}`;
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

module.exports = async function venteliste(req, res) {
  const db = supabase(process.env);
  if (!db.url || !db.nokkel) {
    console.error('venteliste: Supabase er ikke koblet til. Se «Venteliste (Supabase)» i README.md.');
    return send(res, 503, { feil: 'ikke-koblet', hjelp: 'Supabase er ikke koblet til. Se «Venteliste (Supabase)» i README.md.' });
  }

  /* Antall påmeldte til plass-baren, og hvor mange pakker de ønsker seg.
     Bare tall, aldri numre. */
  if (req.method === 'GET') {
    const h = { apikey: db.nokkel, Prefer: 'count=exact' };
    if (db.nokkel.startsWith('eyJ')) { h.Authorization = 'Bearer ' + db.nokkel; }
    const tell = async (filter) => {
      const svar = await fetch(`${db.url}/rest/v1/${TABELL}?select=telefon${filter}`, { method: 'HEAD', headers: h });
      const omrade = svar.headers && svar.headers.get ? svar.headers.get('content-range') : '';
      const n = parseInt(String(omrade || '').split('/')[1], 10);
      return svar.ok && !isNaN(n) ? n : null;
    };
    try {
      const [antall, ...perSvar] = await Promise.all([tell(''), ...PAKKER.map((p) => tell('&pakker=eq.' + p))]);
      if (antall === null) { return send(res, 502, { feil: 'telling' }); }
      const data = { antall };
      if (perSvar.every((n) => n !== null)) {
        data.svar = perSvar.reduce((sum, n) => sum + n, 0);
        data.pakker = perSvar.reduce((sum, n, i) => sum + n * PAKKER[i], 0);
      }
      return send(res, 200, data, 'public, s-maxage=60, stale-while-revalidate=300');
    } catch (e) {
      console.error('venteliste: telling feilet', e);
      return send(res, 502, { feil: 'telling' });
    }
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    return send(res, 405, { feil: 'metode' });
  }

  const opphav = req.headers.origin;
  const vert = req.headers['x-forwarded-host'] || req.headers.host;
  if (opphav && vert) {
    let ok = false;
    try { ok = new URL(opphav).host === vert; } catch (e) { ok = false; }
    if (!ok) { return send(res, 403, { feil: 'opphav' }); }
  }

  let kropp;
  try {
    kropp = await lesKropp(req);
  } catch (e) {
    return send(res, /stor/.test(e.message) ? 413 : 400, { feil: 'kropp' });
  }
  if (!kropp || typeof kropp !== 'object') { return send(res, 400, { feil: 'kropp' }); }

  /* Skjult felt: roboter fyller det ut, mennesker ser det ikke */
  if (kropp.nettside) { return send(res, 200, { ok: true }); }

  const telefon = normaliserTelefon(kropp.telefon);
  if (!telefon) { return send(res, 400, { feil: 'ugyldig-nummer' }); }

  const avmeld = kropp.handling === 'avmeld';
  const onske = kropp.handling === 'antall';
  if (!avmeld && !onske && kropp.samtykke !== true) { return send(res, 400, { feil: 'samtykke-mangler' }); }
  if (onske && !PAKKER.includes(kropp.pakker)) { return send(res, 400, { feil: 'pakker' }); }
  /* Bare nettleseren som meldte på nummeret, kan svare for det */
  if (onske && !lesKapsel(req).includes(nummerHash(telefon, db.nokkel))) { return send(res, 403, { feil: 'ikke-paameldt' }); }

  /* Egen teller for svarene, så de ikke bruker opp påmeldingene til folk på samme nett */
  const redis = upstash(process.env);
  if (await forMange(redis, ipHash(req, redis ? redis.token : ''), onske ? 'antall' : 'fart')) {
    return send(res, 429, { feil: 'for-mange' });
  }

  /* Nye Supabase-nøkler (sb_secret_…) skal bare i apikey; de gamle JWT-nøklene
     (service_role, starter med «eyJ») skal også i Authorization. */
  const hoder = { apikey: db.nokkel, 'Content-Type': 'application/json', Prefer: 'return=minimal' };
  if (db.nokkel.startsWith('eyJ')) { hoder.Authorization = 'Bearer ' + db.nokkel; }

  try {
    /* Avmelding: raden slettes for godt. Svaret er det samme enten nummeret
       sto på lista eller ikke. */
    if (avmeld) {
      const svar = await fetch(`${db.url}/rest/v1/${TABELL}?telefon=eq.${encodeURIComponent(telefon)}`, {
        method: 'DELETE',
        headers: hoder
      });
      if (!svar.ok) {
        const tekst = await svar.text().catch(() => '');
        console.error('venteliste: sletting feilet, Supabase svarte ' + svar.status + ' ' + tekst.slice(0, 300));
        return send(res, 502, { feil: 'lagring' });
      }
      const igjen = lesKapsel(req).filter((h) => h !== nummerHash(telefon, db.nokkel));
      settKapsel(res, igjen);
      return send(res, 200, { ok: true, mine: igjen.length });
    }

    /* Hvor mange pakker vedkommende ville kjøpt. Et nytt svar erstatter det gamle. */
    if (onske) {
      const svar = await fetch(`${db.url}/rest/v1/${TABELL}?telefon=eq.${encodeURIComponent(telefon)}`, {
        method: 'PATCH',
        headers: hoder,
        body: JSON.stringify({ pakker: kropp.pakker })
      });
      if (svar.ok) { return send(res, 200, { ok: true }); }
      const tekst = await svar.text().catch(() => '');
      if (svar.status === 400 && /PGRST204|pakker/.test(tekst)) {
        console.warn('venteliste: kolonnen pakker mangler. Kjør supabase/venteliste.sql på nytt.');
        return send(res, 503, { feil: 'ikke-klar' });
      }
      console.error('venteliste: ønsket antall ble ikke lagret, Supabase svarte ' + svar.status + ' ' + tekst.slice(0, 300));
      return send(res, 502, { feil: 'lagring' });
    }

    /* Maks 2 numre per bruker: har nettleseren alt meldt på 2 andre, stopp her */
    const hash = nummerHash(telefon, db.nokkel);
    const tidligere = lesKapsel(req);
    if (!tidligere.includes(hash) && tidligere.length >= MAKS_PER_BRUKER) {
      return send(res, 409, { feil: 'allerede-paameldt', mine: tidligere.length });
    }

    const kilde = typeof kropp.kilde === 'string' ? kropp.kilde.slice(0, 40) : 'venteliste';
    const rad = { telefon, kilde, samtykke_tid: new Date().toISOString(), samtykke_versjon: SAMTYKKE_VERSJON };
    const leggInn = (data) => fetch(`${db.url}/rest/v1/${TABELL}?on_conflict=telefon`, {
      method: 'POST',
      headers: { ...hoder, Prefer: 'resolution=ignore-duplicates,return=representation' },
      body: JSON.stringify(data)
    });

    /* return=representation gir bare radene som faktisk ble lagt inn, så en
       tom liste betyr at nummeret sto der fra før */
    let svar = await leggInn(rad);
    if (!svar.ok) {
      let tekst = await svar.text().catch(() => '');
      /* Samtykkekolonnene finnes ikke ennå (PGRST204): lagre uten dem */
      if (svar.status === 400 && /PGRST204|samtykke_/.test(tekst)) {
        console.warn('venteliste: kolonnene samtykke_tid/samtykke_versjon mangler. Kjør supabase/venteliste.sql på nytt.');
        svar = await leggInn({ telefon, kilde });
        tekst = svar.ok ? '' : await svar.text().catch(() => '');
      }
      if (!svar.ok) {
        console.error('venteliste: Supabase svarte ' + svar.status + ' ' + tekst.slice(0, 300));
        return send(res, 502, { feil: 'lagring' });
      }
    }
    const rader = await svar.json().catch(() => null);
    const ny = !Array.isArray(rader) || rader.length > 0;
    const mine = tidligere.includes(hash) ? tidligere : tidligere.concat(hash);
    settKapsel(res, mine);
    return send(res, 200, { ok: true, ny, mine: mine.length });
  } catch (e) {
    console.error('venteliste: ' + e.message);
    return send(res, 502, { feil: 'lagring' });
  }
};

module.exports.normaliserTelefon = normaliserTelefon;
