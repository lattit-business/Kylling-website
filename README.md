# Bare Kylling – nettside

Statisk produktside for matvaremerket Bare Kylling – ferdigstekt kyllingfilet
i to smaker (Original og Sweet Paprika), «naturens proteinbar».
Ren HTML, CSS og JavaScript – ingen rammeverk, ingen byggesteg.

**Live:** https://barekylling.no/ (Vercel). Kopi på GitHub Pages:
https://lattit-business.github.io/Kylling-website/ – `canonical` peker til barekylling.no.

Selve nettsiden ligger i [`bare-kylling/`](bare-kylling/) og består av disse sidene:

| Fil | Side |
|---|---|
| `index.html` | Forside |
| `smakene.html` | Smakene (Original, Sweet Paprika) |
| `hvorfor.html` | Hvorfor kylling? – naturens proteinbar |
| `om-oss.html` | Om oss |
| `faq.html` | Spørsmål og svar |
| `venteliste.html` | Venteliste |
| `personvern.html` | Personvernerklæring og avmelding fra ventelista |
| `404.html` | Feilside |
| `spill.html` | Spillet «Veien til Jobbsenteret» |

### Rene adresser (uten .html)

Sidene ligger som `faq.html` osv., men adressene er `barekylling.no/faq`.
`"cleanUrls": true` i `vercel.json` gjør at Vercel serverer `faq.html` på
`/faq`, og `redirects` sender gamle lenker (`/faq.html`, `/index.html`) videre
med 301. Interne lenker skrives derfor uten `.html` – `href="faq"`,
`href="smakene#original"`, og `href="./"` for forsiden. Lenkene er relative
fordi kopien på GitHub Pages ligger under `/Kylling-website/` (Pages serverer
også `faq.html` på `/faq`). `tools/sjekk.py` feiler hvis en lenke har `.html`.
Ny side? Legg den til i `redirects` og `sitemap.xml`.

Les [`bare-kylling/README.md`](bare-kylling/README.md) for hvordan innholdet
styres, hvordan de felles blokkene holdes i sync, og hva som må på plass før
lansering.

## Sjekk før du committer

```bash
python3 tools/sjekk.py
```

Sjekker at felles topp/bunn er identiske på alle sider, at alle lenker, ankere
og figurer finnes, at ingen udokumenterte påstander står i HTML-en, og at hver
side har én `<h1>` og unik tittel. `python3 tools/sjekk.py --fiks` kopierer
felles blokker fra `index.html` inn i de andre sidene.

## Publisering

Nettstedet er rene statiske filer, så det kan hostes hvor som helst.

### Vercel (anbefalt)

[`vercel.json`](vercel.json) ligger klar: `outputDirectory` peker på
`bare-kylling/`, så Vercel publiserer den mappen som rot. Ingen bygging,
ingen avhengigheter.

`vercel.json` må være ren JSON uten kommentarfelter. Vercel avviser filen
hvis den har felter den ikke kjenner (f.eks. `"//"`), og da feiler hver
publisering med en lenke til «project configuration». Det som ville stått
som kommentarer:

- `outputDirectory: "bare-kylling"` – nettstedet er rene statiske filer i
  `bare-kylling/`, uten bygging; mappen publiseres som rot.
- `headers` – css/js har ikke innholdshash i filnavnet, så de revalideres
  hver gang (en ny versjon slår gjennom med én gang). Bilder byttes sjelden
  og caches en dag.

Førstegangsoppsett:

