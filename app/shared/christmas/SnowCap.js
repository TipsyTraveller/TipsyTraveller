import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { CHRISTMAS_ENABLED } from './christmas';

const HEIGHT = 11;
const BUMP_WIDTH = 26;

const capPath = (width) => {
  const bumps = Math.max(3, Math.floor(width / BUMP_WIDTH));
  const step = width / bumps;
  const drips = Array.from({ length: bumps }, (_, index) => (
    `Q${step * index + step / 2} ${HEIGHT * (index % 3 === 1 ? 1.15 : 0.8)} ${step * (index + 1)} ${HEIGHT * 0.45}`
  )).join(' ');
  return `M0 ${HEIGHT * 0.45} ${drips} Q${width} 0 ${width - 8} 0 L8 0 Q0 0 0 ${HEIGHT * 0.45} Z`;
};

// Snow resting on the top edge of its parent. `inset` keeps it clear of rounded corners.
export default function SnowCap({ inset = 6, top = -2 }) {
  const [width, setWidth] = useState(0);

  if (!CHRISTMAS_ENABLED) return null;

  return (
    <View
      pointerEvents="none"
      style={[styles.cap, { left: inset, right: inset, top }]}
      onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
    >
      {width > 0 ? (
        <Svg width={width} height={HEIGHT * 1.3}>
          <Path d={capPath(width)} fill="#FFFFFF" stroke="#9FB6C8" strokeWidth="1" />
        </Svg>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  cap: { position: 'absolute', height: HEIGHT * 1.3, zIndex: 2 },
});
