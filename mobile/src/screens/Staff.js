import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, FlatList, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { C } from '../theme';
import { call } from '../api';
import { useApp } from '../store';
import { Btn, buzz, Empty, Field, IconBtn, Loading, T, Tag, tap } from '../ui';
import { CaretLeft, CaretRight, CheckCircle, Flashlight, Keyboard, MagnifyingGlass, Scan, XCircle } from '../icons';
import { folio, when } from '../format';

/* Lista de eventos que la persona puede escanear (dueños, admins y staff de una organización). */
export default function Staff({ navigation }) {
  const ins = useSafeAreaInsets();
  const { toast } = useApp();
  const [orgs, setOrgs] = useState(null);
  useFocusEffect(useCallback(() => { call('/api/v2/staff/me').then(d => setOrgs(d.organizations || [])).catch(e => { toast(e.message, 'err'); setOrgs([]); }); }, []));
  const rows = (orgs || []).flatMap(o => (o.events || []).map(e => ({ ...e, org: o })));

  return (
    <View style={{ flex: 1, backgroundColor: C.ink, paddingTop: ins.top + 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16 }}>
        <IconBtn icon={CaretLeft} label="Regresar" onPress={() => navigation.goBack()} />
        <T f="d9" s={28} c={C.white}>App de staff</T>
      </View>
      {!orgs ? <Loading dark /> : (
        <FlatList data={rows} keyExtractor={e => e.org.id + e.id} contentContainerStyle={{ padding: 16, gap: 10 }}
          ListEmptyComponent={<Empty dark icon={Scan} title="Sin eventos para escanear" text="Cuando tu organización tenga funciones próximas aparecerán aquí." />}
          renderItem={({ item: e }) => (
            <Pressable onPress={() => { tap(); navigation.navigate('Scanner', { org: e.org.id, event: e.id, title: e.title }); }} style={({ pressed }) => [st.ev, pressed && { opacity: 0.7 }]} accessibilityRole="button">
              <View style={{ flex: 1, gap: 3 }}>
                <T f="b7" s={12} c={C.lime}>{e.org.name}</T>
                <T f="d8" s={19} c={C.white}>{e.title}</T>
                <T s={12} c={C.muted}>{when(e.starts_at)} · {e.inside}/{e.total} adentro</T>
              </View>
              <CaretRight size={18} color={C.white} weight="bold" />
            </Pressable>
          )} />
      )}
    </View>
  );
}

