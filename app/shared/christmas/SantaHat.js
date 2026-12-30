import { View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { CHRISTMAS_ENABLED } from './christmas';

export default function SantaHat({ width, rotate = 0, style }) {
  if (!CHRISTMAS_ENABLED) return null;

  return (
    <View pointerEvents="none" style={[{ position: 'absolute', zIndex: 3, transform: [{ rotate: `${rotate}deg` }] }, style]}>
      <Svg width={width} height={width * 0.82} viewBox="0 0 100 82">
        <Path d="M14 62 C20 28 40 6 62 8 C82 10 88 30 92 48 L76 44 C74 34 70 30 68 34 L80 62 Z" fill="#C8243B" stroke="#111111" strokeWidth="3" strokeLinejoin="round" />
        <Rect x="8" y="58" width="80" height="18" rx="9" fill="#FFFFFF" stroke="#111111" strokeWidth="3" />
        <Circle cx="90" cy="51" r="9" fill="#FFFFFF" stroke="#111111" strokeWidth="3" />
      </Svg>
    </View>
  );
}
