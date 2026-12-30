import React, { useState } from 'react';
import { TextInput } from 'react-native';
import { NAME_MAX, names, shortNames } from '../logic';
import { saveMix, usePlayer } from '../player';
import { C, F } from '../theme';
import { Go, Head, T } from '../ui';

export function Save() {
  const on = usePlayer((s) => s.on), [name, setName] = useState(() => shortNames(on));
  return (
    <>
      <Head size={26}>Save this mix</Head>
      <T style={{ color: C.dim, marginTop: 2, marginBottom: 16 }}>{names(on)}, at the volumes you set.</T>
      <T style={{ marginBottom: 8 }}>Name</T>
      <TextInput
        accessibilityLabel="Name" value={name} onChangeText={setName} maxLength={NAME_MAX} autoComplete="off" autoCorrect={false} selectTextOnFocus returnKeyType="done" onSubmitEditing={() => saveMix(name)}
        selectionColor={C.ember} keyboardAppearance="dark" style={{ height: 56, borderRadius: 16, paddingHorizontal: 16, backgroundColor: C.chip, color: C.ink, fontFamily: F.r, fontSize: 18 }}
      />
      <Go label="Save" onPress={() => saveMix(name)} />
    </>
  );
}
