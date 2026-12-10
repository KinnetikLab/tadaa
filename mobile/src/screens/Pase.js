import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import * as Brightness from 'expo-brightness';
import QRCode from 'react-native-qrcode-svg';
import { C } from '../theme';
import { useApp } from '../store';
import { Btn, IconBtn, Pic, Shade, T, Tag } from '../ui';
import { CaretLeft, CheckCircle, Gift, Info, Sun, WifiSlash } from '../icons';
import { folio, money, when } from '../format';
import { ticketLook } from './Wallet';

const PERIOD = 60;

export default function Pase({ navigation, route }) {
  const ins = useSafeAreaInsets();
  const { tickets, loadTickets, eventBySlug } = useApp();
  const t = tickets.find(x => x.id === route.params?.id);
  const ev = t ? eventBySlug(t.event_slug) : null;
  const [left, setLeft] = useState(PERIOD);
  const [offline, setOffline] = useState(false);
  const fetchedAt = useRef(Date.now());
  const ring = useRef(new Animated.Value(1)).current;
  const live = t && t.status === 'valid' && t.delivery_status === 'final' && t.qrPayload;

  // El QR firmado vence cada minuto: se renueva solo mientras la pantalla está abierta (evita capturas reutilizables).
  const renew = useCallback(async () => {
    try { await loadTickets(); fetchedAt.current = Date.now(); setOffline(false); } catch { setOffline(true); }
  }, [loadTickets]);
  useEffect(() => {
    if (!live) return;
    const tm = setInterval(() => {
      const s = PERIOD - Math.floor((Date.now() - fetchedAt.current) / 1000);
      setLeft(Math.max(0, s));
      if (s <= 3) renew();
    }, 1000);
    return () => clearInterval(tm);
  }, [live, renew]);
  useEffect(() => {
    ring.setValue(left / PERIOD);
    Animated.timing(ring, { toValue: Math.max(0, (left - 1) / PERIOD), duration: 1000, easing: Easing.linear, useNativeDriver: false }).start();
  }, [left]);

  // Pantalla al máximo de brillo para que el lector del acceso lea el QR a la primera.
  useFocusEffect(useCallback(() => {
    if (!live || Platform.OS === 'web') return;
    let prev = null;
    (async () => { try { prev = await Brightness.getBrightnessAsync(); await Brightness.setBrightnessAsync(1); } catch {} })();
    return () => { if (prev != null) Brightness.setBrightnessAsync(prev).catch(() => {}); };
  }, [live]));

  if (!t) return (
    <View style={{ flex: 1, backgroundColor: C.ink, paddingTop: ins.top + 60, padding: 24, gap: 16 }}>
      <T f="d8" s={24} c={C.white}>No encontramos este boleto</T>
      <Btn title="Ir a Mi Wallet" onPress={() => navigation.navigate('Tabs', { screen: 'WalletTab' })} />
    </View>
  );

  const L = ticketLook(t);
  const seat = [[t.section_name && 'Sección', t.section_name], [t.row_label && 'Fila', t.row_label], [t.seat_label && 'Asiento', t.seat_label]].filter(x => x[0]);

  return (
    <View style={{ flex: 1, backgroundColor: C.ink }}>
      <ScrollView contentContainerStyle={{ paddingBottom: ins.bottom + 40 }}>
        <Pic uri={ev?.hero_url || ev?.poster_url} style={{ height: 260 }}>
          <Shade from={0.1} to={1} />
          <View style={{ position: 'absolute', top: ins.top + 8, left: 16 }}><IconBtn icon={CaretLeft} label="Regresar" bg="rgba(8,9,26,0.5)" onPress={() => navigation.goBack()} /></View>
          <View style={{ position: 'absolute', left: 20, right: 20, bottom: 18, gap: 6 }}>
            <Tag text={L.tag} bg={L.bg === C.surf ? 'rgba(255,255,255,0.14)' : L.bg} fg={L.bg === C.surf || L.bg === C.blue ? C.white : C.ink} />
            <T f="d9" s={30} c={C.white} lh={32}>{t.title}</T>
            <T f="b6" s={14} c="#D9E0FF">{when(t.starts_at)}{t.venue ? ' · ' + t.venue : ''}</T>
          </View>
        </Pic>

        <View style={st.ticket}>
          {live ? (
            <>
              <View style={st.qr} accessible accessibilityLabel="Código QR de acceso. Se renueva cada minuto.">
                <QRCode value={t.qrPayload} size={236} backgroundColor="#FFFFFF" color={C.ink} ecl="M" />
              </View>
              <View style={st.timerRow}>
                <View style={st.track}><Animated.View style={[st.fill, { width: ring.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }]} /></View>
                <T f="b7" s={12} c={C.gray} style={{ fontVariant: ['tabular-nums'] }}>{offline ? 'Sin conexión' : `Se renueva en ${left}s`}</T>
              </View>
              <View style={st.hint}>
                {offline ? <WifiSlash size={16} color={C.orange} weight="bold" /> : <Sun size={16} color={C.blue} weight="bold" />}
                <T s={12} c={C.gray} style={{ flex: 1 }}>{offline ? 'Conéctate un momento para renovar tu QR antes de llegar al acceso.' : 'Subimos el brillo para que el acceso lea tu QR a la primera. Las capturas no sirven: el código cambia cada minuto.'}</T>
              </View>
            </>
          ) : t.status === 'used' ? (
            <View style={st.state}><CheckCircle size={54} color={C.blue} weight="fill" /><T f="d8" s={22} center>Ya entraste</T><T s={14} c={C.gray} center>Este boleto se usó{t.used_at ? ' el ' + when(t.used_at) : ''}. ¡Gracias por ir!</T></View>
          ) : t.delivery_status !== 'final' ? (
            <View style={st.state}><Info size={50} color={C.blue} weight="fill" /><T f="d8" s={22} center>Pase provisional</T><T s={14} c={C.gray} center>Tu lugar está apartado. El boleto final con QR llega aquí antes del evento y te avisamos con una notificación.</T></View>
          ) : (
            <View style={st.state}><Info size={50} color={C.red} weight="fill" /><T f="d8" s={22} center>Boleto no válido</T><T s={14} c={C.gray} center>Este boleto ya no da acceso. Si crees que es un error, escríbenos desde Ayuda.</T></View>
          )}

          <View style={st.perf}><View style={[st.hole, { left: -34 }]} /><View style={[st.hole, { right: -34 }]} /></View>

          <View style={st.grid}>
            <Fact l="Folio" v={folio(t.order_id)} />
            <Fact l="Tipo" v={t.ticket_type || 'General'} />
            {seat.map(([l, v]) => <Fact key={l} l={l} v={v} />)}
            {t.external_reference ? <Fact l="Referencia" v={t.external_reference} /> : null}
          </View>
          {t.golden && t.golden_benefit ? (
            <View style={st.golden}><Gift size={20} color={C.ink} weight="fill" /><T f="b7" s={13} style={{ flex: 1 }}>Golden Ticket: {t.golden_benefit.title || t.golden_benefit}</T></View>
          ) : null}
          {t.addons?.length ? (
            <View style={{ marginTop: 14, gap: 8 }}>
              <T f="b8" s={14}>Incluye</T>
              {t.addons.map(a => (
                <View key={a.id} style={st.addon}>
                  <T f="b6" s={14} style={{ flex: 1 }}>{a.quantity} × {a.title}</T>
                  <T f="b7" s={12} c={a.delivered_at ? C.blue : C.gray}>{a.delivered_at ? 'Entregado' : 'Recoge en el evento'}</T>
                </View>
              ))}
            </View>
          ) : null}
        </View>
        {t.environment === 'test' ? <T s={12} c={C.muted} center style={{ marginTop: 14, paddingHorizontal: 30 }}>Boleto del entorno de pruebas.</T> : null}
      </ScrollView>
    </View>
  );
}

