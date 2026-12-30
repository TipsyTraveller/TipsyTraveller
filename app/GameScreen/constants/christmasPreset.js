import { CHARADES, HIVE_MIND, PARTY_ACTIVITY_TYPE, SYNCHRONIZED_SIP, WEATHER_SIPS } from './partyActivities';
import { QUIZ_CHALLENGE_TYPE } from './quiz';

const geoGuessr = (contentId) => ({ challengeId: 'geo-guessr-duel', contentId });
const sizeItUp = (contentId) => ({ challengeId: 'size-it-up', contentId });
const personalMatch = (contentId) => ({ challengeId: 'personal-match', contentId });
const word = (contentId) => ({ challengeId: 'guess-country-word', contentId });
const text = (title, prompt) => ({ title, prompt });
const quiz = (prompt, options, correctIndex) => ({ type: QUIZ_CHALLENGE_TYPE, prompt, options, correctIndex });

const activity = (kind, title, prompt, details = {}) => ({ type: PARTY_ACTIVITY_TYPE, kind, title, prompt, ...details });
const charades = (secretWord) => activity(CHARADES, 'Beeld het woord uit', 'Beeld het geheime woord uit zonder te praten of geluid te maken. Je team heeft 30 seconden om te raden; elke overblijvende seconde levert 1 punt op.', { word: secretWord });

