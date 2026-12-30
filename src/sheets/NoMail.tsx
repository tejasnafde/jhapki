import * as Clipboard from 'expo-clipboard';
import React, { useState } from 'react';
import { View } from 'react-native';
import { BRAND } from '../brand';
import { C, F } from '../theme';
import { Head, Pill, T } from '../ui';

export function NoMail() {
  const [copied, setCopied] = useState(false);
  return (
    <>
      <Head size={26}>No mail app on this phone</Head>
      <T style={{ color: C.dim, marginTop: 2, marginBottom: 16 }}>Write to us at this address.</T>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, borderRadius: 18, paddingVertical: 12, paddingLeft: 18, paddingRight: 12, backgroundColor: C.chip }}>
        <T selectable style={{ flexShrink: 1, fontFamily: F.m, fontSize: 18 }}>{BRAND.email}</T>
        <Pill label={copied ? 'Copied' : 'Copy'} onPress={() => { void Clipboard.setStringAsync(BRAND.email).then(() => setCopied(true)).catch(() => {}); }} style={{ backgroundColor: '#3a332b' }} />
      </View>
    </>
  );
}