const Fact = ({ l, v }) => (
  <View style={{ width: '50%', paddingVertical: 8, paddingRight: 8 }}>
    <T s={12} c={C.gray}>{l}</T>
    <T f="b8" s={15} numberOfLines={1}>{v}</T>
  </View>
);

const st = StyleSheet.create({
  ticket: { marginHorizontal: 16, marginTop: -6, backgroundColor: C.white, borderRadius: 30, padding: 22 },
  qr: { alignSelf: 'center', padding: 14, backgroundColor: '#FFFFFF', borderRadius: 20 },
  timerRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 10 },
  track: { flex: 1, height: 8, borderRadius: 4, backgroundColor: C.paper, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4, backgroundColor: C.blue },
  hint: { flexDirection: 'row', gap: 8, marginTop: 12, backgroundColor: C.paper, borderRadius: 16, padding: 12 },
  state: { alignItems: 'center', gap: 8, paddingVertical: 20 },
  perf: { height: 0, borderTopWidth: 2, borderStyle: 'dashed', borderColor: C.border, marginVertical: 20 },
  hole: { position: 'absolute', top: -13, width: 26, height: 26, borderRadius: 13, backgroundColor: C.ink },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  golden: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: C.gold, borderRadius: 16, padding: 12, marginTop: 12 },
  addon: { flexDirection: 'row', alignItems: 'center', backgroundColor: C.paper, borderRadius: 14, padding: 12 },
});
