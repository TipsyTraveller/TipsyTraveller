import { CHARADES, HIVE_MIND, PARTY_ACTIVITY_TYPE, SYNCHRONIZED_SIP, WEATHER_SIPS } from './partyActivities';
import { QUIZ_CHALLENGE_TYPE } from './quiz';

const geoGuessr = (contentId) => ({ challengeId: 'geo-guessr-duel', contentId });
const sizeItUp = (contentId) => ({ challengeId: 'size-it-up', contentId });
const personalMatch = (contentId) => ({ challengeId: 'personal-match', contentId });
const word = (contentId) => ({ challengeId: 'guess-country-word', contentId });
const quiz = (prompt, options, correctIndex) => ({ type: QUIZ_CHALLENGE_TYPE, prompt, options, correctIndex });

const activity = (kind, title, prompt, details = {}) => ({ type: PARTY_ACTIVITY_TYPE, kind, title, prompt, ...details });
const charades = (secretWord) => activity(CHARADES, 'Beeld het woord uit', 'Beeld het geheime woord uit zonder te praten of geluid te maken. Je team heeft 30 seconden om te raden.', { word: secretWord });
// Every team can land on Hive Mind once: stop 7 for Team 2, 9 for Team 3 and 12 for Team 1.
const hiveMind = () => activity(HIVE_MIND, 'Hive Mind', 'De aangeduide speler van een ander team noemt een categorie, bijvoorbeeld een biersoort, kleur, Europees land of snack. Tel samen af van drie en roep tegelijk elk één antwoord. Zeggen minstens twee spelers hetzelfde? Dan is het gelukt. Zonder match neemt iedereen van je team één slok.');

// Each row is in Team 1, Team 2, Team 3 order.
export const CHRISTMAS_PRESET = {
  ireland: [
    quiz(
      'Welk muziekinstrument staat op de nationale zijde van de gewone Ierse euromunten?',
      ['Harp', 'Doedelzak', 'Viool', 'Bodhrán'],
      0,
    ),
    sizeItUp('cross-dog-guitar'),
    activity(SYNCHRONIZED_SIP, 'Blinde Synchroon-Slok', 'Sluit allemaal je ogen en tel in stilte tot 15. Probeer op hetzelfde moment één slok te nemen en je glas neer te zetten. De andere teams zijn jury. Zit er meer dan één seconde tussen, dan neemt iedereen van jullie team nog één slok.'),
  ],
  'united-kingdom': [
    charades('sneeuwengel'),
    word('Stonehenge'),
    personalMatch('party-role'),
  ],
  france: [
    word('croissant'),
    personalMatch('romantic-surprise'),
    geoGuessr('be-atomium'),
  ],
  andorra: [
    sizeItUp('cross-human-tuktuk'),
    charades('sneeuwballengevecht'),
    word('ski lift'),
  ],
  monaco: [
    personalMatch('dance-floor-move'),
    geoGuessr('hr-dubrovnik-walls'),
    sizeItUp('cross-bus-giraffe'),
  ],
  italy: [
    geoGuessr('at-hallstatt'),
    word('gondolier'),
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
    word('Rhine River'),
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
    personalMatch('couple-costume'),
    charades('glühweinkraam'),
  ],
  germany: [
    word('Christmas market'),
    quiz('Hoeveel kaarsen zitten er op een traditionele adventskrans?', ['Twee', 'Drie', 'Vier', 'Vijf'], 2),
    geoGuessr('dk-nyhavn'),
  ],
  denmark: [
    hiveMind(),
    geoGuessr('ee-tallinn-old-town'),
    personalMatch('midnight-adventure'),
  ],
  norway: [
    geoGuessr('fi-helsinki-cathedral'),
    word('troll'),
    sizeItUp('cross-elephant-kayak'),
  ],
  sweden: [
    quiz(
      'Welke Zweedse groep bracht het nummer Happy New Year uit?',
      ['Roxette', 'Ace of Base', 'ABBA', 'The Cardigans'],
      2,
    ),
    sizeItUp('cross-bicycle-ostrich'),
    word('Dala horse'),
  ],
  finland: [
    word('Santa Claus'),
    sizeItUp('cross-giraffe-palm'),
    word('reindeer'),
  ],
  estonia: [
    sizeItUp('cross-carryon-human'),
    word('black bread'),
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
    word('wine cellar'),
  ],
  romania: [
    sizeItUp('cross-umbrella-ostrich'),
    personalMatch('love-language'),
    word('Transylvania'),
  ],
  bulgaria: [
    word('rose oil'),
    charades('champagne ontkurken'),
    quiz(
      'Aan welke zee ligt de Bulgaarse havenstad Varna?',
      ['De Adriatische Zee', 'De Egeïsche Zee', 'De Kaspische Zee', 'De Zwarte Zee'],
      3,
    ),
  ],
  albania: [
    personalMatch('confession-method'),
    geoGuessr('gr-santorini-oia'),
    activity(WEATHER_SIPS, 'Slokken op temperatuur', 'Verdeel de slokken over je teamgenoten op basis van de actuele temperatuur.'),
  ],
  // The finish: every team that arrives plays one last assignment. All three are the
  // same kind, so no team gets an easier or harder last card than another.
  greece: [
    word('Acropolis'),
    word('Olympics'),
    word('Zeus'),
  ],
};
