import React from 'react';
import { Linking, Text, View } from 'react-native';
import { KEYS, NAMES, type Key } from '../logic';
import { say } from '../player';
import { RoomSlice } from '../scenes/Room';
import { TAKES } from '../sounds';
import { C, F } from '../theme';
import { Page, T } from '../ui';

const LEFT: Record<Key, number> = { fan: -48, rain: -4, train: -43, cooler: -54, crickets: -40 };

export function Sources() {
  return (
    <Page to="settings" title="Where the sounds come from">
      <T style={{ color: C.dim }}>Recorded in real places. We trimmed each one, evened out its volume and joined the ends. The ceiling fan is Creative Commons CC0. The others are public domain, marked so by the people who uploaded them.</T>
      {KEYS.map((k) => (
        <View key={k} style={{ flexDirection: 'row', gap: 16, paddingVertical: 18, borderBottomWidth: 1, borderBottomColor: C.line }}>
          <RoomSlice k={k} w={170} x={LEFT[k]} style={{ width: 84, height: 84, borderRadius: 14 }} />
          <View style={{ flex: 1 }}>
            <T style={{ fontFamily: F.m }}>{NAMES[k].name}</T>
            {TAKES[k].map((t) => (
              <T key={t.url} style={{ color: C.dim, fontSize: 15, lineHeight: 21, marginTop: 6 }}>
                {`${t.where}\nRecorded by ${t.by}. `}
                <Text accessibilityRole="link" suppressHighlighting onPress={() => { Linking.openURL(t.url).catch(() => say('No browser opened.')); }} style={{ color: C.gold }}>Original</Text>
              </T>
            ))}
          </View>
        </View>
      ))}
    </Page>
  );
}
