import React, { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C } from '../theme';
import { BASE, call } from '../api';
import { useApp } from '../store';
import { payOrder } from '../pay';
import { registerPush } from '../push';
import { Btn, buzz, Field, IconBtn, Segmented, T, tap } from '../ui';
import { ArrowRight, Briefcase, CaretLeft, Check, CrownSimple } from '../icons';

export default function Registro({ navigation }) {
  const ins = useSafeAreaInsets();
  const { signUp, toast, loadMe } = useApp();
  const [mode, setMode] = useState('company');
  const [orgs, setOrgs] = useState([]);
  const [f, setF] = useState({ givenName: '', paternalSurname: '', maternalSurname: '', email: '', password: '', confirm: '', organizationId: '', employeeCode: '', rfc: '' });
  const [terms, setTerms] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const set = k => v => setF(s => ({ ...s, [k]: v }));

  useEffect(() => { call('/api/v2/organizations').then(d => setOrgs(d.organizations || [])).catch(() => {}); }, []);

  const go = async () => {
    setErr('');
    if (f.givenName.trim().length < 2 || f.paternalSurname.trim().length < 2) return setErr('Escribe tu nombre y tu primer apellido.');
    if (!f.email.includes('@')) return setErr('Escribe un correo válido.');
    if (f.password.length < 12) return setErr('La contraseña debe tener al menos 12 caracteres.');
    if (f.password !== f.confirm) return setErr('Las contraseñas no coinciden.');
    if (mode === 'company' && (!f.organizationId || !f.employeeCode.trim())) return setErr('Elige tu empresa y escribe tu número de colaborador.');
    if (!terms) return setErr('Acepta los términos y el aviso de privacidad para continuar.');
    setBusy(true);
    try {
      const body = { givenName: f.givenName.trim(), paternalSurname: f.paternalSurname.trim(), maternalSurname: f.maternalSurname.trim(), email: f.email.trim(), password: f.password, confirmPassword: f.confirm, accessMode: mode, acceptTerms: true };
      if (f.rfc.trim()) body.rfc = f.rfc.trim();
      if (mode === 'company') Object.assign(body, { organizationId: f.organizationId, employeeCode: f.employeeCode.trim() });
      const r = await signUp(body);
      buzz('success');
      registerPush().catch(() => {});
      if (r.membershipPaymentRequired && mode === 'membership') {
        try {
          const o = await call('/api/v2/membership/checkout', 'POST', {});
          const p = await payOrder(o.orderId);
          if (p.paid) { await loadMe(); toast('¡Bienvenido! Tu membresía está activa.'); }
          else toast('Tu cuenta está lista. Puedes pagar tu membresía desde Cuenta.');
        } catch (e) { toast(e.message, 'err'); }
      } else toast(r.needsCompanyApproval ? '¡Listo! Tu empresa confirmará tu número de colaborador.' : '¡Bienvenido a TADAA!');
      navigation.goBack();
    } catch (e) { setErr(e.message); buzz('error'); } finally { setBusy(false); }
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: C.paper }}>
      <ScrollView contentContainerStyle={{ padding: 18, paddingTop: ins.top + 10, paddingBottom: ins.bottom + 30, gap: 14 }} keyboardShouldPersistTaps="handled">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <IconBtn icon={CaretLeft} label="Regresar" bg={C.white} color={C.ink} onPress={() => navigation.goBack()} />
          <T f="d9" s={30} style={{ letterSpacing: -0.5 }}>Únete a TADAA!</T>
        </View>

        <T f="b7" s={14} c={C.gray}>¿Cómo vas a entrar?</T>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {[['company', Briefcase, 'Por mi empresa', 'Tu acceso no te cuesta'], ['membership', CrownSimple, 'Membresía', '$50 al mes']].map(([k, I, t, sub]) => {
            const on = mode === k;
            return (
              <Pressable key={k} onPress={() => { tap(); setMode(k); }} accessibilityRole="radio" accessibilityState={{ selected: on }} style={[st.mode, on && st.modeOn]}>
                <I size={24} color={on ? C.lime : C.blue} weight="bold" />
                <T f="b8" s={15} c={on ? C.white : C.ink}>{t}</T>
                <T s={12} c={on ? '#D9E0FF' : C.gray}>{sub}</T>
              </Pressable>
            );
          })}
        </View>

        <View style={st.card}>
          <Field label="Nombre" value={f.givenName} onChangeText={set('givenName')} autoComplete="given-name" />
          <Field label="Primer apellido" value={f.paternalSurname} onChangeText={set('paternalSurname')} autoComplete="family-name" />
          <Field label="Segundo apellido (opcional)" value={f.maternalSurname} onChangeText={set('maternalSurname')} />
          {mode === 'company' ? (
            <>
              <T f="b7" s={13} c={C.gray}>Tu empresa</T>
              {orgs.length ? (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {orgs.map(o => {
                    const on = f.organizationId === o.id;
                    return (
                      <Pressable key={o.id} onPress={() => { tap(); set('organizationId')(o.id); }} accessibilityRole="radio" accessibilityState={{ selected: on }} style={[st.org, on && { backgroundColor: C.ink, borderColor: C.ink }]}>
                        {on ? <Check size={14} color={C.lime} weight="bold" /> : null}
                        <T f="b7" s={13} c={on ? C.lime : C.ink}>{o.name}</T>
                      </Pressable>
                    );
                  })}
                </View>
              ) : <T s={13} c={C.gray}>Aún no hay empresas con convenio activo. Puedes entrar con membresía.</T>}
              <Field label="Número de colaborador" value={f.employeeCode} onChangeText={set('employeeCode')} autoCapitalize="characters" />
              <T s={12} c={C.gray}>Lo validamos con la lista que nos compartió tu empresa. Tu nombre debe coincidir con el de Recursos Humanos.</T>
            </>
          ) : null}
          <Field label="Correo" value={f.email} onChangeText={set('email')} autoCapitalize="none" keyboardType="email-address" autoComplete="email" textContentType="emailAddress" />
          <Field label="Contraseña (mínimo 12 caracteres)" value={f.password} onChangeText={set('password')} secureTextEntry autoComplete="new-password" textContentType="newPassword" />
          <Field label="Confirma tu contraseña" value={f.confirm} onChangeText={set('confirm')} secureTextEntry autoComplete="new-password" textContentType="newPassword" />
          <Field label="RFC (opcional, para tus facturas)" value={f.rfc} onChangeText={set('rfc')} autoCapitalize="characters" maxLength={13} />
        </View>

        <Pressable onPress={() => { tap(); setTerms(v => !v); }} style={st.terms} accessibilityRole="checkbox" accessibilityState={{ checked: terms }}>
          <View style={[st.box, terms && { backgroundColor: C.blue, borderColor: C.blue }]}>{terms ? <Check size={14} color={C.white} weight="bold" /> : null}</View>
          <T s={13} c={C.ink} style={{ flex: 1 }}>Acepto los <T f="b8" s={13} c={C.blue} onPress={() => Linking.openURL(BASE + '/privacidad.html')}>términos y el aviso de privacidad</T> de TADAA!.</T>
        </Pressable>

        {err ? <T f="b6" s={13} c="#B0122B">{err}</T> : null}
        <Btn title={mode === 'membership' ? 'Crear cuenta y pagar $50' : 'Crear mi cuenta'} kind="blue" right={ArrowRight} onPress={go} loading={busy} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const st = StyleSheet.create({
  mode: { flex: 1, backgroundColor: C.white, borderRadius: 22, borderWidth: 2, borderColor: C.border, padding: 14, gap: 4 },
  modeOn: { backgroundColor: C.blue, borderColor: C.blue },
  card: { backgroundColor: C.white, borderRadius: 26, padding: 18, gap: 12 },
  org: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 40, paddingHorizontal: 14, borderRadius: 20, borderWidth: 1.5, borderColor: C.border },
  terms: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  box: { width: 26, height: 26, borderRadius: 8, borderWidth: 2, borderColor: C.border, alignItems: 'center', justifyContent: 'center', backgroundColor: C.white },
});
