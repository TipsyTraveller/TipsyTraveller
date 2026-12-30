import Svg, { Path, Rect } from 'react-native-svg';
import { toQR } from 'toqr';

const QUIET_ZONE = 4;

export default function QrCode({ value, size = 240 }) {
  const modules = toQR(value);
  const width = Math.sqrt(modules.length);
  const path = Array.from(modules, (dark, index) => (
    dark ? `M${(index % width) + QUIET_ZONE} ${Math.floor(index / width) + QUIET_ZONE}h1v1h-1z` : ''
  )).join('');
  const box = width + QUIET_ZONE * 2;

  return (
    <Svg width={size} height={size} viewBox={`0 0 ${box} ${box}`} accessibilityLabel="QR-code om mee te doen">
      <Rect width={box} height={box} fill="#FFFFFF" />
      <Path d={path} fill="#111111" />
    </Svg>
  );
}
