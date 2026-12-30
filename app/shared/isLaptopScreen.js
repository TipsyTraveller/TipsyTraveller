import { Platform } from 'react-native';

// The party laptop: a browser window wider than any phone held sideways.
export const isLaptopScreen = ({ width, height }) => (
  Platform.OS === 'web' && width >= 1000 && width > height
);
