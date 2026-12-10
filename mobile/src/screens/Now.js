import React, { useEffect, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C } from '../theme';
import { call } from '../api';
import { useApp } from '../store';
import { payOrder } from '../pay';
import { Btn, buzz, Empty, Pic, Shade, T, Tag, tap } from '../ui';
import { Check, Lightning, Timer, Users } from '../icons';
import { clock, money, when } from '../format';

export default function Now({ navigation }) {
  const ins = useSafeAreaInsets();
  const app = useApp();
  const { now, user, member, loadNow, toast } = app;
  const [tick, setTick] = useState(Date.now());
  const [refreshing, setRefreshing] = useState(false);
  useEffect(() => { const t = setInterval(() => setTick(Date.now()), 1000); return () => clearInterval(t); }, []);
  useEffect(() => { loadNow().catch(() => {}); }, []);

  const list = [...now.campaigns].sort((a, b) => (a.state === 'open' ? 0 : 1) - (b.state === 'open' ? 0 : 1) || new Date(a.opens_at) - new Date(b.opens_at));
  const serverNow = tick + now.offset;
  const refresh = async () => { setRefreshing(true); await loadNow().catch(() => {}); setRefreshing(false); };

  return (
    <View style={{ flex: 1, backgroundColor: C.ink }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 130 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={C.white} />}>
        <LinearGradient colors={[C.pink, C.orange]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[st.head, { paddingTop: ins.top + 14 }]}>
          <View style={st.pill}><Lightning size={13} color={C.lime} weight="fill" /><T f="b8" s={11} c={C.white}>ÚLTIMO MINUTO</T></View>
          <T f="d9" s={112} c={C.white} lh={112} style={{ fontStyle: 'italic', letterSpacing: -6, marginTop: 6 }}>NOW!</T>
          <T f="b7" s={15} c={C.ink}>Boletos de tercera llamada a precio de remate. Te inscribes antes; cuando abre, los primeros en pagar se los llevan.</T>
        </LinearGradient>

        {!list.length ? (
          <Empty dark icon={Lightning} title="Sin Now! por ahora" text="Te avisamos cuando abra el próximo. Activa las notificaciones para enterarte primero." action="Ver cartelera" onAction={() => navigation.navigate('Tabs', { screen: 'CarteleraTab' })} />
        ) : list.map(c => <NowCard key={c.id} c={c} serverNow={serverNow} navigation={navigation} app={app} />)}

        {!user ? (
          <View style={{ padding: 20 }}>
            <Btn title="Entrar para inscribirme" onPress={() => navigation.navigate('Login', { why: 'Now! es para miembros TADAA!.' })} />
          </View>
        ) : !member ? (
          <View style={st.memberNote}>
            <T f="b8" s={15} c={C.white}>Now! es para miembros</T>
            <T s={13} c={C.muted}>Con tu convenio o la membresía de $50 al mes te inscribes a todos los Now!.</T>
            <Btn title="Ver membresía" small onPress={() => navigation.navigate('Membresia')} style={{ alignSelf: 'flex-start', marginTop: 6 }} />
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

function NowCard({ c, serverNow, navigation, app }) {
    const { user, member, loadNow, toast } = app;
    const [qty, setQty] = useState(1);
    const [busy, setBusy] = useState(false);
    const open = c.state === 'open';
    const ms = new Date(c.opens_at).getTime() - serverNow;
    const sold = c.quota ? Math.round((1 - (c.remaining ?? c.quota) / c.quota) * 100) : 0;
    const maxU = Math.min(c.max_per_user || 2, 2);

    const signup = async on => {
      if (!user) return navigation.navigate('Login', { why: 'Now! es para miembros TADAA!.' });
      setBusy(true);
      try { await call(`/api/v2/now/${c.id}/signup`, on ? 'POST' : 'DELETE'); buzz('success'); toast(on ? '¡Listo! Te avisamos cuando abra.' : 'Inscripción cancelada'); await loadNow(); }
      catch (e) { toast(e.message, 'err'); } finally { setBusy(false); }
    };
    const buy = async () => {
      setBusy(true);
      try {
        const o = await call('/api/v2/orders', 'POST', { ticketTypeId: c.ticket_type_id, quantity: qty, idempotencyKey: 'now' + Date.now() + Math.random().toString(36).slice(2, 10) });
        const r = await payOrder(o.orderId);
        if (!r.paid) return toast(r.pending ? 'Esperando confirmación de Clip.' : 'El pago no se completó.', r.pending ? 'ok' : 'err');
        buzz('success'); const list = await app.loadTickets(); toast('¡Lo lograste! Tu boleto Now! está en tu Wallet'); const mine = (list || []).filter(t => t.event_id === c.event_id).sort((a, b) => new Date(b.created_at) - new Date(a.created_at))[0]; mine ? navigation.navigate('Pase', { id: mine.id }) : navigation.navigate('Tabs', { screen: 'WalletTab' });
      } catch (e) { toast(e.message, 'err'); loadNow(); } finally { setBusy(false); }
    };

    return (
      <View style={st.card}>
        <Pic uri={c.hero_url || c.poster_url} style={{ height: 170 }} radius={24}>
          <Shade from={0.2} />
          <Tag text={open ? 'NOW! ABIERTO' : 'PRÓXIMO NOW!'} bg={open ? C.lime : 'rgba(8,9,26,0.75)'} fg={open ? C.ink : C.white} style={{ position: 'absolute', top: 12, left: 12 }} />
          <View style={{ position: 'absolute', left: 16, right: 16, bottom: 14 }}>
            <T f="d8" s={22} c={C.white} numberOfLines={2}>{c.title}</T>
            <T s={12} c="#D9E0FF">{[c.function_label || when(c.starts_at), c.venue].filter(Boolean).join(' · ')}</T>
          </View>
        </Pic>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 10, marginTop: 14 }}>
          <T f="d9" s={34} c={C.white}>{money(c.price_minor)}</T>
          {Number(c.regular_price_minor) > Number(c.price_minor) ? <T s={15} c={C.muted} style={{ textDecorationLine: 'line-through', marginBottom: 6 }}>{money(c.regular_price_minor)}</T> : null}
          <View style={{ flex: 1 }} />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: 8 }}><Users size={14} color={C.muted} /><T f="b7" s={12} c={C.muted}>{c.signups} inscritos</T></View>
        </View>

        {open ? (
          <>
            <View style={st.bar}><View style={[st.barFill, { width: `${Math.max(4, sold)}%` }]} /></View>
            <T f="b7" s={12} c={C.muted} style={{ marginTop: 6 }}>Quedan {c.remaining ?? c.quota} de {c.quota} · {sold}% vendido</T>
            {c.signed ? (
              <>
                <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
                  {[1, 2].filter(n => n <= maxU).map(n => (
                    <Pressable key={n} onPress={() => { tap(); setQty(n); }} style={[st.opt, qty === n && st.optOn]} accessibilityRole="radio" accessibilityState={{ selected: qty === n }}>
                      <T f="d8" s={22} c={C.white}>{n}</T>
                      <T s={12} c={C.muted}>{n === 1 ? 'Para ir por tu cuenta' : 'Para ir acompañado'}</T>
                    </Pressable>
                  ))}
                </View>
                <Btn title={`Pagar ${money(Number(c.price_minor) * qty)}`} onPress={buy} loading={busy} style={{ marginTop: 14 }} />
              </>
            ) : <T s={13} c={C.muted} style={{ marginTop: 12 }}>La venta ya abrió solo para quienes se inscribieron antes.</T>}
          </>
        ) : (
          <>
            <View style={st.clock}>
              <Timer size={18} color={C.lime} weight="bold" />
              <T f="b7" s={13} c={C.muted}>Abre en</T>
              <T f="d8" s={20} c={C.white} style={{ fontVariant: ['tabular-nums'] }}>{clock(ms)}</T>
            </View>
            {c.signed ? (
              <View style={{ gap: 10, marginTop: 12 }}>
                <View style={st.signed}><Check size={16} color={C.ink} weight="bold" /><T f="b8" s={13} c={C.ink}>Estás inscrito. Te avisamos cuando abra.</T></View>
                <Btn title="Cancelar inscripción" kind="ghost" small onPress={() => signup(false)} loading={busy} />
              </View>
            ) : <Btn title="Inscribirme" icon={Lightning} onPress={() => signup(true)} loading={busy} disabled={!!user && !member} style={{ marginTop: 12 }} />}
          </>
        )}
      </View>
    );
}

const st = StyleSheet.create({
  head: { paddingHorizontal: 20, paddingBottom: 26, borderBottomLeftRadius: 34, borderBottomRightRadius: 34 },
  pill: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: C.ink, borderRadius: 99, paddingHorizontal: 12, paddingVertical: 7 },
  card: { marginHorizontal: 16, marginTop: 18, backgroundColor: C.surf, borderRadius: 30, padding: 12, paddingBottom: 18 },
  bar: { height: 10, borderRadius: 5, backgroundColor: 'rgba(255,255,255,0.08)', overflow: 'hidden', marginTop: 12 },
  barFill: { height: 10, borderRadius: 5, backgroundColor: C.pink },
  opt: { flex: 1, borderRadius: 20, borderWidth: 2, borderColor: 'rgba(255,255,255,0.12)', padding: 14, gap: 2 },
  optOn: { borderColor: C.orange, backgroundColor: 'rgba(255,61,139,0.16)' },
  clock: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12, backgroundColor: 'rgba(255,255,255,0.05)', borderRadius: 18, padding: 14 },
  signed: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: C.lime, borderRadius: 16, padding: 12 },
  memberNote: { margin: 16, backgroundColor: C.surf, borderRadius: 24, padding: 18, gap: 4 },
});
