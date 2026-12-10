# Huishoudboekje

[English](README.md) · **Nederlands**

Een privé huishoudboekje voor Windows, macOS en Linux. Begroting, maandoverzicht, bankafschriften importeren, spaardoelen en schulden, met een overzichtelijk dashboard. In het Nederlands en Engels.

**Alles blijft op je eigen computer.** De app maakt geen verbinding met internet: geen account, geen tracking, geen bank-koppeling.

## Screenshots

| Dashboard | Donker thema |
|---|---|
| ![Dashboard](docs/screenshots/nl/03-dashboard.png) | ![Donker thema](docs/screenshots/nl/12-dark.png) |
| **Vaste lasten, potjes en contracten** | **Bankafschrift importeren** |
| ![Vaste lasten](docs/screenshots/nl/06-fixed-costs.png) | ![Importeren](docs/screenshots/nl/09-import.png) |
| **Rekeningen en verdeling** | **Vermogen** |
| ![Rekeningen](docs/screenshots/nl/10-accounts.png) | ![Vermogen](docs/screenshots/nl/08-net-worth.png) |
| **Begroting** | **Doelen** |
| ![Begroting](docs/screenshots/nl/05-budget.png) | ![Doelen](docs/screenshots/nl/07-goals.png) |
| **Kennismaking** | **Mobiel** |
| ![Welkom](docs/screenshots/nl/01-welcome.png) | ![Mobiel](docs/screenshots/nl/13-mobile.png) |

Alle bedragen in de screenshots zijn voorbeelddata.

## Functies

- **Setup bij de eerste keer openen**: een stappenplan langs personen, inkomen, wonen, vaste lasten en sparen. Daarna staat de begroting klaar, inclusief de inleg per persoon op een gezamenlijke rekening. Later opnieuw te doorlopen via Instellingen.
- **Dashboard**: inkomsten, uitgaven, gespaard en wat er overblijft, per maand of per jaar, met de begroting ernaast. Ook: waar het geld heen gaat, grootste uitgaven en posten boven budget.
- **Begroting**: posten per categorie. Bedragen per week, maand, kwartaal, half jaar of jaar worden omgerekend naar een maandbedrag.
- **Per maand en jaaroverzicht**: werkelijke bedragen invullen of overnemen uit de begroting, en een jaaroverzicht exporteren als CSV.
- **Personen en rekeningen**: bijvoorbeeld een gezamenlijke rekening en ieder een eigen rekening, met een overzicht van alle rekeningen samen.
- **Bankafschriften importeren**: CSV/TXT van onder meer ING, Rabobank, ABN AMRO, SNS/ASN/RegioBank, bunq, Knab en Triodos. Bekende winkels en bedrijven worden automatisch ingedeeld, en de app onthoudt je eigen keuzes als regel. Dubbele transacties worden overgeslagen.
- **Verdeling gezamenlijke kosten**: berekent hoeveel ieder inlegt (naar rato van inkomen, gelijk of een vast percentage) en zet het in de begrotingen.
- **Vaste lasten**: kalender met afschrijfdagen, wat er deze maand nog af moet, en potjes waarin wat je overhoudt doorschuift naar de volgende maand.
- **Abonnementen en contracten**: einddatum en opzegtermijn, met een waarschuwing op het dashboard als je binnenkort moet opzeggen of overstappen.
- **Vermogensoverzicht**: rekeningen, sparen, beleggen, woning en hypotheek per peildatum, met een grafiek van je nettovermogen.
- **Vaste lasten automatisch herkennen**: bij het importeren worden terugkerende betalingen gevonden en voorgesteld als nieuwe post, of als update van dag en bedrag van een bestaande post.
- **Transacties splitsen, zoeken en filteren**: één bon verdelen over meerdere posten.
- **Jaarrapport**: overzicht per jaar om te printen of als pdf op te slaan, met posten die handig zijn voor de belastingaangifte.
- **Spaardoelen**: doelbedrag en streefdatum, met hoeveel je per maand nodig hebt. Optioneel gekoppeld aan een spaarpost.
- **Schulden en leningen**: restschuld, rente en aflossing, met de datum waarop je schuldenvrij bent.
- **Back-ups**: automatisch naar een map naar keuze, zoals Google Drive, OneDrive, Dropbox, iCloud of een NAS. Optioneel versleuteld met een wachtwoord (AES-256).
- **Licht en donker thema**, werkt ook op kleine schermen. Afdrukken of opslaan als pdf.
- **Nederlands en Engels**: de app volgt de taal van je computer; wisselen kan bij Instellingen.

