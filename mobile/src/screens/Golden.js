import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C } from '../theme';
import { call } from '../api';
import { useApp } from '../store';
import { Btn, buzz, IconBtn, T } from '../ui';
import { Sparkle, X } from '../icons';

/* Revelación del Golden Ticket: el boleto llega boca abajo y se voltea con un toque. */
export default function Golden({ navigation, route }) {
  const ins = useSafeAreaInsets();
  const { tickets, loadTickets, toast } = useApp();
  const t = tickets.find(x => x.id === route.params?.id);
  const [benefit, setBenefit] = useState(t?.golden_revealed_at ? t.golden_benefit : null);
  const flip = useRef(new Animated.Value(benefit ? 1 : 0)).current;
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: 900, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      Animated.timing(pulse, { toValue: 0, duration: 900, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
    ]));
    if (!benefit) loop.start();
    return () => loop.stop();
  }, [benefit]);

  const reveal = async () => {
    if (benefit || !t) return;
    try {
      const r = await call(`/api/v2/tickets/${t.id}/reveal`, 'POST', {});
      setBenefit(r.benefit);
      buzz('success');
      Animated.spring(flip, { toValue: 1, useNativeDriver: true, damping: 14, stiffness: 120 }).start();
      loadTickets();
    } catch (e) { toast(e.message, 'err'); }
  };

  const front = flip.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '180deg'] });
  const back = flip.interpolate({ inputRange: [0, 1], outputRange: ['180deg', '360deg'] });
  const scale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.03] });

  return (
    <LinearGradient colors={['#1A1400', C.ink]} style={{ flex: 1, paddingTop: ins.top + 10, paddingHorizontal: 20 }}>
      <View style={{ alignItems: 'flex-end' }}><IconBtn icon={X} label="Cerrar" onPress={() => navigation.goBack()} /></View>
      <T f="d9" s={40} c={C.gold} center style={{ marginTop: 10, letterSpacing: -1 }}>¡Te salió dorado!</T>
      <T s={15} c={C.muted} center style={{ marginTop: 6 }}>{t?.title || 'Tu boleto'} trae un Golden Ticket. Tócalo para descubrir tu premio.</T>

      <Pressable onPress={reveal} accessibilityRole="button" accessibilityLabel={benefit ? 'Premio revelado' : 'Revelar Golden Ticket'} style={{ alignItems: 'center', marginTop: 34 }}>
        <Animated.View style={[st.card, { transform: [{ perspective: 900 }, { rotateY: front }, { scale }] }]}>
          <LinearGradient colors={['#FFE27A', C.gold, '#C98A00']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={st.face}>
            <Sparkle size={64} color={C.ink} weight="fill" />
            <T f="d9" s={28} c={C.ink}>GOLDEN</T>
            <T f="b8" s={13} c={C.ink}>Toca para revelar</T>
          </LinearGradient>
        </Animated.View>
        <Animated.View style={[st.card, st.abs, { transform: [{ perspective: 900 }, { rotateY: back }] }]}>
          <View style={[st.face, { backgroundColor: C.white }]}>
            <Sparkle size={40} color={C.gold} weight="fill" />
            <T f="d9" s={26} center>{benefit?.title || 'Premio especial'}</T>
            {benefit?.detail ? <T s={14} c={C.gray} center>{benefit.detail}</T> : null}
          </View>
        </Animated.View>
      </Pressable>

      {benefit ? (
        <View style={{ marginTop: 34, gap: 10 }}>
          <Btn title="Ver mi boleto" onPress={() => navigation.replace('Pase', { id: t.id })} />
          <T s={12} c={C.muted} center>Muestra tu boleto en el acceso: el staff ve tu premio al escanearlo.</T>
        </View>
      ) : null}
    </LinearGradient>
  );
}

const st = StyleSheet.create({
  card: { width: 260, height: 360, backfaceVisibility: 'hidden' },
  abs: { position: 'absolute', top: 0 },
  face: { flex: 1, borderRadius: 30, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 },
});
