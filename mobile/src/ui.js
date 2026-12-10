/* Componentes base de la app (Ticket vibrante). */
import React, { useEffect, useRef } from 'react';
import { ActivityIndicator, Animated, ImageBackground, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Image } from 'expo-image';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C, F, R } from './theme';
import { img, privateImg } from './api';
import { initial } from './format';
import { useApp } from './store';

export const tap = () => Haptics.selectionAsync().catch(() => {});
export const buzz = (k = 'success') => Haptics.notificationAsync(Haptics.NotificationFeedbackType[k[0].toUpperCase() + k.slice(1)]).catch(() => {});

export function T({ f = 'b5', s = 15, c = C.ink, lh, center, style, children, ...p }) {
  return (
    <Text {...p} style={[{ fontFamily: F[f], fontSize: s, color: c, lineHeight: lh || Math.round(s * (f[0] === 'd' ? 1.08 : 1.45)) }, center && { textAlign: 'center' }, style]}>
      {children}
    </Text>
  );
}

const BTN = {
  lime: { bg: C.lime, fg: C.ink },
  ink: { bg: C.ink, fg: C.white },
  blue: { bg: C.blue, fg: C.white },
  white: { bg: C.white, fg: C.ink },
  ghost: { bg: 'rgba(255,255,255,0.1)', fg: C.white, border: 'rgba(255,255,255,0.35)' },
  line: { bg: 'transparent', fg: C.ink, border: C.border },
  danger: { bg: '#FFE3E6', fg: '#B0122B' },
};

export function Btn({ title, onPress, kind = 'lime', icon: Icon, right: Right, loading, disabled, small, style }) {
  const k = BTN[kind];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!(disabled || loading) }}
      disabled={disabled || loading}
      onPress={() => { tap(); onPress?.(); }}
      style={({ pressed }) => [
        s.btn, small && s.btnSmall,
        { backgroundColor: k.bg, borderColor: k.border || k.bg, borderWidth: k.border ? 1.5 : 0, opacity: disabled ? 0.45 : 1, transform: [{ scale: pressed ? 0.97 : 1 }] },
        style,
      ]}>
      {loading ? <ActivityIndicator color={k.fg} /> : (
        <>
          {Icon ? <Icon size={small ? 16 : 19} color={k.fg} weight="bold" /> : null}
          <T f="b8" s={small ? 13 : 15} c={k.fg}>{title}</T>
          {Right ? <Right size={small ? 16 : 18} color={k.fg} weight="bold" /> : null}
        </>
      )}
    </Pressable>
  );
}

export function IconBtn({ icon: Icon, onPress, bg = 'rgba(255,255,255,0.16)', color = C.white, size = 44, badge, label, weight = 'bold' }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} hitSlop={6} onPress={() => { tap(); onPress?.(); }}
      style={({ pressed }) => [{ width: size, height: size, borderRadius: size / 2, backgroundColor: bg, alignItems: 'center', justifyContent: 'center', transform: [{ scale: pressed ? 0.94 : 1 }] }]}>
      <Icon size={size * 0.46} color={color} weight={weight} />
      {badge ? <View style={s.badge}><T f="b8" s={10} c={C.ink} lh={13}>{badge > 9 ? '9+' : badge}</T></View> : null}
    </Pressable>
  );
}

export function Chip({ label, on, onPress, dark, small }) {
  const bg = on ? (dark ? C.lime : C.blue) : dark ? 'rgba(255,255,255,0.07)' : C.white;
  const fg = on ? (dark ? C.ink : C.white) : dark ? C.white : C.ink;
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: !!on }} onPress={() => { tap(); onPress?.(); }}
      style={({ pressed }) => [s.chip, small && { height: 34, paddingHorizontal: 14 }, { backgroundColor: bg, borderColor: on ? bg : dark ? 'rgba(255,255,255,0.14)' : C.border, transform: [{ scale: pressed ? 0.96 : 1 }] }]}>
      <T f="b7" s={small ? 12 : 14} c={fg}>{label}</T>
    </Pressable>
  );
}

export function Tag({ text, bg = C.lime, fg = C.ink, style }) {
  return <View style={[s.tag, { backgroundColor: bg }, style]}><T f="b8" s={11} c={fg} lh={14}>{text}</T></View>;
}

/** Fondo azul texturizado de la marca con esquinas inferiores redondeadas. */
export function BlueTop({ children, style, round = true }) {
  const ins = useSafeAreaInsets();
  return (
    <ImageBackground source={require('../assets/bg-blue.jpg')} resizeMode="cover"
      style={[{ paddingTop: ins.top + 10, backgroundColor: C.blue, overflow: 'hidden' }, round && { borderBottomLeftRadius: 34, borderBottomRightRadius: 34 }, style]}>
      {children}
    </ImageBackground>
  );
}

export function Pic({ uri, style, children, radius = 0 }) {
  return (
    <View style={[{ overflow: 'hidden', borderRadius: radius, backgroundColor: C.surf }, style]}>
      {uri ? <Image source={{ uri: img(uri) }} style={StyleSheet.absoluteFill} contentFit="cover" transition={250} cachePolicy="memory-disk" /> : null}
      {children}
    </View>
  );
}

