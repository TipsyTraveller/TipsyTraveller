import { useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

// The host screen is read from across the room. A popup there is laid out for a screen
// this tall and then drawn larger, so its text, buttons and spacing all grow together.
const PHONE_LAYOUT_HEIGHT = 500;
const LARGE_LAYOUT_HEIGHT = 560;

/**
 * The size a popup lays itself out for, and how much larger it is then drawn. A popup with
 * phone-sized styles is always drawn at least 1.5 times larger. One that has its own large
 * styles says so, and only grows on a screen larger than those styles were made for.
 */
export const useHostViewport = (enabled, hasLargeStyles = false) => {
  const { width, height } = useWindowDimensions();
  const fit = hasLargeStyles ? Math.max(1, height / LARGE_LAYOUT_HEIGHT) : Math.max(1.5, height / PHONE_LAYOUT_HEIGHT);
  const zoom = enabled ? fit : 1;
  return { width: width / zoom, height: height / zoom, zoom };
};

/**
 * Draws a popup that was laid out with useHostViewport at full screen size. The scaled
 * layer starts its own stacking order, so it takes over the z-index of the popup inside it.
 */
export default function HostZoom({ children, zIndex, zoom }) {
  const { width, height } = useWindowDimensions();
  if (zoom === 1) return children;
  return (
    <View
      pointerEvents="box-none"
      style={[styles.layer, { width: width / zoom, height: height / zoom, zIndex, transform: [{ scale: zoom }] }]}
    >
      {children}
    </View>
  );
}

/**
 * Nobody can scroll the host screen. Text that is taller than its box is drawn smaller
 * there, so the end of it is never cut off. `top` keeps it against the top of the box.
 */
export function HostFit({ children, top = false }) {
  const [boxHeight, setBoxHeight] = useState(0);
  const [contentHeight, setContentHeight] = useState(0);
  const scale = boxHeight && contentHeight > boxHeight ? boxHeight / contentHeight : 1;
  return (
    <View
      onLayout={(event) => setBoxHeight(event.nativeEvent.layout.height)}
      style={[styles.fitBox, top && styles.fitBoxTop]}
    >
      <View
        onLayout={(event) => setContentHeight(event.nativeEvent.layout.height)}
        style={{ transform: [{ scale }], transformOrigin: top ? 'top' : 'center' }}
      >
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  layer: { position: 'absolute', left: 0, top: 0, transformOrigin: 'top left' },
  fitBox: { flex: 1, minHeight: 0, justifyContent: 'center' },
  fitBoxTop: { justifyContent: 'flex-start' },
});
