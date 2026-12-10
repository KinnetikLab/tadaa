/* Traduce las rutas del sitio (/index.html#wallet, #evento/queen, #golden/<id>…) a pantallas de la app.
 * Se usa en los avisos, en las notificaciones push y en los enlaces tadaa://. */
export function routeFor(raw) {
  const s = String(raw || '');
  const h = (s.includes('#') ? s.split('#')[1] : s).replace(/^\/+/, '').split('?')[0];
  const [r, a] = h.split('/');
  switch (r) {
    case 'evento': return a ? ['Evento', { slug: decodeURIComponent(a) }] : ['CarteleraTab'];
    case 'explorar': case 'cartelera': return ['CarteleraTab'];
    case 'wallet': return ['WalletTab'];
    case 'pase': return a ? ['Pase', { id: a }] : ['WalletTab'];
    case 'golden': return a ? ['Golden', { id: a }] : ['WalletTab'];
    case 'now': return ['NowTab'];
    case 'cuenta': return ['CuentaTab', { tab: a === 'membresia' ? 'membresia' : a === 'configuracion' ? 'config' : 'resumen' }];
    case 'membresia': return ['Membresia'];
    case 'avisos': return ['Avisos'];
    case 'staff': return ['Staff'];
    default: return ['InicioTab'];
  }
}

export function openPath(navigation, raw) {
  const [name, params] = routeFor(raw);
  if (name.endsWith('Tab')) navigation.navigate('Tabs', { screen: name, params });
  else navigation.navigate(name, params);
}
