import React, { useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C } from '../theme';
import { useApp } from '../store';
import { registerPush } from '../push';
import { BlueTop, Btn, buzz, Field, IconBtn, T } from '../ui';
import { ArrowRight, Eye, EyeSlash, X } from '../icons';

export default function Login({ navigation, route }) {
  const ins = useSafeAreaInsets();
  const { signIn, toast } = useApp();
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const pwRef = useRef(null);

  const go = async () => {
    if (!email.includes('@') || !pw) return setErr('Escribe tu correo y tu contraseña.');
    setBusy(true); setErr('');
    try {
      await signIn(email, pw);
      buzz('success');
      navigation.goBack();
      registerPush().catch(() => {});
    } catch (e) { setErr(e.message); buzz('error'); } finally { setBusy(false); }
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: C.blue }}>
      <BlueTop round={false} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ flexGrow: 1, padding: 22, paddingBottom: ins.bottom + 24 }} keyboardShouldPersistTaps="handled">
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Image source={require('../../assets/logo-tadaa-white.png')} style={{ width: 120, height: 30 }} contentFit="contain" accessibilityLabel="TADAA!" />
            <IconBtn icon={X} label="Cerrar" onPress={() => navigation.goBack()} />
          </View>
          <View style={{ flex: 1, justifyContent: 'center', paddingVertical: 30 }}>
            <T f="d9" s={46} c={C.white} lh={46} style={{ letterSpacing: -1.5 }}>Tu siguiente</T>
            <T f="d9" s={46} c={C.lime} lh={48} style={{ letterSpacing: -1.5 }}>plan te espera.</T>
            <T s={15} c="#D9E0FF" style={{ marginTop: 10 }}>{route.params?.why || 'Entra con la cuenta que usas en tadaa.1wp.site.'}</T>
          </View>
          <View style={{ backgroundColor: C.white, borderRadius: 30, padding: 20, gap: 14 }}>
            <Field label="Correo" value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" textContentType="username" returnKeyType="next" onSubmitEditing={() => pwRef.current?.focus()} />
            <Field inputRef={pwRef} label="Contraseña" value={pw} onChangeText={setPw} secureTextEntry={!show} autoComplete="current-password" textContentType="password" returnKeyType="go" onSubmitEditing={go}
              right={<Pressable hitSlop={10} onPress={() => setShow(v => !v)} accessibilityLabel={show ? 'Ocultar contraseña' : 'Mostrar contraseña'}>{show ? <EyeSlash size={20} color={C.gray} /> : <Eye size={20} color={C.gray} />}</Pressable>} />
            {err ? <T f="b6" s={13} c="#B0122B">{err}</T> : null}
            <Btn title="Entrar" kind="blue" right={ArrowRight} onPress={go} loading={busy} />
            <Pressable onPress={() => toast('Para recuperar tu contraseña escríbenos desde Ayuda.')} hitSlop={8}><T f="b7" s={13} c={C.gray} center>¿Olvidaste tu contraseña?</T></Pressable>
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 6, marginTop: 20 }}>
            <T s={14} c="#D9E0FF">¿Aún no tienes cuenta?</T>
            <Pressable onPress={() => navigation.replace('Registro')} hitSlop={8}><T f="b8" s={14} c={C.lime}>Únete a TADAA!</T></Pressable>
          </View>
        </ScrollView>
      </BlueTop>
    </KeyboardAvoidingView>
  );
}
