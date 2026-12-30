import React from 'react';
import { Image, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme';

type CoverProps = {
  uri?: string | null;
  color?: string;
  accent?: string;
  size: number;
  radius?: number;
  style?: StyleProp<ViewStyle>;
};

/** Album art with a generated gradient + music note fallback. */
export function Cover({ uri, color = '#2A2A2A', accent = colors.surface, size, radius = 12, style }: CoverProps) {
  const iconSize = Math.max(18, Math.round(size * 0.34));
  return (
    <View
      style={[
        { width: size, height: size, borderRadius: radius, overflow: 'hidden', backgroundColor: accent },
        style,
      ]}
    >
      <LinearGradient
        colors={[color, accent]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <View style={[StyleSheet.absoluteFill, styles.center]}>
        <Ionicons name="musical-notes" size={iconSize} color="rgba(255, 255, 255, 0.82)" />
      </View>
      {uri ? <Image source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="cover" /> : null}
      <View style={[styles.ring, { borderRadius: radius }]} pointerEvents="none" />
    </View>
  );
}

const styles = StyleSheet.create({
  center: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  ring: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
  },
});
