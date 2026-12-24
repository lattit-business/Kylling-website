/* =============================================================================
   BARE KYLLING — INTERAKSJON
   Ingen rammeverk, ingen avhengigheter. All innholdsdata kommer fra content.js.
   ============================================================================= */
(function () {
  'use strict';

  var BK   = window.BK || {};
  var CFG  = BK.config || {};
  var DEV  = CFG.devModus === true;
  var $    = function (s, c) { return (c || document).querySelector(s); };
  var $$   = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };
  var lite = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------------------------------------------------------------------------
     0. NY SIDE STARTER ØVERST
     Nettlesere åpner en ny side øverst av seg selv, men innebygde visninger
     (f.eks. forhåndsvisninger i iframe) kan ta med scrollposisjonen fra
     forrige side. Rett etter lasting flyttes siden derfor tilbake til toppen,
     eller til #ankeret lenken peker på, hvis noe annet enn brukeren har
     scrollet den. Tilbake/fram og oppdatering beholder posisjonen som vanlig,
     og vakten slår seg av så snart brukeren scroller, trykker eller taster.
     --------------------------------------------------------------------------- */
  (function () {
    var nav = window.performance && performance.getEntriesByType ? performance.getEntriesByType('navigation')[0] : null;
    if (nav && nav.type !== 'navigate') { return; }

    var root = document.documentElement;
    var aktiv = true;
    var hendelser = ['wheel', 'touchstart', 'pointerdown', 'keydown'];

    function mal() {
      var id = decodeURIComponent(location.hash.slice(1));
      var el = id ? document.getElementById(id) : null;
      if (!el) { return 0; }
      var pad = parseFloat(getComputedStyle(root).scrollPaddingTop) || 0;
      return Math.max(0, Math.round(el.getBoundingClientRect().top + window.scrollY - pad));
    }
    function rett() {
      if (!aktiv) { return; }
      var y = mal();
      if (Math.abs(window.scrollY - y) > 2) { window.scrollTo(0, y); }
    }
    function stopp() {
      if (!aktiv) { return; }
      aktiv = false;
      root.style.scrollBehavior = '';
      window.removeEventListener('scroll', rett);
      hendelser.forEach(function (t) { window.removeEventListener(t, stopp, true); });
    }

    root.style.scrollBehavior = 'auto';   /* hopp direkte, ikke animert */
    hendelser.forEach(function (t) { window.addEventListener(t, stopp, { capture: true, passive: true }); });
    window.addEventListener('scroll', rett, { passive: true });
    window.addEventListener('load', function () { rett(); window.setTimeout(stopp, 1500); });
  })();

  /* ---------------------------------------------------------------------------
     1. NAVIGASJON
     --------------------------------------------------------------------------- */
  var nav = $('#nav');
  var burger = $('#burger');
  var menu = $('#meny');
  var menuOpen = false;

  function onScrollNav() {
    if (nav) { nav.classList.toggle('is-stuck', window.scrollY > 24); }
  }

  function setMenu(open) {
    if (!menu || !burger) { return; }
    menuOpen = open;
    burger.setAttribute('aria-expanded', String(open));
    burger.setAttribute('aria-label', open ? 'Lukk meny' : 'Åpne meny');
    document.body.style.overflow = open ? 'hidden' : '';
    document.body.classList.toggle('meny-apen', open);

    if (open) {
      menu.hidden = false;
      requestAnimationFrame(function () { menu.classList.add('is-open'); });
      var first = $('a', menu);
      if (first) { first.focus(); }
    } else {
      menu.classList.remove('is-open');
      window.setTimeout(function () { if (!menuOpen) { menu.hidden = true; } }, lite ? 0 : 250);
    }
  }

  if (burger) { burger.addEventListener('click', function () { setMenu(!menuOpen); }); }
  if (menu) {
    menu.addEventListener('click', function (e) {
      if (e.target.closest('a')) { setMenu(false); }
    });
  }
  document.addEventListener('keydown', function (e) {
    if (!menuOpen) { return; }
    if (e.key === 'Escape') { setMenu(false); burger.focus(); return; }
    if (e.key !== 'Tab') { return; }
    var f = $$('a, button', menu).filter(function (el) { return el.offsetParent !== null; });
    if (!f.length) { return; }
    var first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });

  /* Aktiv side i menyene. Sidene setter aria-current="page" selv i HTML-en;
     dette er bare et sikkerhetsnett hvis noen glemmer det.                  */
  var side = (location.pathname.split('/').pop() || './').toLowerCase().replace(/\.html$/, '');
  if (!$('.nav__links [aria-current]')) {
    $$('.nav__links a, .menu__inner > a:not(.menu__cta)').forEach(function (a) {
      var mal = (a.getAttribute('href') || '').split('#')[0].toLowerCase();
      if (mal === side) { a.setAttribute('aria-current', 'page'); }
    });
  }

  /* ---------------------------------------------------------------------------
     2. STICKY CTA (mobil) – vises etter heroen, skjules ved skjemaet og bunnen
     --------------------------------------------------------------------------- */
  var sticky = $('.sticky-cta');
  var hero = $('.hero, .subhero, .launch--page, .oops');
  /* Skjules også over kontaktseksjonen, så den ikke dekker e-postknappen */
  var skjulVed = $$('#lansering, #kontakt');
  var synlige = [];
  var iLansering = false;
  var ticking = false;

  if (skjulVed.length && 'IntersectionObserver' in window) {
    var skjulVakt = new IntersectionObserver(function (e) {
      e.forEach(function (o) {
        var i = synlige.indexOf(o.target);
        if (o.isIntersecting && i < 0) { synlige.push(o.target); }
        if (!o.isIntersecting && i > -1) { synlige.splice(i, 1); }
      });
      iLansering = synlige.length > 0;
      if (!ticking) { ticking = true; requestAnimationFrame(frame); }
    }, { threshold: 0 });
    skjulVed.forEach(function (s) { skjulVakt.observe(s); });
  }

  function frame() {
    ticking = false;
    var y = window.scrollY;
    if (sticky && hero) {
      var past = y > hero.offsetTop + hero.offsetHeight * 0.85;
      var atEnd = y + window.innerHeight > document.body.scrollHeight - 320;
      sticky.classList.toggle('is-on', past && !atEnd && !iLansering);
      if (past && !sticky.classList.contains('vrikk')) { sticky.classList.add('vrikk'); }
    }
    onScrollNav();
  }

  window.addEventListener('scroll', function () {
    if (!ticking) { ticking = true; requestAnimationFrame(frame); }
  }, { passive: true });
  frame();

  /* ---------------------------------------------------------------------------
     3. INNHOLD FRA content.js
     --------------------------------------------------------------------------- */
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) { n.className = cls; }
    if (text != null) { n.textContent = text; }
    return n;
  }

  function unverifiedBox(tittel, tekst) {
    var box = el('div', 'unverified');
    box.appendChild(el('span', 'unverified__tag', 'Må verifiseres før lansering'));
    if (tittel) { box.appendChild(el('p', null, tittel)); }
    if (tekst) { box.appendChild(el('p', 'unverified__note', tekst)); }
    return box;
  }

  function chips(liste) {
    var ul = el('ul', 'chips');
    (liste || []).forEach(function (note) { ul.appendChild(el('li', null, note)); });
    return ul;
  }

  function fmt(n, des) {
    return Number(n).toFixed(des).replace('.', ',');
  }

  /* 3a. Nøkkeltall i heroen. HTML-en viser
         plassholdere; de byttes ut først når tallene er bekreftet.          */
  var nk = BK.nokkeltall || {};
  $$('[data-nokkeltall]').forEach(function (stat) {
    var tall = nk[stat.getAttribute('data-nokkeltall')];
    if (!tall) { return; }
    var v = $('.stat__v', stat);
    if (nk.bekreftet) {
      v.classList.remove('is-pending');
      $$('[aria-hidden]', v).forEach(function (n) { n.removeAttribute('aria-hidden'); });
      $('.stat__num', v).textContent = tall.verdi;
      $('.stat__unit', v).textContent = tall.enhet;
      var merknad = $('.stat__note', stat);
      if (merknad) { merknad.remove(); }
    } else if (DEV) {
      stat.appendChild(unverifiedBox('Skjult: ' + tall.verdi + ' ' + tall.enhet, 'Kilde: ' + (nk.kilde || 'ukjent')));
    }
  });

  /* 3b. Næringsdeklarasjon, ingredienser og allergener per smak. Per pakke
         regnes ut fra pakkevekten, så det holder å fylle inn per 100 g.     */
  var vekt = BK.pakkevekt || 113;
  $$('details.decl[data-smak]').forEach(function (decl) {
    var smak = (BK.smaker || {})[decl.getAttribute('data-smak')];
    if (!smak) { return; }
    var n = smak.naering || {};
    if (n.bekreftet && n.per100) {
      $$('td[data-n]', decl).forEach(function (td) {
        var key = td.getAttribute('data-n');
        var faktor = td.getAttribute('data-per') === 'pakke' ? vekt / 100 : 1;
        var p = n.per100;
        if (key === 'energi') {
          if (p.energiKj == null || p.energiKcal == null) { return; }
          td.textContent = Math.round(p.energiKj * faktor) + ' kJ / ' + Math.round(p.energiKcal * faktor) + ' kcal';
        } else if (p[key] != null) {
          td.textContent = fmt(p[key] * faktor, key === 'salt' ? 2 : 1) + ' g';
        }
      });
      var vent = $('[data-decl-pending]', decl);
      if (vent) { vent.remove(); }
    }
  });
  $$('[data-ingredienser-for]').forEach(function (p) {
    var smak = (BK.smaker || {})[p.getAttribute('data-ingredienser-for')];
    var ing = smak && smak.ingredienser;
    if (!ing) { return; }
    if (ing.bekreftet && ing.tekst) { p.textContent = ing.tekst; }
    else if (DEV) { p.parentNode.insertBefore(unverifiedBox('Ingrediensliste mangler', ing.notat), p.nextSibling); }
  });
  $$('[data-allergener-for]').forEach(function (p) {
    var smak = (BK.smaker || {})[p.getAttribute('data-allergener-for')];
    var al = smak && smak.allergener;
    if (!al) { return; }
    if (al.bekreftet && al.tekst) { p.textContent = al.tekst; }
    else if (DEV) { p.parentNode.insertBefore(unverifiedBox('Allergener mangler', al.notat), p.nextSibling); }
  });

  /* 3c. Opprinnelse, kvalitetskontroll, holdbarhet og oppbevaring */
  $$('[data-info]').forEach(function (p) {
    var info = BK[p.getAttribute('data-info')];
    if (!info) { return; }
    if (info.bekreftet && info.tekst) {
      p.textContent = info.tekst;
    } else if (DEV) {
      p.parentNode.appendChild(unverifiedBox(null, 'Krever: ' + info.krever));
    }
  });
  $$('[data-info-tag]').forEach(function (tag) {
    var info = BK[tag.getAttribute('data-info-tag')];
    if (info && info.bekreftet && info.tekst) { tag.remove(); }
  });

  /* 3d. Hva er i pakken (hvorfor.html). Bekreftet deklarasjon vises som tekst;
         ellers vises smaksnotene, som er det vi faktisk kan si noe om.        */
  var listeMal = $('[data-ingredienser]');
  if (listeMal) {
    Object.keys(BK.smaker || {}).forEach(function (key) {
      var s = BK.smaker[key];
      var ing = s.ingredienser || {};
      var art = el('article', 'ing');
      var h = el('h3', 'ing__navn');
      h.appendChild(el('span', 'dot dot--' + (key === 'salt-pepper' ? 'original' : 'paprika')));
      h.appendChild(document.createTextNode(s.navn));
      art.appendChild(h);

      if (ing.bekreftet && ing.tekst) {
        art.appendChild(el('p', 'ing__tekst', ing.tekst));
      } else {
        art.appendChild(chips([ing.base || 'Kyllingfilet'].concat(s.smaksnoter || [])));
        if (DEV) { art.appendChild(unverifiedBox('Ingrediensliste mangler', ing.notat)); }
      }
      listeMal.appendChild(art);
    });
  }

  /* 3e. Innholdsstempel (hvorfor.html) */
  var claim = $('[data-claim="rentKjott"]');
  if (claim && BK.rentKjott) {
    var rk = BK.rentKjott;
    var note = $('.trans__stamp-note');
    claim.textContent = rk.bekreftet ? rk.tekst : rk.reserve;
    if (note) { note.textContent = rk.bekreftet ? rk.note : rk.reserveNote; }
    if (!rk.bekreftet && DEV) {
      var merker = (BK.merker || []).filter(function (m) { return !m.bekreftet; }).map(function (m) { return m.navn; }).join(' · ');
      claim.parentNode.appendChild(unverifiedBox('Ønsket tekst: ' + rk.tekst, 'Ubekreftede merker på pakken: ' + merker));
    }
  }

  /* 3f. Kontakt i footer: ekte lenker når de finnes i content.js. Står
         e-postlenken allerede i HTML-en (med emne), beholdes den urørt.    */
  var kontakt = $('[data-kontakt]');
  var lenker = CFG.lenker || {};
  var fastEpost = kontakt && $('a[href^="mailto:"]', kontakt);
  if (kontakt && !fastEpost && (CFG.kontaktEpost || lenker.instagram)) {
    $$('p:not(.foot__h)', kontakt).forEach(function (p) { p.remove(); });
  }
  if (kontakt && (CFG.kontaktEpost || lenker.instagram)) {
    if (CFG.kontaktEpost && !fastEpost) {
      var m = el('a', null, CFG.kontaktEpost);
      m.href = 'mailto:' + CFG.kontaktEpost;
      kontakt.appendChild(m);
    }
    if (lenker.instagram) {
      var ig = el('a', null, 'Instagram');
      ig.href = lenker.instagram; ig.rel = 'noopener'; ig.target = '_blank';
      kontakt.appendChild(ig);
    }
  }

  /* 3g. CTA-er bytter tekst når butikken åpner */
  if (CFG.cta) {
    var c = CFG.butikkAktiv ? CFG.cta.medButikk : CFG.cta.utenButikk;
    if (c) {
      $$('.nav__cta, .menu__cta, .sticky-cta').forEach(function (a) {
        a.textContent = c.tekst;
        a.setAttribute('href', c.href);
      });
    }
  }

  /* ---------------------------------------------------------------------------
     4. VENTELISTE
     Uten konfigurert endepunkt lagres ingenting. Da sier siden det før folk
     rekker å skrive inn adressen – ikke etterpå.
     --------------------------------------------------------------------------- */
  /* Flere skjemaer kan stå på samme side (heroen og båndet nederst). Alle har
     data-venteliste, og alt slås opp inne i hvert skjema, ikke på id. Samtykket
     gis ved å trykke på knappen: teksten rett ved knappen sier at man da får én
     SMS når Drop 1 åpner (markedsføringsloven § 15). Serveren krever fortsatt
     samtykke: true og lagrer versjonen av samtykketeksten. */
  var gyldigTlf = function (v) {
    /* Norsk mobilnummer: 8 siffer som starter på 4 eller 9, med eller uten
       +47/0047. Samme regel som normaliserTelefon i api/venteliste.js. */
    var s = v.replace(/[\s\-.()]/g, '');
    if (s.indexOf('+47') === 0) { s = s.slice(3); } else if (s.indexOf('0047') === 0) { s = s.slice(4); }
    return /^[49]\d{7}$/.test(s);
  };
  /* 12345678 blir 123 45 678 mens man skriver. +47 og annet får stå urørt. */
  var formaterTlf = function (v) {
    if (/[^\d\s]/.test(v)) { return v; }
    var d = v.replace(/\D/g, '').slice(0, 8);
    if (d.length <= 3) { return d; }
    if (d.length <= 5) { return d.slice(0, 3) + ' ' + d.slice(3); }
    return d.slice(0, 3) + ' ' + d.slice(3, 5) + ' ' + d.slice(5);
  };
  var koblet = !!CFG.ventelisteEndepunkt;

  /* Plasser igjen på Drop 1: ekte tall fra ventelista (GET api/venteliste).
     Feiler hentingen, vises ingen bar, aldri et oppdiktet tall. */
  var plassAntall = null;
  var PLASSER = CFG.drop1Plasser || 100;
  function visPlasser() {
    if (plassAntall === null) { return; }
    var igjen = Math.max(0, PLASSER - plassAntall);
    var andel = Math.min(100, Math.round(plassAntall / PLASSER * 100));
    $$('[data-plasser]').forEach(function (c) {
      var tall = $('[data-plasser-igjen]', c);
      var tekst = $('[data-plasser-tekst]', c);
      var fyll = $('[data-plasser-fyll]', c);
      if (igjen > 0) {
        if (tall) { tall.textContent = igjen; }
        if (tekst) { tekst.textContent = tall ? 'av ' + PLASSER + ' plasser igjen' : igjen + ' av ' + PLASSER + ' plasser igjen på Drop 1'; }
      } else {
        if (tall) { tall.textContent = ''; }
        if (tekst) { tekst.textContent = 'Drop 1 er full. Meld deg på, så får du plass på Drop 2.'; }
      }
      if (fyll) { fyll.style.width = Math.max(andel, 3) + '%'; }
      /* Sosialt bevis med ekte tall: vises først når nok har meldt seg på */
      var sosial = $('[data-plasser-sosial]', c);
      if (sosial && plassAntall >= 5 && igjen > 0) {
        sosial.innerHTML = sosial.hasAttribute('data-kort')
          ? '<span class="live"><i class="puls" aria-hidden="true"></i>Live</span><span>' + plassAntall + ' har allerede sikret seg plass</span>'
          : '<span class="live"><i class="puls" aria-hidden="true"></i>Live</span><span><b>' + plassAntall + ' andre har allerede sikret seg plass.</b> Når alle ' + PLASSER + ' er tatt, stenger Drop 1.</span>';
        sosial.hidden = false;
      }
      c.hidden = false;
    });
  }
  if (koblet && $('[data-plasser]') && window.fetch) {
    fetch(CFG.ventelisteEndepunkt, { headers: { Accept: 'application/json' } })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        if (d && typeof d.antall === 'number') { plassAntall = d.antall; visPlasser(); }
        kanSvare = !!d && typeof d.pakker === 'number';
      })
      .catch(function () {});
  }

  /* Etter påmeldingen: «Hvor mange ville du kjøpt først?» (frivillig, ett trykk),
     og så en knapp for å dele lenken. Serveren sier fra om den kan lagre svaret
     (GET gir «pakker»). Kan den ikke det, hopper vi rett til delingen.
     Delingen sender bare lenken og gir ingen belønning. Da er den lov etter
     Forbrukertilsynets regler for «tips en venn».                              */
  var kanSvare = false;
  var STORRELSER = (BK.bestilling && BK.bestilling.storrelser) || CFG.antallValg || [];

  function visDeling(form, kilde) {
    var boks = el('div', 'form__etter');
    var knapp = el('button', 'btn btn--ink', 'Del lenken');
    var svar = el('p', 'form__etter-note');
    var adresse = location.origin + '/venteliste?fra=venn';
    knapp.type = 'button';
    svar.setAttribute('role', 'status');
    knapp.addEventListener('click', function () {
      if (window.bkMaal) { window.bkMaal('venteliste_del', { skjema: kilde, side: location.pathname }); }
      if (navigator.share) { navigator.share({ url: adresse }).catch(function () {}); return; }
      var visLenke = function () { svar.textContent = 'Kopier lenken: ' + adresse; };
      if (!navigator.clipboard) { visLenke(); return; }
      navigator.clipboard.writeText(adresse).then(function () { svar.textContent = 'Lenken er kopiert.'; }, visLenke);
    });
    boks.appendChild(el('p', 'form__etter-h', 'Kjenner du noen som ville likt den?'));
    boks.appendChild(knapp);
    boks.appendChild(svar);
    form.appendChild(boks);
  }

  function visAntall(form, telefon, kilde) {
    if (!kanSvare || !STORRELSER.length) { visDeling(form, kilde); return; }
    var boks = el('div', 'form__etter');
    var valg = el('div', 'form__antall');
    var note = el('p', 'form__etter-note', 'Foreløpige priser, og du binder deg ikke til noe. Svaret hjelper oss å vite hvor mye vi skal lage.');
    var id = 'antall-' + kilde;
    var overskrift = el('p', 'form__etter-h', 'Hvor mange ville du kjøpt først?');
    overskrift.id = id;
    valg.setAttribute('role', 'group');
    valg.setAttribute('aria-labelledby', id);
    note.setAttribute('role', 'status');

    function svar(antall) {
      $$('button', boks).forEach(function (b) { b.disabled = true; });
      fetch(CFG.ventelisteEndepunkt, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ handling: 'antall', telefon: telefon, pakker: antall })
      })
        .then(function (r) {
          if (!r.ok) { throw new Error('HTTP ' + r.status); }
          if (window.bkMaal) { window.bkMaal('venteliste_antall', { skjema: kilde, antall: antall, side: location.pathname }); }
          boks.textContent = '';
          boks.appendChild(el('p', 'form__etter-h', antall ? 'Notert: ' + antall + ' pakker. Takk!' : 'Notert. Takk for at du sa fra!'));
          visDeling(form, kilde);
        })
        .catch(function () {
          $$('button', boks).forEach(function (b) { b.disabled = false; });
          note.textContent = 'Svaret ble ikke lagret. Prøv igjen. Du står på lista uansett.';
        });
    }

    STORRELSER.forEach(function (s) {
      var b = el('button', 'antall-knapp');
      b.type = 'button';
      b.appendChild(el('b', null, s.antall + ' pakker'));
      b.appendChild(el('span', null, s.pris + ' kr'));
      b.addEventListener('click', function () { svar(s.antall); });
      valg.appendChild(b);
    });
    var dyrt = el('button', 'form__dyrt', 'Ingen av dem, det er for dyrt');
    dyrt.type = 'button';
    dyrt.addEventListener('click', function () { svar(0); });

    boks.appendChild(overskrift);
    boks.appendChild(valg);
    boks.appendChild(dyrt);
    boks.appendChild(note);
    form.appendChild(boks);
  }

  /* Maks 2 numre per bruker. Serveren håndhever det med en informasjonskapsel;
     her husker vi antallet i localStorage, så skjemaet viser det med en gang. */
  var PAAMELDT = 'bk-paameldt';
  var MAKS = 2;
  var mineNumre = function () { try { return parseInt(localStorage.getItem(PAAMELDT), 10) || 0; } catch (e) { return 0; } };
  var settMine = function (n) {
    try { if (n > 0) { localStorage.setItem(PAAMELDT, String(n)); } else { localStorage.removeItem(PAAMELDT); } } catch (e) {}
  };
  var ALLEREDE = 'Du har meldt på 2 numre, og det er maks per person. Vi sender SMS-en til numrene du registrerte. ' +
    'Feil nummer? <a class="link" href="personvern#avmelding">Meld det av</a> først, så kan du melde på et nytt.';

  $$('form[data-venteliste]').forEach(function (form) {
    var input = $('input[name="telefon"]', form);
    var felle = $('input[name="nettside"]', form);
    var status = $('.form__status', form);
    var knapp = $('button[type="submit"]', form);
    var kilde = form.getAttribute('data-kilde') || 'cta';
    /* Hvor folk kom fra: delt lenke (venn) eller QR-kode (skole, gym). Bare disse tre lagres. */
    var fra = location.search.match(/[?&]fra=(venn|skole|gym)(?=&|$)/);
    if (fra) { kilde += '-' + fra[1]; }
    var startet = false;
    var smak = '';

    /* Smak er valgfritt og kan kombineres. Ingenting er forhåndsvalgt, så
       tallene viser hva folk faktisk vil ha. Sendes i kilde, f.eks. «hero-begge». */
    var smakKnapper = $$('.smak-knapp', form);
    smakKnapper.forEach(function (b) {
      b.addEventListener('click', function () {
        var paa = b.getAttribute('aria-pressed') !== 'true';
        b.setAttribute('aria-pressed', paa ? 'true' : 'false');
        var valgt = smakKnapper.filter(function (x) { return x.getAttribute('aria-pressed') === 'true'; })
          .map(function (x) { return x.getAttribute('data-smak'); });
        smak = valgt.length === 2 ? 'begge' : (valgt[0] || '');
        if (paa && window.bkMaal) { window.bkMaal('venteliste_smak', { skjema: kilde, smak: b.getAttribute('data-smak'), side: location.pathname }); }
      });
    });

    function si(tekst, type, html) {
      status.className = 'form__status is-' + type;
      if (html) { status.innerHTML = tekst; } else { status.textContent = tekst; }
    }

    function ferdig(tekst, resten) {
      form.classList.add('is-done');
      status.className = 'form__status is-ok';
      status.textContent = '';
      status.appendChild(el('p', 'form__done', tekst));
      status.appendChild(el('p', 'form__done-note', resten));
      feir(status);
    }

    if (koblet && mineNumre() >= MAKS) {
      form.classList.add('is-done');
      status.className = 'form__status is-ok';
      status.innerHTML = '<p class="form__done">' + ALLEREDE + '</p>';
    }

    if (!koblet) {
      var notice = el('div', 'form__notice');
      if (CFG.kontaktEpost) {
        notice.innerHTML = 'Skjemaet er ikke koblet til ennå. Send en e-post til <a href="mailto:' + CFG.kontaktEpost +
          '?subject=Sett%20meg%20p%C3%A5%20lista">' + CFG.kontaktEpost + '</a> med mobilnummeret ditt, så legger vi deg på lista manuelt.';
      } else {
        notice.appendChild(el('p', null, 'Påmeldingen åpner om kort tid. Fram til da kan du se hvor langt vi er kommet.'));
        var lenke = el('a', 'btn btn--ink', 'Se status på Om oss');
        lenke.href = 'om-oss#status';
        notice.appendChild(lenke);
      }
      $('.form__row', form).hidden = true;
      $('.form__fine', form).hidden = true;
      if ($('.form__samtykke', form)) { $('.form__samtykke', form).hidden = true; }
      form.appendChild(notice);
      if (DEV) {
        form.appendChild(unverifiedBox(
          'Skjemaet er ikke koblet til noe. Ingen påmeldinger blir tatt vare på.',
          'Sett config.ventelisteEndepunkt i js/content.js (api/venteliste, se README) før lansering.'
        ));
      }
    }

    input.addEventListener('focus', function () {
      if (startet) { return; }
      startet = true;
      if (window.bkMaal) { window.bkMaal('venteliste_start', { skjema: kilde, side: location.pathname }); }
    });

    var boks = $('.form__boks', form);
    if (boks) {
      boks.addEventListener('change', function () {
        boks.removeAttribute('aria-invalid');
        if (boks.checked && status.classList.contains('is-error')) { si('', 'info'); }
      });
    }

    input.addEventListener('input', function () {
      var f = formaterTlf(input.value);
      if (f !== input.value) { input.value = f; }
      input.removeAttribute('aria-invalid');
      if (status.classList.contains('is-error')) { si('', 'info'); }
    });

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (!koblet) { return; }
      var verdi = input.value.trim();

      if (!gyldigTlf(verdi)) {
        input.setAttribute('aria-invalid', 'true');
        si('Skriv inn et norsk mobilnummer med 8 siffer, for eksempel 912 34 567.', 'error');
        input.focus();
        return;
      }

      if (boks && !boks.checked) {
        boks.setAttribute('aria-invalid', 'true');
        si('Kryss av for at vi kan sende deg SMS-en når Drop 1 åpner.', 'error');
        boks.focus();
        return;
      }

      knapp.disabled = true;
      si('Sender …', 'info');

      fetch(CFG.ventelisteEndepunkt, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          telefon: verdi,
          samtykke: boks ? boks.checked : true,
          kilde: smak ? kilde + '-' + smak : kilde,
          nettside: felle ? felle.value : ''
        })
      })
        .then(function (r) {
          if (r.status === 400) { throw new Error('ugyldig'); }
          if (r.status === 429) { throw new Error('for-mange'); }
          if (r.status === 409) { settMine(MAKS); throw new Error('allerede'); }
          if (!r.ok) { throw new Error('HTTP ' + r.status); }
          return r.json().catch(function () { return {}; });
        })
        .then(function (d) {
          settMine(d && typeof d.mine === 'number' ? d.mine : mineNumre() + 1);
          if (d && d.ny === false) {
            ferdig('Du er alt på lista!', 'Vi sender én SMS når Drop 1 åpner.');
            visAntall(form, verdi, kilde);
            return;
          }
          if (window.bkMaal) { window.bkMaal('venteliste_paamelding', { skjema: kilde, side: location.pathname }); }
          if (plassAntall !== null) { plassAntall += 1; visPlasser(); }
          ferdig('Du er med!', 'Vi sender én SMS når Drop 1 åpner. Du får kjøpe før alle andre, og du er med i trekningen av 10 gratis pakker.');
          visAntall(form, verdi, kilde);
        })
        .catch(function (feil) {
          knapp.disabled = false;
          if (feil.message === 'allerede') {
            form.classList.add('is-done');
            si('<p class="form__done">' + ALLEREDE + '</p>', 'ok', true);
            return;
          }
          if (feil.message === 'ugyldig') {
            input.setAttribute('aria-invalid', 'true');
            si('Nummeret ser ikke riktig ut. Skriv inn et norsk mobilnummer med 8 siffer.', 'error');
            input.focus();
            return;
          }
          var tekst = feil.message === 'for-mange'
            ? 'For mange forsøk på kort tid. Vent litt og prøv igjen.'
            : 'Noe gikk galt. Prøv igjen om litt.';
          si(tekst + (CFG.kontaktEpost
            ? ' Eller send e-post til <a href="mailto:' + CFG.kontaktEpost + '">' + CFG.kontaktEpost + '</a>.'
            : ''), 'error', true);
        });
    });
  });

  /* Lenker til #drop1 (og den faste knappen på forsiden) ruller til skjemaet
     i heroen og setter markøren i feltet, i stedet for å bytte side. */
  var drop1 = $('#drop1');
  if (drop1) {
    $$('.sticky-cta').forEach(function (a) { a.setAttribute('href', '#drop1'); });
    document.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('a[href="#drop1"]');
      if (!a) { return; }
      e.preventDefault();
      drop1.scrollIntoView({ behavior: 'smooth', block: 'center' });
      var felt = $('input[name="telefon"]', drop1);
      if (felt) { setTimeout(function () { felt.focus({ preventScroll: true }); }, 450); }
    });
  }

  /* ---------------------------------------------------------------------------
     4a. AVMELDING (personvern.html) – sletter nummeret fra ventelista.
         Svaret er det samme om nummeret sto der eller ikke.
     --------------------------------------------------------------------------- */
  var avForm = $('#avmelding-skjema');
  if (avForm) {
    var avInput = $('#avmeld-telefon', avForm);
    var avFelle = $('#avmeld-nettside', avForm);
    var avStatus = $('#avmeld-status', avForm);
    var avKnapp = $('button[type="submit"]', avForm);
    var avSi = function (tekst, type) { avStatus.className = 'form__status is-' + type; avStatus.textContent = tekst; };
    var avGyldig = function (v) {
      var s = v.replace(/[\s\-.()]/g, '');
      if (s.indexOf('+47') === 0) { s = s.slice(3); } else if (s.indexOf('0047') === 0) { s = s.slice(4); }
      return /^[49]\d{7}$/.test(s);
    };
    avForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var verdi = avInput.value.trim();
      if (!avGyldig(verdi)) {
        avInput.setAttribute('aria-invalid', 'true');
        avSi('Skriv inn mobilnummeret du meldte deg på med, 8 siffer.', 'error');
        avInput.focus();
        return;
      }
      avInput.removeAttribute('aria-invalid');
      if (!CFG.ventelisteEndepunkt) {
        avSi('Avmeldingen er ikke koblet til her. Send en e-post til post@barekylling.no, så sletter vi nummeret.', 'error');
        return;
      }
      avKnapp.disabled = true;
      avSi('Sender …', 'info');
      fetch(CFG.ventelisteEndepunkt, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ handling: 'avmeld', telefon: verdi, nettside: avFelle ? avFelle.value : '' })
      })
        .then(function (r) {
          if (r.status === 429) { throw new Error('for-mange'); }
          if (!r.ok) { throw new Error('HTTP ' + r.status); }
          return r.json().catch(function () { return {}; });
        })
        .then(function (d) {
          avForm.reset();
          settMine(d && typeof d.mine === 'number' ? d.mine : 0);
          avSi('Ferdig. Sto nummeret på lista, er det nå slettet, og du får ingen SMS fra oss.', 'ok');
        })
        .catch(function (feil) {
          avKnapp.disabled = false;
          avSi((feil.message === 'for-mange' ? 'For mange forsøk på kort tid. Vent litt og prøv igjen.' : 'Noe gikk galt.') +
            ' Du kan også sende en e-post til post@barekylling.no, så sletter vi nummeret.', 'error');
        });
    });
  }

  /* ---------------------------------------------------------------------------
     4b. KONFETTI – en liten feiring når noen står på lista. Bare pynt: hoppes
         over ved redusert bevegelse eller i nettlesere uten Web Animations.
     --------------------------------------------------------------------------- */
  function feir(fra) {
    var h = document.documentElement;
    if (!h.classList.contains('anim') || h.classList.contains('anim--myk') || !Element.prototype.animate) { return; }
    var r = fra.getBoundingClientRect();
    var x0 = r.left + Math.min(r.width, 320) / 2, y0 = r.top + 16;
    var farger = ['#F1B240', '#A8492A', '#334D29', '#FAF8F3', '#11110F', '#D99A26'];
    var boks = el('div', 'konfetti');
    boks.setAttribute('aria-hidden', 'true');
    document.body.appendChild(boks);
    for (var i = 0; i < 40; i++) {
      var bit = el('i');
      bit.style.background = farger[i % farger.length];
      if (i % 3 === 0) { bit.style.borderRadius = '50%'; }
      if (i % 4 === 1) { bit.style.width = '6px'; bit.style.height = '14px'; }
      boks.appendChild(bit);
      var vinkel = -Math.PI * (0.1 + Math.random() * 0.8);      /* oppover, i vifte */
      var fart = 160 + Math.random() * 260;
      var dx = Math.cos(vinkel) * fart, dy = Math.sin(vinkel) * fart;
      var snurr = (Math.random() < .5 ? -1 : 1) * (360 + Math.random() * 540);
      bit.animate([
        { transform: 'translate(' + x0 + 'px,' + y0 + 'px) rotate(0deg)', opacity: 1 },
        { transform: 'translate(' + (x0 + dx) + 'px,' + (y0 + dy) + 'px) rotate(' + snurr / 2 + 'deg)', opacity: 1, offset: 0.5 },
        { transform: 'translate(' + (x0 + dx * 1.25) + 'px,' + (y0 + dy + 340) + 'px) rotate(' + snurr + 'deg)', opacity: 0 }
      ], { duration: 1500 + Math.random() * 700, easing: 'cubic-bezier(.2,.6,.35,1)', fill: 'forwards' });
    }
    window.setTimeout(function () { boks.remove(); }, 2500);
  }

  /* ---------------------------------------------------------------------------
     4c. KYLLINGEN SOM SNAKKER – trykk på maskoten i CTA-båndet, så hopper den
         og sier noe nytt. Boblen er aria-live, så skjermlesere får det med.
     --------------------------------------------------------------------------- */
  var replikker = [
    'Vi maser ikke. Vi sier bare fra.',
    'Pok pok!',
    'Kyllingen kom først. Bare så det er sagt.',
    'Åpne. Spis. Fortsett dagen.',
    'Jeg er ikke en bar. Jeg er ekte mat.',
    'Ferdigstekt og klar. Er du?',
    'Psst … e-posten din går i feltet der borte.',
    'Psst … det ligger et spill nederst på siden.'
  ];
  $$('.mascot__knapp').forEach(function (knapp) {
    var boble = $('[data-kakle]', knapp.parentNode);
    var nr = 0;
    knapp.addEventListener('click', function () {
      nr = (nr + 1) % replikker.length;
      if (boble) {
        boble.textContent = replikker[nr];
        boble.classList.remove('ny'); void boble.offsetWidth; boble.classList.add('ny');
      }
      knapp.classList.remove('hopp'); void knapp.offsetWidth; knapp.classList.add('hopp');
    });
  });

  /* ---------------------------------------------------------------------------
     4d. PIKSELSMULER – en liten sky av pikselruter (f.eks. når noen trykker på
         en knapp eller finner Bare Kylling i sekken). Bare pynt: hoppes over
         ved redusert bevegelse eller i nettlesere uten Web Animations.
     --------------------------------------------------------------------------- */
  function kanBevege() {
    var h = document.documentElement;
    return h.classList.contains('anim') && !h.classList.contains('anim--myk') && !!Element.prototype.animate;
  }

  function piksler(x, y, antall, farger) {
    if (!kanBevege()) { return; }
    farger = farger || ['#F1B240', '#11110F', '#D99A26', '#FAF8F3'];
    var boks = el('div', 'konfetti');
    boks.setAttribute('aria-hidden', 'true');
    document.body.appendChild(boks);
    for (var i = 0; i < (antall || 10); i++) {
      var bit = el('i', 'piksel');
      var str = 4 + (i % 3) * 2;
      bit.style.width = str + 'px';
      bit.style.height = str + 'px';
      bit.style.background = farger[i % farger.length];
      boks.appendChild(bit);
      var v = Math.random() * Math.PI * 2, d = 24 + Math.random() * 34;
      bit.animate([
        { transform: 'translate(' + x + 'px,' + y + 'px)', opacity: 1 },
        { transform: 'translate(' + (x + Math.cos(v) * d) + 'px,' + (y + Math.sin(v) * d - 12) + 'px)', opacity: 1, offset: 0.6 },
        { transform: 'translate(' + (x + Math.cos(v) * d * 1.15) + 'px,' + (y + Math.sin(v) * d + 20) + 'px)', opacity: 0 }
      ], { duration: 520 + Math.random() * 260, easing: 'cubic-bezier(.2,.7,.3,1)', fill: 'forwards' });
    }
    window.setTimeout(function () { boks.remove(); }, 900);
  }

  /* ---------------------------------------------------------------------------
     4e. BRYTEREN i «Problemet» – to faner (role="tab") som ser ut som én
         bryter: «Snu pakken» (vises først) og «Hva er i sekken?». Rekkefølgen
         følger fanene i HTML-en. Begge visningene ligger i
         samme rute (se C3 i css), så høyden står stille når man bytter.
         .er-klar settes først når alt er koblet opp – uten JavaScript står
         begge visningene under hverandre, og bryteren er skjult.
     --------------------------------------------------------------------------- */
  var velgVisning = function () {};
  var bryter = $('.bryter');
  var scene = $('.scene');
  if (bryter && scene) {
    var faner = $$('[role="tab"]', bryter);
    var visninger = faner.map(function (f) { return document.getElementById(f.getAttribute('aria-controls')); });
    var valgt = 0;
    var pakkeFane = Math.max(0, faner.indexOf(document.getElementById('fane-pakke')));

    velgVisning = function (i, fokus) {
      var fra = valgt;
      valgt = i;
      faner.forEach(function (f, n) {
        var paa = n === i;
        f.setAttribute('aria-selected', String(paa));
        f.tabIndex = paa ? 0 : -1;
        visninger[n].classList.toggle('er-valgt', paa);
        if (paa) { visninger[n].removeAttribute('inert'); } else { visninger[n].setAttribute('inert', ''); }
      });
      bryter.setAttribute('data-valgt', String(i));
      if (i !== fra) {
        /* kyllingen på knotten ser dit den skal, og hopper */
        bryter.classList.toggle('mot-venstre', i < fra);
        bryter.classList.remove('hopp'); void bryter.offsetWidth; bryter.classList.add('hopp');
      }
      if (fokus) { faner[i].focus(); }
    };

    faner.forEach(function (f, n) {
      f.addEventListener('click', function () { velgVisning(n); });
      f.addEventListener('keydown', function (e) {
        var maal = { ArrowRight: n + 1, ArrowLeft: n - 1, Home: 0, End: faner.length - 1 }[e.key];
        if (maal === undefined) { return; }
        e.preventDefault();
        velgVisning((maal + faner.length) % faner.length, true);
      });
    });
    bryter.hidden = false;
    velgVisning(0);
    scene.classList.add('er-klar');
  }

  /* Visning 2: snu pakken – knappen og selve pakken snur den */
  $$('.snu').forEach(function (snu) {
    var knapp = $('.snu__knapp', snu);
    var kort = $('.snu__kort', snu);
    var tekst = $('.snu__tekst', snu);
    var ord = $('.snu__ord', snu);
    if (!knapp || !kort) { return; }
    function snuPakken() {
      var snudd = !snu.classList.contains('er-snudd');
      snu.classList.toggle('er-snudd', snudd);
      knapp.setAttribute('aria-pressed', String(snudd));
      if (ord) { ord.textContent = snudd ? 'Snu tilbake' : 'Snu pakken'; }
      if (tekst) { tekst.textContent = snudd ? 'Baksiden av en vanlig proteinbar.' : 'En vanlig proteinbar.'; }
      if (snudd) {
        window.setTimeout(function () {
          var r = kort.getBoundingClientRect();
          piksler(r.left + r.width * 0.8, r.top + r.height * 0.22, 12);
        }, 750);
      }
    }
    knapp.hidden = false;
    knapp.addEventListener('click', snuPakken);
    kort.addEventListener('click', snuPakken);
    snu.classList.add('er-klar');
  });

  /* Visning 1: hva er i sekken? – tingen løftes opp, dommen står i boblen */
  var domBoble = $('[data-dom-boble]');
  var ting = $$('.ting');
  ting.forEach(function (t) {
    t.addEventListener('click', function () {
      ting.forEach(function (x) {
        var paa = x === t;
        x.classList.toggle('er-oppe', paa);
        x.setAttribute('aria-pressed', String(paa));
      });
      if (!domBoble) { return; }
      domBoble.textContent = '';
      domBoble.appendChild(el('b', null, t.getAttribute('data-navn') + ':'));
      domBoble.appendChild(document.createTextNode(' ' + t.getAttribute('data-dom')));
      /* Proteinbaren: «Snu den» tar deg til den andre visningen og snur den */
      if (t.getAttribute('data-lenke') === 'pakke' && bryter) {
        var lenke = el('button', 'sekk__lenke', 'Snu den →');
        lenke.type = 'button';
        lenke.addEventListener('click', function () {
          velgVisning(pakkeFane, true);
          var snu = $('.snu');
          if (snu && !snu.classList.contains('er-snudd')) { $('.snu__knapp', snu).click(); }
        });
        domBoble.appendChild(document.createTextNode(' '));
        domBoble.appendChild(lenke);
      }
      domBoble.classList.remove('ny'); void domBoble.offsetWidth; domBoble.classList.add('ny');
      if (t.hasAttribute('data-feir')) {
        var r = t.getBoundingClientRect();
        piksler(r.left + r.width / 2, r.top + 8, 14);
      }
    });
  });

  /* ---------------------------------------------------------------------------
     4f. EN DAG SOM GÅR FORT (Fordeler)
         Fra 768 px: hvor langt du har dratt i sporet, er tiden på dagen. Den
         styrer himmelen (--himmel, --p, --bue, .er-kveld, .er-natt), hvilket
         stopp som er aktivt, og telleren. Pilene og musa flytter ett stopp.
         Mobil: stoppet som passerer midten av skjermen er «nå», og merket øverst
         viser tiden på dagen (morgen … kveld) med sol eller måne. Uten JavaScript er tidslinjen bare en vanlig liste.
     --------------------------------------------------------------------------- */
  var dag = $('.dag');
  if (dag) {
    var spor = $('.dag__spor', dag);
    var stopp = $$('.stop', dag);
    var styr = $('.dag__styr', dag);
    var piler = $$('.dag__pil', dag);
    var nrEl = $('[data-dag-nr]', dag);
    var delEl = $('[data-dag-del]', dag);
    var bred = window.matchMedia('(min-width: 768px)');
    var aktiv = -1;
    /* Himmelen gjennom dagen: daggry → formiddag → middag → ettermiddag → solnedgang → kveld */
    var himmel = [[0, [248, 235, 200]], [0.2, [246, 215, 142]], [0.45, [241, 178, 64]],
                  [0.65, [217, 154, 38]], [0.82, [168, 73, 42]], [1, [36, 55, 29]]];

    var blandet = function (p) {
      for (var i = 1; i < himmel.length; i++) {
        if (p <= himmel[i][0]) {
          var a = himmel[i - 1], b = himmel[i], t = (p - a[0]) / (b[0] - a[0]);
          return 'rgb(' + a[1].map(function (c, k) { return Math.round(c + (b[1][k] - c) * t); }).join(',') + ')';
        }
      }
      return 'rgb(36,55,29)';
    };

    var settDag = function (p, i) {
      dag.style.setProperty('--p', p.toFixed(4));
      dag.style.setProperty('--bue', Math.sin(p * Math.PI).toFixed(4));
      dag.style.setProperty('--himmel', blandet(p));
      dag.classList.toggle('er-kveld', p > 0.78);
      dag.classList.toggle('er-natt', p > 0.93);
      if (i === aktiv || !stopp[i]) { return; }
      if (stopp[aktiv]) { stopp[aktiv].classList.remove('er-aktiv'); }
      aktiv = i;
      stopp[i].classList.add('er-aktiv');
      if (nrEl) { nrEl.textContent = String(i + 1); }
      if (delEl) { delEl.textContent = stopp[i].getAttribute('data-del'); }
      if (piler.length === 2) {
        piler[0].disabled = i === 0;
        piler[1].disabled = i === stopp.length - 1;
      }
    };

    var steg = function () {
      return stopp.length > 1 ? stopp[1].offsetLeft - stopp[0].offsetLeft : spor.clientWidth;
    };

    var ramme = 0;
    var lesSpor = function () {
      ramme = 0;
      if (!bred.matches) { return; }
      var maks = steg() * (stopp.length - 1);
      var p = maks > 0 ? Math.min(1, Math.max(0, spor.scrollLeft / maks)) : 0;
      settDag(p, Math.round(p * (stopp.length - 1)));
    };
    spor.addEventListener('scroll', function () {
      if (!ramme) { ramme = requestAnimationFrame(lesSpor); }
    }, { passive: true });

    piler.forEach(function (pil) {
      pil.addEventListener('click', function () {
        var maal = Math.max(0, Math.min(stopp.length - 1, aktiv + Number(pil.getAttribute('data-retning'))));
        spor.scrollTo({ left: maal * steg(), behavior: lite ? 'auto' : 'smooth' });
      });
    });

    /* Dra med musa (berøring og styreflate scroller som vanlig) */
    var drar = null;
    spor.addEventListener('pointerdown', function (e) {
      if (e.pointerType !== 'mouse' || e.button !== 0 || !bred.matches) { return; }
      drar = { x: e.clientX, start: spor.scrollLeft, flyttet: false };
    });
    window.addEventListener('pointermove', function (e) {
      if (!drar) { return; }
      var dx = e.clientX - drar.x;
      if (!drar.flyttet && Math.abs(dx) > 4) { drar.flyttet = true; spor.classList.add('drar'); }
      if (drar.flyttet) { spor.scrollLeft = drar.start - dx; }
    });
    window.addEventListener('pointerup', function () {
      if (!drar) { return; }
      var flyttet = drar.flyttet;
      drar = null;
      if (!flyttet) { return; }
      spor.classList.remove('drar');
      spor.scrollTo({ left: Math.round(spor.scrollLeft / steg()) * steg(), behavior: lite ? 'auto' : 'smooth' });
    });

    /* Mobil: det stoppet som krysser midten av skjermen, er «nå» */
    if ('IntersectionObserver' in window) {
      var midten = new IntersectionObserver(function (oppf) {
        if (bred.matches) { return; }
        oppf.forEach(function (o) {
          if (!o.isIntersecting) { return; }
          var i = stopp.indexOf(o.target);
          settDag(stopp.length > 1 ? i / (stopp.length - 1) : 0, i);
        });
      }, { rootMargin: '-45% 0px -50% 0px' });
      stopp.forEach(function (st) { midten.observe(st); });
    }

    var byttModus = function () { if (bred.matches) { lesSpor(); } };
    if (bred.addEventListener) { bred.addEventListener('change', byttModus); } else { bred.addListener(byttModus); }
    if (styr) { styr.hidden = false; }
    settDag(0, 0);
  }

  /* ---------------------------------------------------------------------------
     4g. SMÅ DETALJER
         – Fylte knapper drysser noen pikselsmuler der du trykker.
         – Kyllingen i bunnen hopper når du trykker på den, og etter fem trykk
           legger den et egg. (Den har tross alt svart på FAQ-spørsmålet.)
     --------------------------------------------------------------------------- */
  document.addEventListener('click', function (e) {
    var knapp = e.target.closest && e.target.closest('.btn--ink, .btn--honey, .sticky-cta');
    if (!knapp) { return; }
    var x = e.clientX, y = e.clientY;
    if (!e.detail) {                     /* tastatur: midt på knappen */
      var r = knapp.getBoundingClientRect();
      x = r.left + r.width / 2; y = r.top + r.height / 2;
    }
    piksler(x, y, 9);
  });

  var fotMerke = $('.foot__mark');
  if (fotMerke) {
    var klukk = 0, klukkTid = 0, harEgg = false;
    fotMerke.addEventListener('click', function () {
      fotMerke.classList.remove('klukk'); void fotMerke.offsetWidth; fotMerke.classList.add('klukk');
      klukk += 1;
      window.clearTimeout(klukkTid);
      klukkTid = window.setTimeout(function () { klukk = 0; }, 2500);
      if (klukk < 5 || harEgg) { return; }
      klukk = 0;
      harEgg = true;
      var egg = el('span', 'egg');
      var boble = el('p', 'bubble egg__boble ny', 'Kyllingen kom først.');
      fotMerke.appendChild(egg);
      fotMerke.appendChild(boble);
      window.setTimeout(function () { egg.remove(); boble.remove(); harEgg = false; }, 3800);
    });
  }

  /* ---------------------------------------------------------------------------
     5. ANIMASJONER
     Klassen .anim settes på <html> av et lite skript i <head> (felles
     hode-blokk) når nettleseren støtter IntersectionObserver og brukeren ikke
     har bedt om redusert bevegelse. Uten den er alt synlig og i ro.
     Alle animasjoner er pynt: innholdet er komplett uten dem.
     --------------------------------------------------------------------------- */
  var html = document.documentElement;
  if (!html.classList.contains('anim')) { return; }
  var myk = html.classList.contains('anim--myk');

  /* 5-0. Hero- og ventelistebildet animeres inn først når de er lastet
          (onload i HTML-en setter .klar). Dette er en ekstra sikring, så
          bildet aldri blir stående skjult.                                  */
  $$('.hero__img, .launch__cutout img').forEach(function (img) {
    function klar() { img.classList.add('klar'); }
    if (img.complete) { klar(); return; }
    img.addEventListener('load', klar, { once: true });
    img.addEventListener('error', klar, { once: true });
    window.setTimeout(klar, 2500);
  });

  /* 5a. Innhold som toner inn når det kommer til syne. Bare elementer som er
         under skjermkanten ved lasting animeres – det som allerede vises, står
         i ro. Elementer med id (ankermål) animeres aldri, så hopp til #anker
         lander riktig. Etter animasjonen fjernes klassene, så hover-effekter
         på de samme elementene virker som normalt.                          */
  var utvalg = [
    '.sec__head', '.split__media', '.split__body', '.compare__scroll', '.note',
    '.gains__media', '.gain',
    '.problem__head', '.scene', '.problem__slutt', '.dag__head', '.stop', '.moment', '.duo__card', '.qitem', '.decl', '.faq__list .qa', '.faq__more',
    '.launch--band .launch__copy', '.launch__mascot',
    '.media--flavor', '.flavor__inner > *',
    '.ben__body', '.media--ben', '.trans__lists', '.trans__stamp', '.trans__more',
    '.about__grid > *', '.about__body', '.about__h2', '.values .value', '.status__row', '.about__figure', '.about__foot',
    '.step', '.how__link', '.faq__group', '.foot__mark', '.foot__cols > *'
  ].join(',');

  var skjerm = window.innerHeight;
  var kandidater = $$(utvalg).filter(function (el) {
    return !el.id && el.getBoundingClientRect().top > skjerm * 0.92;
  });

  function ferdig(el) {
    el.classList.remove('reveal', 'is-in');
    el.style.removeProperty('--i');
  }

  var vakt = new IntersectionObserver(function (oppf) {
    oppf.forEach(function (o) {
      if (!o.isIntersecting) { return; }
      var el = o.target;
      vakt.unobserve(el);
      el.classList.add('is-in');
      var ms = 1500 + (parseFloat(el.style.getPropertyValue('--i')) || 0) * 90;
      window.setTimeout(function () { ferdig(el); }, ms);
    });
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.12 });

  kandidater.forEach(function (el) {
    /* Forsinkelse etter plass blant søsken i samme rutenett/liste */
    var sosken = Array.prototype.filter.call(el.parentNode.children, function (s) { return kandidater.indexOf(s) > -1; });
    var i = Math.min(sosken.indexOf(el), 5);
    if (i > 0) { el.style.setProperty('--i', i); }
    el.classList.add('reveal');
    vakt.observe(el);
  });

  /* 5b. Tallene i heroen teller opp (bare hele tall, f.eks. «150»). Bredden
         låses først, så enheten ved siden av ikke hopper.                    */
  $$('.hero__stats .stat__v:not(.is-pending) .stat__num').forEach(function (n) {
    var mal = parseInt(n.textContent, 10);
    if (!(mal > 1)) { return; }
    n.style.minWidth = n.getBoundingClientRect().width + 'px';
    n.style.display = 'inline-block';
    n.textContent = '0';
    var start = null, varighet = 1100, forsinkelse = 550;
    function steg(t) {
      if (start === null) { start = t + forsinkelse; }
      var p = Math.min(1, Math.max(0, (t - start) / varighet));
      n.textContent = String(Math.round(mal * (1 - Math.pow(1 - p, 3))));
      if (p < 1) { requestAnimationFrame(steg); }
    }
    requestAnimationFrame(steg);
  });

  /* 5d. Pakkene i heroen vipper litt mot musepekeren (bare mus, og ikke ved
         redusert bevegelse)                                                  */
  var vippe = $('.hero__tilt'), heroFlate = $('.hero');
  if (vippe && heroFlate && !myk && window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
    var ramme = 0, mx = 0, my = 0;
    heroFlate.addEventListener('pointermove', function (e) {
      var r = heroFlate.getBoundingClientRect();
      mx = (e.clientX - r.left) / r.width - 0.5;
      my = (e.clientY - r.top) / r.height - 0.5;
      if (ramme) { return; }
      ramme = requestAnimationFrame(function () {
        ramme = 0;
        vippe.style.transform = 'perspective(1000px) rotateY(' + (mx * 9).toFixed(2) + 'deg) rotateX(' +
          (-my * 6).toFixed(2) + 'deg) translate(' + (mx * 12).toFixed(1) + 'px,' + (my * 8).toFixed(1) + 'px)';
      });
    });
    heroFlate.addEventListener('pointerleave', function () { vippe.style.transform = ''; });
  }

  /* 5e. Kyllingen i CTA-båndet lener seg mot musepekeren, og smakskortene
         vipper litt mot den (bare mus, og ikke ved redusert bevegelse)       */
  if (!myk && window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
    var band = $('.launch--band');
    var maskot = $('.launch__mascot .mascot__knapp');
    if (band && maskot) {
      var lenRamme = 0, lenX = 0;
      band.addEventListener('pointermove', function (e) {
        var r = maskot.getBoundingClientRect();
        lenX = (e.clientX - (r.left + r.width / 2)) / 40;
        if (lenRamme) { return; }
        lenRamme = requestAnimationFrame(function () {
          lenRamme = 0;
          maskot.style.transform = 'rotate(' + Math.max(-9, Math.min(9, lenX)).toFixed(1) + 'deg)';
        });
      });
      band.addEventListener('pointerleave', function () { maskot.style.transform = ''; });
    }
    $$('.duo__card').forEach(function (kort) {
      var kRamme = 0, kx = 0, ky = 0;
      kort.addEventListener('pointermove', function (e) {
        var r = kort.getBoundingClientRect();
        kx = (e.clientX - r.left) / r.width - 0.5;
        ky = (e.clientY - r.top) / r.height - 0.5;
        if (kRamme) { return; }
        kRamme = requestAnimationFrame(function () {
          kRamme = 0;
          kort.style.transform = 'perspective(1000px) translateY(-6px) rotateX(' + (-ky * 4).toFixed(2) + 'deg) rotateY(' + (kx * 5).toFixed(2) + 'deg)';
        });
      });
      kort.addEventListener('pointerleave', function () { kort.style.transform = ''; });
    });
  }

  /* 5c. Bilder som lastes lat, toner inn i stedet for å dukke opp brått */
  $$('img[loading="lazy"]').forEach(function (img) {
    if (img.complete) { return; }
    img.classList.add('laster');
    function vis() { img.classList.remove('laster'); img.classList.add('lastet'); }
    img.addEventListener('load', vis, { once: true });
    img.addEventListener('error', vis, { once: true });
  });

  /* ---------------------------------------------------------------------------
     6. INFORMASJONSKAPSLER (samtykke), MÅLING OG KONVERTERINGER
     Tre kategorier:
       - Nødvendige: alltid på (valget selv, spillet). Ingen sporing.
       - Statistikk: Vercel Web Analytics + Google Analytics 4 (via Google Tag
         Manager GTM-P97VQR9W). Av som standard.
       - Markedsføring: Googles annonsekapsler (ad_storage m.fl.). Av som standard.
     Google-taggen lastes ALDRI før minst én valgfri kategori er godtatt.
     Consent Mode v2 settes til «denied» i <head> på hver side, og oppdateres
     her bare for kategoriene brukeren har sagt ja til.
     Valget lagres i localStorage under NOKKEL og gjelder i 12 måneder, så
     blir brukeren spurt på nytt. Trekkes samtykket, slettes Googles
     informasjonskapsler og siden lastes på nytt uten taggene.
     --------------------------------------------------------------------------- */
  (function () {
    var NOKKEL = 'bk-samtykke-3';
    var VERSJON = 3;
    var GYLDIG_MS = 365 * 24 * 60 * 60 * 1000;
    var GTM_ID = 'GTM-P97VQR9W';

    function lesValg() {
      try {
        var v = JSON.parse(localStorage.getItem(NOKKEL) || 'null');
        if (!v || v.v !== VERSJON || !v.tid) { return null; }
        if (Date.now() - new Date(v.tid).getTime() > GYLDIG_MS) { return null; }
        return { statistikk: v.statistikk === true, markedsforing: v.markedsforing === true, tid: v.tid };
      } catch (e) { return null; }
    }
    function lagreValg(statistikk, markedsforing) {
      var v = { v: VERSJON, statistikk: !!statistikk, markedsforing: !!markedsforing, tid: new Date().toISOString() };
      try {
        localStorage.setItem(NOKKEL, JSON.stringify(v));
        localStorage.removeItem('bk-samtykke');
        localStorage.removeItem('bk-samtykke-2');
      } catch (e) { /* privat modus: valget gjelder bare denne sidevisningen */ }
      return v;
    }

    var valg = lesValg();
    var lastet = { vercel: false, gtm: false };

    function gtagSikker() { if (typeof window.gtag === 'function') { window.gtag.apply(null, arguments); } }

    function aktiver(v) {
      if (!v || (!v.statistikk && !v.markedsforing)) { return; }
      var tilstand = {
        analytics_storage: v.statistikk ? 'granted' : 'denied',
        ad_storage: v.markedsforing ? 'granted' : 'denied',
        ad_user_data: v.markedsforing ? 'granted' : 'denied',
        ad_personalization: v.markedsforing ? 'granted' : 'denied'
      };
      /* GTM bruker den FØRSTE «consent default» i køen når første sidevisning
         sendes, og ser ikke en senere «update» tidsnok (testet: page_view fikk
         gcs=G100). Før gtm.js er lastet har ingen lest køen, så vi bytter
         standardverdien i <head> ut med brukerens faktiske valg. */
      if (!lastet.gtm && window.dataLayer) {
        for (var i = 0; i < window.dataLayer.length; i++) {
          var d = window.dataLayer[i];
          if (d && d[0] === 'consent' && d[1] === 'default') { d[2] = tilstand; }
        }
      }
      gtagSikker('consent', 'update', tilstand);
      if (v.statistikk && !lastet.vercel) {
        lastet.vercel = true;
        var s = document.createElement('script');
        s.id = 'bk-analyse';
        s.defer = true;
        s.src = '/_vercel/insights/script.js';
        document.head.appendChild(s);
      }
      /* Google-taggen kjører bare med statistikk-samtykke. Da sender ikke GA4
         heller «cookieløse» ping når brukeren har sagt nei til statistikk. */
      if (v.statistikk && !lastet.gtm) {
        lastet.gtm = true;
        window.dataLayer = window.dataLayer || [];
        window.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' });
        var g = document.createElement('script');
        g.async = true;
        g.src = 'https://www.googletagmanager.com/gtm.js?id=' + GTM_ID;
        document.head.appendChild(g);
      }
    }

    /* Sletter Googles analyse- og annonsekapsler for dette domenet. */
    function slettGoogleKapsler() {
      var vert = location.hostname;
      var domener = ['', vert, '.' + vert, '.' + vert.split('.').slice(-2).join('.')];
      document.cookie.split(';').forEach(function (c) {
        var navn = c.split('=')[0].trim();
        if (!/^(_ga|_gid|_gat|_gcl|_gac|_gtm|FPID|FPLC)/.test(navn)) { return; }
        domener.forEach(function (d) {
          document.cookie = navn + '=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/' + (d ? '; domain=' + d : '');
        });
      });
    }

    /* Konverteringer: sendes bare når statistikk er godtatt. Ingen
       personopplysninger (aldri telefonnummer eller e-post) som parametere.
       I GTM: lag en «Egendefinert hendelse»-utløser per navn og en GA4-hendelse. */
    window.bkMaal = function (navn, parametre) {
      if (!valg || !valg.statistikk) { return; }
      var data = { event: navn };
      for (var k in (parametre || {})) { if (Object.prototype.hasOwnProperty.call(parametre, k)) { data[k] = parametre[k]; } }
      window.dataLayer = window.dataLayer || [];
      window.dataLayer.push(data);
    };
    document.addEventListener('click', function (e) {
      var a = e.target.closest ? e.target.closest('a[href]') : null;
      if (!a) { return; }
      var href = a.getAttribute('href') || '';
      var klasser = (a.className || '').trim().split(/\s+/); var plassering = klasser[klasser.length - 1] || 'lenke';
      if (/^venteliste(\?|#|$)/.test(href) || /^\/venteliste(\?|#|$)/.test(href)) {
        window.bkMaal('venteliste_klikk', { plassering: plassering, side: location.pathname });
      } else if (href.indexOf('mailto:') === 0) {
        window.bkMaal('kontakt_epost_klikk', { plassering: plassering, side: location.pathname });
      } else if (/tiktok\.com|instagram\.com/.test(href)) {
        window.bkMaal('sosiale_medier_klikk', { nettverk: /tiktok/.test(href) ? 'tiktok' : 'instagram', side: location.pathname });
      }
    }, true);

    /* QR-plakater: før brukeren har valgt, tar vi med utm-parameterne på
       interne lenker (bare i adressen, ingenting lagres på enheten). Da
       havner kampanjen riktig i GA4 selv om brukeren godtar på side to. */
    (function () {
      if (valg) { return; }
      var q = new URLSearchParams(location.search);
      var utm = new URLSearchParams();
      q.forEach(function (verdi, navn) { if (/^utm_/.test(navn)) { utm.set(navn, verdi); } });
      var tekst = utm.toString();
      if (!tekst) { return; }
      $$('a[href]').forEach(function (a) {
        var h = a.getAttribute('href');
        if (!h || /^(https?:|mailto:|tel:|#|\/\/)/.test(h) || /\.(png|jpe?g|webp|svg|pdf)$/i.test(h)) { return; }
        var deler = h.split('#');
        deler[0] += (deler[0].indexOf('?') === -1 ? '?' : '&') + tekst;
        a.setAttribute('href', deler.join('#'));
      });
    })();

    /* ---------- Banneret ---------- */
    var boks = null;

    function bryterRad(id, tittel, beskrivelse, paa, laast) {
      var rad = el('label', 'cookie__kat');
      rad.setAttribute('for', id);
      var boksInput = document.createElement('input');
      boksInput.type = 'checkbox';
      boksInput.id = id;
      boksInput.className = 'cookie__bryter';
      boksInput.checked = !!paa;
      if (laast) { boksInput.disabled = true; boksInput.checked = true; }
      var tekst = el('span', 'cookie__kat-tekst');
      tekst.appendChild(el('strong', null, tittel));
      tekst.appendChild(el('span', null, beskrivelse));
      rad.appendChild(tekst);
      rad.appendChild(boksInput);
      return rad;
    }

    function lukk() { if (boks && boks.parentNode) { boks.parentNode.removeChild(boks); } boks = null; }

    function bekreft(statistikk, markedsforing) {
      var hadde = valg && (valg.statistikk || valg.markedsforing);
      var trekker = hadde && ((valg.statistikk && !statistikk) || (valg.markedsforing && !markedsforing));
      valg = lagreValg(statistikk, markedsforing);
      lukk();
      if (trekker) {
        gtagSikker('consent', 'update', { analytics_storage: statistikk ? 'granted' : 'denied',
          ad_storage: markedsforing ? 'granted' : 'denied', ad_user_data: markedsforing ? 'granted' : 'denied',
          ad_personalization: markedsforing ? 'granted' : 'denied' });
        slettGoogleKapsler();
        location.reload();
        return;
      }
      aktiver(valg);
      oppdaterStatus();
    }

    function visBanner(aapneTilpass) {
      lukk();
      boks = el('section', 'cookie');
      boks.setAttribute('role', 'region');
      boks.setAttribute('aria-label', 'Valg for informasjonskapsler');

      var tekst = el('p', 'cookie__tekst',
        'Vi bruker nødvendig lagring for at siden skal virke. Med ditt ja bruker vi også statistikk fra Google og Vercel for å se hvordan siden brukes. ');
      var mer = el('a', 'link', 'Les mer');
      mer.href = 'personvern#informasjonskapsler';
      tekst.appendChild(mer);
      tekst.appendChild(document.createTextNode('.'));
      boks.appendChild(tekst);

      var panel = el('div', 'cookie__panel');
      panel.id = 'cookie-panel';
      panel.hidden = !aapneTilpass;
      panel.appendChild(bryterRad('cookie-nodvendig', 'Nødvendige', 'Husker valget ditt og lagrer spillet. Alltid på.', true, true));
      var stat = bryterRad('cookie-statistikk', 'Statistikk', 'Google Analytics og Vercel: hvilke sider som leses og hvor besøkende kommer fra.', valg && valg.statistikk);
      var mark = bryterRad('cookie-markedsforing', 'Markedsføring', 'Googles informasjonskapsler for å måle annonser.', valg && valg.markedsforing);
      panel.appendChild(stat);
      panel.appendChild(mark);
      boks.appendChild(panel);

      var knapper = el('div', 'cookie__knapper');
      var ja = el('button', 'cookie__knapp cookie__knapp--ja', 'Godta alle');
      var nei = el('button', 'cookie__knapp', 'Avslå valgfrie');
      var tilpass = el('button', 'cookie__knapp cookie__knapp--lenke', aapneTilpass ? 'Lagre valg' : 'Tilpass');
      [ja, nei, tilpass].forEach(function (b) { b.type = 'button'; });
      tilpass.setAttribute('aria-controls', 'cookie-panel');
      tilpass.setAttribute('aria-expanded', String(!!aapneTilpass));

      ja.addEventListener('click', function () { bekreft(true, true); });
      nei.addEventListener('click', function () { bekreft(false, false); });
      tilpass.addEventListener('click', function () {
        if (panel.hidden) {
          panel.hidden = false;
          tilpass.textContent = 'Lagre valg';
          tilpass.setAttribute('aria-expanded', 'true');
          $('#cookie-statistikk', panel).focus();
          return;
        }
        bekreft($('#cookie-statistikk', panel).checked, $('#cookie-markedsforing', panel).checked);
      });
      knapper.appendChild(ja);
      knapper.appendChild(nei);
      knapper.appendChild(tilpass);
      boks.appendChild(knapper);
      document.body.appendChild(boks);
    }

    /* Status og «Endre valget» (personvernsiden og footeren på alle sider). */
    function oppdaterStatus() {
      $$('[data-samtykke-valg]').forEach(function (p) {
        if (!valg) { p.textContent = 'Du har ikke valgt ennå.'; return; }
        var deler = [];
        deler.push('Statistikk: ' + (valg.statistikk ? 'på' : 'av'));
        deler.push('Markedsføring: ' + (valg.markedsforing ? 'på' : 'av'));
        p.textContent = deler.join('. ') + '. Valgt ' + new Date(valg.tid).toLocaleDateString('nb-NO') + '.';
      });
    }
    $$('[data-samtykke-endre]').forEach(function (knapp) {
      knapp.addEventListener('click', function () { visBanner(true); });
    });
    oppdaterStatus();

    if (valg) { aktiver(valg); return; }
    visBanner(false);
  })();
})();
