#!/usr/bin/env python3
"""
Kvalitetssjekk for bare-kylling/ (kjøres fra repo-rota: python3 tools/sjekk.py)

Sjekker
  1. Felles blokker (BK:FELLES hode/topp/cta/bunn) er identiske med index.html
  2. Alle relative lenker/ressurser peker på filer som finnes, og #ankere finnes.
     Sidelenker skrives uten .html («faq», «./» for forsiden) – cleanUrls i vercel.json
  3. Alle <use href="images/figurer.svg#id"> finnes i spriten (ubrukte = advarsel)
  4. Ingen udokumenterte påstander i HTML; devModus/bekreftet er ikke slått på
     og ingen utgåtte smaker (produktutvalget er Original og Sweet Paprika)
  5. Per side: én <h1>, <main id="hovedinnhold">, skip-lenke, unik title/description, og:url

Avslutter med kode 1 hvis noe feiler.

  python3 tools/sjekk.py --fiks   kopierer de felles blokkene fra index.html inn i
                                  de andre sidene (aria-current på egen side beholdes)
"""
import re
import sys
from pathlib import Path

ROT = Path(__file__).resolve().parent.parent / "bare-kylling"
KANONISK = "index.html"
BLOKKER = ("hode", "topp", "cta", "bunn")
# Tallene og merkene som står på pakkedesignet, men ikke er dokumentert.
# «kalorier» og «kcal» er lov som etiketter (plassholdere); selve tallene er det ikke.
FORBUDT = [
    r"36\s?g", r"\b185\b", r"100\s?%", r"tilsetningsstoff", r"nyt norge",
    r"tilsatt vann",
]
# Smaker og navn som er tatt ut av sortimentet. Skal ikke stå noe sted på nettstedet.
UTGATT = [r"brown sugar", r"smoky", r"sitron", r"honning", r"sweet paprika"]
LIVE = "https://barekylling.no/"


def adresse(fil: str) -> str:
    """Ren adresse for en side: index.html → «./», faq.html → «faq»."""
    return "./" if fil == KANONISK else fil.removesuffix(".html")


def sidefil(sti: str) -> str:
    """Motsatt vei: «./» → index.html, «faq» → faq.html. Andre stier urørt."""
    if sti in ("./", "."):
        return KANONISK
    if "." not in sti.rsplit("/", 1)[-1] and (ROT / f"{sti}.html").exists():
        return f"{sti}.html"
    return sti

feil, advarsler = [], []


def les(p: Path) -> str:
    return p.read_text(encoding="utf-8")


def blokk(html: str, navn: str):
    m = re.search(
        rf"<!-- BK:FELLES {navn} START -->(.*?)<!-- BK:FELLES {navn} END -->",
        html, re.S,
    )
    return m.group(1) if m else None


def normaliser(s: str) -> str:
    s = re.sub(r'\s*aria-current="page"', "", s)
    s = re.sub(r'data-kilde="[^"]*"', "", s)  # hvert ventelisteskjema har sin egen kilde
    return re.sub(r"\s+", " ", s).strip()


def fiks() -> None:
    """Skriv de kanoniske blokkene fra index.html inn i alle andre sider."""
    kanon = les(ROT / KANONISK)
    for p in sorted(ROT.glob("*.html")):
        if p.name in (KANONISK,) or p.name.startswith("_"):
            continue
        html = les(p)
        for navn in BLOKKER:
            ref, egen = blokk(kanon, navn), blokk(html, navn)
            if ref is None or egen is None:
                continue
            ny = ref
            kilde = re.search(r'data-kilde="[^"]*"', egen)
            if kilde:
                ny = re.sub(r'data-kilde="[^"]*"', kilde.group(0), ny)
            if navn == "topp":
                ny = ny.replace(f'<a href="{adresse(p.name)}">', f'<a href="{adresse(p.name)}" aria-current="page">')
            # Bytt bare ut området mellom markørene (en tom blokk må ikke treffe
            # alle linjeskift i filen).
            html = re.sub(
                rf"(<!-- BK:FELLES {navn} START -->).*?(<!-- BK:FELLES {navn} END -->)",
                lambda m: m.group(1) + ny + m.group(2), html, count=1, flags=re.S,
            )
        p.write_text(html, encoding="utf-8")
        print("oppdatert", p.name)