// Each row is in Team 1, Team 2, Team 3 order.
export const CHRISTMAS_PRESET = {
  ireland: [
    quiz(
      'Welk muziekinstrument staat op de nationale zijde van de gewone Ierse euromunten?',
      ['Harp', 'Doedelzak', 'Viool', 'Bodhrán'],
      0,
    ),
    sizeItUp('cross-dog-guitar'),
    activity(
      SYNCHRONIZED_SIP,
      'Blinde Synchroon-Slok',
      'De teamleider start de timer en geeft het startsein. Sluit je ogen, tel in stilte tot 15, neem één slok en zet je glas meteen neer. De andere teams stemmen elk ja of nee. Ze stemmen ja bij maximaal 1 seconde verschil. Twee ja-stemmen leveren 10 punten op. Anders neemt elke speler één extra slok.',
    ),
  ],
  'united-kingdom': [
    charades('sneeuwengel'),
    word('dubbeldekker'),
    text('De kerstkoffer', 'Noem om de beurt een voorwerp voor een winterreis. Herhaal eerst de hele lijst in volgorde en voeg dan je voorwerp toe. Haal samen zes voorwerpen binnen 30 seconden.'),
  ],
  france: [
    word('chocolademousse'),
    personalMatch('romantic-surprise'),
    geoGuessr('be-atomium'),
  ],
  andorra: [
    sizeItUp('cross-human-tuktuk'),
    charades('sneeuwballengevecht'),
    word('sneeuwketting'),
  ],
  monaco: [
    personalMatch('dance-floor-move'),
    geoGuessr('hr-dubrovnik-walls'),
    sizeItUp('cross-bus-giraffe'),
  ],
  italy: [
    geoGuessr('at-hallstatt'),
    word('maskerbal'),
    quiz(
      'Welk geschenk brachten de wijzen in het kerstverhaal mee, naast goud en wierook?',
      ['Saffraan', 'Zilver', 'Mirre', 'Zijde'],
      2,
    ),
  ],
  slovenia: [
    text('Een kerstboom van woorden', 'Maak samen zes regels voor op een kerstkaart van één, twee, drie, vier, vijf en zes woorden. Zeg ze in die volgorde hardop binnen 30 seconden.'),
    sizeItUp('cross-backpack-turtle'),
    personalMatch('harmless-secret'),
  ],
  liechtenstein: [
    word('bergpas'),
    geoGuessr('de-neuschwanstein'),
    sizeItUp('cross-airliner-arc'),
  ],
  luxembourg: [
    activity(HIVE_MIND, 'Hive Mind', 'De aangeduide speler van een ander team noemt een categorie, bijvoorbeeld kersteten of winterkleding. Tel af van 3 en roep tegelijk elk één woord. Zeggen minstens 2 spelers hetzelfde? Dan is het gelukt! Zonder match neemt heel je team eerst 1 slok en noemt een nieuwe speler een categorie. Binnen 3 pogingen krijg je 10 punten; daarna geen punten meer, maar je gaat door tot het lukt.'),
    text('Kerstkaart in drie talen', 'Breng binnen 30 seconden in drie verschillende talen een kerstgroet die de tafel herkent. Elk teamlid mag helpen.'),
    word('grenscontrole'),
  ],
  netherlands: [
    sizeItUp('cross-palm-bus'),
    activity(
      SYNCHRONIZED_SIP,
      'Blinde Synchroon-Slok',
      'Zodra de teamleider start zegt, sluit iedereen de ogen en telt zelf in stilte tot 15. Neem één slok en zet je glas meteen neer. De andere teams stemmen elk over het verschil tussen het eerste en laatste glas. Maximaal 1 seconde verschil is een ja-stem. Bij twee ja-stemmen krijg je 10 punten. Anders neemt elke speler één extra slok.',
    ),
    charades('glühweinkraam'),
  ],
  germany: [
    word('kerstkrans'),
    quiz('Hoeveel kaarsen zitten er op een traditionele adventskrans?', ['Twee', 'Drie', 'Vier', 'Vijf'], 2),
    geoGuessr('dk-nyhavn'),
  ],
  denmark: [
    activity(HIVE_MIND, 'Hive Mind', 'De aangeduide speler van een ander team noemt een categorie, bijvoorbeeld een biersoort, kleur, Europees land of snack. Tel af van 3 en roep tegelijk elk één woord. Zeggen minstens 2 spelers hetzelfde? Dan is het gelukt! Zonder match neemt heel je team eerst 1 slok en noemt een nieuwe speler een categorie. Binnen 3 pogingen krijg je 10 punten; daarna geen punten meer, maar je gaat door tot het lukt.'),
    geoGuessr('ee-tallinn-old-town'),
    sizeItUp('cross-umbrella-elephant'),
  ],
  norway: [
    geoGuessr('fi-helsinki-cathedral'),
    text('Het poolweerbericht', 'Breng in 30 seconden een weerbericht voor de Noordpool. De presentator moet de drie winterse gebaren verwerken die teamgenoten tijdens de uitzending voordoen. Benoem bij elk gebaar wat voor weer het wordt.'),
    sizeItUp('cross-elephant-kayak'),
  ],
  sweden: [
    quiz(
      'Welke Zweedse groep bracht het nummer Happy New Year uit?',
      ['Roxette', 'Ace of Base', 'ABBA', 'The Cardigans'],
      2,
    ),
    sizeItUp('cross-bicycle-ostrich'),
    word('ijshotel'),
  ],
  finland: [
    word('poolcirkel'),
    text('Elfen op de klantenservice', 'De andere teams noemen elk één klacht over een denkbeeldige cadeaulevering. Los beide klachten binnen 30 seconden op met één voorstel per klacht. De woorden sorry en morgen zijn verboden.'),
    word('hondenslee'),
  ],
  estonia: [
    sizeItUp('cross-carryon-human'),
    word('schoorsteenveger'),
    geoGuessr('cz-charles-bridge'),
  ],
  latvia: [
    text('Kerst op de radio', 'Speel met alleen geluiden een korte scène over een kerstfeest. Gebruik minstens drie verschillende geluidseffecten en geen woorden. Binnen 30 seconden moet een ander team minstens twee van de uitgebeelde geluiden herkennen.'),
    personalMatch('holiday-romance'),
    sizeItUp('cross-airliner-londoneye'),
  ],
  belarus: [
    personalMatch('compliment'),
    geoGuessr('lt-trakai-castle'),
    text('Defect kerstlicht', 'Tel om de beurt van 1 tot 20. Zeg licht bij elk veelvoud van 3 en knipper bij elk veelvoud van 5. Zeg licht knipper bij 15. Haal 20 binnen 30 seconden, zonder fout.'),
  ],
  ukraine: [
    sizeItUp('cross-whale-colosseum'),
    quiz(
      'Welk land grenst zowel aan Oekraïne als aan Duitsland?',
      ['Tsjechië', 'Slowakije', 'Roemenië', 'Polen'],
      3,
    ),
    personalMatch('romcom-role'),
  ],
  moldova: [
    geoGuessr('pt-pena-palace'),
    sizeItUp('cross-turtle-carryon'),
    text('Sneeuwpost', 'Maak samen een reclameboodschap voor een bezorgdienst tijdens een sneeuwstorm. Elke speler voegt om de beurt één zin toe, zonder te overleggen. Eindig binnen 30 seconden met een slogan van precies vier woorden.'),
  ],
  romania: [
    text('De slechtste kerstuitvinding', 'Verzin in 30 seconden een nutteloze kerstuitvinding. Noem de productnaam, demonstreer hoe het werkt en geef hardop één eerlijke reden waarom niemand het zou kopen.'),
    text('De zoekgeraakte slee', 'Verzin samen in 30 seconden een zoekbericht voor de slee van de kerstman. Noem de plek waar ze voor het laatst gezien is, twee herkenningspunten en een beloning voor de vinder.'),
    word('spookkasteel'),
  ],
  bulgaria: [
    word('winterbanden'),
    text('Kersttafel op z’n kop', 'De gekozen speler noemt zes dingen op een denkbeeldige kersttafel. Een teamgenoot herhaalt alle zes in omgekeerde volgorde, zonder hulp. Rond beide stappen af binnen 30 seconden.'),
    quiz(
      'Aan welke zee ligt de Bulgaarse havenstad Varna?',
      ['De Adriatische Zee', 'De Egeïsche Zee', 'De Kaspische Zee', 'De Zwarte Zee'],
      3,
    ),
  ],
  albania: [
    text('Wintersportcommentator', 'Geef 20 seconden live commentaar bij een denkbeeldige slee-race. Verwerk een valse start, een inhaalactie en een fotofinish.'),
    geoGuessr('gr-santorini-oia'),
    activity(WEATHER_SIPS, 'Slokken op temperatuur', 'Verdeel de slokken over je teamgenoten op basis van de actuele temperatuur.'),
  ],
};
