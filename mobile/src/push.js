/* Notificaciones push: registra el dispositivo en el servidor; el servidor manda por Expo cada aviso nuevo. */
import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import { call } from './api';

let current = null;

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: true }),
});

export async function registerPush({ ask = true } = {}) {
  if (Platform.OS === 'web' || !Device.isDevice) return null;
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', { name: 'Avisos de TADAA!', importance: Notifications.AndroidImportance.HIGH, lightColor: '#D6FF35' });
  }
  let { status } = await Notifications.getPermissionsAsync();
  if (status !== 'granted' && ask) status = (await Notifications.requestPermissionsAsync()).status;
  if (status !== 'granted') return null;
  const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  const { data } = await Notifications.getExpoPushTokenAsync({ projectId });
  current = data;
  await call('/api/v2/me/push-token', 'POST', { token: data, platform: Platform.OS });
  return data;
}

export async function unregisterPush() {
  if (!current) return;
  try { await call('/api/v2/me/push-token', 'DELETE', { token: current }); } catch {}
  current = null;
}

export const pushEnabled = async () => Platform.OS !== 'web' && (await Notifications.getPermissionsAsync()).status === 'granted';
