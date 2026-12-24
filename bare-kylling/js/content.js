/* =============================================================================
   BARE KYLLING — INNHOLDSDATA
   -----------------------------------------------------------------------------
   Dette er den ENESTE filen du trenger å redigere for å endre ingredienser,
   næringstall, allergener, opprinnelse og CTA-tekster.

   VIKTIG OM PÅSTANDER
   Alt som har "bekreftet: false" er IKKE verifisert og vises derfor ikke på den
   publiserte siden. I stedet står det en tydelig plassholder («Oppgis etter
   næringsanalyse» o.l.). Når config.devModus = true vises i tillegg den
   ubekreftede verdien i en stiplet boks, slik at dere ser hva som gjenstår.

   Slik gjør du et tall/en opplysning offentlig:
     1. Skaff dokumentasjon (næringsanalyse, resept, leverandøravtale).
     2. Fyll inn verdien og sett "bekreftet: true" på den aktuelle oppføringen.
     3. Sett config.devModus = false før publisering.
   ============================================================================= */

window.BK = {

  /* ---------------------------------------------------------------------------
     1. KONFIGURASJON
     --------------------------------------------------------------------------- */
  config: {
    /* true  = viser ubekreftet innhold merket som "MÅ VERIFISERES" (for internt bruk)
       false = skjuler alt ubekreftet. SETT DENNE TIL false FØR LANSERING.       */
    devModus: false,

    /* Hvor påmeldingene (mobilnummer) sendes. api/venteliste er Vercel-
       funksjonen i repo-rota, som lagrer i Supabase (se «Venteliste» i
       README.md). Relativ adresse, så den treffer barekylling.no/api/venteliste.
       Så lenge denne er null lagres INGENTING, og siden sier det ærlig.        */
    ventelisteEndepunkt: 'api/venteliste',
    /* Antall plasser på Drop 1. Baren viser ekte påmeldte mot dette tallet. */
    drop1Plasser: 100,
    /* «Hvor mange ville du kjøpt først?», rett etter påmeldingen. Svarene viser
       hvor mye vi kan be produsenten lage. Priser i hele kroner, inkludert mva,
       bestemt av Lars 2026-12-22. Når bestillingssiden er inne, brukes prisene
       derfra (bestilling.storrelser) i stedet. Tom liste = spør ikke.          */
    antallValg: [
      { antall: 3,  pris: 199 },
      { antall: 6,  pris: 379 },
      { antall: 10, pris: 599 }
    ],

    /* Ekte e-postadresse. Brukes i feilmeldingene til påmeldingsskjemaet.
       Lenken i footeren og kontaktseksjonen på forsiden står fast i HTML-en
       (med emne), så den virker også uten JavaScript.                          */
    kontaktEpost: 'post@barekylling.no',

    /* Ekte profil-/kontaktlenker. null = vises som «kommer», ikke som lenke.   */
    lenker: {
      instagram: null,
      kontakt: null
    },

    /* Sett til true når produktet er i salg. Da bytter alle hoved-CTA-er til
       teksten i cta.medButikk. Nettsiden har ingen handlekurv – lenken bør gå
       til en side som forteller hvor produktet selges.                        */
    butikkAktiv: false,
    cta: {
      medButikk: { tekst: 'Se hvor du får kjøpt den', href: 'faq#kjop' },
      utenButikk: { tekst: 'Sikre plass i Drop 1', href: 'venteliste' }
    }
  },

  /* ---------------------------------------------------------------------------
     2. NØKKELTALL I HEROEN — IKKE BEKREFTET
     Tallene under står på pakkedesignet, men er ikke dokumentert gjennom
     næringsanalyse. Heroen viser derfor plassholdere til bekreftet: true.
     Tallene gjelder én hel pakke (113 g). Avviker smakene, skriv et spenn,
     f.eks. '36–38'. NB: 36 g / 185 kcal er fra pakkedesignet, laget da
     pakken var tenkt på 200 g – sjekk dem mot analysen.
     «0 min tilberedning» og «113 g» står fast i HTML-en, fordi det følger av
     at kyllingen er ferdigstekt og av pakkestørrelsen.
     --------------------------------------------------------------------------- */
  nokkeltall: {
    bekreftet: false,
    kilde: 'Trykket på pakkedesignet. Mangler dokumentert næringsanalyse fra laboratorium.',
    protein: { verdi: '36',  enhet: 'g'    },
    energi:  { verdi: '185', enhet: 'kcal' }
  },

  /* ---------------------------------------------------------------------------
     3. MERKER OG PÅSTANDER — IKKE BEKREFTET
     Står på pakkedesignet. "Nyt Norge" krever avtale med Matmerk. De øvrige
     krever dokumentert resept og produksjonsprosess.
     --------------------------------------------------------------------------- */
  merker: [
    { navn: '100 % kylling',           bekreftet: false, krever: 'Dokumentert resept og kjøttinnhold' },
    { navn: 'Ingen tilsatt vann',      bekreftet: false, krever: 'Dokumentert produksjonsprosess'     },
    { navn: 'Uten tilsetningsstoffer', bekreftet: false, krever: 'Full ingrediensdeklarasjon'         },
    { navn: 'Nyt Norge',               bekreftet: false, krever: 'Godkjent avtale med Stiftelsen Matmerk' }
  ],

  /* Teksten i innholdsstempelet (hvorfor.html). Settes automatisk til en
     nøytral variant så lenge "100 % kylling" ikke er bekreftet.               */
  rentKjott: {
    bekreftet: false,
    tekst: '100 % kylling*',
    note: '* pluss krydderet som gjør at den faktisk smaker godt.',
    reserve: 'Kylling og krydder',
    reserveNote: 'Det er det som er i pakken. Mengder, salt og allergener kommer i den fullstendige deklarasjonen.'
  },

  /* ---------------------------------------------------------------------------
     4. OPPRINNELSE, KVALITET, HOLDBARHET OG OPPBEVARING — IKKE BEKREFTET
     tekst = det som skal stå på siden når opplysningen er bekreftet.
     --------------------------------------------------------------------------- */
  opprinnelse: {
    bekreftet: false,
    tekst: null,            /* f.eks. 'Kyllingen kommer fra … i …' */
    krever: 'Avtale med kyllingleverandør, med opprinnelsesland'
  },
  kvalitetskontroll: {
    bekreftet: false,
    tekst: null,
    krever: 'Beskrivelse av produksjonssted, internkontroll og eventuelle sertifiseringer'
  },
  holdbarhet: {
    bekreftet: false,
    tekst: null,            /* f.eks. 'Uåpnet: … dager. Åpnet: spises innen …' */
    krever: 'Holdbarhetstest fra produksjonen'
  },
  oppbevaring: {
    bekreftet: false,
    tekst: null,            /* f.eks. 'Oppbevares kjølig, 0–4 °C.' */
    krever: 'Fastsatt oppbevaringsanvisning fra produksjonen'
  },

  /* ---------------------------------------------------------------------------
     5. SMAKENE
     smaksnoter   = smakskomponenter. Vises på siden.
     ingredienser = juridisk ingrediensdeklarasjon. IKKE bekreftet ennå.
     allergener   = allergener som skal utheves. IKKE bekreftet ennå.
     naering      = næringsdeklarasjon per 100 g. IKKE bekreftet ennå.
                    Per pakke regnes ut automatisk fra pakkevekten (113 g).
     --------------------------------------------------------------------------- */
  pakkevekt: 113,

  smaker: {
    'salt-pepper': {
      navn: 'Salt & Pepper',
      smaksnoter: ['Havsalt', 'Sort pepper'],
      ingredienser: {
        bekreftet: false,
        base: 'Kyllingfilet',
        tekst: null,
        notat: 'Grovt havsalt og sort pepper. Ingrediensliste med mengder må fastsettes.'
      },
      allergener: {
        bekreftet: false,
        tekst: null,
        notat: 'Allergener fastsettes ut fra endelig resept og krydderleverandørens spesifikasjon.'
      },
      naering: {
        bekreftet: false,
        per100: { energiKj: null, energiKcal: null, fett: null, mettet: null, karbohydrat: null, sukkerarter: null, protein: null, salt: null }
      }
    },
    'chili-lime': {
      navn: 'Chili & Lime',
      smaksnoter: ['Chili', 'Lime'],
      ingredienser: {
        bekreftet: false,
        base: 'Kyllingfilet',
        tekst: null,
        notat: 'Sterk chili og frisk lime. Ingrediensliste med mengder må fastsettes.'
      },
      allergener: {
        bekreftet: false,
        tekst: null,
        notat: 'Allergener fastsettes ut fra endelig resept og krydderleverandørens spesifikasjon.'
      },
      naering: {
        bekreftet: false,
        per100: { energiKj: null, energiKcal: null, fett: null, mettet: null, karbohydrat: null, sukkerarter: null, protein: null, salt: null }
      }
    }
  }
};
