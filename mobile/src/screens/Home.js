import React, { useCallback, useMemo, useState } from 'react';
import { FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { C } from '../theme';
import { useApp } from '../store';
import { Avatar, BlueTop, Chip, IconBtn, Pic, Shade, T, Tag, tap } from '../ui';
import { ArrowUpRight, Bell, Lightning, MagnifyingGlass, MapPin, QrCode } from '../icons';
import { category, firstName, money, when } from '../format';

const DAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

export default function Home({ navigation }) {
  const { user, events, tickets, now, notif, loadCatalog, loadPrivate, loadNow } = useApp();
  const [refreshing, setRefreshing] = useState(false);
  const onRefresh = useCallback(async () => { setRefreshing(true); await Promise.allSettled([loadCatalog(), loadNow(), user ? loadPrivate() : null]); setRefreshing(false); }, [user]);

  const today = new Date();
  const next = useMemo(() => tickets.filter(t => t.status === 'valid' && t.starts_at && new Date(t.starts_at) > Date.now() - 3 * 3600e3).sort((a, b) => new Date(a.starts_at) - new Date(b.starts_at))[0], [tickets]);
  const openNow = now.campaigns.find(c => c.state === 'open') || now.campaigns.find(c => c.state !== 'closed');
  const popular = events.slice(0, 8);
  const cats = useMemo(() => [...new Set(events.map(category))].slice(0, 8), [events]);
  const anyDay = events.filter(e => !e.starts_at || e.metadata?.open_calendar || /paseo|parque|museo|experiencia/i.test(category(e))).slice(0, 6);

  const go = ev => navigation.navigate('Evento', { slug: ev.slug });

  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.paper }} contentContainerStyle={{ paddingBottom: 130 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={C.white} />}>
      <BlueTop style={{ paddingHorizontal: 20, paddingBottom: 26 }}>
        <View style={st.top}>
          <Image source={require('../../assets/logo-tadaa-white.png')} style={{ width: 128, height: 32 }} contentFit="contain" accessibilityLabel="TADAA!" />
          <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
            {user ? <IconBtn icon={Bell} label="Avisos" badge={notif.unread} onPress={() => navigation.navigate('Avisos')} /> : null}
            <Pressable accessibilityRole="button" accessibilityLabel={user ? 'Mi cuenta' : 'Entrar'} onPress={() => { tap(); user ? navigation.navigate('Tabs', { screen: 'CuentaTab' }) : navigation.navigate('Login'); }}>
              {user ? <Avatar user={user} size={46} /> : <View style={st.enter}><T f="b8" s={13} c={C.ink}>Entrar</T></View>}
            </Pressable>
          </View>
        </View>
        <T f="b6" s={14} c="#D9E0FF" style={{ marginTop: 18 }}>{user ? `Hola, ${firstName(user)}` : 'Hola'}</T>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 2 }}>
          <MapPin size={14} color={C.lime} weight="fill" />
          <T f="b7" s={14} c={C.white}>Ciudad de México · {DAYS[today.getDay()]} {today.getDate()} de {MONTHS[today.getMonth()]}</T>
        </View>
        <T f="d9" s={44} c={C.white} lh={44} style={{ marginTop: 12, letterSpacing: -1.5 }}>¿Qué plan</T>
        <T f="d9" s={44} c={C.lime} lh={46} style={{ letterSpacing: -1.5 }}>hay hoy?</T>

        <Pressable accessibilityRole="search" onPress={() => { tap(); navigation.navigate('Tabs', { screen: 'CarteleraTab', params: { focus: Date.now() } }); }} style={st.search}>
          <MagnifyingGlass size={19} color={C.gray} weight="bold" />
          <T s={15} c="#7C84A0" style={{ flex: 1 }}>Busca un evento, artista o recinto</T>
        </Pressable>

        {next ? (
          <Pressable onPress={() => { tap(); navigation.navigate('Pase', { id: next.id }); }} style={st.nextTicket} accessibilityLabel={`Tu próximo plan: ${next.title}`}>
            <Pic uri={next.poster_url || events.find(e => e.id === next.event_id)?.poster_url} style={{ width: 64, height: 64 }} radius={14} />
            <View style={st.perf} />
            <View style={{ flex: 1, gap: 3 }}>
              <T s={12} c={C.gray} numberOfLines={1}>Tu próximo plan · {when(next.starts_at)}</T>
              <T f="d8" s={19} numberOfLines={1}>{next.title}</T>
              <Tag text={next.delivery_status === 'final' ? 'BOLETO FINAL · QR LISTO' : 'PASE EN PROCESO'} bg={C.lime} />
            </View>
            <View style={st.qrBtn}><QrCode size={22} color={C.lime} weight="bold" /></View>
          </Pressable>
        ) : null}

        {openNow ? (
          <Pressable onPress={() => { tap(); navigation.navigate('Tabs', { screen: 'NowTab' }); }} style={st.nowBanner}>
            <Lightning size={20} color={C.ink} weight="fill" />
            <View style={{ flex: 1 }}>
              <T f="b8" s={14} c={C.ink}>{openNow.state === 'open' ? '¡Now! abierto!' : 'Próximo Now!'}</T>
              <T s={13} c={C.ink} numberOfLines={1}>{openNow.title} · {money(openNow.price_minor)}</T>
            </View>
            <ArrowUpRight size={18} color={C.ink} weight="bold" />
          </Pressable>
        ) : null}
      </BlueTop>

      <Section title="Populares ahora" action="Ver todo" onAction={() => navigation.navigate('Tabs', { screen: 'CarteleraTab' })} />
      <FlatList horizontal data={popular} keyExtractor={e => e.id} showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 20, gap: 14 }} snapToInterval={276} decelerationRate="fast"
        renderItem={({ item }) => <PosterCard ev={item} onPress={() => go(item)} />} />

      {cats.length ? (
        <>
          <Section title="Explora por categoría" />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}>
            {cats.map(c => <Chip key={c} label={c} onPress={() => navigation.navigate('Tabs', { screen: 'CarteleraTab', params: { cat: c } })} />)}
          </ScrollView>
        </>
      ) : null}

      {anyDay.length ? (
        <>
          <Section title="Para cualquier día" />
          <View style={{ paddingHorizontal: 20, gap: 12 }}>
            {anyDay.map(e => <RowCard key={e.id} ev={e} onPress={() => go(e)} />)}
          </View>
        </>
      ) : null}
    </ScrollView>
  );
}

