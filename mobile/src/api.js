/* Cliente de la API real de TADAA!. La app no usa cookies: guarda el token de sesión en el llavero
 * del teléfono (SecureStore) y lo manda como Authorization: Bearer. Los cambios llevan el token CSRF. */
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

export const BASE = (process.env.EXPO_PUBLIC_TADAA_API_URL ?? 'https://tadaa.1wp.site').replace(/\/$/, '');

const KEY = 'tadaa.session';
const vault = Platform.OS === 'web'
  ? { get: async () => globalThis.localStorage?.getItem(KEY) ?? null, set: async v => globalThis.localStorage?.setItem(KEY, v), del: async () => globalThis.localStorage?.removeItem(KEY) }
  : { get: () => SecureStore.getItemAsync(KEY), set: v => SecureStore.setItemAsync(KEY, v), del: () => SecureStore.deleteItemAsync(KEY) };

let token = null;
let csrf = '';
let onExpired = () => {};

export const setExpiredHandler = fn => { onExpired = fn; };
export const hasSession = () => !!token;
export const authHeaders = () => (token ? { Authorization: 'Bearer ' + token } : {});

export async function boot() {
  try { token = await vault.get(); } catch { token = null; }
  return !!token;
}

export async function saveSession(t, c) {
  token = t; csrf = c || '';
  await vault.set(t);
}

export async function dropSession() {
  token = null; csrf = '';
  try { await vault.del(); } catch {}
}

/** Respuestas GET recientes en memoria: las pantallas pintan al instante y se actualizan por detrás. */
const cache = new Map();
export const cached = path => cache.get(path)?.data;

export async function call(path, method = 'GET', body = null) {
  const headers = { Accept: 'application/json', 'x-tadaa-client': 'app', ...authHeaders() };
  if (body !== null) headers['Content-Type'] = 'application/json';
  if (method !== 'GET') {
    cache.clear();
    if (token && !csrf) await refresh();
    if (csrf) headers['x-tadaa-csrf'] = csrf;
  }
  let r;
  try {
    r = await fetch(BASE + path, { method, headers, body: body === null ? undefined : JSON.stringify(body) });
  } catch {
    throw Object.assign(new Error('Sin conexión. Revisa tu internet e inténtalo de nuevo.'), { offline: true });
  }
  const d = await r.json().catch(() => ({ error: 'Respuesta no válida del servidor' }));
  if (r.status === 401 && token && !path.startsWith('/api/v2/auth/')) {
    await dropSession();
    onExpired();
  }
  if (!r.ok) throw Object.assign(new Error(d.error || `Error ${r.status}`), { status: r.status, data: d });
  if (d.csrf) csrf = d.csrf;
  if (method === 'GET') cache.set(path, { t: Date.now(), data: d });
  return d;
}

export async function refresh() {
  const d = await call('/api/v2/auth/me');
  csrf = d.csrf || '';
  if (!d.authenticated && token) await dropSession();
  return d;
}

/** URL absoluta de una imagen del servidor (las rutas del catálogo son relativas). */
export const img = u => (!u ? null : /^https?:\/\//.test(u) ? u : BASE + '/' + String(u).replace(/^\/+/, ''));
/** Imágenes que requieren sesión (foto de perfil). */
export const privateImg = u => (u ? { uri: img(u), headers: authHeaders() } : null);
