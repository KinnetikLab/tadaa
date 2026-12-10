/* Estado compartido de la app: sesión, catálogo, boletos, Now!, cuenta y avisos, todo desde la API real. */
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import * as api from './api';

const Ctx = createContext(null);
export const useApp = () => useContext(Ctx);

const EMPTY = { user: null, orgs: [], eligibility: { member: false, company: false } };

export function AppProvider({ children }) {
  const [ready, setReady] = useState(false);
  const [me, setMe] = useState(EMPTY);
  const [events, setEvents] = useState(() => api.cached('/api/v2/catalog')?.events || []);
  const [tickets, setTickets] = useState([]);
  const [now, setNow] = useState({ campaigns: [], offset: 0 });
  const [account, setAccount] = useState(null);
  const [notif, setNotif] = useState({ notifications: [], unread: 0 });
  const [favorites, setFavorites] = useState(new Set());
  const [toastMsg, setToastMsg] = useState(null);
  const toastTimer = useRef(null);

  const toast = useCallback((text, kind = 'ok') => {
    clearTimeout(toastTimer.current);
    setToastMsg({ text, kind, key: Date.now() });
    toastTimer.current = setTimeout(() => setToastMsg(null), 3200);
  }, []);

  const loadMe = useCallback(async () => {
    const d = await api.refresh();
    const next = d.authenticated ? { user: d.user, orgs: d.organizations || [], eligibility: d.eligibility || EMPTY.eligibility } : EMPTY;
    setMe(next);
    return next;
  }, []);

  const loadCatalog = useCallback(async () => {
    const d = await api.call('/api/v2/catalog');
    setEvents(d.events || []);
    return d.events || [];
  }, []);

  const loadTickets = useCallback(async () => {
    if (!api.hasSession()) return setTickets([]);
    const d = await api.call('/api/v2/tickets');
    setTickets(d.tickets || []);
    return d.tickets || [];
  }, []);

  const loadNow = useCallback(async () => {
    const d = await api.call('/api/v2/now');
    setNow({ campaigns: d.campaigns || [], offset: d.serverTime ? new Date(d.serverTime).getTime() - Date.now() : 0 });
  }, []);

  const loadAccount = useCallback(async () => {
    if (!api.hasSession()) return setAccount(null);
    setAccount(await api.call('/api/v2/me/account'));
  }, []);

  const loadNotif = useCallback(async () => {
    if (!api.hasSession()) return setNotif({ notifications: [], unread: 0 });
    const d = await api.call('/api/v2/notifications');
    setNotif({ notifications: d.notifications || [], unread: d.unread || 0 });
  }, []);

  const loadFavorites = useCallback(async () => {
    if (!api.hasSession()) return setFavorites(new Set());
    const d = await api.call('/api/v2/favorites');
    setFavorites(new Set(d.ids || []));
  }, []);

  const loadPrivate = useCallback(() => Promise.allSettled([loadTickets(), loadAccount(), loadNotif(), loadFavorites(), loadNow()]), [loadTickets, loadAccount, loadNotif, loadFavorites, loadNow]);

  const signOutLocal = useCallback(async () => {
    await api.dropSession();
    setMe(EMPTY); setTickets([]); setAccount(null); setNotif({ notifications: [], unread: 0 }); setFavorites(new Set());
  }, []);

  useEffect(() => {
    api.setExpiredHandler(() => { signOutLocal(); toast('Tu sesión terminó. Vuelve a entrar.', 'err'); });
    (async () => {
      const had = await api.boot();
      await Promise.allSettled([loadCatalog(), loadNow(), had ? loadMe() : null]);
      setReady(true);
      if (had) loadPrivate();
    })();
  }, []);

  const signIn = useCallback(async (email, password) => {
    const d = await api.call('/api/v2/auth/login', 'POST', { email: email.trim(), password });
    if (!d.token) throw new Error('El servidor no devolvió la sesión de la app. Actualiza el servidor.');
    await api.saveSession(d.token, d.csrf);
    await loadMe();
    loadPrivate();
  }, [loadMe, loadPrivate]);

  const signUp = useCallback(async body => {
    const d = await api.call('/api/v2/auth/register', 'POST', body);
    if (!d.token) throw new Error('El servidor no devolvió la sesión de la app. Actualiza el servidor.');
    await api.saveSession(d.token, d.csrf);
    await loadMe();
    loadPrivate();
    return d;
  }, [loadMe, loadPrivate]);

  const signOut = useCallback(async () => {
    try { await api.call('/api/v2/auth/logout', 'POST', {}); } catch {}
    await signOutLocal();
  }, [signOutLocal]);

  const toggleFavorite = useCallback(async eventId => {
    const on = !favorites.has(eventId);
    setFavorites(s => { const n = new Set(s); on ? n.add(eventId) : n.delete(eventId); return n; });
    try { await api.call('/api/v2/favorites', 'POST', { eventId, favorite: on }); }
    catch (e) { setFavorites(s => { const n = new Set(s); on ? n.delete(eventId) : n.add(eventId); return n; }); toast(e.message, 'err'); }
  }, [favorites, toast]);

  const value = useMemo(() => ({
    ready, me, user: me.user, events, tickets, now, account, notif, favorites, toastMsg,
    member: !!(me.eligibility?.member || me.eligibility?.company),
    toast, signIn, signUp, signOut, signOutLocal, toggleFavorite,
    loadMe, loadCatalog, loadTickets, loadNow, loadAccount, loadNotif, loadPrivate,
    setUser: u => setMe(m => ({ ...m, user: { ...m.user, ...u } })),
    eventBySlug: s => events.find(e => e.slug === s || e.id === s),
  }), [ready, me, events, tickets, now, account, notif, favorites, toastMsg, toast, signIn, signUp, signOut, signOutLocal, toggleFavorite, loadMe, loadCatalog, loadTickets, loadNow, loadAccount, loadNotif, loadPrivate]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
