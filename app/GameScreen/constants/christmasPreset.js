const geoGuessr = (contentId) => ({ challengeId: 'geo-guessr-duel', contentId });
const sizeItUp = (contentId) => ({ challengeId: 'size-it-up', contentId });
const personalMatch = (contentId) => ({ challengeId: 'personal-match', contentId });
const word = (contentId) => ({ challengeId: 'guess-country-word', contentId });
const text = (title, prompt) => ({ title, prompt });

// Each row is in Team 1, Team 2, Team 3 order.
export const CHRISTMAS_PRESET = {
  ireland: [
    geoGuessr('is-kirkjufell'),
    sizeItUp('cross-dog-guitar'),
    text('Rendier op rijm', 'Bedenk samen vier regels over een rendier dat de weg kwijt is. Draag ze binnen 30 seconden voor. De tweede en vierde regel moeten rijmen.'),
  ],
  'united-kingdom': [
    text('Pakjespaniek', 'Kies een voorwerp dat in deze kamer staat. Doe zonder geluid alsof je het inpakt, zonder het aan te raken of aan te wijzen. Je team moet het voorwerp binnen 30 seconden raden.'),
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
    text('Noodpakket voor de Noordpool', 'Noem om de beurt een voorwerp uit deze kamer en verzin er een ander gebruik voor tijdens een sneeuwstorm. Haal samen vijf verschillende voorwerpen in 30 seconden.'),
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
    text('Kerstmenu met een twist', 'Bedenk in 30 seconden een Italiaans kerstmenu met drie gangen. In de namen van de drie gerechten moeten peperkoek, mandarijn en zuurstok elk precies één keer voorkomen.'),
  ],
  slovenia: [
    text('Een kerstboom van woorden', 'Maak samen zes regels voor op een kerstkaart van één, twee, drie, vier, vijf en zes woorden. Zeg ze in die volgorde hardop binnen 30 seconden.'),
    sizeItUp('cross-backpack-turtle'),
    personalMatch('harmless-secret'),
  ],
  liechtenstein: [
    word('Rhine River'),
    geoGuessr('de-neuschwanstein'),
    sizeItUp('cross-airliner-arc'),
  ],
  luxembourg: [
    personalMatch('bad-date-escape'),
    text('Kerstkaart in drie talen', 'Breng binnen 30 seconden in drie verschillende talen een kerstgroet die de tafel herkent. Elk teamlid mag helpen.'),
    word('Schengen'),
  ],
  netherlands: [
    sizeItUp('cross-palm-bus'),
    personalMatch('couple-costume'),
    text('De sneeuwpopfabriek', 'Geef om de beurt een instructie van precies één woord aan de gekozen speler, die een denkbeeldige sneeuwpop bouwt. Binnen 30 seconden moet die drie sneeuwballen, een neus en een hoed hebben uitgebeeld.'),
  ],
  germany: [
    word('Christmas market'),
    word('pretzel'),
    geoGuessr('dk-nyhavn'),
  ],
  denmark: [
    text('Kerst zonder K', 'Noem samen in 30 seconden acht verschillende dingen die op een kerstmarkt te koop kunnen zijn. Geen van de antwoorden mag met een K beginnen.'),
    geoGuessr('ee-tallinn-old-town'),
    personalMatch('midnight-adventure'),
  ],
  norway: [
    geoGuessr('fi-helsinki-cathedral'),
    text('Het poolweerbericht', 'Breng in 30 seconden een weerbericht voor de Noordpool. De presentator moet de drie winterse gebaren verwerken die teamgenoten tijdens de uitzending voordoen. Benoem bij elk gebaar wat voor weer het wordt.'),
    sizeItUp('cross-elephant-kayak'),
  ],
  sweden: [
    personalMatch('morning-after'),
    sizeItUp('cross-bicycle-ostrich'),
    word('Dala horse'),
  ],
  finland: [
    word('Santa Claus'),
    text('Elfen op de klantenservice', 'De andere teams noemen elk één klacht over een denkbeeldige cadeaulevering. Los beide klachten binnen 30 seconden op met één voorstel per klacht. De woorden sorry en morgen zijn verboden.'),
    word('reindeer'),
  ],
  estonia: [
    sizeItUp('cross-carryon-human'),
    word('black bread'),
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
    word('embroidered shirt'),
    personalMatch('romcom-role'),
  ],
  moldova: [
    geoGuessr('pt-pena-palace'),
    sizeItUp('cross-turtle-carryon'),
    text('Sneeuwpost', 'Maak samen een reclameboodschap voor een bezorgdienst tijdens een sneeuwstorm. Elke speler voegt om de beurt één zin toe, zonder te overleggen. Eindig binnen 30 seconden met een slogan van precies vier woorden.'),
  ],
  romania: [
    text('De slechtste kerstuitvinding', 'Verzin in 30 seconden een nutteloze kerstuitvinding. Noem de productnaam, demonstreer hoe het werkt en geef hardop één eerlijke reden waarom niemand het zou kopen.'),
    personalMatch('love-language'),
    word('Transylvania'),
  ],
  bulgaria: [
    word('rose oil'),
    text('Kersttafel op z’n kop', 'De gekozen speler noemt zes dingen op een denkbeeldige kersttafel. Een teamgenoot herhaalt alle zes in omgekeerde volgorde, zonder hulp. Rond beide stappen af binnen 30 seconden.'),
    geoGuessr('ch-matterhorn'),
  ],
  albania: [
    personalMatch('confession-method'),
    geoGuessr('gr-santorini-oia'),
    text('De laatste kersttoost', 'Breng in 30 seconden een toost met drie concrete momenten uit dit spel. Noem elk team minstens één keer en sluit af met een wens voor volgend jaar.'),
  ],
};
