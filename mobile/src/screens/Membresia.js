import React, { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { C } from '../theme';
import { call } from '../api';
import { useApp } from '../store';
import { BlueTop, Btn, IconBtn, T } from '../ui';
import { CaretLeft, Check } from '../icons';
import { MembershipPanel } from './Cuenta';

const PERKS = ['Tarifas de socio en teatro, conciertos y experiencias', 'Now!: boletos de tercera llamada a precio de remate', 'Golden Tickets: 1 de cada 100 boletos trae premio', 'Niveles, badges y preestrenos'];

export default function Membresia({ navigation }) {
  const { user, toast } = useApp();
  const [pf, setPf] = useState(null);
  const load = useCallback(async () => { if (!user) return; try { setPf(await call('/api/v2/me/profile')); } catch (e) { toast(e.message, 'err'); } }, [user]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.paper }} contentContainerStyle={{ paddingBottom: 60 }}>
      <BlueTop style={{ paddingHorizontal: 20, paddingBottom: 26 }}>
        <IconBtn icon={CaretLeft} label="Regresar" onPress={() => navigation.goBack()} />
        <T f="d9" s={42} c={C.white} lh={42} style={{ marginTop: 16, letterSpacing: -1.2 }}>Membresía</T>
        <T f="d9" s={42} c={C.lime} lh={44} style={{ letterSpacing: -1.2 }}>TADAA!</T>
        <View style={{ gap: 10, marginTop: 16 }}>
          {PERKS.map(p => (
            <View key={p} style={st.perk}><View style={st.check}><Check size={13} color={C.ink} weight="bold" /></View><T f="b6" s={14} c={C.white} style={{ flex: 1 }}>{p}</T></View>
          ))}
        </View>
      </BlueTop>
      {user ? <MembershipPanel pf={pf} reload={load} navigation={navigation} /> : (
        <View style={{ padding: 20, gap: 12 }}>
          <T f="d8" s={22}>$50 al mes. Si tu empresa tiene convenio, $0.</T>
          <Btn title="Crear mi cuenta" kind="blue" onPress={() => navigation.navigate('Registro')} />
          <Btn title="Ya tengo cuenta" kind="line" onPress={() => navigation.navigate('Login')} />
        </View>
      )}
    </ScrollView>
  );
}

const st = StyleSheet.create({
  perk: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  check: { width: 22, height: 22, borderRadius: 11, backgroundColor: C.lime, alignItems: 'center', justifyContent: 'center' },
});
