import React, { useCallback, useMemo, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { C } from '../theme';
import { useApp } from '../store';
import { Btn, Empty, Segmented, T, Tag, tap } from '../ui';
import { QrCode, Sparkle, Ticket } from '../icons';
import { folio, when } from '../format';

export function ticketLook(t) {
  if (t.status === 'used') return { bg: C.surf, fg: C.white, sub: C.muted, tag: 'UTILIZADO · GRACIAS POR IR', tagBg: 'rgba(255,255,255,0.1)', tagFg: C.white };
  if (t.status !== 'valid') return { bg: C.surf, fg: C.muted, sub: C.muted, tag: t.status === 'cancelled' ? 'CANCELADO' : 'NO VÁLIDO', tagBg: 'rgba(255,77,94,0.2)', tagFg: C.white };
  if (t.delivery_status !== 'final') return { bg: C.blue, fg: C.white, sub: '#D9E0FF', tag: 'PASE PROVISIONAL · NO ES ACCESO', tagBg: 'transparent', tagFg: C.white, dashed: true };
  if (t.golden) return { bg: C.gold, fg: C.ink, sub: '#4A3A00', tag: 'GOLDEN TICKET', tagBg: C.ink, tagFg: C.gold };
  return { bg: C.lime, fg: C.ink, sub: '#3B4410', tag: 'BOLETO FINAL · QR LISTO', tagBg: C.ink, tagFg: C.lime };
}

export default function Wallet({ navigation, route }) {
  const ins = useSafeAreaInsets();
  const { user, tickets, loadTickets } = useApp();
  const [tab, setTab] = useState('next');
  const [refreshing, setRefreshing] = useState(false);
  React.useEffect(() => { if (route.params?.tab) setTab(route.params.tab); }, [route.params?.tab]);
  useFocusEffect(useCallback(() => { if (user) loadTickets().catch(() => {}); }, [user]));

  const list = useMemo(() => {
    const soon = t => t.status === 'valid' && (!t.starts_at || new Date(t.starts_at) > Date.now() - 6 * 3600e3);
    const l = tab === 'next' ? tickets.filter(soon) : tab === 'past' ? tickets.filter(t => !soon(t)) : tickets;
    return [...l].sort((a, b) => (tab === 'past' ? -1 : 1) * (new Date(a.starts_at || 8.64e15) - new Date(b.starts_at || 8.64e15)));
  }, [tickets, tab]);

  if (!user) return (
    <View style={{ flex: 1, backgroundColor: C.ink, paddingTop: ins.top + 40, justifyContent: 'center' }}>
      <Empty dark icon={Ticket} title="Tus boletos viven aquí" text="Entra a tu cuenta para ver tus boletos con QR, pases y Golden Tickets." action="Entrar" onAction={() => navigation.navigate('Login')} />
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: C.ink, paddingTop: ins.top + 12 }}>
      <View style={{ paddingHorizontal: 20, gap: 14, paddingBottom: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
          <T f="d9" s={36} c={C.white} style={{ letterSpacing: -1 }}>Mi Wallet</T>
          <T f="b7" s={13} c={C.muted}>{tickets.length} {tickets.length === 1 ? 'plan' : 'planes'}</T>
        </View>
        <Segmented dark value={tab} onChange={setTab} items={[['next', 'Próximos'], ['past', 'Pasados'], ['all', 'Todos']]} />
      </View>
      <FlatList
        data={list}
        keyExtractor={t => t.id}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 130, gap: 12 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await loadTickets().catch(() => {}); setRefreshing(false); }} tintColor={C.lime} />}
        ListEmptyComponent={<Empty dark icon={Ticket} title={tab === 'next' ? 'Sin planes próximos' : 'Nada por aquí'} text="Cuando compres un boleto aparecerá aquí con su QR." action="Ver cartelera" onAction={() => navigation.navigate('Tabs', { screen: 'CarteleraTab' })} />}
        renderItem={({ item: t }) => {
          const L = ticketLook(t);
          const seat = [t.section_name, t.row_label && 'Fila ' + t.row_label, t.seat_label && 'Asiento ' + t.seat_label].filter(Boolean).join(' · ');
          return (
            <Pressable onPress={() => { tap(); navigation.navigate(t.golden && !t.golden_revealed_at ? 'Golden' : 'Pase', { id: t.id }); }} accessibilityRole="button"
              accessibilityLabel={`${t.title}, ${L.tag.toLowerCase()}`}
              style={({ pressed }) => [st.stub, { backgroundColor: L.bg, transform: [{ scale: pressed ? 0.98 : 1 }] }]}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <View style={[st.tag, { backgroundColor: L.tagBg }, L.dashed && st.dashed]}><T f="b8" s={10} c={L.tagFg} lh={13}>{L.tag}</T></View>
                <T f="b6" s={11} c={L.sub}>{folio(t.order_id)}</T>
              </View>
              <T f="d8" s={23} c={L.fg} numberOfLines={2}>{t.title}</T>
              <T f="b6" s={13} c={L.sub} numberOfLines={1}>{when(t.starts_at)}{t.venue ? ' · ' + t.venue : ''}</T>
              <View style={st.foot}>
                <T f="b7" s={13} c={L.fg} style={{ flex: 1 }} numberOfLines={1}>{seat || t.ticket_type || 'Admisión general'}</T>
                {t.golden && !t.golden_revealed_at ? <Tag text="¡ÁBRELO!" bg={C.ink} fg={C.gold} /> : t.status === 'valid' && t.delivery_status === 'final' ? <QrCode size={24} color={L.fg} weight="bold" /> : t.golden ? <Sparkle size={22} color={L.fg} weight="fill" /> : null}
              </View>
              <View style={[st.notch, { left: -12 }]} /><View style={[st.notch, { right: -12 }]} />
            </Pressable>
          );
        }}
      />
    </View>
  );
}

const st = StyleSheet.create({
  stub: { borderRadius: 26, padding: 18, gap: 6, overflow: 'hidden' },
  tag: { borderRadius: 99, paddingHorizontal: 10, paddingVertical: 5 },
  dashed: { borderWidth: 1.5, borderStyle: 'dashed', borderColor: 'rgba(255,255,255,0.6)' },
  foot: { flexDirection: 'row', alignItems: 'center', marginTop: 8, paddingTop: 12, borderTopWidth: 1.5, borderStyle: 'dashed', borderColor: 'rgba(8,9,26,0.2)' },
  notch: { position: 'absolute', bottom: 34, width: 24, height: 24, borderRadius: 12, backgroundColor: C.ink },
});