/* Escáner: lee el QR dinámico del boleto con la cámara y lo valida en el servidor. */
export function Scanner({ navigation, route }) {
  const ins = useSafeAreaInsets();
  const { org, event, title } = route.params;
  const [perm, ask] = useCameraPermissions();
  const [torch, setTorch] = useState(false);
  const [result, setResult] = useState(null);
  const [manual, setManual] = useState(false);
  const [q, setQ] = useState('');
  const [found, setFound] = useState(null);
  const lock = useRef(false);
  const fade = useRef(new Animated.Value(0)).current;

  useEffect(() => { if (perm && !perm.granted && perm.canAskAgain) ask(); }, [perm]);

  const show = r => {
    setResult(r); buzz(r.ok ? 'success' : 'error');
    Animated.sequence([Animated.timing(fade, { toValue: 1, duration: 140, useNativeDriver: true }), Animated.delay(r.ok ? 1700 : 2600), Animated.timing(fade, { toValue: 0, duration: 220, useNativeDriver: true })])
      .start(() => { setResult(null); lock.current = false; });
  };
  const onScan = async ({ data }) => {
    if (lock.current) return; lock.current = true;
    try {
      const r = await call(`/api/v2/staff/${org}/events/${event}/scan`, 'POST', { qrPayload: data });
      show({ ok: true, title: 'Adelante', t: r.ticket, addons: r.addons });
    } catch (e) { show({ ok: false, title: e.message, t: e.data?.ticket }); }
  };
  const lookup = async () => {
    try { setFound((await call(`/api/v2/staff/${org}/events/${event}/lookup?q=${encodeURIComponent(q)}`)).orders || []); }
    catch (e) { setFound([]); show({ ok: false, title: e.message }); }
  };
  const grant = async o => {
    try { await call(`/api/v2/staff/${org}/events/${event}/orders/${o.id}/access`, 'POST', {}); show({ ok: true, title: 'Acceso registrado', t: { full_name: o.buyer_name, ticket_type: o.folio || folio(o.id) } }); lookup(); }
    catch (e) { show({ ok: false, title: e.message }); }
  };

  if (!perm) return <View style={{ flex: 1, backgroundColor: C.ink }} />;

  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      {perm.granted && !manual ? (
        <CameraView style={StyleSheet.absoluteFill} facing="back" enableTorch={torch} barcodeScannerSettings={{ barcodeTypes: ['qr'] }} onBarcodeScanned={result ? undefined : onScan} />
      ) : null}
      <View style={[st.bar, { paddingTop: ins.top + 8 }]}>
        <IconBtn icon={CaretLeft} label="Regresar" bg="rgba(8,9,26,0.6)" onPress={() => navigation.goBack()} />
        <T f="b8" s={15} c={C.white} numberOfLines={1} style={{ flex: 1 }}>{title}</T>
        {!manual ? <IconBtn icon={Flashlight} label="Linterna" bg={torch ? C.lime : 'rgba(8,9,26,0.6)'} color={torch ? C.ink : C.white} onPress={() => setTorch(v => !v)} /> : null}
        <IconBtn icon={manual ? Scan : Keyboard} label={manual ? 'Escanear' : 'Buscar por folio o nombre'} bg="rgba(8,9,26,0.6)" onPress={() => setManual(v => !v)} />
      </View>

      {!perm.granted && !manual ? (
        <View style={{ flex: 1, justifyContent: 'center', padding: 24, gap: 12 }}>
          <T f="d8" s={22} c={C.white} center>Necesitamos la cámara para leer los boletos</T>
          <Btn title="Permitir cámara" onPress={ask} />
          <Btn title="Buscar por folio o nombre" kind="ghost" onPress={() => setManual(true)} />
        </View>
      ) : manual ? (
        <View style={{ flex: 1, backgroundColor: C.ink, paddingTop: ins.top + 70, paddingHorizontal: 16, gap: 12 }}>
          <Field dark value={q} onChangeText={setQ} placeholder="Folio TD-…, nombre o correo" autoCapitalize="none" returnKeyType="search" onSubmitEditing={lookup}
            right={<Pressable onPress={lookup} hitSlop={10} accessibilityLabel="Buscar"><MagnifyingGlass size={20} color={C.lime} weight="bold" /></Pressable>} />
          <FlatList data={found || []} keyExtractor={o => o.id} contentContainerStyle={{ gap: 10 }}
            ListEmptyComponent={found ? <T s={14} c={C.muted} center>Sin compras que coincidan.</T> : null}
            renderItem={({ item: o }) => (
              <View style={st.order}>
                <View style={{ flex: 1 }}>
                  <T f="b8" s={15} c={C.white}>{o.buyer_name || o.buyer_email}</T>
                  <T s={12} c={C.muted}>{o.folio || folio(o.id)} · {o.quantity} {o.quantity === 1 ? 'boleto' : 'boletos'} · {(o.tickets || []).filter(t => t.status === 'used').length} adentro</T>
                </View>
                <Btn title="Dar acceso" small onPress={() => grant(o)} />
              </View>
            )} />
        </View>
      ) : (
        <View style={st.frameWrap} pointerEvents="none"><View style={st.frame} /><T f="b7" s={14} c={C.white} center style={{ marginTop: 18 }}>Apunta al QR del boleto</T></View>
      )}

      {result ? (
        <Animated.View style={[st.result, { opacity: fade, backgroundColor: result.ok ? C.lime : C.red }]} pointerEvents="none">
          {result.ok ? <CheckCircle size={84} color={C.ink} weight="fill" /> : <XCircle size={84} color={C.white} weight="fill" />}
          <T f="d9" s={34} c={result.ok ? C.ink : C.white} center>{result.title}</T>
          {result.t ? <T f="b7" s={16} c={result.ok ? C.ink : C.white} center>{[result.t.full_name, result.t.ticket_type, [result.t.section_name, result.t.row_label && 'Fila ' + result.t.row_label, result.t.seat_label && 'Asiento ' + result.t.seat_label].filter(Boolean).join(' · ')].filter(Boolean).join('\n')}</T> : null}
          {result.t?.golden ? <Tag text={'GOLDEN · ' + (result.t.golden_benefit?.title || 'Premio')} bg={C.ink} fg={C.gold} style={{ alignSelf: 'center' }} /> : null}
          {result.addons?.length ? <T s={14} c={C.ink} center>Entregar: {result.addons.map(a => `${a.quantity} × ${a.title}`).join(', ')}</T> : null}
        </Animated.View>
      ) : null}
    </View>
  );
}

const st = StyleSheet.create({
  ev: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.surf, borderRadius: 22, padding: 16 },
  bar: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 5, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16 },
  frameWrap: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  frame: { width: 250, height: 250, borderRadius: 32, borderWidth: 4, borderColor: C.lime },
  result: { ...StyleSheet.absoluteFillObject, zIndex: 10, alignItems: 'center', justifyContent: 'center', gap: 14, padding: 30 },
  order: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: C.surf, borderRadius: 20, padding: 14 },
});
