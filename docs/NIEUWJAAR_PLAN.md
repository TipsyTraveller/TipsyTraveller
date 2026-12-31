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
  "lukt" of "mislukt". Juist: het hele actieve team drinkt. Fout: het hele
  gokkende team drinkt. Bij Place Duel speelt iedereen en wordt niet gegokt.
- **Woord raden:** geraden, dan drinkt iedereen van de andere teams. Niet geraden of tijd op,
  dan drinkt het hele eigen team. Gokslokken komen daar bovenop.
- **Slokken:** altijd voor een heel team, nooit voor één speler. Match Your Teammate: juist geraden,
  dan drinkt niemand; fout, dan drinkt het hele eigen team. Bij Slokken op temperatuur verdeelt het
  team zijn slokken zelf.
- **Pakje per ronde:** heeft elk team gespeeld, dan wijst de tv één speler aan die nog
  niets kreeg. Titels wisselen af: meeste slokken, laatste mislukking, laatste succes,
  laatste verloren gok, loting. Wat overblijft gaat open aan de finish.
- **Tv:** kamercode, de regels en de route als slides die vanzelf doorlopen, bord, kaarten en
  de uitslag van de gokken. De gsm's tonen de regels en de route niet.
- **Casten:** cast-icoon op de host-gsm, in de lobby en tijdens het spel. Zolang Google
  Cast niet geregistreerd is, toont het icoon het adres dat een laptop opent en naar de tv cast. Na de
  registratie start het spel vanzelf op de Chromecast.
- Geen wegversperringen of Roadside Duels. Subtiele kerststijl; gsm's spelen liggend.

Kerstkaarten staan in `app/GameScreen/constants/christmasEvent.js`, de titels voor de
pakjes in `app/GameScreen/party.js`.

## Op het feest

De apk staat op de Android-gsm van elke teamleider, niet op de tv. Eén gsm is host en speelt
gewoon mee. Een laptop met Chrome toont het tv-scherm; die laptop en de Chromecast zitten op
dezelfde wifi. De gsm's hebben alleen internet nodig.

1. Zet de tv op de ingang van de Chromecast.
2. Tik op de host-gsm op **Kersteditie** en typ je naam.
3. Tik bovenaan op het cast-icoon. Open het getoonde adres op de laptop in Chrome en kies daar in het
   menu **Casten** en de tv. De tv toont de kamercode. Hapert het beeld, gebruik dan HDMI.
4. De twee andere leiders openen de app, tikken op **Join game** en typen de kamercode en een naam.
5. Typ op de host-gsm de andere spelers bij en tik op **Start**. Kies per gsm een voertuig.
6. De tv toont vanzelf de regels en de route (ongeveer een minuut). De host-gsm kan dat overslaan.

Tijdens het spel tikt het team van de speler die uitpakt na elk pakje op **Uitgepakt** (op de eigen gsm). De host krijgt die knop alleen als dat team enkel bots heeft, of na een minuut wachten. De naam staat alleen op de tv.

- **Tv opnieuw gestart:** open het adres opnieuw op de laptop en cast het tabblad; het spel loopt door.
- **Tv valt weg:** cast-icoon, **Zonder tv verder**. Het spel gaat door op de gsm's.
- **Casten lukt niet:** gebruik de laptop hieronder.
- De app moet openblijven op de host-gsm; die houdt het scherm zelf aan.

Een apk werkt niet op een iPhone. Zet op een iPhone dus geen teamleider, of gebruik de laptop hieronder.

### Google Cast registreren

Eenmalig, met een Google-account. Google rekent 5 dollar en kan tot 48 uur nodig hebben om de
registratie te verwerken.

1. Zet de webversie online met `npm run party:deploy` (Firebase Hosting), of gebruik het
   wifi-adres van de laptop met `npm run party:serve`. De laptop moet dan aanblijven en zijn
   adres mag niet veranderen.
2. Maak een account op https://cast.google.com/publish.
3. Kies **Add New Application**, dan **Custom Receiver**. Vul als adres
   `https://tipsy-travellers.web.app/cast.html` in, of `http://WIFI-ADRES:3000/cast.html`.
4. Noteer het **Application ID** en zet het in `android/app/src/main/AndroidManifest.xml`, in plaats
   van `CC1AD845`. Zet `HAS_CAST_RECEIVER` in `app/Tv/castChannel.js` op `true`; dan verschijnt
   **Kies Chromecast** in de app. Bouw daarna pas de apk.
5. Kies **Add New Device** en vul het serienummer van de Chromecast in. Neem het Cast-serienummer
   uit de instellingen van de tv, niet het nummer op het toestel.
6. Wacht een kwartier tot de status **Ready For Testing** is en herstart de Chromecast.

De app hoeft niet gepubliceerd te worden: een geregistreerde Chromecast opent ze ook zo.

### Reserve: laptop aan de tv

`npm run party` in de projectmap, het getoonde adres openen en **Kersteditie** klikken. De laptop
is dan host en tv-scherm zonder mee te spelen; spelers zonder app scannen de QR-code (zelfde wifi).
Later opnieuw starten zonder te bouwen: `npm run party:serve`. Herladen: `/?tv=KAMERCODE`.

Controlelijst:

- De apk vooraf op elke gsm van een teamleider zetten.
- Casten en een volledige beurt testen: het 3D-bord is zwaar voor de Chromecast.
- Host-gsm aan de lader.

## Testen met de Expo-app

`npm start` en scan de code in de terminal met Expo Go. Lukt de wifi niet: `npm run start:tunnel`.

Expo Go bevat geen Google Cast. Met `npm run start:cast` toont het cast-icoon daarom een voorbeeld
(met `npm start` ligt de knop DEV LAB over het icoon). Tik op **Kies Chromecast**, dan op
**Woonkamer-tv**, en open op de laptop `https://tipsy-travellers.web.app/?tv=KAMERCODE` als tv.

## Nog te doen

- Google Cast registreren, de webversie online zetten en het Application ID invullen.
- De apk bouwen met `npm run party:release` (webversie met Dev Portal voor het hostscherm, apk met Dev Portal uit; `-- --deploy`
  zet de webversie ook online) en casten testen met een echte gsm en de Chromecast.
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

- Een laptop cast het tv-scherm naar de Chromecast, met HDMI als reserve; de host-gsm maakt de kamer.
- 12 spelers (nog te bevestigen), 3 teams van 4.
- Finish in Griekenland.

## Open vragen

1. Welke eigen kaarten of inside jokes van de groep moeten erin?
