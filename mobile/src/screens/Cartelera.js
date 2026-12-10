import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, SectionList, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C } from '../theme';
import { useApp } from '../store';
import { Chip, Empty, Field, Pic, Shade, T, Tag, tap } from '../ui';
import { MagnifyingGlass, X } from '../icons';
import { category, money } from '../format';

const DAYS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const MONTHS = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC'];
const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export default function Cartelera({ navigation, route }) {
  const ins = useSafeAreaInsets();
  const { events, loadCatalog } = useApp();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('Todo');
  const [refreshing, setRefreshing] = useState(false);
  const input = useRef(null);

  useEffect(() => { if (route.params?.focus) setTimeout(() => input.current?.focus(), 250); }, [route.params?.focus]);
  useEffect(() => { if (route.params?.cat) setCat(route.params.cat); }, [route.params?.cat]);

  const cats = useMemo(() => ['Todo', ...new Set(events.map(category))], [events]);
  const sections = useMemo(() => {
    const term = norm(q);
    const list = events.filter(e => (cat === 'Todo' || category(e) === cat) && (!term || norm([e.title, e.venue, category(e), e.description].join(' ')).includes(term)));
    const dated = list.filter(e => e.starts_at).sort((a, b) => new Date(a.starts_at) - new Date(b.starts_at));
    const groups = new Map();
    for (const e of dated) {
      const d = new Date(e.starts_at), k = d.toDateString();
      if (!groups.has(k)) groups.set(k, { key: k, d, data: [] });
      groups.get(k).data.push(e);
    }
    const out = [...groups.values()];
    const open = list.filter(e => !e.starts_at);
    if (open.length) out.push({ key: 'any', d: null, data: open });
    return out;
  }, [events, q, cat]);

  const refresh = async () => { setRefreshing(true); await loadCatalog().catch(() => {}); setRefreshing(false); };

  return (
    <View style={{ flex: 1, backgroundColor: C.paper, paddingTop: ins.top + 12 }}>
      <View style={{ paddingHorizontal: 20, gap: 14 }}>
        <T f="d9" s={36} style={{ letterSpacing: -1 }}>Cartelera</T>
        <Field inputRef={input} value={q} onChangeText={setQ} placeholder="Busca evento, artista o recinto" returnKeyType="search" autoCorrect={false}
          right={q ? <Pressable hitSlop={10} accessibilityLabel="Borrar búsqueda" onPress={() => setQ('')}><X size={18} color={C.gray} weight="bold" /></Pressable> : <MagnifyingGlass size={19} color={C.gray} weight="bold" />} />
      </View>
      <View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, paddingVertical: 14, gap: 8 }}>
          {cats.map(c => <Chip key={c} label={c} on={c === cat} onPress={() => setCat(c)} />)}
        </ScrollView>
      </View>
      <SectionList
        sections={sections}
        keyExtractor={e => e.id}
        stickySectionHeadersEnabled={false}
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 130 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={C.blue} />}
        keyboardDismissMode="on-drag"
        ListEmptyComponent={<Empty icon={MagnifyingGlass} title="Sin resultados" text="Prueba con otra palabra o categoría." />}
        renderSectionHeader={({ section }) => (
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8, marginTop: 10, marginBottom: 10 }}>
            {section.d ? (<>
              <T f="d9" s={26}>{section.d.getDate()}</T>
              <T f="b8" s={13} c={C.gray}>{DAYS[section.d.getDay()]} · {MONTHS[section.d.getMonth()]}</T>
            </>) : <T f="d8" s={20}>Cualquier día</T>}
          </View>
        )}
        renderItem={({ item }) => <BigCard ev={item} onPress={() => navigation.navigate('Evento', { slug: item.slug })} />}
      />
    </View>
  );
}

function BigCard({ ev, onPress }) {
  const d = ev.starts_at ? new Date(ev.starts_at) : null;
  return (
    <Pressable onPress={() => { tap(); onPress(); }} accessibilityRole="button" accessibilityLabel={ev.title}
      style={({ pressed }) => ({ marginBottom: 14, transform: [{ scale: pressed ? 0.98 : 1 }] })}>
      <Pic uri={ev.hero_url || ev.poster_url} style={{ height: 230 }} radius={28}>
        <Shade from={0.3} />
        <View style={st.tags}>
          {ev.from_price_minor ? <Tag text={'Desde ' + money(ev.from_price_minor)} /> : <View />}
          <Tag text={category(ev).toUpperCase()} bg="rgba(8,9,26,0.72)" fg={C.white} />
        </View>
        <View style={st.bottom}>
          <T f="d8" s={24} c={C.white} numberOfLines={2}>{ev.title}</T>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}>
            <T s={13} c="#D9E0FF" numberOfLines={1} style={{ flex: 1 }}>{ev.venue || ''}</T>
            {d ? <T f="b8" s={13} c={C.white}>{d.getHours()}:{String(d.getMinutes()).padStart(2, '0')}</T> : <T f="b8" s={13} c={C.lime}>Elige tu día</T>}
          </View>
        </View>
      </Pic>
    </Pressable>
  );
}

const st = StyleSheet.create({
  tags: { position: 'absolute', top: 14, left: 14, right: 14, flexDirection: 'row', justifyContent: 'space-between' },
  bottom: { position: 'absolute', left: 18, right: 18, bottom: 16, gap: 4 },
});
