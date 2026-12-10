import React, { useCallback, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { C } from '../theme';
import { call } from '../api';
import { useApp } from '../store';
import { Empty, IconBtn, T, tap } from '../ui';
import { Bell, CaretLeft, Check, Confetti, CrownSimple, Gift, Lightning, Ticket, Users } from '../icons';
import { ago } from '../format';
import { openPath } from '../links';

const ICON = { golden_ticket: Gift, now_open: Lightning, payment_confirmed: Ticket, ticket_final: Ticket, membership_granted: CrownSimple, org_invite: Users, cashback_pending: Confetti };

export default function Avisos({ navigation }) {
  const ins = useSafeAreaInsets();
  const { notif, loadNotif, toast } = useApp();
  const [refreshing, setRefreshing] = useState(false);
  useFocusEffect(useCallback(() => { loadNotif().catch(() => {}); }, []));

  const read = async id => { try { await call('/api/v2/notifications/read', 'POST', id ? { id } : {}); loadNotif(); } catch (e) { toast(e.message, 'err'); } };

  return (
    <View style={{ flex: 1, backgroundColor: C.paper, paddingTop: ins.top + 8 }}>
      <View style={st.head}>
        <IconBtn icon={CaretLeft} label="Regresar" bg={C.white} color={C.ink} onPress={() => navigation.goBack()} />
        <T f="d9" s={28} style={{ flex: 1 }}>Avisos</T>
        {notif.unread ? <Pressable onPress={() => read()} hitSlop={10} style={st.all}><Check size={14} color={C.blue} weight="bold" /><T f="b7" s={13} c={C.blue}>Marcar todo</T></Pressable> : null}
      </View>
      <FlatList
        data={notif.notifications}
        keyExtractor={n => n.id}
        contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: ins.bottom + 30 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await loadNotif().catch(() => {}); setRefreshing(false); }} tintColor={C.blue} />}
        ListEmptyComponent={<Empty icon={Bell} title="Sin avisos" text="Aquí te contamos cuando abra un Now!, llegue tu boleto final o te salga un Golden Ticket." />}
        renderItem={({ item: n }) => {
          const I = ICON[n.kind] || Bell, unread = !n.read_at;
          return (
            <Pressable onPress={() => { tap(); if (unread) read(n.id); if (n.action_url) openPath(navigation, n.action_url); }} accessibilityRole="button"
              style={({ pressed }) => [st.item, unread && st.unread, pressed && { opacity: 0.7 }]}>
              <View style={[st.icon, unread && { backgroundColor: C.lime }]}><I size={20} color={C.ink} weight="bold" /></View>
              <View style={{ flex: 1, gap: 2 }}>
                <T f="b8" s={15}>{n.title}</T>
                {n.message ? <T s={13} c={C.gray}>{n.message}</T> : null}
                <T f="b6" s={11} c="#8A91A8">{ago(n.created_at)}</T>
              </View>
              {unread ? <View style={st.dot} /> : null}
            </Pressable>
          );
        }}
      />
    </View>
  );
}

const st = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16 },
  all: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  item: { flexDirection: 'row', gap: 12, backgroundColor: C.white, borderRadius: 22, padding: 14, alignItems: 'flex-start' },
  unread: { borderWidth: 2, borderColor: C.blue },
  icon: { width: 42, height: 42, borderRadius: 21, backgroundColor: C.paper, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: C.blue, marginTop: 6 },
});
