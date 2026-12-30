import React from 'react';
import { View, useWindowDimensions } from 'react-native';
import { names, type Mix } from '../logic';
import { deleteMix, loadMix, usePlayer } from '../player';
import { HouseStill } from '../scenes/House';
import { STARTERS } from '../sounds';
import { C, F } from '../theme';
import { IconTap, Page, T, Tap } from '../ui';

function Card({ mix, w, onPlay, onDelete }: { mix: Mix; w: number; onPlay: () => void; onDelete?: () => void }) {
  return (
    <View style={{ width: w }}>
      <Tap accessibilityLabel={`Play ${mix.name}`} onPress={onPlay}>
        <View style={{ width: w, height: w * 1.18, borderRadius: 20, overflow: 'hidden', backgroundColor: '#07090b' }}>
          <View style={{ marginTop: -0.15 * w, marginLeft: -0.09 * w }}><HouseStill on={mix.on} w={w * 1.24} /></View>
        </View>
      </Tap>
      <T style={{ fontFamily: F.m, marginTop: 9 }}>{mix.name}</T>
      <T style={{ color: C.dim, fontSize: 14, lineHeight: 19 }}>{names(mix.on)}</T>
      {onDelete ? <IconTap name="x" label={`Delete ${mix.name}`} color={C.dim} onPress={onDelete} style={{ position: 'absolute', right: 2, top: 2 }} /> : null}
    </View>
  );
}

export function Saved() {
  const saved = usePlayer((s) => s.saved), { width } = useWindowDimensions();
  const w = Math.floor((width - 44 - 14) / 2);
  const grid = { flexDirection: 'row', flexWrap: 'wrap', columnGap: 14, rowGap: 22, marginTop: 18, marginBottom: 30 } as const;
  return (
    <Page to="home" title="Saved mixes">
      {saved.length ? (
        <View style={grid}>{saved.map((m, i) => <Card key={saved.length - i} mix={m} w={w} onPlay={() => loadMix('own', i)} onDelete={() => deleteMix(i)} />)}</View>
      ) : <T style={{ color: C.dim, marginTop: 4, marginBottom: 30 }}>Nothing saved yet. Light up the house the way you like it, open it, then tap the bookmark.</T>}
      <T accessibilityRole="header" style={{ fontFamily: F.m, fontSize: 19, lineHeight: 25 }}>Some to begin with</T>
      <View style={grid}>{STARTERS.map((m, i) => <Card key={m.name} mix={m} w={w} onPlay={() => loadMix('starter', i)} />)}</View>
    </Page>
  );
}