1. Gå til [vercel.com/new](https://vercel.com/new) og logg inn med GitHub.
2. Velg **Kylling-website**. Behold standardvalgene – `vercel.json` gjør
   resten. La *Framework Preset* stå på «Other» og ikke fyll inn noe
   build-kommando.
3. **Deploy.** Etter et halvt minutt ligger siden på
   `kylling-website-*.vercel.app`.

Etterpå bygger og publiserer Vercel automatisk ved hver push til `main`, og
lager en egen forhåndsvisning for hver pull request.

[`.vercelignore`](.vercelignore) holder interne README-filer utenfor det som
legges ut. Originalbildene ligger i `bilder-originaler/` i repo-rota, utenfor
`bare-kylling/`, og publiseres dermed verken på Vercel eller GitHub Pages.

### GitHub Pages

Workflowen i [`.github/workflows/pages.yml`](.github/workflows/pages.yml)
publiserer fortsatt `bare-kylling/` ved hver push. Når Vercel er i drift bør
den slås av, så det ikke ligger to kopier av nettstedet ute – to adresser med
samme innhold svekker synligheten i søk:

*Settings → Pages → Source: None*, og slett `.github/workflows/pages.yml`.

## Eget domene

Når domenet er registrert og DNS er lagt inn, bytter dette skriptet alle
adresser og setter inn `canonical`:

```bash
python3 tools/domene.py barekylling.no          # viser hva som vil skje
python3 tools/domene.py barekylling.no --skriv  # gjør endringene
```

Skriptet sjekker DNS først og nekter å skrive hvis postene mangler. Poster
som skal inn hos domeneleverandøren:

| Type | Navn | Verdi |
|---|---|---|
| A | `@` | `76.76.21.21` |
| CNAME | `www` | `cname.vercel-dns.com.` |

Legg deretter domenet inn i Vercel: *prosjektet → Settings → Domains → Add*.
HTTPS-sertifikat ordnes automatisk.

Blir dere værende på GitHub Pages, kjør med `--pages` i stedet – da lages
`CNAME`-fila og skriptet sjekker GitHubs fire A-poster.

## Venteliste (Supabase)

Påmeldingsskjemaet (CTA-båndet på alle sider og `venteliste.html`) tar imot et
**norsk mobilnummer** (8 siffer som starter på 4 eller 9, med eller uten +47).
Skjemaet sender til Vercel-funksjonen [`api/venteliste.js`](api/venteliste.js),
som lagrer nummeret i Supabase-tabellen `venteliste` som `+47XXXXXXXX`. Samme
nummer lagres bare én gang. Den hemmelige Supabase-nøkkelen ligger bare i
Vercel og sendes aldri til nettleseren.

### Slik kobler du til Supabase (gjøres én gang)

1. Lag et prosjekt på [supabase.com](https://supabase.com). Velg en region i
   EU, f.eks. **Frankfurt (eu-central-1)** eller **Stockholm (eu-north-1)**,
   siden lista inneholder personopplysninger.
2. Åpne **SQL Editor → New query**, lim inn innholdet i
   [`supabase/venteliste.sql`](supabase/venteliste.sql) og trykk **Run**.
   Det lager tabellen og slår på Row Level Security, så den offentlige
   anon-nøkkelen verken kan lese eller skrive.
3. Legg inn nøklene i Vercel. Enten:
   - **Med integrasjonen:** Vercel → prosjektet **Kylling-website** →
     **Storage** (eller *Integrations*) → **Supabase** → koble til prosjektet
     fra steg 1. Da legges `SUPABASE_URL` og `SUPABASE_SERVICE_ROLE_KEY` inn
     automatisk.
   - **For hånd:** *Settings → Environment Variables*. Legg inn
     `SUPABASE_URL` (Supabase → *Project Settings → API → Project URL*) og
     `SUPABASE_SERVICE_ROLE_KEY` (den hemmelige nøkkelen, `service_role` eller
     `sb_secret_…`; funksjonen godtar også navnet `SUPABASE_SECRET_KEY`).
     Huk av Production og Preview.
4. **Deployments → ⋯ → Redeploy**, så de nye variablene blir med.
5. Test: meld deg på med ditt eget nummer på barekylling.no. Raden skal dukke
   opp i Supabase under **Table Editor → venteliste**.

Uten nøklene svarer funksjonen 503, og skjemaet viser «Noe gikk galt» med
e-postadressen som reserve. Det samme skjer på kopien på GitHub Pages, som
ikke kjører Vercel-funksjoner.

### Vern mot spam

- Bare forespørsler fra egen side (samme vert) godtas.
- Et skjult felt (`nettside`) som bare roboter fyller ut. Da svarer
  funksjonen ok, men lagrer ingenting.
- Er Upstash Redis koblet til (samme database som topplista), gjelder en
  grense på 10 forsøk per 10 minutter per IP-adresse. Bare en hash av
  adressen brukes.

### Samtykke, avmelding og utsending

- Skjemaet har en **uforhåndskrysset samtykkeboks** («Ja, send meg én SMS når
  Bare Kylling lanserer …»). Uten avkrysning sendes ingenting, og
  `api/venteliste.js` avviser forespørsler uten `samtykke: true` (400
  `samtykke-mangler`). Tidspunkt og tekstversjon lagres i `samtykke_tid` og
  `samtykke_versjon`. **Kjør `supabase/venteliste.sql` på nytt** for å lage
  kolonnene (trygt å kjøre flere ganger). Til det er gjort, lagres nummeret
  uten dem, og loggen sier fra.
- Endrer du samtykketeksten i skjemaet, bytt `SAMTYKKE_VERSJON` i
  `api/venteliste.js`.
- **Avmelding:** skjemaet på `personvern#avmelding` sender
  `{ handling: 'avmeld', telefon }`, og raden slettes. Svaret er alltid det
  samme, så ingen kan sjekke hvem som står på lista. E-post til
  `post@barekylling.no` virker også: slett raden i Table Editor.
- Lista hentes ut i Supabase (**Table Editor → venteliste → Export to CSV**).
  Selve SMS-utsendingen ved lansering er ikke en del av nettsiden. Se
  «SMS-utsending» under.
- **Lagringstid** (står i personvernerklæringen): slett hele lista senest 30
  dager etter at SMS-en er sendt, og numre som har ligget der i over 12
  måneder uten lansering. SQL-en står nederst i `supabase/venteliste.sql`.
  Slett også CSV-filer du har lastet ned.
- Rader fra før 24.11.2026 har ikke samtykkefeltene (samtykkeboksen fantes
  ikke da). Se «Åpne spørsmål» under.
- Tidligere påmeldinger med e-post ligger fortsatt i Formspree. De flyttes ikke
  automatisk. De bør slettes der (eller tas med i vurderingen over).

Testene kjøres uten Supabase (fetch byttes ut med en falsk tabell):

```bash
node tools/test-venteliste.js
```

## Bestilling (Stripe)

`/bestill` viser kjøpsboksen, [`api/bestill.js`](api/bestill.js) starter betalingen
hos Stripe, og `/takk` viser kvitteringen. Alt du endrer, ligger i `bestilling` og
`config.butikkAktiv` i [`bare-kylling/js/content.js`](bare-kylling/js/content.js):
priser, leveringspris, postnumre, hentested, frist og leveringsdag.

**Koble til Stripe (én gang)**

1. Lag kontoen på stripe.com og hent nøklene under *Developers → API keys*.
2. Vercel → prosjektet → *Settings → Environment Variables* → `STRIPE_SECRET_KEY`:
   `sk_test_…` for **Preview** og `sk_live_…` for **Production**. Aldri i koden.
3. Kjør en ny deploy. Uten nøkkel sier siden at betalingen ikke er koblet til. En
   live-nøkkel virker bare på den ekte siden.
4. Test på prøvesiden med kortet `4242 4242 4242 4242`.

**Åpne et drop**

1. Fyll inn `drop`, `frist` og `leveringsdag`, og sett `butikkAktiv: true`.
2. Det kan ikke gå mer enn 7 dager fra første bestilling til levering. Da slipper
   banken vanligvis reservasjonen.
3. Er alt solgt, setter du `utsolgt: true`. Siden teller ikke pakker selv.
4. Når fristen er ute, setter du `butikkAktiv: false`.

**På leveringsdagen**

I Stripe → *Payments* ligger hver bestilling som *Uncaptured*. Smak og adresse står
under *Metadata*, navn og telefon på selve betalingen. Trykk **Capture** når
kyllingen er levert, eller **Cancel** hvis den ikke blir det.

Tester uten ekte Stripe: `node tools/test-bestill.js`

## Personvern (GDPR) – databehandlere og dataregion

Personvernerklæringen ligger i
[`bare-kylling/personvern.html`](bare-kylling/personvern.html) og lenkes fra
footeren, samtykkeboksen, samtykkebanneret og kallenavnfeltet i spillet.
Endrer du hva som lagres, oppdater siden og datoen «Sist oppdatert».

> **Ingen av avtalene under er bekreftet inngått.** Dette er en sjekkliste.
> Kryss av og skriv dato når hver er gjort.

### Sjekkliste før lansering

| | Leverandør | Hva de behandler | Databehandleravtale (DPA) | Overføringsgrunnlag | Dataregion |
|---|---|---|---|---|---|
| ☐ | **Supabase** | Ventelista (mobilnummer, samtykketid) | Selvbetjent: [supabase.com/legal/dpa](https://supabase.com/legal/dpa). Følg stegene der for å signere DPA-en for organisasjonen, og ta vare på PDF-en. | SCC (EUs standardklausuler) i DPA-en. Supabase har også en Transfer Impact Assessment. DPF er ikke bekreftet. | Velges når prosjektet lages og **kan ikke endres** etterpå. Sjekk: *Project Settings → General → Region*. Skal være en konkret EU-region, f.eks. Frankfurt (`eu-central-1`) eller Stockholm (`eu-north-1`). Står den utenfor EU: lag et nytt prosjekt i EU, kjør SQL-en, flytt radene, bytt nøkler i Vercel. |
| ☐ | **Upstash** (via Vercel Marketplace) | Topplista (kallenavn, poeng), IP-hasher for spamvern | [upstash.com/trust/dpa.pdf](https://upstash.com/trust/dpa.pdf). Les om den gjelder automatisk via vilkårene, eller om den må signeres. Ta vare på en kopi. | SCC i DPA-ens europeiske vedlegg. | Velges når databasen lages, kan ikke flyttes. Sjekk i Upstash-konsollen (Vercel → Storage → databasen → *Open in Upstash*). Skal være `eu-central-1` (Frankfurt). |
| ☐ | **Vercel** | Drift, serverfunksjoner, logger, Web Analytics | [vercel.com/legal/dpa](https://vercel.com/legal/dpa). Inngår i Vercels vilkår. Les den og ta vare på en kopi med dato. | EU–US Data Privacy Framework (Vercel er sertifisert, se [kunngjøringen](https://vercel.com/changelog/vercel-is-now-certified-under-the-eu-us-data-privacy-framework-dpf)) og SCC. Sjekk at Vercel står på [dataprivacyframework.gov](https://www.dataprivacyframework.gov/list). | Serverfunksjonene kjører i én region. Sett den til EU: *Settings → Functions → Function Region* → **Frankfurt (`fra1`)**, eller legg `"regions": ["fra1"]` i `vercel.json`. Det er ikke gjort ennå. Selve nettsiden serveres fra Vercels globale nettverk. |
| ☐ | **SMS-leverandør** (ikke valgt) | Mobilnumrene ved utsending | Krev DPA før du laster opp lista. | Velg helst en leverandør i EU/EØS. | Legg leverandøren inn i personvernerklæringen **før** utsending. |
| ☐ | **Google Fonts** | IP-adressen til alle besøkende (skrifttypene hentes fra Google) | Ingen DPA. Google er ikke databehandler her. | – | Anbefalt: last ned Archivo og Manrope og server dem fra `bare-kylling/` i stedet. Da forsvinner Google fra lista, og avsnittet «Når du besøker nettsiden» i personvernerklæringen kan forenkles. |

Skriv inn i personvernerklæringen hvis noe av dette ikke stemmer (for eksempel
hvis Supabase-prosjektet ikke ligger i EU).

### SMS-utsending (gjør det lovlig)

- Send bare til numre med samtykke. Bestem først hva som gjelder for radene
  uten `samtykke_tid`.
- Meldingen skal si tydelig at den kommer fra Bare Kylling, og den skal gi en
  enkel og gratis måte å reservere seg mot flere meldinger (markedsføringsloven
  § 15). Selv om det bare blir én SMS, skriv f.eks. «Svar STOPP» eller lenke til
  `barekylling.no/personvern#avmelding`.
- Én SMS, slik det er lovet. Vil du sende flere, trenger du nytt samtykke.
- Slett lista senest 30 dager etterpå (se `supabase/venteliste.sql`).

### Åpne spørsmål – bør sjekkes med Datatilsynets veiledere eller advokat

- **Behandlingsansvarlig og org.nr.** Foretaket er under registrering.
  Personvernerklæringen sier det rett ut. Org.nr. må inn før lansering.
- **Alder.** Er innehaveren under 18 år, trengs samtykke fra verge og
  godkjenning fra Statsforvalteren for å drive næring (vergemålsloven). Sjekk
  før foretaket registreres.
- **Barn som brukere.** Spillet og videoene treffer unge. Samtykke til
  SMS-markedsføring fra barn under 13 år (GDPR art. 8 og personopplysningsloven
  § 5), og markedsføring rettet mot barn generelt (markedsføringsloven §§ 19–20),
  bør vurderes. Trenger ventelista en aldersgrense?
- **Numre fra før samtykkeboksen.** De som meldte seg på før 24.11.2026,
  skrev inn nummeret sitt etter å ha lest «Én SMS ved lansering», men krysset
  ikke av i noen boks. Er det et gyldig samtykke etter markedsføringsloven § 15,
  eller bør de slettes?
- **Berettiget interesse for topplista.** Bør dokumenteres med en kort
  interesseavveining.
- **Google Fonts** uten samtykke. Enklest å fjerne (se tabellen over).
- **Protokoll over behandlingsaktiviteter** (GDPR art. 30). Små virksomheter
  kan være unntatt, men det er lite arbeid å føre en.

## Global toppliste (spillet)

Spillet har en global topp 10 som lagres i en ekte database. Koden er
Vercel-funksjonen [`api/toppliste.js`](api/toppliste.js); Vercel finner
`api/`-mappa av seg selv. Databasen er Upstash Redis (gratisnivået holder godt).

### Slik kobler du til databasen (ca. 2 minutter, gjøres én gang)

Nettsiden publiseres av seg selv: hver push til `main` på GitHub bygges og
legges ut på barekylling.no av Vercel. Du trenger ikke laste opp noe. Det eneste
som må gjøres for hånd, er å lage databasen:

1. Logg inn på [vercel.com](https://vercel.com) og åpne prosjektet
   **Kylling-website** (det som har domenet barekylling.no).
2. Trykk på fanen **Storage** øverst.
3. Trykk **Create Database** (eller *Connect Database*). Velg **Upstash** →
   **Upstash for Redis** og trykk **Continue**.
4. Velg gratisplanen (**Free**) og regionen **Frankfurt (eu-central-1)**, som
   ligger nærmest Norge. Gi databasen et navn, f.eks. `bare-kylling-toppliste`,
   og trykk **Create**.
5. Når Vercel spør hvilket prosjekt databasen skal kobles til, velger du
   **Kylling-website** og huker av alle miljøene (Production, Preview,
   Development). Trykk **Connect**. Prefikset på variablene kan stå som det er –
   funksjonen finner dem uansett.
6. Gå til fanen **Deployments**, trykk **⋯** på den øverste og velg
   **Redeploy**. Det trengs fordi nye miljøvariabler bare blir med i nye
   publiseringer.
7. Sjekk at det virker: åpne `barekylling.no/spill`. Under «Topp 10» skal
   det stå «Ingen på lista ennå. Bli den første!» i stedet for «Den globale
   topplista er ikke koblet til ennå». Eller åpne `barekylling.no/api/toppliste`
   – der skal det stå `{"liste":[]}`.

Valgfritt: legg inn `TOPPLISTE_HEMMELIGHET` (en lang tilfeldig tekst) under
*Settings → Environment Variables*. Ellers lages signaturnøkkelen fra
databasenøkkelen.

Uten database svarer funksjonen 503, og spillet viser bare de beste rundene på
enheten (det samme skjer på GitHub Pages og lokalt med `http.server`). Da står
det «Bare denne enheten» over lista i stedet for «Global toppliste».

### Ser du bare dine egne rekorder?

Da er databasen ikke koblet til, og hver nettleser har sin egen liste. Åpne
`barekylling.no/api/toppliste`:

| Svar | Betyr | Gjør dette |
|---|---|---|
| `{"liste":[…]}` | Alt virker | Lista oppdaterer seg selv hvert 20. sekund. |
| `"hjelp":"Ingen database er koblet til …"` | Databasen mangler | Følg stegene over. |
| `"hjelp":"Fant en database, men ikke av riktig type …"` | Feil type database (f.eks. «Redis» fra Redis Cloud) | Lag en **Upstash for Redis** i stedet, og publiser på nytt. |
| 404 | Funksjonen ble ikke publisert | Sjekk at `api/` ligger i repo-rota og at prosjektet publiseres fra `main`. |

Husk å publisere på nytt (*Redeploy*) etter at databasen er koblet til.
Spiller noen på kopien på GitHub Pages, ser de bare sin egen liste; der lenker
spillet til barekylling.no.

Lista hentes på nytt hvert 20. sekund mens siden er synlig, og Vercels CDN
cacher svaret i 5 sekunder, så mange spillere samtidig gir få databasekall.
Grensene per IP-adresse (800 runder og 60 innsendinger per 10 minutter) er
satt høyt nok til at en hel skoleklasse bak samme nettverk kan spille samtidig.

Vern mot juks: hver runde får en signert billett med et frø som bare kan
brukes én gang. Banen og pakkene lages av frøet i
`bare-kylling/js/spill/bane.mjs`, som spillet og serveren deler. Spillet
sender en logg over hoppene og pakkene; serveren spiller den av mot banen
(samme poeng, ingen hopp raskere enn mulig) og teller pakkene selv: en pakke
som ikke lå der kyllingen sto, telles ikke, men runden og poengene godtas. I tillegg:
grenser per IP (bare en hash lagres) og sjekk av kallenavn. Et
nettleserspill kan aldri bli helt juksesikkert, men dette gjør det tungvint.

### Kraftpakker, kombo og dagens rute

- **Kraftpakker** (`kraft()` i `bane.mjs`, sjeldne, maks én synlig): Original
  gir skjold (tåler én smell), Sweet Paprika gir fart i 5 s, matboksen gir
  magnet i 6 s. Loggen får `k<rad>.<kol>`, og serveren tillater raske hopp
  og pakker på avstand bare i vinduet etter en ekte kraftpakke.
- **Kombo:** 10 hopp framover på rad gir dobbel pakke i lommeboka (ikke på
  pakkelista).
- **Dagens rute (30 sekunders sprint):** en ny bane hver runde (frø fra
  serveren, som vanlige runder), og den som kommer lengst på 30 sekunder vinner.
  Banen er `new Bane(frø, { dagens: true })`: bare by hele veien, uten
  Jobbsenteret, porter, pakker og kraftpakker, og med færre tog (ingen før
  rad 30). Ingen kombo og ingen meldinger underveis; HUD-en viser bare
  poeng og klokka. Klokka starter ved første hopp (det hoppet logges med 0),
  og de siste 7 sekundene blinker en svak rød kant rundt spillet. Serveren
  spiller av loggen med `{ dagens: true, tidsgrenseCs: DAGENS_GRENSE_CS }`
  og teller bare hopp innenfor 30 s. Runden havner bare på dagens liste
  (`bk:dagsprint:<dato>`, ny nøkkel da ruta ble en sprint), ikke på
  topplista. Lista er ny ved midnatt norsk tid; GET gir `nyListeOmMs`, og
  «I dag» viser «Ny liste om …».
- Plasser på kyllingen (`PLASSER` i `butikk.js`): hode, ansikt, kropp, rygg,
  bein, farge og spor – én vare per plass. Nye varer: sydvest, regnjakke,
  svettebånd, treningsbukse, matboks på ryggen og kokkeforkle (modeller i
  `PYNT` i `modeller.js`), og spor (krydderdrys, paprikastøv, honningglitter)
  som drysser partikler når kyllingen hopper (ikke med «redusert bevegelse»).
- **Merker** (`js/spill/merker.js`, `bk-spill-merker`): første dag på jobb,
  hver verden, 100 pakker totalt og ti dager med dagens rute. Vises under
  fanen «Merker» i butikken.
- Alt i butikken er bare utseende.

### Del resultatet og ventelista

- «Del resultatet» på sluttkortet lager et bilde (`js/spill/del.js`, 1080 ×
  1350) med logokyllingen, poeng, pakker og verden, og «Slå meg på
  barekylling.no/spill». Mobil: Web Share. PC: nedlasting. `/spill` serverer
  `spill.html` (`cleanUrls` i `vercel.json`).
- Etter runden står en diskret lenke til ventelista: «Pakkene her er bare
  piksler. Få beskjed når de ekte kommer.» Den vises aldri mens man spiller.

### Kallenavn huskes

Første gang du kommer på lista, skriver du et kallenavn. Det huskes i
nettleseren, så senere runder sendes inn av seg selv. «Bytt kallenavn» lar deg
velge et nytt. Alle kan bruke hvilket navn de vil: samme navn deler én plass
på lista, og den beste runden står. En ny rekord oppdaterer plassen.

### Bare Kylling-pakker

Noen rader har en Bare Kylling-pakke som kan plukkes opp. Pakkene har sin
egen topp 10 («Flest pakker», `bk:pakker` og `bk:pnavn`). Det er maks én pakke
per rad, så serveren godtar aldri flere pakker enn poeng.

### Topp 10 og topp 100

Alle runder sendes inn (med kallenavnet du har valgt), ikke bare de som kommer
på topp 10. Databasen beholder de 100 beste per liste; når den er full, slettes
den svakeste. Bryteren «Topp 10 / Topp 100» over lista velger hvor mange som
vises (`GET /api/toppliste?antall=100`), og valget huskes på enheten.

### Butikken og verdenene

- **Butikken** (`js/spill/butikk.js`): pakkene du plukker opp, legges i en
  lommebok på enheten (`bk-spill-lommebok`). For dem kjøper du pynt
  (kokkelue, solbriller, caps, krone) og farger (Paprika, Original, Gull) til
  kyllingen. Alt lagres i nettleseren og gir ingen fordel på topplista.
- **Verdenene** (`VERDENER` og `verdenFor()` i `js/spill/bane.mjs`): etter
  Jobbsenteret kommer Kylling Verden (63–130), Bryggen (131–200), Fabrikken
  (201–270) og Treningssenteret (271–340). Deretter er det vanlig by igjen
  resten av veien («Tilbake i byen»). Hver verden har egen bakke,
  egne hindringer, egen himmel, en port med skilt og sin egen variant av
  musikken. Vei, elv og bybane ser forskjellige ut i hver verden:
  | Verden | Vei | Elv | Bane | Eget |
  |---|---|---|---|---|
  | Kylling Verden | varebiler, traktorer | sausebekk med kyllingfilet | kyllingtoget | høner som titter ut, flere pakker |
  | Bryggen | fiskevogner | havna med båter og ferger | Fløibanen | regn, sultnere måker |
  | Fabrikken | trucker, trillebord | samlebånd («Du ble krydret!») | stempel («Du ble pakket inn») | grillplater |
  | Treningssenteret | vektskiver, baller | – | vektstang | tredemøller som dytter deg bakover |

  Tredemølla logges som `b` i trekkloggen, og serveren godtar den bare på en
  tredemølle-rad. Test en verden med `?test` og `__bkSpill.hoppTil(202)`.
- **Premier:** Stråhatt låses opp på rad 150 og Gull-kokkelue på rad 250
  (din beste poengsum på enheten). De tas på av seg selv når du låser dem
  opp, og ligger i butikken etterpå. De kan ikke kjøpes for pakker.
- **Gud-modus:** med kallenavnet «barefjær» dør ikke kyllingen (biler,
  bybanen, vann, drift og måka). Merket «Gud-modus» vises i hjørnet. Rundene
  sendes aldri til topplista, og serveren har navnet som reservert.
  Under topplista står «Du spiller som …» med «Bytt kallenavn», som åpner et
  vindu der du kan bytte navn eller slå av gud-modus (navnet du hadde før,
  kommer tilbake). Det virker også midt i en runde; en runde der gud-modus
  har vært på, sendes aldri inn.

### Kallenavn og stygge ord

Kallenavn må ha 2–16 tegn: vanlige bokstaver (a–å, også é, ü osv.), tall,
mellomrom, punktum, bindestrek og understrek. Bokstaver fra andre alfabeter er
ikke lov, så ingen kan lure filteret med kyrilliske tegn som ligner.

Filteret (`sjekkNavn` i `api/toppliste.js`) stopper rasisme, hatsymboler,
homofobe ord, seksuelle ord og banning på norsk og engelsk – også når noen
prøver å skjule dem: med mellomrom eller tegn mellom bokstavene («n.e.g.e.r»),
tall i stedet for bokstaver («n3g3r»), gjentatte bokstaver («neeeger») eller
aksenter («nëger»). Ord som også er vanlige navn eller ord (f.eks. «hore» i
«Thoresen», «ass» i «Glass») stoppes bare når de står alene. Listene står
øverst i avsnittet «Kallenavn» i filen; legg til ord der.

Ingen filter er perfekt. Slipper et stygt navn gjennom, kan du slette det
med admin-endepunktet. Legg først inn en lang tilfeldig tekst som
`TOPPLISTE_ADMIN_NOKKEL` under *Settings → Environment Variables* i Vercel
(og publiser på nytt). Uten den finnes ikke endepunktet.

```bash
curl -X DELETE "https://barekylling.no/api/toppliste?navn=Stygtnavn" \
     -H "Authorization: Bearer <TOPPLISTE_ADMIN_NOKKEL>"
# valgfritt: &liste=topp eller &liste=pakker (standard: begge)
```

Det går også an å slette for hånd: Upstash-konsollen (Vercel → Storage →
databasen → *Open in Upstash*) → **Data Browser** → slett navnet fra `bk:topp`
og `bk:navn` (og `bk:pakker` / `bk:pnavn`).

Testene kjøres uten database (fetch byttes ut med en Redis i minnet):

```bash
node tools/test-toppliste.js
```

Vil du tømme lista: slett nøklene `bk:topp` og `bk:navn` i Upstash-konsollen.

## Kjøre lokalt

```bash
cd bare-kylling && python3 -m http.server 8000
```

Åpne deretter http://localhost:8000/. `http.server` kjenner ikke rene adresser,
så menylenker som `/faq` gir 404 der. Bruk `npx serve bare-kylling` (forstår
rene adresser) eller `vercel dev` hvis du vil klikke deg rundt lokalt.
