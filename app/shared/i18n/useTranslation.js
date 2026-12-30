import { useSyncExternalStore } from 'react';
import { getLanguage, localizeChallenge, subscribe, t, tc } from './core';

/**
 * Re-renders the component when the language changes. `t` and `tc` are stable module
 * functions, so add `language` to the dependencies of any memo that holds translated text.
 */
export const useTranslation = () => {
  const language = useSyncExternalStore(subscribe, getLanguage, getLanguage);
  return { language, t, tc, localizeChallenge };
};