export function Section({ title, action, onAction, dark }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', paddingHorizontal: 20, marginTop: 28, marginBottom: 14 }}>
      <T f="d8" s={23} c={dark ? C.white : C.ink}>{title}</T>
      {action ? <Pressable hitSlop={10} onPress={onAction}><T f="b7" s={14} c={dark ? C.lime : C.blue}>{action}</T></Pressable> : null}
    </View>
  );
}

export function PosterCard({ ev, onPress, width = 262 }) {
  return (
    <Pressable onPress={() => { tap(); onPress(); }} accessibilityRole="button" accessibilityLabel={ev.title}
      style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.98 : 1 }] })}>
      <Pic uri={ev.poster_url || ev.hero_url} style={{ width, height: 330 }} radius={28}>
        <Shade from={0.35} />
        <Tag text={category(ev)} bg="rgba(8,9,26,0.72)" fg={C.white} style={{ position: 'absolute', top: 14, left: 14 }} />
        <View style={st.posterInfo}>
          <View style={{ flex: 1, gap: 3 }}>
            <T f="d8" s={21} c={C.white} numberOfLines={2}>{ev.title}</T>
            <T s={12} c="#D9E0FF" numberOfLines={1}>{when(ev.starts_at)}</T>
            {ev.from_price_minor ? <T f="b8" s={13} c={C.white}>Desde {money(ev.from_price_minor)}</T> : null}
          </View>
          <View style={st.arrow}><ArrowUpRight size={18} color={C.ink} weight="bold" /></View>
        </View>
      </Pic>
    </Pressable>
  );
}

export function RowCard({ ev, onPress }) {
  return (
    <Pressable onPress={() => { tap(); onPress(); }} accessibilityRole="button" accessibilityLabel={ev.title}
      style={({ pressed }) => [st.row, { transform: [{ scale: pressed ? 0.98 : 1 }] }]}>
      <Pic uri={ev.poster_url || ev.hero_url} style={{ width: 84, height: 96 }} radius={16} />
      <View style={{ flex: 1, gap: 4 }}>
        <T f="b7" s={12} c={C.blue}>{category(ev)}</T>
        <T f="d8" s={18} numberOfLines={2}>{ev.title}</T>
        <T s={12} c={C.gray} numberOfLines={1}>{ev.venue || 'Recinto por anunciar'}</T>
        {ev.from_price_minor ? <T f="b8" s={13}>Desde {money(ev.from_price_minor)}</T> : null}
      </View>
    </Pressable>
  );
}

const st = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  enter: { height: 44, paddingHorizontal: 18, borderRadius: 22, backgroundColor: C.lime, alignItems: 'center', justifyContent: 'center' },
  search: { marginTop: 20, height: 56, borderRadius: 28, backgroundColor: C.white, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 20 },
  nextTicket: { marginTop: 14, backgroundColor: C.white, borderRadius: 24, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 12 },
  perf: { width: 0, alignSelf: 'stretch', borderLeftWidth: 1.5, borderStyle: 'dashed', borderColor: C.border },
  qrBtn: { width: 46, height: 46, borderRadius: 23, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' },
  nowBanner: { marginTop: 12, backgroundColor: C.lime, borderRadius: 22, paddingHorizontal: 16, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', gap: 12 },
  posterInfo: { position: 'absolute', left: 16, right: 16, bottom: 16, flexDirection: 'row', alignItems: 'flex-end', gap: 10 },
  arrow: { width: 42, height: 42, borderRadius: 21, backgroundColor: C.white, alignItems: 'center', justifyContent: 'center' },
  row: { backgroundColor: C.white, borderRadius: 24, padding: 10, flexDirection: 'row', alignItems: 'center', gap: 14 },
});
