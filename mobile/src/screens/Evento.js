import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Linking, Pressable, ScrollView, Share, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { C } from '../theme';
import { BASE, call, img } from '../api';
import { useApp } from '../store';
import { payOrder } from '../pay';
import { Btn, buzz, IconBtn, Loading, Pic, Shade, T, Tag, tap } from '../ui';
import { ArrowRight, CaretLeft, Clock, Heart, Lightning, MapPin, Minus, Plus, ShareNetwork, Sparkle, Star } from '../icons';
import { category, money, regularPrice, when } from '../format';

export default function Evento({ navigation, route }) {
  const slug = route.params?.slug;
  const ins = useSafeAreaInsets();
  const app = useApp();
  const { user, favorites, toggleFavorite, toast } = app;
  const [d, setD] = useState(null);
  const [error, setError] = useState(null);
  const [typeId, setTypeId] = useState(null);
  const [qty, setQty] = useState(1);
  const [seats, setSeats] = useState([]);
  const [addons, setAddons] = useState({});
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await call('/api/v2/events/' + encodeURIComponent(slug));
      setD(r);
      const firstOpen = r.ticketTypes.find(t => t.available > 0);
      setTypeId(id => id || firstOpen?.id || null);
    } catch (e) { setError(e.message); }
  }, [slug]);
  useEffect(() => { load(); }, [load]);

  const ev = d?.event || app.eventBySlug(slug);
  const types = d?.ticketTypes || [];
  const sel = types.find(t => t.id === typeId);
  const typeSeats = useMemo(() => {
    if (!d?.seats?.length || !sel) return [];
    const mine = d.seats.filter(s => s.section_name === sel.name);
    return mine;
  }, [d, sel]);
  const useSeats = typeSeats.length > 0;
  const count = useSeats ? seats.length : qty;
  const maxQty = Math.min(sel?.max_per_order || 8, sel?.available || 0, 8);
  const extras = (d?.addons || []).reduce((a, x) => a + (addons[x.id] || 0) * Number(x.price_minor), 0);
  const ticketsTotal = useSeats ? seats.reduce((a, id) => a + Number(typeSeats.find(s => s.id === id)?.price_minor || sel?.price_minor || 0), 0) : Number(sel?.price_minor || 0) * qty;
  const fees = Number(sel?.service_fee_minor || 0) * count;
  const total = ticketsTotal + extras + fees;
  const external = ev && ev.ticketing_mode !== 'tadaa';
  const fav = ev && favorites.has(ev.id);

  useEffect(() => { setSeats([]); setQty(1); }, [typeId]);

  const buy = async () => {
    if (!user) return navigation.navigate('Login', { why: 'Entra para comprar tus boletos.' });
    if (!sel) return toast('Elige una zona', 'err');
    if (useSeats && !seats.length) return toast('Elige tus asientos en el mapa', 'err');
    setBusy(true);
    try {
      const body = { ticketTypeId: sel.id, quantity: count, idempotencyKey: 'app' + Date.now() + Math.random().toString(36).slice(2, 10) };
      const ad = Object.entries(addons).filter(([, q]) => q > 0).map(([id, quantity]) => ({ id, quantity }));
      if (ad.length) body.addons = ad;
      if (useSeats) body.seatIds = seats;
      const o = await call('/api/v2/orders', 'POST', body);
      const r = await payOrder(o.orderId);
      if (!r.paid) { toast(r.pending ? 'Estamos esperando la confirmación de Clip. Te avisamos en cuanto llegue.' : 'El pago no se completó.', r.pending ? 'ok' : 'err'); return; }
      buzz('success');
      const list = await app.loadTickets();
      app.loadAccount();
      setSeats([]); setAddons({});
      const golden = (list || []).find(t => t.golden && !t.golden_revealed_at);
      const mine = (list || []).filter(t => t.event_id === ev.id).sort((a, b) => new Date(b.created_at) - new Date(a.created_at))[0];
      if (golden) navigation.navigate('Golden', { id: golden.id });
      else if (mine) { toast(external ? '¡Listo! Tu pase ya está en tu Wallet' : '¡Listo! Este es tu boleto'); navigation.navigate('Pase', { id: mine.id }); }
      else { toast('¡Listo! Tu boleto ya está en Mi Wallet'); navigation.navigate('Tabs', { screen: 'WalletTab', params: { tab: 'all' } }); }
    } catch (e) {
      if (e.status === 403 || /membres|convenio|acceso/i.test(e.message)) {
        toast(e.message, 'err');
        navigation.navigate('Membresia');
      } else toast(e.message || 'No se pudo completar la compra', 'err');
      load();
    } finally { setBusy(false); }
  };

  if (error && !ev) return <View style={{ flex: 1, backgroundColor: C.blue, paddingTop: ins.top + 60, padding: 24, gap: 16 }}><T f="d8" s={24} c={C.white}>{error}</T><Btn title="Regresar" onPress={() => navigation.goBack()} /></View>;
  if (!ev) return <View style={{ flex: 1, backgroundColor: C.blue }}><Loading dark /></View>;

  const meta = ev.metadata || {};
  const facts = [meta.duration && [Clock, meta.duration], meta.rating && [Sparkle, meta.rating], meta.tadaa_rating && [Star, meta.tadaa_rating + ' en TADAA!']].filter(Boolean);
  const cast = Array.isArray(meta.cast) ? meta.cast : [];
  const label = !user ? 'Entrar y comprar' : external ? 'Solicitar boletos' : 'Pagar';

  return (
    <View style={{ flex: 1, backgroundColor: C.blue }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 150 }}>
        <Pic uri={ev.hero_url || ev.poster_url} style={{ height: 460 }}>
          <Shade from={0.4} to={1} />
          <View style={[st.topBar, { top: ins.top + 8 }]}>
            <IconBtn icon={CaretLeft} label="Regresar" bg="rgba(8,9,26,0.5)" onPress={() => navigation.goBack()} />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <IconBtn icon={Heart} weight={fav ? 'fill' : 'bold'} color={fav ? C.lime : C.white} label={fav ? 'Quitar de favoritos' : 'Guardar en favoritos'} bg="rgba(8,9,26,0.5)"
                onPress={() => user ? toggleFavorite(ev.id) : navigation.navigate('Login', { why: 'Entra para guardar tus favoritos.' })} />
              <IconBtn icon={ShareNetwork} label="Compartir" bg="rgba(8,9,26,0.5)" onPress={() => Share.share({ message: `${ev.title} en TADAA! ${BASE}/#evento/${ev.slug}` })} />
            </View>
          </View>
          <View style={st.heroInfo}>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              {meta.now_enabled ? <Tag text="NOW!" bg={C.pink} fg={C.white} /> : null}
              <Tag text={category(ev).toUpperCase()} />
            </View>
            <T f="d9" s={38} c={C.white} lh={40} style={{ letterSpacing: -1 }}>{ev.title}</T>
            <T f="b6" s={14} c="#D9E0FF">{[ev.venue, ev.starts_at ? when(ev.starts_at) : meta.hours].filter(Boolean).join(' · ')}</T>
          </View>
        </Pic>

        {facts.length ? (
          <View style={st.facts}>
            {facts.map(([I, t]) => <View key={t} style={st.fact}><I size={15} color={C.lime} weight="bold" /><T f="b7" s={12} c={C.white}>{t}</T></View>)}
          </View>
        ) : null}

        <View style={st.card}>
          <T f="d8" s={22}>{external ? 'Solicita tus boletos' : 'Elige tu zona'}</T>
          {external ? <T s={13} c={C.gray}>Este evento se vende en una boletera externa. Apartas con TADAA! y te entregamos el boleto final en tu Wallet.</T> : null}
          {!d ? <Loading /> : types.length ? types.map(t => {
            const on = t.id === typeId, sold = t.available <= 0, reg = regularPrice(t);
            const pct = reg > Number(t.price_minor) ? Math.round(100 * (1 - Number(t.price_minor) / reg)) : 0;
            return (
              <Pressable key={t.id} disabled={sold} onPress={() => { tap(); setTypeId(t.id); }} accessibilityRole="radio" accessibilityState={{ selected: on, disabled: sold }}
                style={[st.zone, on && st.zoneOn, sold && { opacity: 0.45 }]}>
                <View style={{ flex: 1, gap: 2 }}>
                  <T f="b8" s={16} c={on ? C.white : C.ink}>{t.name}</T>
                  {reg > Number(t.price_minor) ? <T s={12} c={on ? '#B9C7FF' : C.gray} style={{ textDecorationLine: 'line-through' }}>{money(reg)}</T> : null}
                  {sold ? <T f="b7" s={12} c={C.red}>Agotado</T> : t.available < 20 ? <T f="b7" s={12} c={on ? C.lime : C.orange}>Quedan {t.available}</T> : null}
                </View>
                <T f="d8" s={20} c={on ? C.white : C.ink}>{money(t.price_minor)}</T>
                {pct ? <Tag text={`-${pct}%`} bg={on ? C.lime : C.ink} fg={on ? C.ink : C.lime} /> : null}
              </Pressable>
            );
          }) : <T s={14} c={C.gray}>La venta aún no está abierta.</T>}

          {sel && !useSeats ? (
            <View style={st.qtyRow}>
              <View style={{ flex: 1 }}><T f="b8" s={15}>Boletos</T><T s={12} c={C.gray}>Hasta {maxQty} por compra</T></View>
              <Stepper value={qty} min={1} max={Math.max(1, maxQty)} onChange={setQty} />
            </View>
          ) : null}
        </View>

        {useSeats ? <SeatMap seats={typeSeats} selected={seats} max={Math.min(8, sel?.max_per_order || 8)} onChange={setSeats} /> : null}

        {d?.addons?.length ? (
          <View style={[st.card, { gap: 10 }]}>
            <T f="d8" s={20}>Agrega a tu plan</T>
            {d.addons.map(a => {
              const q = addons[a.id] || 0, max = Math.min(a.max_per_order || 4, a.available);
              return (
                <View key={a.id} style={[st.addon, q && { borderColor: C.blue }]}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <T f="b8" s={15}>{a.title}</T>
                    {a.description ? <T s={12} c={C.gray}>{a.description}</T> : null}
                    <T f="b7" s={13} c={C.blue}>{money(a.price_minor)} c/u</T>
                  </View>
                  <Stepper value={q} min={0} max={max} onChange={v => setAddons(s => ({ ...s, [a.id]: v }))} small />
                </View>
              );
            })}
          </View>
        ) : null}

        {d?.golden?.enabled ? (
          <View style={st.golden}>
            <Sparkle size={22} color={C.ink} weight="fill" />
            <View style={{ flex: 1, gap: 2 }}>
              <T f="b8" s={15}>Golden Ticket en esta función</T>
              <T s={13}>1 de cada {d.golden.odds} boletos sale dorado: {d.golden.benefit_title}.</T>
            </View>
          </View>
        ) : null}

        {meta.now_enabled ? (
          <Pressable onPress={() => navigation.navigate('Tabs', { screen: 'NowTab' })} style={st.nowInfo}>
            <Lightning size={20} color={C.white} weight="fill" />
            <T f="b7" s={14} c={C.white} style={{ flex: 1 }}>Este evento tiene Now!: boletos de último minuto para inscritos.</T>
            <ArrowRight size={18} color={C.white} weight="bold" />
          </Pressable>
        ) : null}

        <View style={st.dark}>
          {ev.description ? <><T f="d8" s={20} c={C.white}>Sinopsis</T><T s={15} c="#D9E0FF" style={{ marginTop: 8 }}>{ev.description}</T></> : null}
          {cast.length ? (
            <>
              <T f="d8" s={20} c={C.white} style={{ marginTop: 22 }}>Elenco</T>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 14, paddingTop: 12 }}>
                {cast.map(p => (
                  <View key={p.name} style={{ width: 96, gap: 6 }}>
                    <View style={st.castPic}>{p.photo ? <Image source={{ uri: img(p.photo) }} style={StyleSheet.absoluteFill} contentFit="cover" /> : <T f="d8" s={28} c={C.ink}>{p.name[0]}</T>}</View>
                    <T f="b7" s={12} c={C.white} numberOfLines={2}>{p.name}</T>
                    <T s={11} c={C.muted} numberOfLines={1}>{p.role}</T>
                  </View>
                ))}
              </ScrollView>
            </>
          ) : null}
          {ev.venue ? (
            <Pressable onPress={() => ev.maps_url && Linking.openURL(ev.maps_url)} style={st.place} accessibilityRole="link">
              <MapPin size={22} color={C.lime} weight="fill" />
              <View style={{ flex: 1 }}>
                <T f="b8" s={15} c={C.white}>{ev.venue}</T>
                <T s={13} c={C.muted}>{meta.address || 'Abrir en mapas'}</T>
              </View>
              <ArrowRight size={18} color={C.white} weight="bold" />
            </Pressable>
          ) : null}
        </View>
      </ScrollView>

      <View style={[st.bar, { paddingBottom: ins.bottom + 12 }]}>
        <View style={{ flex: 1 }}>
          <T s={12} c={C.muted}>{count} {count === 1 ? 'boleto' : 'boletos'}{extras ? ' + extras' : ''}</T>
          <T f="d8" s={24} c={C.white}>{money(total)}</T>
        </View>
        <Btn title={label} right={ArrowRight} onPress={buy} loading={busy} disabled={!sel || (useSeats && !seats.length && !!user)} style={{ paddingHorizontal: 26 }} />
      </View>
    </View>
  );
}

