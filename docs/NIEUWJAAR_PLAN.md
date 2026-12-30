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
- **Tv:** kamercode, de regels en de route als slides die vanzelf doorlopen, bord, kaarten en
  de uitslag van de gokken. De gsm's tonen de regels en de route niet.
- **Casten:** cast-icoon op de host-gsm, in de lobby en tijdens het spel.
- Geen wegversperringen of Roadside Duels. Subtiele kerststijl; gsm's spelen liggend.

Kerstkaarten staan in `app/GameScreen/constants/christmasEvent.js`, de titels voor de
pakjes in `app/GameScreen/party.js`.

## Op het feest

Alles draait op dezelfde apk: op de Android-gsm van elke teamleider en op de Chromecast met
Google TV. Eén gsm is host en speelt gewoon mee; het cast-icoon stuurt de kamer naar de tv.
De toestellen vinden elkaar via Firebase: ze hebben internet nodig, maar hoeven niet op
dezelfde wifi te zitten. Er is geen laptop nodig.

1. Open TipsyTraveller op de Chromecast. De tv toont een nummer, bijvoorbeeld `TV 482`.
2. Tik op de host-gsm op **Kersteditie** en typ je naam.
3. Tik bovenaan op het cast-icoon en kies het nummer van de tv. De tv toont nu de kamercode.
4. De twee andere leiders openen de app, tikken op **Join game** en typen de kamercode en een naam.
5. Typ op de host-gsm de andere spelers bij en tik op **Start**. Kies per gsm een voertuig.
6. De tv toont vanzelf de regels en de route (ongeveer een minuut). De host-gsm kan dat overslaan.

Tijdens het spel tikt de host-gsm na elk pakje op **Uitgepakt**. De naam staat alleen op de tv.

- **Tv opnieuw gestart:** open de app op de tv en cast opnieuw vanaf de host-gsm; het spel loopt door.
- **Tv valt weg:** cast-icoon, **Zonder tv verder**. Het spel gaat door op de gsm's.
- **Casten lukt niet:** typ de kamercode met de afstandsbediening op de tv.
- De app moet openblijven op de host-gsm; die houdt het scherm zelf aan.

Een apk werkt niet op een iPhone. Zet op een iPhone dus geen teamleider, of gebruik de laptop hieronder.

### Reserve: laptop aan de tv

`npm run party` in de projectmap, het getoonde adres openen en **Kersteditie** klikken. De laptop
is dan host en tv-scherm zonder mee te spelen; spelers zonder app scannen de QR-code (zelfde wifi).
Later opnieuw starten zonder te bouwen: `npm run party:serve`. Herladen: `/?tv=KAMERCODE`.

Controlelijst:

- De apk vooraf op elke gsm van een teamleider en op de Chromecast zetten.
- Op de Chromecast een volledige beurt testen: het 3D-bord is zwaar voor dat toestel.
- Host-gsm aan de lader.

## Testen met de Expo-app

`npm start` en scan de code in de terminal met Expo Go. Lukt de wifi niet: `npm run start:tunnel`.

## Nog te doen

- De apk bouwen (Dev Portal uit) en testen op een echte gsm en op de Chromecast.
- Test met echte gsm's, de tv en de echte Firebase (ten laatste 30 december 's avonds).
- Controleren dat de Realtime Database-regels het veld `eventScenario` en het pad `tvs` toelaten.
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

- De tv draait de app op de Chromecast met Google TV; de laptop is reserve.
- 12 spelers (nog te bevestigen), 3 teams van 4.
- Finish in Griekenland.

## Open vragen

1. Welke eigen kaarten of inside jokes van de groep moeten erin?
