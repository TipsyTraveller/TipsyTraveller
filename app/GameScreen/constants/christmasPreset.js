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
// Every team can land on Hive Mind once: stop 7 for Team 2, 9 for Team 3 and 12 for Team 1.
const hiveMind = () => activity(HIVE_MIND, 'Hive Mind', 'De aangeduide speler van een ander team noemt een categorie, bijvoorbeeld een biersoort, kleur, Europees land of snack. Tel af van 3 en roep tegelijk elk één woord. Zeggen minstens 2 spelers hetzelfde? Dan is het gelukt! Zonder match neemt heel je team eerst 1 slok en noemt een nieuwe speler een categorie. Binnen 3 pogingen krijg je 10 punten; daarna geen punten meer, maar je gaat door tot het lukt.');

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
    charades('kerstboom versieren'),
    hiveMind(),
    personalMatch('harmless-secret'),
  ],
  liechtenstein: [
    word('bergpas'),
    geoGuessr('de-neuschwanstein'),
    sizeItUp('cross-airliner-arc'),
  ],
  luxembourg: [
    personalMatch('bad-date-escape'),
    charades('vuurwerk afsteken'),
    hiveMind(),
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
    hiveMind(),
    geoGuessr('ee-tallinn-old-town'),
    sizeItUp('cross-umbrella-elephant'),
  ],
  norway: [
    geoGuessr('fi-helsinki-cathedral'),
    word('sneeuwkanon'),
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
    sizeItUp('cross-giraffe-palm'),
    word('hondenslee'),
  ],
  estonia: [
    sizeItUp('cross-carryon-human'),
    word('schoorsteenveger'),
    geoGuessr('cz-charles-bridge'),
  ],
  latvia: [
    charades('cadeau uitpakken'),
    personalMatch('holiday-romance'),
    sizeItUp('cross-airliner-londoneye'),
  ],
  belarus: [
    personalMatch('compliment'),
    geoGuessr('lt-trakai-castle'),
    charades('schaatsen'),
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
    word('kerstpakket'),
  ],
  romania: [
    sizeItUp('cross-umbrella-ostrich'),
    text('De zoekgeraakte slee', 'Verzin samen in 30 seconden een zoekbericht voor de slee van de kerstman. Noem de plek waar ze voor het laatst gezien is, twee herkenningspunten en een beloning voor de vinder.'),
    word('spookkasteel'),
  ],
  bulgaria: [
    word('winterbanden'),
    charades('champagne ontkurken'),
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
  // The finish: every team that arrives plays one last assignment. All three are the
  // same kind, so no team gets an easier or harder last card than another.
  greece: [
    word('grenscontrole'),
    word('vuurwerkverbod'),
    word('nieuwjaarsduik'),
  ],
};
