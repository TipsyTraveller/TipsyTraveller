# Plan: TipsyTraveller Nieuwjaarseditie

> Gebouwd op branch `nieuwjaar-editie`, behalve wat onder "Nog te doen" en "Extra ideeën" staat.
> Opgesteld op 29 december 2026, feest op 31 december.

## Doel

Met ongeveer 12 vrienden in teams TipsyTraveller spelen en tijdens het spel de
Secret Santa-cadeaus uitdelen. De tv toont het spel, de gsm's dienen om te spelen.

## Uitgangspunt bij de start

| Nodig | Bestaat al | Nog te doen |
|---|---|---|
| Vaste route | Beta-scenario met vaste route en vaste inhoud per team | Eigen kerstpreset |
| Opdracht die zeker gespeeld wordt | `mustPlay` ("Altijd spelen"), per team één keer | Cadeaukaart als nieuw type opdracht |
| 12 spelers | 3 teams van 4 (`9-12`) | De vaste eis van exact 9 spelers versoepelen |
| Meespelen via gsm | Kamercode, één leader-gsm per team | Keuze tussen app en browser |
| Laptop en tv | Webversie compileert (export getest, niet gespeeld) | Tv-modus zonder eigen speler |
| Snelstart | Niets | Knop op het startscherm |

## Gebouwd op branch `nieuwjaar-editie`

- Knop **Kersteditie** op Home: nieuwe kamer (medium, lang, 9-12 spelers) met vaste route.
- Vaste route van 25 stops van IJsland naar Griekenland, goed voor ongeveer 12 rondes.
  Alleen opdrachten met een uitkomst, plus enkele kerstopdrachten.
- **Gokken:** terwijl een team speelt, zetten de twee andere leiders 1 tot 3 slokken op
  "lukt" of "mislukt". Juist: de speler van het actieve team drinkt. Fout: iemand van
  het gokkende team drinkt. Bij Place Duel speelt iedereen en wordt niet gegokt.
- **Pakje per ronde:** heeft elk team gespeeld, dan wijst de tv één speler aan die nog
  niets kreeg. Titels wisselen af: meeste slokken, laatste mislukking, laatste succes,
  laatste verloren gok, loting. Wat overblijft gaat open aan de finish.
- **Tv:** kamercode en QR-code, spelregels niet op de gsm's maar het routeoverzicht alleen op de tv,
  bord, kaarten, kamercode, de uitslag van de gokken.
- Geen wegversperringen of Roadside Duels. Subtiele kerststijl; gsm's spelen liggend.

Kerstkaarten staan in `app/GameScreen/constants/christmasEvent.js`, de titels voor de
pakjes in `app/GameScreen/party.js`.

## Op het feest

Spelers gebruiken de app op hun gsm (apk op Android). De laptop (HDMI op de tv) toont
de webversie als tv-scherm en speelt niet mee. App en laptop vinden elkaar via Firebase:
ze hebben internet nodig, maar hoeven niet op dezelfde wifi te zitten.

Een apk werkt niet op een iPhone. Een iPhone speelt mee via de browser (QR-code op de tv).

1. Op de laptop, in de projectmap:

```bash
npm run party
```

Later opnieuw starten zonder te bouwen: `npm run party:serve`.

2. Open op de laptop het getoonde adres en klik **Kersteditie**.
   De laptop wordt host en tv-scherm, speelt niet mee en toont de kamercode.
3. Per team opent de leider de app, tikt op **Join game** en typt de kamercode en een naam.
   Zonder app: scan de QR-code op de tv.
4. Typ op de laptop de andere spelers bij; de app verdeelt ze over de teams.
5. Klik op de laptop **Start**, kies per gsm een voertuig en speel. Gsm's liggend.

Herladen of gesloten tabblad: open hetzelfde adres met `/?tv=KAMERCODE`.

Controlelijst:

- De apk vooraf op elke Android-gsm van een teamleider zetten.
- Enkel voor spelers in de browser: laptop en gsm op hetzelfde wifinetwerk, en inkomende
  verbindingen toestaan als macOS erom vraagt.
- `caffeinate -d` laten lopen en de laptop aan de lader.
- Schermvergrendeling op de gsm's ruimer zetten.

## Testen met de Expo-app

`npm start` en scan de code in de terminal met Expo Go. Lukt de wifi niet: `npm run start:tunnel`.

## Nog te doen

- De apk bouwen en op een echte gsm testen.
- Test met echte gsm's, de tv en de echte Firebase (ten laatste 30 december 's avonds).
- Controleren dat de Realtime Database-regels het veld `eventScenario` toelaten.
- Eventueel: eigen kaarten en inside jokes, controllermodus zonder 3D-bord,
  kerstgeluiden, oudjaarsmoment om middernacht.

## Extra ideeën

- **Middernachtpauze:** aftelklok op de tv, het spel pauzeert vanzelf rond 00:00.
- **Stoute en brave lijst:** eindscherm met wie het meest en minst gedronken heeft.
- **Cadeauruil:** een zeldzame kaart waarmee twee spelers die al uitgepakt hebben hun cadeau ruilen.
- **Nuchtere speler:** per speler frisdrank instelbaar.

## Risico's

- De Realtime Database-regels staan niet in deze repository. Als ze verlopen of te
  streng zijn, werkt er niets. Eerst controleren.
- Spelen via de webversie is alleen met gesimuleerde gsm's getest, niet met echte.
- Wifi thuis: foto's van GeoGuessr komen van Wikimedia en moeten vooraf geladen zijn.

## Beslist

- De laptop gaat via HDMI op de tv.
- 12 spelers (nog te bevestigen), 3 teams van 4.
- Finish in Griekenland.

## Open vragen

1. Welke eigen kaarten of inside jokes van de groep moeten erin?
