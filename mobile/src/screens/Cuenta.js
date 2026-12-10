import React, { useCallback, useEffect, useState } from 'react';
import { KeyboardAvoidingView, Linking, Modal, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import { C } from '../theme';
import { BASE, call } from '../api';
import { useApp } from '../store';
import { payOrder } from '../pay';
import { pushEnabled, registerPush, unregisterPush } from '../push';
import { Avatar, BlueTop, Btn, buzz, Empty, Field, Loading, Segmented, T, Tag, tap } from '../ui';
import { Bell, Camera, CaretRight, CrownSimple, Lifebuoy, LockSimple, Scan, ShieldCheck, SignOut, Trash, User } from '../icons';
import { dayMonth, money2 } from '../format';

const LEVELS = [[0, 'Curioso', 'Tarifas de convenio y Now!'], [300, 'Fan', 'Badges y acceso a Golden'], [900, 'Habitual', 'Now! anticipado y más oportunidades Golden'], [2000, 'Leyenda', 'Preestrenos y atención prioritaria'], [4000, 'Ícono TADAA!', 'Experiencias exclusivas']];
const BADGES = [['primer_plan', 'Primer plan', C.lime, 'Tu primer plan'], ['habitual', 'Siempre llega', C.orange, '3 asistencias'], ['explorador', 'Explorador', '#B9C7FF', '3 categorías'], ['socio', 'Socio fiel', '#FFE9A8', '3 meses de membresía'], ['now', 'Reflejos Now!', C.pink, 'Gana un Now!'], ['golden', 'Golden', C.gold, 'Recibe un Golden']];

export default function Cuenta({ navigation, route }) {
  const app = useApp();
  const { user, account, notif, loadAccount, loadMe, toast } = app;
  const [tab, setTab] = useState(route.params?.tab || 'resumen');
  const [pf, setPf] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [staff, setStaff] = useState([]);

  useEffect(() => { if (route.params?.tab) setTab(route.params.tab); }, [route.params?.tab]);
  const loadProfile = useCallback(async () => { try { setPf(await call('/api/v2/me/profile')); } catch (e) { toast(e.message, 'err'); } }, []);
  useFocusEffect(useCallback(() => {
    if (!user) return;
    loadProfile(); loadAccount().catch(() => {});
    call('/api/v2/staff/me').then(d => setStaff(d.organizations || [])).catch(() => setStaff([]));
  }, [user]));

  if (!user) return (
    <View style={{ flex: 1, backgroundColor: C.paper, justifyContent: 'center' }}>
      <Empty icon={User} title="Tu cuenta TADAA!" text="Entra para ver tu nivel, tu membresía y tus datos." action="Entrar" onAction={() => navigation.navigate('Login')} />
    </View>
  );

  const lv = account?.level;
  const stats = account?.stats || {};
  const nextLv = LEVELS.find(l => l[0] > (lv?.xp || 0));

  const changePhoto = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return toast('Permite el acceso a tus fotos para cambiar tu imagen.', 'err');
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 1 });
    if (r.canceled) return;
    try {
      const out = await ImageManipulator.manipulateAsync(r.assets[0].uri, [{ resize: { width: 320, height: 320 } }], { compress: 0.82, format: ImageManipulator.SaveFormat.JPEG, base64: true });
      const d = await call('/api/v2/me/avatar', 'PUT', { dataUrl: 'data:image/jpeg;base64,' + out.base64 });
      app.setUser({ avatar_url: d.avatarUrl });
      buzz('success'); toast('Foto actualizada');
    } catch (e) { toast(e.message || 'No pudimos subir la foto', 'err'); }
  };

  const refresh = async () => { setRefreshing(true); await Promise.allSettled([loadProfile(), loadAccount(), loadMe()]); setRefreshing(false); };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.paper }} contentContainerStyle={{ paddingBottom: 130 }} keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={C.white} />}>
      <BlueTop style={{ paddingHorizontal: 20, paddingBottom: 24, alignItems: 'center' }}>
        <Pressable onPress={changePhoto} accessibilityRole="button" accessibilityLabel="Cambiar foto de perfil" style={{ marginTop: 6 }}>
          <Avatar user={user} size={104} ring />
          <View style={st.cam}><Camera size={16} color={C.lime} weight="bold" /></View>
        </Pressable>
        {lv ? <Tag text={'Nivel ' + lv.name} style={{ alignSelf: 'center', marginTop: 12 }} /> : null}
        <T f="d9" s={30} c={C.white} center style={{ marginTop: 8, letterSpacing: -0.5 }}>{user.full_name || user.email}</T>
        <T s={13} c="#D9E0FF" center>{nextLv && lv ? `${nextLv[0] - lv.xp} XP para subir a ${nextLv[1]}` : user.email}</T>
        {lv ? <View style={st.xp}><View style={[st.xpFill, { width: `${Math.max(4, lv.progress || 0)}%` }]} /></View> : null}
        <View style={st.stats}>
          {[[stats.tickets ?? '—', 'Planes'], [lv?.xp ?? '—', 'XP'], [stats.golden ?? '—', 'Golden']].map(([v, l]) => (
            <View key={l} style={{ flex: 1, alignItems: 'center' }}><T f="d8" s={24} c={l === 'Golden' ? C.lime : C.white}>{v}</T><T s={12} c="#D9E0FF">{l}</T></View>
          ))}
        </View>
      </BlueTop>

      <View style={{ paddingHorizontal: 16, marginTop: 16 }}>
        <Segmented value={tab} onChange={setTab} items={[['resumen', 'Resumen'], ['membresia', 'Membresía'], ['config', 'Configuración']]} />
      </View>

      {tab === 'resumen' ? (
        <View style={{ padding: 16, gap: 14 }}>
          <View style={st.card}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
              <T f="d8" s={20}>Badges</T>
              <T f="b7" s={13} c={C.gray}>{account?.badges?.length || 0} / {BADGES.length}</T>
            </View>
            <View style={st.badges}>
              {BADGES.map(([k, title, color, how]) => {
                const on = account?.badges?.some(b => b.key === k);
                return (
                  <View key={k} style={st.badge} accessible accessibilityLabel={`${title}: ${on ? 'conseguido' : how}`}>
                    <View style={[st.badgeIcon, { backgroundColor: on ? color : C.paper }]}>
                      {on ? <CrownSimple size={24} color={C.ink} weight="fill" /> : <LockSimple size={20} color="#9AA1B8" weight="bold" />}
                    </View>
                    <T f="b7" s={12} center numberOfLines={1}>{title}</T>
                    <T s={10} c={C.gray} center numberOfLines={1}>{on ? 'Conseguido' : how}</T>
                  </View>
                );
              })}
            </View>
          </View>

          <View style={st.card}>
            <T f="d8" s={20}>Niveles</T>
            {LEVELS.map(([xp, name, perk], i) => {
              const cur = lv && lv.level === i + 1, done = lv && lv.level > i + 1;
              return (
                <View key={name} style={[st.level, cur && { backgroundColor: C.blue, borderColor: C.blue }]}>
                  <View style={{ flex: 1 }}>
                    <T f="b8" s={15} c={cur ? C.white : C.ink}>{name}</T>
                    <T s={12} c={cur ? '#D9E0FF' : C.gray}>{perk}</T>
                  </View>
                  <Tag text={cur ? 'Tu nivel' : done ? 'Superado' : xp + ' XP'} bg={cur ? C.lime : done ? C.ink : C.paper} fg={cur ? C.ink : done ? C.white : C.gray} />
                </View>
              );
            })}
          </View>

          <View style={[st.card, { paddingVertical: 6 }]}>
            <Row icon={Bell} label="Avisos" sub={notif.unread ? `${notif.unread} sin leer` : 'Al día'} onPress={() => navigation.navigate('Avisos')} />
            {staff.length ? <Row icon={Scan} label="App de staff" sub="Escanea boletos en el acceso" onPress={() => navigation.navigate('Staff')} /> : null}
            <Row icon={Lifebuoy} label="Ayuda" sub="Escríbenos por correo" onPress={() => Linking.openURL('mailto:hola@tadaa.mx?subject=Ayuda%20con%20la%20app')} />
            <Row icon={ShieldCheck} label="Aviso de privacidad y términos" onPress={() => Linking.openURL(BASE + '/#privacidad')} />
            <Row icon={SignOut} label="Cerrar sesión" danger last onPress={async () => { await unregisterPush(); await app.signOut(); }} />
          </View>
        </View>
      ) : tab === 'membresia' ? (
        <MembershipPanel pf={pf} reload={loadProfile} navigation={navigation} />
      ) : (
        <ConfigPanel pf={pf} reload={loadProfile} />
      )}
    </ScrollView>
  );
}