def main() -> int:
    if "--fiks" in sys.argv:
        fiks()
    sider = sorted(p for p in ROT.glob("*.html") if not p.name.startswith("_"))
    if not sider:
        print("Fant ingen HTML-filer i", ROT)
        return 1
    html = {p.name: les(p) for p in sider}
    kanon = html.get(KANONISK)
    if kanon is None:
        print("Mangler", KANONISK)
        return 1

    # 1. Felles blokker
    for navn in BLOKKER:
        ref = blokk(kanon, navn)
        if ref is None:
            feil.append(f"{KANONISK}: mangler blokk BK:FELLES {navn}")
            continue
        for fil, s in html.items():
            b = blokk(s, navn)
            if b is None:
                if navn == "cta" and fil in ("venteliste.html", "404.html", "spill.html", "personvern.html", "bestill.html", "takk.html", "vilkar.html"):
                    continue
                feil.append(f"{fil}: mangler blokk BK:FELLES {navn}")
            elif normaliser(b) != normaliser(ref):
                feil.append(f"{fil}: blokk «{navn}» avviker fra {KANONISK}")

    # 2. Lenker og ankere
    sprite = ROT / "images" / "figurer.svg"
    sprite_ids = set(re.findall(r'<symbol[^>]*\bid="([^"]+)"', les(sprite))) if sprite.exists() else set()
    brukte_ids = set()
    attr = re.compile(r'<(a|img|link|script|use|source)\b[^>]*?\b(?:href|src)="([^"]+)"', re.I)
    srcsets = re.compile(r'\b(?:srcset|imagesrcset)="([^"]+)"', re.I)
    for fil, s in html.items():
        s = re.sub(r"<!--.*?-->", "", s, flags=re.S)  # maler i kommentarer sjekkes ikke
        ids = set(re.findall(r'\bid="([^"]+)"', s))
        for tag, ref in attr.findall(s):
            if ref.startswith(("http://", "https://", "mailto:", "data:", "tel:")):
                continue
            if ref.startswith("/"):
                feil.append(f"{fil}: absolutt sti «{ref}» (Pages ligger under /Kylling-website/)")
                continue
            sti, _, frag = ref.partition("#")
            sti = sti.partition("?")[0]  # ?v=… er versjonsnummer mot gammel cache
            if tag.lower() == "use":
                brukte_ids.add(frag)
                if sti and not (ROT / sti).exists():
                    feil.append(f"{fil}: <use> peker på manglende fil «{sti}»")
                elif sprite_ids and frag not in sprite_ids:
                    feil.append(f"{fil}: <use> peker på ukjent symbol «#{frag}»")
                continue
            if tag.lower() == "a" and sti.endswith(".html"):
                feil.append(f"{fil}: «{ref}» har .html – skriv «{adresse(sti)}» (rene adresser)")
                continue
            if tag.lower() == "a":
                sti = sidefil(sti)
            if sti:
                mål = ROT / sti
                if not mål.exists():
                    if tag.lower() == "img":
                        advarsler.append(f"{fil}: bildet «{sti}» mangler (alt-teksten vises i stedet)")
                    else:
                        feil.append(f"{fil}: «{ref}» finnes ikke")
                    continue
                mål_ids = set(re.findall(r'\bid="([^"]+)"', html.get(sti, ""))) if sti.endswith(".html") else set()
            else:
                mål_ids = ids
            if frag and frag not in mål_ids:
                feil.append(f"{fil}: ankeret «{ref}» finnes ikke")
        for liste in srcsets.findall(s):
            for kandidat in liste.split(","):
                sti = kandidat.strip().split()[0]
                if not (ROT / sti).exists():
                    feil.append(f"{fil}: srcset peker på manglende fil «{sti}»")

    # 3. Ubrukte symboler
    for ubrukt in sorted(sprite_ids - brukte_ids):
        advarsler.append(f"figurer.svg: symbolet «{ubrukt}» er ikke i bruk")

    # 4. Påstander
    for fil, s in html.items():
        tekst = re.sub(r"<!--.*?-->", "", s, flags=re.S)
        for mønster in FORBUDT:
            for m in re.finditer(mønster, tekst, re.I):
                linje = tekst.count("\n", 0, m.start()) + 1
                feil.append(f"{fil}:{linje}: forbudt påstand «{m.group(0)}»")
        for mønster in UTGATT:
            for m in re.finditer(mønster, tekst, re.I):
                linje = tekst.count("\n", 0, m.start()) + 1
                feil.append(f"{fil}:{linje}: utgått smak «{m.group(0)}»")
    for js in ("content.js", "main.js"):
        tekst = les(ROT / "js" / js)
        for mønster in UTGATT:
            if re.search(mønster, tekst, re.I):
                feil.append(f"js/{js}: utgått smak «{mønster}»")
    innhold = re.sub(r"/\*.*?\*/", "", les(ROT / "js" / "content.js"), flags=re.S)
    innhold = re.sub(r"^\s*//.*$", "", innhold, flags=re.M)
    if re.search(r"devModus:\s*true", innhold):
        feil.append("content.js: devModus er true")
    if re.search(r"bekreftet:\s*true", innhold):
        feil.append("content.js: bekreftet: true funnet")

    # 5. Per side
    titler, beskrivelser = {}, {}
    meny = blokk(kanon, "topp") or ""
    for fil, s in html.items():
        s = re.sub(r"<!--.*?-->", "", s, flags=re.S)
        # aria-current: sider som ligger i hovedmenyen skal ha den på egen lenke
        # i både menylinjen og mobilmenyen – og ingen andre steder.
        egen = adresse(fil)
        i_menyen = f'<a href="{egen}">' in meny or f'<a href="{egen}" aria-current="page">' in meny
        current = re.findall(r'<a href="([^"]+)" aria-current="page">', s)
        if i_menyen and current != [egen, egen]:
            feil.append(f"{fil}: forventet aria-current=\"page\" på begge {egen}-lenkene, fant {current or 'ingen'}")
        elif not i_menyen and current:
            feil.append(f"{fil}: aria-current=\"page\" på {current} (siden er ikke i menyen)")
        # tag-balanse for de vanligste elementene
        for tag in ("div", "section", "main", "article", "ul", "ol", "li", "figure", "nav", "header", "footer", "a", "span", "p", "details", "summary", "form", "table", "h1", "h2", "h3"):
            aapne = len(re.findall(rf"<{tag}\b[^>]*>", s))
            lukk = len(re.findall(rf"</{tag}>", s))
            if aapne != lukk:
                feil.append(f"{fil}: <{tag}> åpnes {aapne} ganger og lukkes {lukk} ganger")
        h1 = len(re.findall(r"<h1\b", s))
        if h1 != 1:
            feil.append(f"{fil}: {h1} <h1> (skal være 1)")
        if 'id="hovedinnhold"' not in s:
            feil.append(f"{fil}: mangler <main id=\"hovedinnhold\">")
        if 'class="skip"' not in s:
            feil.append(f"{fil}: mangler skip-lenke")
        t = re.search(r"<title>(.*?)</title>", s, re.S)
        d = re.search(r'<meta name="description" content="([^"]*)"', s)
        if not t or not t.group(1).strip():
            feil.append(f"{fil}: mangler <title>")
        else:
            titler.setdefault(t.group(1).strip(), []).append(fil)
        if not d or not d.group(1).strip():
            feil.append(f"{fil}: mangler meta description")
        else:
            beskrivelser.setdefault(d.group(1).strip(), []).append(fil)
        og = re.search(r'<meta property="og:url" content="([^"]*)"', s)
        if fil == "404.html":
            if 'name="robots" content="noindex"' not in s:
                feil.append("404.html: mangler noindex")
        elif not og:
            feil.append(f"{fil}: mangler og:url")
        else:
            forventet = LIVE if fil == KANONISK else LIVE + adresse(fil)
            if og.group(1) != forventet:
                feil.append(f"{fil}: og:url er «{og.group(1)}», forventet «{forventet}»")
            kan = re.search(r'<link rel="canonical" href="([^"]*)"', s)
            if kan and kan.group(1) != forventet:
                feil.append(f"{fil}: canonical er «{kan.group(1)}», forventet «{forventet}»")
    for t, filer in titler.items():
        if len(filer) > 1:
            feil.append(f"Samme <title> på {', '.join(filer)}: «{t}»")
    for d, filer in beskrivelser.items():
        if len(filer) > 1:
            feil.append(f"Samme description på {', '.join(filer)}")

    for a in advarsler:
        print("ADVARSEL", a)
    for f in feil:
        print("FEIL   ", f)
    print(f"\n{len(sider)} sider sjekket – {len(feil)} feil, {len(advarsler)} advarsler")
    return 1 if feil else 0


if __name__ == "__main__":
    sys.exit(main())
