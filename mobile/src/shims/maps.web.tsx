// Web preview stub for react-native-maps (the native map has no web build).
// Only used by `expo start --web`; phones use the real native map.
import type { ReactNode } from 'react';
import { forwardRef, useImperativeHandle } from 'react';
import { Text, View, type ViewStyle } from 'react-native';

type Props = { style?: ViewStyle; children?: ReactNode; [k: string]: unknown };

const MapView = forwardRef(function MapView({ style, children }: Props, ref) {
  useImperativeHandle(ref, () => ({ fitToCoordinates: () => {} }));
  return (
    <View style={[{ backgroundColor: '#DCE8F5', alignItems: 'center', justifyContent: 'center', minHeight: 160 }, style]}>
      <Text style={{ color: '#475569' }}>Map preview is available on iOS/Android</Text>
      {children}
    </View>
  );
});

export const Marker = (_: Props) => null;
export const Polyline = (_: Props) => null;
export default MapView;