export const Shade = ({ from = 0.25, to = 0.95, style }) => (
  <LinearGradient colors={[`rgba(8,9,26,${from * 0.2})`, `rgba(8,9,26,${to})`]} locations={[from, 1]} style={[StyleSheet.absoluteFill, style]} />
);

export function Avatar({ user, size = 48, ring }) {
  const src = user?.avatar_url ? privateImg(user.avatar_url) : null;
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: C.lime, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderWidth: ring ? 3 : 0, borderColor: C.white }}>
      {src ? <Image source={src} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} /> : <T f="d8" s={size * 0.42} c={C.ink}>{initial(user)}</T>}
    </View>
  );
}

export function Field({ label, dark, error, right, style, inputRef, ...p }) {
  return (
    <View style={[{ gap: 7 }, style]}>
      {label ? <T f="b7" s={13} c={dark ? C.muted : C.gray}>{label}</T> : null}
      <View style={[s.field, dark && s.fieldDark, p.editable === false && { backgroundColor: dark ? 'rgba(255,255,255,0.04)' : C.paper }, error && { borderColor: C.red }]}>
        <TextInput ref={inputRef} placeholderTextColor={dark ? '#7C84A8' : '#8A91A8'} {...p}
          style={{ flex: 1, height: 52, fontFamily: F.b6, fontSize: 16, color: dark ? C.white : C.ink }} />
        {right}
      </View>
      {error ? <T s={12} c={C.red}>{error}</T> : null}
    </View>
  );
}

export function Toast() {
  const { toastMsg } = useApp();
  const ins = useSafeAreaInsets();
  const y = useRef(new Animated.Value(-120)).current;
  useEffect(() => {
    if (toastMsg) {
      if (toastMsg.kind === 'err') buzz('error');
      Animated.spring(y, { toValue: 0, useNativeDriver: true, damping: 18, stiffness: 220 }).start();
    } else Animated.timing(y, { toValue: -120, duration: 180, useNativeDriver: true }).start();
  }, [toastMsg]);
  if (!toastMsg) return null;
  const err = toastMsg.kind === 'err';
  return (
    <Animated.View pointerEvents="none" accessibilityLiveRegion="polite" style={[s.toast, { top: ins.top + 8, transform: [{ translateY: y }], backgroundColor: err ? '#FFE3E6' : C.lime }]}>
      <T f="b7" s={14} c={err ? '#8A0F22' : C.ink}>{toastMsg.text}</T>
    </Animated.View>
  );
}

export function Empty({ icon: Icon, title, text, action, onAction, dark }) {
  return (
    <View style={{ alignItems: 'center', paddingVertical: 40, paddingHorizontal: 28, gap: 10 }}>
      {Icon ? <View style={{ width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', backgroundColor: dark ? C.surf : C.white }}><Icon size={30} color={dark ? C.lime : C.blue} weight="duotone" /></View> : null}
      <T f="d8" s={21} c={dark ? C.white : C.ink} center>{title}</T>
      {text ? <T s={14} c={dark ? C.muted : C.gray} center>{text}</T> : null}
      {action ? <Btn title={action} onPress={onAction} kind={dark ? 'lime' : 'blue'} small style={{ marginTop: 8 }} /> : null}
    </View>
  );
}

export const Loading = ({ dark }) => <View style={{ padding: 40, alignItems: 'center' }}><ActivityIndicator color={dark ? C.lime : C.blue} /></View>;

export function Segmented({ items, value, onChange, dark }) {
  return (
    <View style={[s.seg, dark && { backgroundColor: 'rgba(255,255,255,0.06)' }]}>
      {items.map(([k, label]) => {
        const on = k === value;
        return (
          <Pressable key={k} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => { tap(); onChange(k); }}
            style={[s.segItem, on && { backgroundColor: dark ? C.lime : C.ink }]}>
            <T f="b8" s={13} c={on ? (dark ? C.ink : C.white) : dark ? C.muted : C.ink}>{label}</T>
          </Pressable>
        );
      })}
    </View>
  );
}

export const s = StyleSheet.create({
  btn: { height: 56, borderRadius: R.pill, paddingHorizontal: 22, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  btnSmall: { height: 44, paddingHorizontal: 18 },
  chip: { height: 42, paddingHorizontal: 18, borderRadius: R.pill, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  tag: { alignSelf: 'flex-start', borderRadius: R.pill, paddingHorizontal: 10, paddingVertical: 5 },
  badge: { position: 'absolute', top: -2, right: -2, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, backgroundColor: C.lime, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: C.blue },
  field: { flexDirection: 'row', alignItems: 'center', borderRadius: 16, borderWidth: 1.5, borderColor: C.border, backgroundColor: C.white, paddingHorizontal: 16 },
  fieldDark: { borderColor: 'rgba(255,255,255,0.16)', backgroundColor: 'rgba(255,255,255,0.07)' },
  toast: { position: 'absolute', left: 16, right: 16, zIndex: 100, borderRadius: 20, paddingHorizontal: 18, paddingVertical: 14, shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 18, shadowOffset: { width: 0, height: 8 }, elevation: 8 },
  seg: { flexDirection: 'row', backgroundColor: C.white, borderRadius: R.pill, padding: 5, gap: 4 },
  segItem: { flex: 1, height: 42, borderRadius: R.pill, alignItems: 'center', justifyContent: 'center' },
  card: { backgroundColor: C.white, borderRadius: 26, padding: 20 },
});