## Installeren

Download de installer voor jouw computer bij [Releases](../../releases):

| Computer | Bestand | Zo installeer je hem |
|---|---|---|
| **Mac** | `…-mac-universal.dmg` | Open de .dmg en sleep Huishoudboekje naar Programma's. De eerste keer blokkeert macOS de app omdat hij niet bij Apple is geregistreerd: ga naar Systeeminstellingen → Privacy en beveiliging en klik op "Open toch". |
| **Windows** | `…-win-x64.exe` (of `-arm64` voor Windows op ARM) | Dubbelklik. Waarschuwt Windows? Kies "Meer info" → "Toch uitvoeren". |
| **Chromebook** | `…-linux-amd64.deb` (Intel/AMD) of `…-linux-arm64.deb` (MediaTek/Snapdragon) | Zet eenmalig Linux aan: Instellingen → Over ChromeOS → Ontwikkelaars → Linux-ontwikkelomgeving. Download de .deb, dubbelklik erop in Bestanden en kies Installeren. De app staat daarna tussen je andere apps. |
| **Linux** | `.deb` of `.AppImage` | .deb: dubbelklik of `sudo apt install ./bestand.deb`. AppImage: maak uitvoerbaar en start. |

Weet je niet welke processor je Chromebook heeft? Open in Chrome `chrome://system` en kijk bij `cpuinfo`: staat er Intel of AMD, kies amd64; anders arm64.

Bij de eerste keer openen helpt een korte setup je met het instellen van personen, rekeningen, inkomsten, vaste lasten en back-ups.

## Privacy en back-ups

- Je gegevens staan in een SQLite-database in je gebruikersmap:
  - Windows: `%APPDATA%\Huishoudboekje`
  - macOS: `~/Library/Application Support/Huishoudboekje`
  - Linux: `~/.config/Huishoudboekje`
- De app draait een kleine server die alleen op je eigen computer bereikbaar is (127.0.0.1, met een willekeurige poort en een toegangssleutel). Alle andere netwerkverbindingen worden geblokkeerd.
- Back-ups worden gemaakt bij het afsluiten en minstens één keer per dag. Voor cloudopslag kies je de map van je Google Drive-, OneDrive-, Dropbox- of iCloud-app. Die software zorgt voor de synchronisatie, de app zelf praat nooit met internet.
- Versleutelde back-ups kun je op een andere computer alleen terugzetten met het wachtwoord. Raak je het kwijt, dan kan niemand de back-up nog openen, ook wij niet.

## Docker

Liever in een container, bijvoorbeeld op een thuisserver of in de Linux-omgeving van een Chromebook? Dan draai je de browserversie met database:

```bash
docker compose up -d --build
```

Open daarna http://localhost:8765 in je browser. Je gegevens staan in het Docker-volume `huishoudboekje-data`. Wil je back-ups naar een map op je computer, NAS of Google Drive, haal dan in `docker-compose.yml` het `/backups`-volume uit het commentaar en kies in de app `/backups` als back-upmap.

## Zelf bouwen

Je hebt [Node.js](https://nodejs.org) 22.5 of nieuwer nodig.

```bash
npm install
npm start            # app starten
npm run dist         # installer bouwen voor het systeem waarop je werkt
npm run server       # alleen de server, open daarna http://127.0.0.1:8765
```

Installers voor alle drie de systemen worden automatisch gebouwd door GitHub Actions zodra je een versie-tag pusht:

```bash
git tag v1.0.0 && git push --tags
```

`public/index.html` werkt ook los in een browser, zonder installatie. De gegevens staan dan in de opslag van de browser.

## Vertalen

Alle teksten staan in `public/locales/` (`nl.js` en `en.js`). Een taal toevoegen: kopieer `en.js`, vertaal de teksten, voeg de taal toe aan `LOCALE_TAGS` in `public/js/i18n.js` en het script in `public/index.html`, en controleer met `npm run check-locales`.

## Licentie

MIT. Het meegeleverde lettertype Plus Jakarta Sans valt onder de SIL Open Font License, zie `public/fonts`.