function Row({ icon: I, label, sub, onPress, danger, last }) {
  return (
    <Pressable onPress={() => { tap(); onPress(); }} accessibilityRole="button" style={({ pressed }) => [st.row, !last && st.rowLine, pressed && { opacity: 0.6 }]}>
      <View style={[st.rowIcon, danger && { backgroundColor: '#FFE3E6' }]}><I size={19} color={danger ? '#B0122B' : C.blue} weight="bold" /></View>
      <View style={{ flex: 1 }}>
        <T f="b7" s={15} c={danger ? '#B0122B' : C.ink}>{label}</T>
        {sub ? <T s={12} c={C.gray}>{sub}</T> : null}
      </View>
      {!danger ? <CaretRight size={16} color={C.gray} weight="bold" /> : null}
    </Pressable>
  );
}

const PS = { paid: ['Pagado', C.lime], pending: ['Pendiente', '#FFE9A8'], pending_payment: ['Pendiente', '#FFE9A8'], failed: ['Rechazado', '#FFE3E6'], cancelled: ['Cancelado', C.paper], refunded: ['Reembolsado', '#E3E9FF'], expired: ['Vencido', C.paper] };

export function MembershipPanel({ pf, reload, navigation }) {
  const app = useApp();
  const [busy, setBusy] = useState(false);
  const [plan, setPlan] = useState(null);
  useEffect(() => { call('/api/v2/membership/plan').then(setPlan).catch(() => {}); }, []);
  if (!pf) return <Loading />;
  const m = pf.membership, pays = pf.payments || [];
  const price = plan?.quote?.priceMinor ?? plan?.priceMinor ?? m.priceMinor ?? 5000;

  const join = async () => {
    setBusy(true);
    try {
      const o = await call('/api/v2/membership/checkout', 'POST', {});
      const r = await payOrder(o.orderId);
      if (!r.paid) return app.toast(r.pending ? 'Esperando confirmación de Clip.' : 'El pago no se completó.', r.pending ? 'ok' : 'err');
      buzz('success'); app.toast('¡Bienvenido! Ya eres miembro TADAA!'); await Promise.allSettled([app.loadMe(), reload()]);
    } catch (e) { app.toast(e.message, 'err'); } finally { setBusy(false); }
  };
  const cancel = async () => {
    setBusy(true);
    try { await call('/api/v2/membership/cancel', 'POST', {}); app.toast('Tu membresía no se renovará'); reload(); }
    catch (e) { app.toast(e.message, 'err'); } finally { setBusy(false); }
  };

  let card;
  if (m.kind === 'company' || m.kind === 'company_pending') card = (
    <View style={[st.mem, { backgroundColor: C.ink }]}>
      <Tag text={m.kind === 'company' ? 'Convenio activo' : 'Convenio por confirmar'} />
      <T f="d9" s={28} c={C.white}>Por convenio con {m.company?.name}</T>
      <T s={14} c={C.muted}>{m.kind === 'company' ? 'Tu empresa cubre tu acceso: tarifas de convenio, Now! y Golden Tickets sin costo para ti. Tus compras son privadas; la empresa solo ve datos agregados.' : 'Tu empresa está confirmando tu número de colaborador. En cuanto lo apruebe, tu acceso queda activo.'}</T>
      <Facts dark items={[['Empresa', m.company?.name], ['Número de colaborador', m.company?.employeeCode || '—'], ['Costo para ti', '$0']]} />
    </View>
  );
  else if (m.kind === 'paid') card = (
    <View style={[st.mem, { backgroundColor: C.blue }]}>
      <Tag text={m.cancelAtEnd ? 'Se cancela al terminar el periodo' : 'Membresía activa'} />
      <T f="d9" s={28} c={C.white}>Membresía individual</T>
      <T s={14} c="#D9E0FF">Pagas mes a mes. {m.autoRenew ? 'La renovación automática está activada.' : 'La renovación es manual: te avisamos antes de que termine.'}</T>
      <Facts dark items={[['Precio', `$${(m.priceMinor || 5000) / 100} al mes`], ['Periodo actual', `${dayMonth(m.periodStart)} – ${dayMonth(m.periodEnd)}`], ['Renovación', m.autoRenew ? 'Automática' : 'Manual']]} />
      {!m.cancelAtEnd ? <Btn title="Cancelar al terminar el periodo" kind="ghost" small onPress={cancel} loading={busy} /> : null}
    </View>
  );
  else if (m.kind === 'gift') card = (
    <View style={[st.mem, { backgroundColor: C.blue }]}>
      <Tag text="Acceso de regalo" bg={C.white} />
      <T f="d9" s={28} c={C.white}>Acceso incluido en tu compra</T>
      <T s={14} c="#D9E0FF">Tu compra incluyó días de acceso a beneficios TADAA!. Cuando terminen, puedes seguir con la membresía de $50 al mes.</T>
      <Facts dark items={[['Vigente hasta', dayMonth(m.periodEnd)]]} />
    </View>
  );
  else card = (
    <View style={[st.mem, { backgroundColor: C.white, borderWidth: 2, borderStyle: 'dashed', borderColor: C.border }]}>
      <Tag text="Sin membresía" bg={C.paper} />
      <T f="d9" s={28}>Hazte miembro</T>
      <T s={14} c={C.gray}>Con la membresía obtienes tarifas de socio, Now! de tercera llamada y Golden Tickets. Si tu empresa tiene convenio, tu acceso no te cuesta.</T>
      <Btn title={`Hazte miembro · $${price / 100} al mes`} kind="blue" onPress={join} loading={busy} />
    </View>
  );

  return (
    <View style={{ padding: 16, gap: 14 }}>
      {card}
      <View style={st.card}>
        <T f="d8" s={20}>Historial de pagos</T>
        <T s={12} c={C.gray}>Cobros de tu membresía. Las compras de boletos están en tu Wallet.</T>
        {pays.length ? pays.map(p => {
          const sx = PS[p.status] || [p.status, C.paper];
          return (
            <View key={p.id} style={st.pay}>
              <View style={{ flex: 1, gap: 2 }}>
                <T f="b7" s={14}>Membresía TADAA! · 1 mes</T>
                <T s={12} c={C.gray}>{dayMonth(p.date)} · {p.provider === 'clip' || p.provider === 'clip-checkout-v2' ? 'Clip' : 'Prueba interna'}</T>
              </View>
              <View style={{ alignItems: 'flex-end', gap: 4 }}>
                <T f="b8" s={14}>{money2(p.amountMinor)}</T>
                <Tag text={sx[0]} bg={sx[1]} />
              </View>
            </View>
          );
        }) : <T s={14} c={C.gray} style={{ marginTop: 8 }}>{m.kind?.startsWith('company') ? 'Tu empresa cubre tu acceso, así que no tienes pagos de membresía.' : 'Aún no hay pagos de membresía.'}</T>}
      </View>
    </View>
  );
}

