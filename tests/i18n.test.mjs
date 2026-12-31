import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_LANGUAGE, getLanguage, LANGUAGES, legible, localizeChallenge, resolveInitialLanguage, setLanguage, subscribe, t, tc,
} from '../app/shared/i18n/core.js';
import en from '../app/shared/i18n/locales/en/index.js';
import nl from '../app/shared/i18n/locales/nl/index.js';
import contentEn from '../app/shared/i18n/content/en/index.js';
import contentNl from '../app/shared/i18n/content/nl/index.js';
import { DEFAULT_COUNTRY_STOPS } from '../app/GameScreen/constants/countryStops.js';
import { DEFAULT_MONUMENT_POOL } from '../app/GameScreen/constants/monumentPool.js';
import { PERSONAL_MATCH_QUESTIONS } from '../app/GameScreen/constants/personalMatch.js';
import { SIZE_IT_UP_ROUNDS } from '../app/GameScreen/constants/sizeItUp.js';
import { ROADBLOCK_CHALLENGES } from '../app/GameScreen/constants/roadblocks.js';
import { CHRISTMAS_PRESET } from '../app/GameScreen/constants/christmasPreset.js';
import { CHRISTMAS_CARDS, CHRISTMAS_DETOUR_CARDS, CHRISTMAS_WORDS } from '../app/GameScreen/constants/christmasEvent.js';
import { GIFT_TITLES } from '../app/GameScreen/party.js';

afterEach(() => setLanguage(DEFAULT_LANGUAGE));

