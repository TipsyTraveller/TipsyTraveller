import { I18nManager, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getLanguage, resolveInitialLanguage, setLanguage } from './core';

const LANGUAGE_KEY = '@tipsy_language';

const getDeviceLocales = () => {
  const locales = [];
  if (Platform.OS === 'web' && typeof navigator !== 'undefined') {
    locales.push(...(navigator.languages || []), navigator.language);
  } else {
    locales.push(I18nManager.getConstants?.().localeIdentifier);
  }
  try {
    locales.push(Intl.DateTimeFormat().resolvedOptions().locale);
  } catch (_error) {
    // Intl is optional on older engines; the other sources are enough.
  }
  return locales.filter(Boolean).map((locale) => String(locale).replace('_', '-'));
};

/** Applies the saved language, or the device language on a first start. */
export const initLanguage = async () => {
  let storedLanguage = null;
  try {
    storedLanguage = await AsyncStorage.getItem(LANGUAGE_KEY);
  } catch (_error) {
    // Without storage the device language still applies.
  }
  setLanguage(resolveInitialLanguage({ storedLanguage, deviceLocales: getDeviceLocales() }));
  return getLanguage();
};

/** Switches the language now and remembers it for the next start. */
export const changeLanguage = async (code) => {
  setLanguage(code);
  try {
    await AsyncStorage.setItem(LANGUAGE_KEY, getLanguage());
  } catch (_error) {
    // The choice still applies for this session.
  }
};