const Facts = ({ items, dark }) => (
  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
    {items.map(([l, v]) => (
      <View key={l} style={{ flexGrow: 1, minWidth: '45%', backgroundColor: dark ? 'rgba(255,255,255,0.1)' : C.paper, borderRadius: 16, padding: 12 }}>
        <T s={12} c={dark ? '#D9E0FF' : C.gray}>{l}</T>
        <T f="b8" s={15} c={dark ? C.white : C.ink}>{v}</T>
      </View>
    ))}
  </View>
);

function ConfigPanel({ pf, reload }) {
  const app = useApp();
  const [f, setF] = useState(null);
  const [ints, setInts] = useState(new Set());
  const [priv, setPriv] = useState({});
  const [push, setPush] = useState(false);
  const [busy, setBusy] = useState('');
  const [del, setDel] = useState(false);

  useEffect(() => {
    if (!pf) return;
    const p = pf.profile;
    setF({ givenName: p.givenName || '', middleNames: p.middleNames || '', paternalSurname: p.paternalSurname || '', maternalSurname: p.maternalSurname || '', phone: p.phone || '', street: p.address?.street || '', city: p.address?.city || '', postalCode: p.address?.postalCode || '' });
    setInts(new Set(p.interests || []));
    setPriv({ ...p.privacy });
  }, [pf]);
  useEffect(() => { pushEnabled().then(setPush).catch(() => {}); }, []);
  if (!pf || !f) return <Loading />;
  const L = pf.locked;
  const set = k => v => setF(s => ({ ...s, [k]: v }));

  const save = async () => {
    setBusy('datos');
    try {
      await call('/api/v2/me/profile', 'PUT', { givenName: f.givenName, middleNames: f.middleNames, paternalSurname: f.paternalSurname, maternalSurname: f.maternalSurname, phone: f.phone, address: { street: f.street, city: f.city, postalCode: f.postalCode } });
      app.toast('Datos guardados'); app.loadMe(); reload();
    } catch (e) { app.toast(e.message, 'err'); } finally { setBusy(''); }
  };
  const saveInts = async () => {
    setBusy('ints');
    try { await call('/api/v2/me/profile', 'PUT', { interests: [...ints] }); app.toast('Intereses guardados'); }
    catch (e) { app.toast(e.message, 'err'); } finally { setBusy(''); }
  };
  const togglePriv = async (k, v) => {
    const next = { ...priv, [k]: v }; setPriv(next);
    try { await call('/api/v2/me/profile', 'PUT', { privacy: next }); } catch (e) { setPriv(priv); app.toast(e.message, 'err'); }
  };
  const togglePush = async v => {
    if (v) { const tkn = await registerPush().catch(() => null); setPush(!!tkn); if (!tkn) app.toast('Activa las notificaciones de TADAA! en los ajustes del teléfono.', 'err'); }
    else { await unregisterPush(); setPush(false); }
  };

  const fields = [['givenName', 'Nombre', 'given-name'], ['middleNames', 'Segundo nombre', 'additional-name'], ['paternalSurname', 'Apellido paterno', 'family-name'], ['maternalSurname', 'Apellido materno', 'family-name'], ['phone', 'Celular (WhatsApp)', 'tel'], ['street', 'Dirección', 'street-address'], ['city', 'Ciudad', 'address-level2'], ['postalCode', 'Código postal', 'postal-code']];

  return (
    <View style={{ padding: 16, gap: 14 }}>
      <View style={st.card}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <T f="d8" s={20}>Mis datos</T>
          {L ? <View style={st.lock}><LockSimple size={13} color={C.lime} weight="bold" /><T f="b8" s={11} c={C.lime}>Los administra tu empresa</T></View> : null}
        </View>
        {L ? <View style={st.note}><T s={13}>Como tu acceso es por convenio, tu empresa administra tus datos personales. Si algo está mal, pídele el cambio a Recursos Humanos.</T></View> : null}
        {fields.map(([k, label, ac]) => (
          <Field key={k} label={label} value={f[k]} onChangeText={set(k)} editable={!L} autoComplete={ac} keyboardType={k === 'phone' ? 'phone-pad' : k === 'postalCode' ? 'number-pad' : 'default'} />
        ))}
        <Field label="Correo" value={pf.profile.email} editable={false} />
        {!L ? <Btn title="Guardar datos" kind="blue" onPress={save} loading={busy === 'datos'} style={{ marginTop: 6 }} /> : null}
      </View>

      <View style={st.card}>
        <T f="d8" s={20}>Intereses</T>
        <T s={13} c={C.gray}>Así te sugerimos planes y te avisamos primero de lo que te gusta.</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6 }}>
          {(pf.interestOptions || []).map(x => {
            const on = ints.has(x);
            return (
              <Pressable key={x} onPress={() => { tap(); setInts(s => { const n = new Set(s); on ? n.delete(x) : n.add(x); return n; }); }} accessibilityRole="checkbox" accessibilityState={{ checked: on }}
                style={[st.int, on && { backgroundColor: C.ink, borderColor: C.ink }]}>
                <T f="b7" s={13} c={on ? C.lime : C.ink}>{x}</T>
              </Pressable>
            );
          })}
        </View>
        <Btn title="Guardar intereses" kind="blue" onPress={saveInts} loading={busy === 'ints'} style={{ marginTop: 8 }} />
      </View>

      <View style={st.card}>
        <T f="d8" s={20}>Privacidad y avisos</T>
        <Toggle label="Notificaciones en este teléfono" sub="Now! abiertos, boletos listos y Golden Tickets." value={push} onChange={togglePush} />
        {[['marketingEmail', 'Novedades por correo', 'Estrenos, preventas y Now! de lo que te gusta.'], ['whatsapp', 'Avisos por WhatsApp', 'Recordatorios de tus funciones y Now! abiertos.'], ['personalized', 'Recomendaciones personalizadas', 'Usamos tus intereses y planes para sugerirte eventos.']].map(([k, label, sub]) => (
          <Toggle key={k} label={label} sub={sub} value={!!priv[k]} onChange={v => togglePriv(k, v)} />
        ))}
        <T s={12} c={C.gray} style={{ marginTop: 8 }}>Tu empresa nunca ve tus compras: solo datos agregados del equipo.</T>
      </View>

      <Pressable onPress={() => setDel(true)} style={st.delete} accessibilityRole="button">
        <Trash size={18} color="#B0122B" weight="bold" />
        <T f="b7" s={14} c="#B0122B">Eliminar mi cuenta</T>
      </Pressable>
      <DeleteModal visible={del} onClose={() => setDel(false)} />
    </View>
  );
}