export function Stepper({ value, min, max, onChange, small, dark }) {
  const sz = small ? 36 : 44;
  const b = (on, icon, next, label) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={!on} onPress={() => { tap(); onChange(next); }}
      style={{ width: sz, height: sz, borderRadius: sz / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: icon === 'plus' ? (dark ? C.lime : C.ink) : dark ? 'rgba(255,255,255,0.1)' : C.paper, opacity: on ? 1 : 0.35 }}>
      {icon === 'plus' ? <Plus size={18} color={dark ? C.ink : C.white} weight="bold" /> : <Minus size={18} color={dark ? C.white : C.ink} weight="bold" />}
    </Pressable>
  );
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      {b(value > min, 'minus', value - 1, 'Quitar uno')}
      <T f="d8" s={small ? 17 : 20} c={dark ? C.white : C.ink} style={{ minWidth: 18, textAlign: 'center' }}>{value}</T>
      {b(value < max, 'plus', value + 1, 'Agregar uno')}
    </View>
  );
}

function SeatMap({ seats, selected, max, onChange }) {
  const rows = useMemo(() => {
    const m = new Map();
    for (const s of seats) { const k = s.row_label || '—'; if (!m.has(k)) m.set(k, []); m.get(k).push(s); }
    return [...m.entries()].map(([r, list]) => [r, list.sort((a, b) => String(a.seat_label).localeCompare(String(b.seat_label), undefined, { numeric: true }))]);
  }, [seats]);
  const toggle = id => {
    tap();
    if (selected.includes(id)) onChange(selected.filter(x => x !== id));
    else if (selected.length < max) onChange([...selected, id]);
  };
  return (
    <View style={[st.card, { gap: 12 }]}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <T f="d8" s={20}>Elige tus asientos</T>
        <T f="b7" s={13} c={C.blue}>{selected.length}/{max}</T>
      </View>
      <View style={st.stage}><T f="b8" s={11} c={C.white}>ESCENARIO</T></View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingVertical: 4 }}>
        <View style={{ gap: 6 }}>
          {rows.map(([r, list]) => (
            <View key={r} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <T f="b8" s={12} c={C.gray} style={{ width: 18 }}>{r}</T>
              {list.map(s => {
                const on = selected.includes(s.id);
                return (
                  <Pressable key={s.id} onPress={() => toggle(s.id)} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={`Fila ${r} asiento ${s.seat_label}`}
                    style={[st.seat, on && { backgroundColor: C.blue, borderColor: C.blue }]}>
                    <T f="b7" s={10} c={on ? C.white : C.ink}>{s.seat_label}</T>
                  </Pressable>
                );
              })}
            </View>
          ))}
        </View>
      </ScrollView>
      <T s={12} c={C.gray}>Toca un asiento para apartarlo. Se apartan por 15 minutos mientras pagas.</T>
    </View>
  );
}