const flatten = (node, prefix = '') => Object.entries(node).flatMap(([key, value]) => (
  value && typeof value === 'object' ? flatten(value, `${prefix}${key}.`) : [[`${prefix}${key}`, value]]
));
const placeholders = (text) => [...String(text).matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort();
const missingFrom = (dictionary, texts) => [...new Set(texts.filter(Boolean))].filter((text) => !(text in dictionary));

test('the language switches at once and tells its listeners', () => {
  let calls = 0;
  const unsubscribe = subscribe(() => { calls += 1; });
  setLanguage('nl');
  assert.equal(getLanguage(), 'nl');
  assert.equal(t('common.language'), 'Taal');
  setLanguage('xx');
  assert.equal(getLanguage(), 'nl');
  unsubscribe();
  setLanguage('en');
  assert.equal(calls, 1);
  assert.equal(t('common.language'), 'Language');
});

test('an unknown key falls back to the key and content without an entry stays as written', () => {
  assert.equal(t('nope.missing'), 'nope.missing');
  setLanguage('nl');
  assert.equal(tc('Sam'), 'Sam');
  assert.equal(tc(undefined), undefined);
  assert.equal(tc('France'), 'Frankrijk');
});

test('content that happens to match an object property name stays text', () => {
  ['constructor', 'toString', '__proto__', 'hasOwnProperty'].forEach((text) => assert.equal(tc(text), text));
});

test('a saved language wins at startup and the result is always a supported language', () => {
  const codes = LANGUAGES.map(({ code }) => code);
  codes.forEach((code) => {
    assert.equal(resolveInitialLanguage({ storedLanguage: code, deviceLocales: ['fr-FR'] }), code);
  });
  assert.ok(codes.includes(resolveInitialLanguage({ storedLanguage: 'xx', deviceLocales: [] })));
  assert.ok(codes.includes(resolveInitialLanguage({ storedLanguage: null, deviceLocales: ['ja-JP'] })));
});

test('a first start follows the first device locale the app supports', () => {
  const first = (deviceLocales) => resolveInitialLanguage({ storedLanguage: null, deviceLocales });
  assert.equal(first(['nl-BE', 'en-US']), 'nl');
  assert.equal(first(['NL_nl']), 'nl');
  assert.equal(first(['fr-BE', 'nl-BE', 'en-GB']), 'nl');
  assert.equal(first(['en-GB', 'nl-NL']), 'en');
  assert.equal(first(['fr-BE']), DEFAULT_LANGUAGE);
  assert.equal(first([]), DEFAULT_LANGUAGE);
});

test('accents the pixel font draws badly are dropped on display, the diaeresis stays', () => {
  assert.equal(legible('Eén café, één scène: vóór ÉÉN'), 'Een cafe, een scene: voor EEN');
  assert.equal(legible('België, ruïne, Zoë, Düsseldorf'), 'België, ruïne, Zoë, Düsseldorf');
  assert.equal(tc('Sta op één been'), 'Sta op een been');
  assert.equal(t('hud.winner.title', { team: 'Café' }), 'Cafe WINS!');
});

test('a localized challenge keeps its placeholders for the target player', () => {
  setLanguage('nl');
  const [stop] = DEFAULT_COUNTRY_STOPS;
  const targeted = stop.challenges.find(({ prompt }) => prompt.includes('{targetPlayerName}'));
  const localized = localizeChallenge(targeted);
  assert.notEqual(localized.prompt, targeted.prompt);
  assert.ok(localized.prompt.includes('{targetPlayerName}'));
  assert.equal(localized.id, targeted.id);
});

test('English and Dutch interface text have the same keys and placeholders', () => {
  const english = new Map(flatten(en));
  const dutch = new Map(flatten(nl));
  assert.deepEqual([...english.keys()].filter((key) => !dutch.has(key)), [], 'keys missing in Dutch');
  assert.deepEqual([...dutch.keys()].filter((key) => !english.has(key)), [], 'keys missing in English');
  english.forEach((text, key) => {
    assert.deepEqual(placeholders(dutch.get(key)), placeholders(text), `placeholders of ${key}`);
  });
});

test('translated content keeps the placeholders of its source text', () => {
  [contentEn, contentNl].forEach((dictionary) => {
    Object.entries(dictionary).forEach(([source, translation]) => {
      assert.deepEqual(placeholders(translation), placeholders(source), `placeholders of "${source}"`);
    });
  });
});

test('every English content string of the base game has a Dutch entry', () => {
  const challenges = DEFAULT_COUNTRY_STOPS.flatMap(({ challenges: list }) => list);
  const sizeItems = SIZE_IT_UP_ROUNDS.flatMap(({ reference, target }) => [reference, target]);
  const pools = {
    places: DEFAULT_COUNTRY_STOPS.flatMap(({ name, city }) => [name, city]),
    challenges: challenges.flatMap(({ title, prompt, penalty, penaltyTag }) => [title, prompt, penalty, penaltyTag]),
    words: challenges.flatMap(({ words }) => words || []),
    monuments: DEFAULT_MONUMENT_POOL.flatMap(({ name, clue, city, countryName }) => [name, clue, city, countryName]),
    personalMatch: PERSONAL_MATCH_QUESTIONS.flatMap(({ prompt, options }) => [prompt, ...options]),
    sizeItUp: sizeItems.map(({ label }) => label),
    roadblocks: ROADBLOCK_CHALLENGES.flatMap(({ title, prompt }) => [title, prompt]),
    detourCards: CHRISTMAS_DETOUR_CARDS.flatMap(({ title, prompt, penalty }) => [title, prompt, penalty]),
  };
  Object.entries(pools).forEach(([pool, texts]) => {
    assert.deepEqual(missingFrom(contentNl, texts), [], `Dutch entries missing for ${pool}`);
  });
});

test('every Dutch content string of the party edition has an English entry', () => {
  const authored = Object.values(CHRISTMAS_PRESET).flat().filter(({ challengeId }) => !challengeId);
  const pools = {
    preset: authored.flatMap(({ title, prompt, options = [], word }) => [title, prompt, word, ...options]),
    cards: CHRISTMAS_CARDS.flatMap(({ title, prompt }) => [title, prompt]),
    words: CHRISTMAS_WORDS,
    gifts: GIFT_TITLES.flatMap(({ title, copy }) => [title, copy]),
  };
  Object.entries(pools).forEach(([pool, texts]) => {
    assert.deepEqual(missingFrom(contentEn, texts), [], `English entries missing for ${pool}`);
  });
});
