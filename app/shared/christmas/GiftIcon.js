import Svg, { Path, Rect } from 'react-native-svg';

export default function GiftIcon({ size = 30 }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 32 32">
      <Rect x="3" y="11" width="26" height="19" fill="#C8243B" stroke="#111111" strokeWidth="2" />
      <Rect x="13" y="11" width="6" height="19" fill="#FFC845" />
      <Path d="M16 11 C6 9 7 0 16 8 C25 0 26 9 16 11Z" fill="#FFC845" stroke="#111111" strokeWidth="1.5" />
    </Svg>
  );
}