const st = StyleSheet.create({
  topBar: { position: 'absolute', left: 16, right: 16, flexDirection: 'row', justifyContent: 'space-between' },
  heroInfo: { position: 'absolute', left: 20, right: 20, bottom: 24, gap: 8 },
  facts: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 20, marginTop: 6 },
  fact: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(8,9,26,0.35)', borderRadius: 99, paddingHorizontal: 12, paddingVertical: 8 },
  card: { backgroundColor: C.white, borderRadius: 28, padding: 18, marginHorizontal: 16, marginTop: 16, gap: 10 },
  zone: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 20, borderWidth: 1.5, borderColor: C.border, paddingHorizontal: 16, paddingVertical: 14 },
  zoneOn: { backgroundColor: C.blue, borderColor: C.blue },
  qtyRow: { flexDirection: 'row', alignItems: 'center', borderTopWidth: 1.5, borderStyle: 'dashed', borderColor: C.border, paddingTop: 14, marginTop: 4 },
  addon: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 20, borderWidth: 1.5, borderColor: C.border, padding: 14 },
  golden: { marginHorizontal: 16, marginTop: 16, backgroundColor: C.gold, borderRadius: 24, padding: 16, flexDirection: 'row', gap: 12, alignItems: 'center' },
  nowInfo: { marginHorizontal: 16, marginTop: 12, backgroundColor: C.pink, borderRadius: 24, padding: 16, flexDirection: 'row', gap: 12, alignItems: 'center' },
  dark: { margin: 16, backgroundColor: 'rgba(8,9,26,0.35)', borderRadius: 28, padding: 20 },
  castPic: { width: 96, height: 112, borderRadius: 18, backgroundColor: C.lime, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  place: { marginTop: 22, flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: 'rgba(255,255,255,0.06)', borderRadius: 20, padding: 14 },
  bar: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: C.ink, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 20, paddingTop: 14, flexDirection: 'row', alignItems: 'center', gap: 14 },
  stage: { alignSelf: 'center', backgroundColor: C.ink, borderRadius: 99, paddingHorizontal: 40, paddingVertical: 6 },
  seat: { width: 30, height: 30, borderRadius: 9, borderWidth: 1.5, borderColor: C.border, alignItems: 'center', justifyContent: 'center', backgroundColor: C.paper },
});
