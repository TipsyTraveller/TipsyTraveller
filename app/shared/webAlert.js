import { Alert, Platform } from 'react-native';

// react-native-web ships Alert.alert as a no-op, so browser players would never
// see a join error or be able to confirm leaving a game.
if (Platform.OS === 'web') {
  Alert.alert = (title, message, buttons = []) => {
    const text = [title, message].filter(Boolean).join('\n\n');
    if (buttons.length < 2) {
      window.alert(text);
      buttons[0]?.onPress?.();
      return;
    }
    const cancel = buttons.find((button) => button.style === 'cancel') || buttons[0];
    const confirm = [...buttons].reverse().find((button) => button !== cancel);
    (window.confirm(text) ? confirm : cancel)?.onPress?.();
  };
}
