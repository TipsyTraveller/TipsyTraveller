import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { LANGUAGES } from '../../i18n/core';
import { changeLanguage } from '../../i18n/languageStorage';
import { useTranslation } from '../../i18n/useTranslation';

/** Segmented NL | EN switch. The choice applies at once and is remembered on this device. */
export default function LanguageToggle({ style }) {
  const { language, t } = useTranslation();

  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={t('common.language')} style={[styles.container, style]}>
      {LANGUAGES.map(({ code, label, short }) => {
        const selected = code === language;
        return (
          <TouchableOpacity
            key={code}
            accessibilityRole="radio"
            accessibilityLabel={label}
            accessibilityState={{ selected }}
            activeOpacity={0.75}
            hitSlop={{ top: 6, bottom: 6 }}
            onPress={() => changeLanguage(code)}
            style={[styles.option, selected && styles.optionSelected]}
          >
            <Text style={[styles.label, selected && styles.labelSelected]}>{short}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignSelf: 'center',
    padding: 3,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: '#2C3E50',
    backgroundColor: '#FFF1CD',
  },
  option: {
    minWidth: 48,
    minHeight: 32,
    paddingHorizontal: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
  },
  optionSelected: {
    backgroundColor: '#1BA39C',
  },
  label: {
    color: '#2C3E50',
    fontSize: 12,
    fontFamily: 'dogicapixelbold',
  },
  labelSelected: {
    color: '#FFFFFF',
  },
});