function Toggle({ label, sub, value, onChange }) {
  return (
    <View style={st.toggle}>
      <View style={{ flex: 1 }}><T f="b7" s={15}>{label}</T><T s={12} c={C.gray}>{sub}</T></View>
      <Switch value={value} onValueChange={v => { tap(); onChange(v); }} trackColor={{ true: C.blue, false: C.border }} thumbColor={C.white} accessibilityLabel={label} />
    </View>
  );
}

function DeleteModal({ visible, onClose }) {
  const app = useApp();
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    try {
      await call('/api/v2/me/delete-account', 'POST', { password: pw });
      await unregisterPush();
      onClose(); await app.signOutLocal(); app.toast('Tu cuenta se eliminó.');
    } catch (e) { app.toast(e.message, 'err'); } finally { setBusy(false); }
  };
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={st.modalBg}>
        <View style={st.modal}>
          <T f="d8" s={22}>¿Eliminar tu cuenta?</T>
          <T s={14} c={C.gray}>Borramos tus datos personales, tu foto, tus favoritos y tus avisos, y cancelamos tu membresía. Tus boletos dejan de estar disponibles. Las compras pagadas se conservan sin tu nombre por obligación fiscal. No se puede deshacer.</T>
          <Field label="Escribe tu contraseña para confirmar" value={pw} onChangeText={setPw} secureTextEntry autoComplete="current-password" />
          <Btn title="Eliminar definitivamente" kind="danger" onPress={go} loading={busy} disabled={pw.length < 4} />
          <Btn title="Cancelar" kind="line" onPress={() => { setPw(''); onClose(); }} />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const st = StyleSheet.create({
  cam: { position: 'absolute', right: -2, bottom: 2, width: 36, height: 36, borderRadius: 18, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: C.white },
  xp: { alignSelf: 'stretch', height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.2)', marginTop: 14, overflow: 'hidden' },
  xpFill: { height: 8, borderRadius: 4, backgroundColor: C.lime },
  stats: { flexDirection: 'row', alignSelf: 'stretch', marginTop: 16, backgroundColor: 'rgba(8,9,26,0.3)', borderRadius: 22, paddingVertical: 14 },
  card: { backgroundColor: C.white, borderRadius: 26, padding: 18, gap: 10 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 4 },
  badge: { width: '33.33%', alignItems: 'center', gap: 4, paddingVertical: 8 },
  badgeIcon: { width: 58, height: 58, borderRadius: 29, alignItems: 'center', justifyContent: 'center' },
  level: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 18, borderWidth: 1.5, borderColor: C.border, padding: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14 },
  rowLine: { borderBottomWidth: 1, borderColor: C.paper },
  rowIcon: { width: 38, height: 38, borderRadius: 19, backgroundColor: '#E3E9FF', alignItems: 'center', justifyContent: 'center' },
  mem: { borderRadius: 28, padding: 20, gap: 10 },
  pay: { flexDirection: 'row', alignItems: 'center', gap: 10, borderTopWidth: 1, borderColor: C.paper, paddingTop: 12, marginTop: 4 },
  lock: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: C.ink, borderRadius: 99, paddingHorizontal: 10, paddingVertical: 6 },
  note: { backgroundColor: '#FFF6DA', borderRadius: 14, padding: 12 },
  int: { height: 40, paddingHorizontal: 16, borderRadius: 20, borderWidth: 1.5, borderColor: C.border, alignItems: 'center', justifyContent: 'center' },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderTopWidth: 1, borderColor: C.paper },
  delete: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 16 },
  modalBg: { flex: 1, backgroundColor: 'rgba(8,9,26,0.6)', justifyContent: 'center', padding: 20 },
  modal: { backgroundColor: C.white, borderRadius: 28, padding: 22, gap: 12 },
});
