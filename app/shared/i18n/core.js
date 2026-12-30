/**
 * Translation store. Lives at module level instead of in React context so that
 * game logic, services and components inside the 3D canvas all read the same language.
 * No React Native imports here: the Node test runner loads this file too.
 */
import en from './locales/en';
import nl from './locales/nl';
import contentEn from './content/en';
import contentNl from './content/nl';

export const LANGUAGES = [
  { code: 'nl', label: 'Nederlands', short: 'NL' },
  { code: 'en', label: 'English', short: 'EN' },
];
export const DEFAULT_LANGUAGE = 'en';

const UI = { en, nl };
// Content is keyed by its source text: English cards have a Dutch entry, Dutch cards an English one.
const CONTENT = { en: contentEn, nl: contentNl };

let language = DEFAULT_LANGUAGE;
const listeners = new Set();

export const isSupportedLanguage = (code) => LANGUAGES.some((item) => item.code === code);

export const getLanguage = () => language;

export const setLanguage = (code) => {
  if (!isSupportedLanguage(code) || code === language) return;
  language = code;
  listeners.forEach((listener) => listener());
};

export const subscribe = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/**
 * Picks the language at startup. `storedLanguage` is the player's saved choice (or null),
 * `deviceLocales` the device's preferred locales in order, for example ['nl-BE', 'en-US'].
 */
export const resolveInitialLanguage = ({ storedLanguage, deviceLocales = [] }) => {
  if (isSupportedLanguage(storedLanguage)) return storedLanguage;
  // The first device locale we support wins, so ['fr-BE', 'nl-BE'] starts in Dutch.
  // The region is ignored: 'fr-BE' alone is not a reason to pick Dutch.
  const deviceLanguage = deviceLocales
    .map((locale) => String(locale).toLowerCase().split(/[-_]/)[0])
    .find(isSupportedLanguage);
  return deviceLanguage || DEFAULT_LANGUAGE;
};

const lookup = (dictionary, key) => key.split('.').reduce(
  (node, part) => (node && typeof node === 'object' ? node[part] : undefined),
  dictionary
);

const interpolate = (text, params) => (
  params ? text.replace(/\{(\w+)\}/g, (match, name) => (name in params ? String(params[name]) : match)) : text
);

// The pixel font draws acute, grave and circumflex accents as a detached mark that reads as
// another letter, so those accents are dropped on display. The diaeresis (ë, ï, ö, ü) is drawn
// well and stays. Source text keeps its spelling: this only changes what is shown.
const PLAIN_LETTERS = { a: 'áàâ', e: 'éèê', i: 'íìî', o: 'óòô', u: 'úùû' };
const PLAIN_BY_ACCENTED = {};
Object.entries(PLAIN_LETTERS).forEach(([plain, accented]) => {
  [...accented].forEach((letter) => {
    PLAIN_BY_ACCENTED[letter] = plain;
    PLAIN_BY_ACCENTED[letter.toUpperCase()] = plain.toUpperCase();
  });
});
const ACCENTED_LETTER = new RegExp(`[${Object.keys(PLAIN_BY_ACCENTED).join('')}]`, 'g');

export const legible = (text) => text.replace(ACCENTED_LETTER, (letter) => PLAIN_BY_ACCENTED[letter]);

const resolve = (code, key, params) => {
  const dictionary = UI[code];
  if (typeof params?.count === 'number') {
    const plural = lookup(dictionary, `${key}_${params.count === 1 ? 'one' : 'other'}`);
    if (typeof plural === 'string') return plural;
  }
  const value = lookup(dictionary, key);
  return typeof value === 'string' ? value : undefined;
};

/**
 * Interface text by key, for example t('home.createGame') or t('hud.sips', { count: 2 }).
 * A numeric `count` first tries `key_one` / `key_other`. `{name}` placeholders are filled from params.
 * Missing keys fall back to English and then to the key itself.
 * Filled-in values such as player names pass through `legible` with the rest of the line.
 */
export const t = (key, params) => {
  const text = resolve(language, key, params) ?? resolve(DEFAULT_LANGUAGE, key, params) ?? key;
  return legible(interpolate(text, params));
};

/**
 * Game content by source text: challenge cards, words, place names, quiz answers.
 * Text without a translation (player names, host-written cards) keeps its wording,
 * so it is safe to wrap anything that comes from the content pools or from Firebase.
 */
export const tc = (text) => {
  if (typeof text !== 'string') return text;
  const dictionary = CONTENT[language];
  // Own entries only: a card that reads 'constructor' must not pick up Object.prototype.
  const translated = Object.prototype.hasOwnProperty.call(dictionary, text) ? dictionary[text] : text;
  return legible(translated);
};

/** A challenge with its player-facing fields translated. For display only: never store the result. */
export const localizeChallenge = (challenge) => (challenge ? {
  ...challenge,
  title: tc(challenge.title),
  prompt: tc(challenge.prompt),
  penalty: tc(challenge.penalty),
  penaltyTag: tc(challenge.penaltyTag),
} : challenge);
