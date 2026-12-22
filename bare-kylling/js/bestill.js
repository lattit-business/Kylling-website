/* =============================================================================
   BARE KYLLING — BESTILLING (/bestill og /takk)
   Priser, størrelser og levering kommer fra js/content.js (BK.bestilling).
   Betalingen startes av api/bestill.js, som regner ut summen på nytt selv.
   ============================================================================= */
(function () {
  'use strict';

  var B = window.BK.bestilling;
  var API = 'api/bestill';
  var HUSK = 'bk-bestilling';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var kr = function (n) {
    return n.toLocaleString('nb-NO', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 }) + ' kr';
  };
  var maal = function (navn, data) { if (window.bkMaal) { window.bkMaal(navn, data); } };

  function innholdTekst(sp, cl) {
    var deler = [];
    if (sp) { deler.push(sp + ' Salt & Pepper'); }
    if (cl) { deler.push(cl + ' Chili & Lime'); }
    return deler.join(' og ');
  }

  /* ---------------------------------------------------------------------------
     STABELEN – viser akkurat de pakkene du bestiller. Hver pakke har begge
     smakene, én på hver side, og snur seg når fordelingen endres.
     --------------------------------------------------------------------------- */
  var VIPP = [-5, 3, 6, -3, 4, -6, 2, 5, -4, 3];
  var RADER = {
    hoy: { 3: [3], 6: [3, 3], 10: [3, 4, 3] },
    bred: { 3: [3], 6: [3, 3], 10: [5, 5] }
  };
  var FORHOLD = 1.28; /* høyde delt på bredde på en pakke */

  function lagStabel(rot) {
    var pakker = [];
    var antall = 0;
    var saltPepper = 0;

    function nyPakke() {
      var p = document.createElement('div');
      p.className = 'stabel__pakke';
      ['salt-pepper', 'chili-lime'].forEach(function (smak) {
        var img = document.createElement('img');
        img.src = 'images/utklipp-' + smak + '-480.webp';
        img.srcset = 'images/utklipp-' + smak + '-240.webp 240w, images/utklipp-' + smak + '-480.webp 480w';
        img.sizes = '(min-width: 960px) 220px, 130px';
        img.alt = '';
        img.className = 'stabel__side stabel__side--' + smak;
        p.appendChild(img);
      });
      rot.appendChild(p);
      return p;
    }

    function plasser() {
      var W = rot.clientWidth, H = rot.clientHeight;
      if (!W || !H || !antall) { return; }
      var rader = (W / H > 1.35 ? RADER.bred : RADER.hoy)[antall] || [antall];
      var flest = Math.max.apply(null, rader);
      var stegX = flest > 4 ? 0.72 : 0.86, stegY = 0.84; /* hvor mye av hver pakke som synes */
      var b = Math.min(W * 0.94 / ((flest - 1) * stegX + 1), H * 0.94 / (((rader.length - 1) * stegY + 1) * FORHOLD));
      var h = b * FORHOLD;
      var topp = (H - ((rader.length - 1) * stegY + 1) * h) / 2;
      var nr = 0;
      rader.forEach(function (iRad, r) {
        var venstre = (W - ((iRad - 1) * stegX + 1) * b) / 2;
        for (var k = 0; k < iRad; k++, nr++) {
          var p = pakker[nr];
          p.style.width = b + 'px';
          p.style.height = h + 'px';
          p.style.transform = 'translate(' + (venstre + k * stegX * b) + 'px,' + (topp + r * stegY * h) + 'px) rotate(' + VIPP[nr % VIPP.length] + 'deg)';
        }
      });
    }

    function vis(nyttAntall, nySp) {
      antall = nyttAntall;
      saltPepper = nySp;
      while (pakker.length < antall) { pakker.push(nyPakke()); }
      pakker.forEach(function (p, i) {
        p.classList.toggle('er-borte', i >= antall);
        p.classList.toggle('er-chili', i < antall ? i >= saltPepper : p.classList.contains('er-chili'));
      });
      plasser();
    }

    if ('ResizeObserver' in window) { new ResizeObserver(plasser).observe(rot); }
    else { window.addEventListener('resize', plasser); }
    /* Ingen glidning på plass ved første visning, bare når noe endres */
    requestAnimationFrame(function () { requestAnimationFrame(function () { rot.classList.add('er-klar'); }); });
    return vis;
  }

  /* ---------------------------------------------------------------------------
     KVITTERINGEN (/takk)
     --------------------------------------------------------------------------- */
  var takk = $('[data-takk]');
  if (takk) {
    var ordreId = new URLSearchParams(location.search).get('ordre') || '';
    var tittel = $('[data-takk-tittel]'), tekst = $('[data-takk-tekst]'), sumListe = $('[data-takk-sum]');
    var linje = function (k, v, klasse) {
      var d = document.createElement('div'), dt = document.createElement('dt'), dd = document.createElement('dd');
      if (klasse) { d.className = klasse; }
      dt.textContent = k; dd.textContent = v;
      d.appendChild(dt); d.appendChild(dd); sumListe.appendChild(d);
    };
    fetch(API + '?ordre=' + encodeURIComponent(ordreId), { headers: { Accept: 'application/json' } })
      .then(function (r) { if (!r.ok) { throw new Error('HTTP ' + r.status); } return r.json(); })
      .then(function (o) {
        var sp = parseInt((/(\d+) Salt/.exec(o.smak) || [0, 0])[1], 10);
        try { sessionStorage.removeItem(HUSK); } catch (e) { /* privat modus */ }
        tittel.textContent = 'Takk! Kyllingen er din.';
        tekst.textContent = o.levering === 'hent'
          ? 'Hent den i ' + B.hentested + '. ' + (B.leveringsdag ? 'Dag: ' + B.leveringsdag + '.' : 'Du får dag og tid på SMS.')
          : 'Vi kommer på døra di. ' + (B.leveringsdag ? 'Dag: ' + B.leveringsdag + '.' : 'Du får dag og tid på SMS.');
        linje(o.antall + ' pakker', innholdTekst(sp, o.antall - sp));
        linje('Reservert', kr(o.sum), 'sum__totalt');
        sumListe.hidden = false;
        $('[data-takk-lenker]').hidden = false;
        lagStabel($('[data-stabel]', takk))(o.antall, sp);
        maal('bestilling_fullfort', { antall: o.antall, levering: o.levering });
      })
      .catch(function () {
        tittel.textContent = 'Vi fant ikke bestillingen.';
        tekst.textContent = 'Har du betalt, er den trygg hos oss likevel. Send en e-post til post@barekylling.no, så sjekker vi.';
        $('[data-takk-lenker]').hidden = false;
      });
    return;
  }

  /* ---------------------------------------------------------------------------
     BESTILLINGEN (/bestill)
     --------------------------------------------------------------------------- */
  var skjema = $('[data-bestill]');
  if (!skjema) { return; }
  var param = new URLSearchParams(location.search);
  var melding = $('[data-melding]'), statusfelt = $('[data-status]', skjema);
  var knapp = $('[data-knapp]', skjema), barKnapp = $('[data-bar-knapp]');
  var spak = $('#fordeling'), gate = $('#gate'), postnr = $('#postnr'), leilighet = $('#leilighet');
  var visStabel = lagStabel($('[data-stabel]'));

  function stengt(hvorfor) {
    skjema.hidden = true;
    $('[data-innhold]').textContent = '';
    $('[data-kjopsbar]').hidden = true;
    $('[data-stengt-tittel]').textContent = hvorfor === 'utsolgt' ? B.drop + ' er utsolgt.' : B.drop + ' har ikke åpnet ennå.';
    $('[data-stengt]').hidden = false;
  }

  /* Størrelsene */
  var storst = B.storrelser[B.storrelser.length - 1];
  B.storrelser.forEach(function (s) {
    var l = document.createElement('label');
    l.className = 'valg';
    l.innerHTML = '<input type="radio" name="antall" value="' + s.antall + '"><span class="valg__boks storrelse">' +
      '<span class="storrelse__navn">' + s.navn + (s === storst ? ' <span class="storrelse__merke">Best verdi</span>' : '') + '</span>' +
      '<b class="storrelse__antall">' + s.antall + ' pakker</b>' +
      '<span class="storrelse__pris">' + kr(s.pris) + '</span>' +
      '<span class="storrelse__per">' + kr(Math.round(s.pris / s.antall * 100) / 100) + ' per pakke</span></span>';
    $('[data-storrelser]').appendChild(l);
  });

  function velg(navn, verdi) {
    var r = $('input[name="' + navn + '"][value="' + verdi + '"]', skjema);
    if (r) { r.checked = true; }
    return !!r;
  }
  var verdi = function (navn) { return $('input[name="' + navn + '"]:checked', skjema).value; };

  velg('antall', B.forhandsvalgt);

  /* Husk valgene i denne fanen, så ingenting er borte hvis du går tilbake fra betalingen */
  var husket = null;
  try { husket = JSON.parse(sessionStorage.getItem(HUSK) || 'null'); } catch (e) { /* privat modus */ }
  if (husket) {
    velg('antall', husket.antall); velg('smak', husket.smak); velg('levering', husket.levering);
    gate.value = husket.gate || ''; postnr.value = husket.postnr || ''; leilighet.value = husket.leilighet || '';
  }
  velg('antall', param.get('antall') || '');
  velg('smak', param.get('smak') || '');

  function iBergen(p) {
    return B.omrader.some(function (o) { return +p >= o[0] && +p <= o[1]; });
  }
  function feil(navn, tekst) {
    var felt = navn === 'gate' ? gate : postnr;
    var p = $('[data-feil="' + navn + '"]', skjema);
    p.textContent = tekst;
    p.classList.remove('er-ok');
    if (tekst) { felt.setAttribute('aria-invalid', 'true'); } else { felt.removeAttribute('aria-invalid'); }
  }
  function sjekkPostnr() {
    var p = postnr.value;
    if (p.length < 4) { feil('postnr', ''); return false; }
    if (!iBergen(p)) { feil('postnr', 'Vi leverer bare i Bergen foreløpig. Du kan hente selv i stedet.'); return false; }
    feil('postnr', '');
    var ok = $('[data-feil="postnr"]', skjema);
    ok.textContent = 'Vi leverer til ' + p + '.';
    ok.classList.add('er-ok');
    return true;
  }

  var forrigeAntall = 0;
  var valgt = {};
  function oppdater() {
    var antall = +verdi('antall'), smak = verdi('smak'), hjem = verdi('levering') === 'hjem';
    var s = B.storrelser.filter(function (x) { return x.antall === antall; })[0];

    if (antall !== forrigeAntall) {
      /* Ny størrelse: behold omtrent samme fordeling, og start på halvparten */
      var andel = forrigeAntall ? +spak.value / forrigeAntall : (husket && husket.antall === antall && husket.sp ? husket.sp / antall : 0.5);
      spak.max = antall - 1;
      spak.value = Math.min(antall - 1, Math.max(1, Math.round(antall * andel)));
      forrigeAntall = antall;
    }
    var sp = smak === 'miks' ? +spak.value : smak === 'salt-pepper' ? antall : 0;
    var cl = antall - sp;
    var frakt = !hjem || antall >= B.levering.gratisFra ? 0 : B.levering.pris;
    var totalt = s.pris + frakt;
    valgt = { antall: antall, sp: sp, hjem: hjem, totalt: totalt };

    visStabel(antall, sp);
    $('[data-innhold]').textContent = skjema.hidden ? '' : innholdTekst(sp, cl);

    $('[data-fordeling]').hidden = smak !== 'miks';
    $('[data-sp]').textContent = sp + ' Salt & Pepper';
    $('[data-cl]').textContent = cl + ' Chili & Lime';
    spak.setAttribute('aria-valuetext', innholdTekst(sp, cl));
    spak.style.setProperty('--andel', (sp - 1) / Math.max(1, antall - 2));

    /* Hva neste størrelse koster, i ekte tall */
    var neste = B.storrelser[B.storrelser.indexOf(s) + 1];
    $('[data-tips]').textContent = neste
      ? kr(neste.pris - s.pris) + ' mer gir ' + (neste.antall - s.antall) + ' pakker til' +
        (neste.antall >= B.levering.gratisFra && antall < B.levering.gratisFra ? ' og gratis levering.' : '.')
      : 'Lavest pris per pakke, og gratis levering.';

    $('[data-fraktpris]').textContent = antall >= B.levering.gratisFra ? 'Gratis' : kr(B.levering.pris);
    $('[data-adresse]').hidden = !hjem;
    $('[data-hent]').hidden = hjem;
    $('[data-hentested]').textContent = B.hentested;

    $('[data-sum-pakker]').textContent = antall + ' pakker';
    $('[data-sum-pris]').textContent = kr(s.pris);
    $('[data-sum-levering]').textContent = hjem ? 'Levering på døra' : 'Henting';
    $('[data-sum-frakt]').textContent = frakt ? kr(frakt) : 'Gratis';
    $('[data-sum-totalt]').textContent = kr(totalt);
    $('[data-kilopris]').textContent = 'Kiloprisen er ' + kr(Math.round(s.pris / (antall * window.BK.pakkevekt / 1000))) + '.';
    $('[data-bar-sum]').textContent = kr(totalt);
    $('[data-bar-tekst]').textContent = antall + ' pakker, ' + (hjem ? 'på døra' : 'hentes');
  }

  /* Dagen: fra content.js, eller ærlig om at den ikke er satt */
  $('[data-dag]').textContent = B.leveringsdag ? 'Leveres ' + B.leveringsdag + '.' + (B.frist ? ' Bestill innen ' + B.frist + '.' : '') : '';
  $('[data-dag]').hidden = !B.leveringsdag;
  $('[data-dag-svar]').textContent = B.leveringsdag
    ? 'Vi leverer ' + B.leveringsdag + '. Du får en SMS når vi er på vei.'
    : 'Leveringsdagen for ' + B.drop + ' er ikke satt ennå. Den står her og ved leveringsvalget så snart den er klar, og du får en SMS når vi er på vei.';

  var startet = false;
  skjema.addEventListener('change', function () {
    if (!startet) { startet = true; maal('bestilling_start', { side: location.pathname }); }
    oppdater();
  });
  spak.addEventListener('input', oppdater);
  gate.addEventListener('input', function () { if (gate.value.trim().length >= 3) { feil('gate', ''); } });
  postnr.addEventListener('input', function () {
    var rent = postnr.value.replace(/\D/g, '').slice(0, 4);
    if (rent !== postnr.value) { postnr.value = rent; }
    sjekkPostnr();
  });

  function si(tekst, type) {
    statusfelt.className = 'form__status is-' + type;
    statusfelt.textContent = tekst;
  }
  function laas(paa) { knapp.disabled = paa; barKnapp.disabled = paa; }
  /* Kommer du tilbake med tilbakeknappen, er siden hentet fra minnet med knappen låst */
  window.addEventListener('pageshow', function (e) { if (e.persisted) { laas(false); si('', 'info'); } });

  skjema.addEventListener('submit', function (e) {
    e.preventDefault();
    if (knapp.disabled) { return; }
    if (valgt.hjem) {
      var gateOk = gate.value.trim().length >= 3;
      feil('gate', gateOk ? '' : 'Skriv gateadressen, for eksempel Kong Oscars gate 12.');
      var postOk = sjekkPostnr();
      if (!postOk && postnr.value.length < 4) { feil('postnr', 'Skriv postnummeret med fire siffer.'); }
      if (!gateOk || !postOk) { (gateOk ? postnr : gate).focus(); return; }
    }

    var smak = verdi('smak');
    try {
      sessionStorage.setItem(HUSK, JSON.stringify({ antall: valgt.antall, smak: smak, sp: valgt.sp, levering: verdi('levering'),
        gate: gate.value, postnr: postnr.value, leilighet: leilighet.value }));
    } catch (feilen) { /* privat modus: da må feltene fylles ut på nytt */ }

    laas(true);
    si('Åpner betalingen …', 'info');
    maal('bestilling_til_betaling', { antall: valgt.antall, smak: smak, levering: verdi('levering') });

    fetch(API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        antall: valgt.antall, saltPepper: valgt.sp, levering: verdi('levering'),
        gate: gate.value, leilighet: leilighet.value, postnr: postnr.value, nettside: $('#nettside').value
      })
    })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { return { ok: r.ok, status: r.status, d: d }; }); })
      .then(function (svar) {
        if (svar.ok && /^https?:\/\//.test(svar.d.url || '')) { location.assign(svar.d.url); return; }
        laas(false);
        if (svar.status === 409) { stengt(svar.d.feil); return; }
        if (svar.d.feil === 'gate') { feil('gate', 'Skriv gateadressen, for eksempel Kong Oscars gate 12.'); gate.focus(); si('', 'info'); return; }
        if (svar.d.feil === 'postnr' || svar.d.feil === 'omrade') { feil('postnr', 'Vi leverer bare i Bergen foreløpig. Du kan hente selv i stedet.'); postnr.focus(); si('', 'info'); return; }
        si(svar.d.feil === 'ikke-koblet' ? 'Betalingen er ikke koblet til ennå. Ingenting er bestilt, og ingen penger er trukket.'
          : svar.status === 429 ? 'For mange forsøk på kort tid. Vent litt og prøv igjen.'
            : 'Betalingen åpnet seg ikke. Ingen penger er trukket. Prøv igjen om litt.', 'error');
      })
      .catch(function () {
        laas(false);
        si('Betalingen åpnet seg ikke. Ingen penger er trukket. Sjekk nettet og prøv igjen.', 'error');
      });
  });

  /* Beskjeden øverst: avbrutt betaling, eller at dette er en prøveside */
  function meld(tekst) { melding.textContent = (melding.textContent + ' ' + tekst).trim(); melding.hidden = false; }
  if (!window.BK.config.butikkAktiv) { stengt('stengt'); }
  else if (B.utsolgt) { stengt('utsolgt'); }
  else {
    if (param.get('avbrutt')) { meld('Du avbrøt betalingen. Ingenting er bestilt, og ingen penger er trukket.'); }
    fetch(API, { headers: { Accept: 'application/json' } })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        if (!d) { return; }
        if (d.status !== 'apen') { stengt(d.status); }
        else if (!d.betaling) { meld('Prøveside. Betalingen er ikke koblet til, så ingenting blir bestilt.'); }
        else if (d.test) { meld('Prøveside i testmodus. Ingen ekte penger trekkes, og ingenting blir levert.'); }
      })
      .catch(function () { /* knappen sier fra hvis betalingen ikke svarer */ });
  }

  /* Mobil: summen nederst, til den ordentlige summen er synlig */
  var bar = $('[data-kjopsbar]');
  if ('IntersectionObserver' in window && !skjema.hidden) {
    var synlig = { sum: false, skjema: true };
    var vakt = new IntersectionObserver(function (e) {
      e.forEach(function (o) { synlig[o.target === skjema ? 'skjema' : 'sum'] = o.isIntersecting; });
      bar.hidden = skjema.hidden || synlig.sum || !synlig.skjema;
    });
    vakt.observe($('[data-sum]'));
    vakt.observe(skjema);
  }

  oppdater();
  if (postnr.value.length === 4) { sjekkPostnr(); }
})();
