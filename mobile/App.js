/* TADAA! — app nativa (iOS y Android) conectada a la plataforma real. */
import React, { useEffect, useRef } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import * as Notifications from 'expo-notifications';
import * as Linking from 'expo-linking';
import { useFonts, Outfit_600SemiBold, Outfit_700Bold, Outfit_800ExtraBold, Outfit_900Black } from '@expo-google-fonts/outfit';
import { PlusJakartaSans_400Regular, PlusJakartaSans_500Medium, PlusJakartaSans_600SemiBold, PlusJakartaSans_700Bold, PlusJakartaSans_800ExtraBold } from '@expo-google-fonts/plus-jakarta-sans';
import { NavigationContainer, DefaultTheme, createNavigationContainerRef } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { C } from './src/theme';
import { AppProvider, useApp } from './src/store';
import { registerPush } from './src/push';
import { routeFor } from './src/links';
import { T, Toast, tap } from './src/ui';
import { House, Lightning, MagnifyingGlass, Ticket, User } from './src/icons';
import Home from './src/screens/Home';
import Cartelera from './src/screens/Cartelera';
import Evento from './src/screens/Evento';
import Now from './src/screens/Now';
import Wallet from './src/screens/Wallet';
import Pase from './src/screens/Pase';
import Golden from './src/screens/Golden';
import Cuenta from './src/screens/Cuenta';
import Avisos from './src/screens/Avisos';
import Login from './src/screens/Login';
import Registro from './src/screens/Registro';
import Membresia from './src/screens/Membresia';
import Staff, { Scanner } from './src/screens/Staff';

SplashScreen.preventAutoHideAsync().catch(() => {});

const Stack = createNativeStackNavigator();
const Tabs = createBottomTabNavigator();
const nav = createNavigationContainerRef();

const TABS = [
  ['InicioTab', 'Inicio', House, Home],
  ['CarteleraTab', 'Cartelera', MagnifyingGlass, Cartelera],
  ['WalletTab', 'Wallet', Ticket, Wallet],
  ['NowTab', 'Now!', Lightning, Now],
  ['CuentaTab', 'Cuenta', User, Cuenta],
];

/* Barra flotante: la pestaña activa se vuelve una píldora lima con su nombre. */
function TabBar({ state, navigation }) {
  const ins = useSafeAreaInsets();
  const { notif } = useApp();
  return (
    <View style={[st.tabWrap, { bottom: Math.max(ins.bottom, 12) }]} pointerEvents="box-none">
      <View style={st.tabBar} accessibilityRole="tablist">
        {state.routes.map((r, i) => {
          const [, label, Icon] = TABS.find(t => t[0] === r.name);
          const on = state.index === i;
          return (
            <Pressable key={r.key} accessibilityRole="tab" accessibilityLabel={label} accessibilityState={{ selected: on }}
              onPress={() => { tap(); const e = navigation.emit({ type: 'tabPress', target: r.key, canPreventDefault: true }); if (!on && !e.defaultPrevented) navigation.navigate(r.name, r.params); }}
              style={[st.tab, on && st.tabOn]}>
              <Icon size={21} color={on ? C.ink : C.white} weight={on ? 'fill' : 'bold'} />
              {on ? <T f="b8" s={13} c={C.ink}>{label}</T> : null}
              {r.name === 'CuentaTab' && notif.unread && !on ? <View style={st.dot} /> : null}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function MainTabs() {
  return (
    <Tabs.Navigator screenOptions={{ headerShown: false }} tabBar={p => <TabBar {...p} />}>
      {TABS.map(([name, , , Comp]) => <Tabs.Screen key={name} name={name} component={Comp} />)}
    </Tabs.Navigator>
  );
}

const linking = {
  prefixes: [Linking.createURL('/'), 'tadaa://', 'https://tadaa.1wp.site'],
  config: {
    screens: {
      Tabs: { screens: { InicioTab: '', CarteleraTab: 'cartelera', WalletTab: 'wallet', NowTab: 'now', CuentaTab: 'cuenta' } },
      Evento: 'evento/:slug',
      Pase: 'pase/:id',
      Golden: 'golden/:id',
      Avisos: 'avisos',
      Membresia: 'membresia',
      Staff: 'staff',
    },
  },
};

function Root() {
  const { ready, user } = useApp();
  const pushedOnce = useRef(false);

  useEffect(() => { if (ready) SplashScreen.hideAsync().catch(() => {}); }, [ready]);

  // Sesión guardada: vuelve a registrar el dispositivo sin preguntar (si ya dio permiso).
  useEffect(() => { if (user && !pushedOnce.current) { pushedOnce.current = true; registerPush({ ask: false }).catch(() => {}); } }, [user]);

  // Tocar una notificación abre la pantalla correspondiente.
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const open = resp => {
      const path = resp?.notification?.request?.content?.data?.path;
      if (!path || !nav.isReady()) return;
      const [name, params] = routeFor(path);
      if (name.endsWith('Tab')) nav.navigate('Tabs', { screen: name, params });
      else nav.navigate(name, params);
    };
    const sub = Notifications.addNotificationResponseReceivedListener(open);
    Notifications.getLastNotificationResponseAsync().then(r => r && setTimeout(() => open(r), 600)).catch(() => {});
    return () => sub.remove();
  }, [ready]);

  if (!ready) return null;
  return (
    <NavigationContainer ref={nav} linking={linking} theme={{ ...DefaultTheme, colors: { ...DefaultTheme.colors, background: C.paper } }}>
      <StatusBar style="light" />
      <Stack.Navigator screenOptions={{ headerShown: false, animation: 'slide_from_right' }}>
        <Stack.Screen name="Tabs" component={MainTabs} />
        <Stack.Screen name="Evento" component={Evento} />
        <Stack.Screen name="Pase" component={Pase} />
        <Stack.Screen name="Avisos" component={Avisos} />
        <Stack.Screen name="Membresia" component={Membresia} />
        <Stack.Screen name="Staff" component={Staff} />
        <Stack.Screen name="Scanner" component={Scanner} options={{ animation: 'fade' }} />
        <Stack.Screen name="Golden" component={Golden} options={{ presentation: 'fullScreenModal', animation: 'fade' }} />
        <Stack.Screen name="Login" component={Login} options={{ presentation: 'modal' }} />
        <Stack.Screen name="Registro" component={Registro} options={{ presentation: 'modal' }} />
      </Stack.Navigator>
      <Toast />
    </NavigationContainer>
  );
}

export default function App() {
  const [fonts] = useFonts({ Outfit_600SemiBold, Outfit_700Bold, Outfit_800ExtraBold, Outfit_900Black, PlusJakartaSans_400Regular, PlusJakartaSans_500Medium, PlusJakartaSans_600SemiBold, PlusJakartaSans_700Bold, PlusJakartaSans_800ExtraBold });
  if (!fonts) return null;
  return (
    <SafeAreaProvider>
      <AppProvider>
        <Root />
      </AppProvider>
    </SafeAreaProvider>
  );
}

const st = StyleSheet.create({
  tabWrap: { position: 'absolute', left: 16, right: 16, alignItems: 'center' },
  tabBar: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: C.ink, borderRadius: 99, padding: 7, shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 20, shadowOffset: { width: 0, height: 10 }, elevation: 12 },
  tab: { height: 52, minWidth: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 6, paddingHorizontal: 14 },
  tabOn: { backgroundColor: C.lime, paddingHorizontal: 18 },
  dot: { position: 'absolute', top: 12, right: 12, width: 8, height: 8, borderRadius: 4, backgroundColor: C.lime },
});
