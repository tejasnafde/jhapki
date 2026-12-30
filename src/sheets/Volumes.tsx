import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { KEYS, MAX_SOUNDS, NAMES, type Key } from '../logic';
import { setVolume, toggle, usePlayer } from '../player';
import { RoomSlice } from '../scenes/Room';
import { C, F } from '../theme';
import { Head, IconTap, Pill, T, useDrag } from '../ui';

/** The louder it is, the more of the scene is lit. */
function Strip({ k }: { k: Key }) {
  const v = usePlayer((s) => s.vol[k]), [w, setW] = useState(0);
  const drag = useDrag({ move: (x) => { if (w) setVolume(k, x / w, false); }, end: () => setVolume(k, usePlayer.getState().vol[k], true) });
  return (
    <View
      {...drag} pointerEvents="box-only" onLayout={(e) => setW(e.nativeEvent.layout.width)}
      accessible accessibilityRole="adjustable" accessibilityLabel={`${NAMES[k].name} volume`} accessibilityValue={{ min: 0, max: 100, now: Math.round(v * 100) }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]} onAccessibilityAction={(e) => setVolume(k, v + (e.nativeEvent.actionName === 'increment' ? 0.05 : -0.05), true)}
      style={{ flex: 1, height: 78, borderRadius: 18, overflow: 'hidden', backgroundColor: '#050403' }}
    >
      {w ? (
        <>
          <RoomSlice k={k} w={w} style={[StyleSheet.absoluteFill, { opacity: 0.3 }]} />
          <RoomSlice k={k} w={w} style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: v * w }} />
          <View style={{ position: 'absolute', top: 14, bottom: 14, left: v * w - 10, width: 4, borderRadius: 4, backgroundColor: '#f1ead9' }} />
        </>
      ) : null}
      <View style={[StyleSheet.absoluteFill, { justifyContent: 'center', paddingLeft: 16 }]}><T style={{ fontFamily: F.m, fontSize: 17, textShadowColor: '#000', textShadowRadius: 6 }}>{NAMES[k].name}</T></View>
    </View>
  );
}

export function Volumes() {
  const on = usePlayer((s) => s.on);
  return (
    <>
      <Head size={26}>Volumes</Head>
      <T style={{ color: C.dim, marginTop: 2, marginBottom: 16 }}>Drag to turn each one up or down.</T>
      {on.map((k) => (
        <View key={k} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 10 }}>
          <Strip k={k} />
          {on.length > 1 ? <IconTap name="x" label={`Remove ${NAMES[k].name}`} color={C.dim} onPress={() => toggle(k)} style={{ marginRight: -12 }} /> : null}
        </View>
      ))}
      {on.length < MAX_SOUNDS ? (
        <>
          <T style={{ fontFamily: F.m, marginTop: 8, marginBottom: 10 }}>Add a sound</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{KEYS.filter((k) => !on.includes(k)).map((k) => <Pill key={k} label={NAMES[k].name} onPress={() => toggle(k)} />)}</View>
        </>
      ) : <T style={{ color: C.dim, marginTop: 4 }}>Three is the most. Remove one to add another.</T>}
    </>
  );
}
