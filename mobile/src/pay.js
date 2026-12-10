/* Cobro de un pedido: Clip real en una hoja segura del sistema (regresa a la app con tadaa://pago),
 * o pago de prueba interno cuando el servidor está en modo de pruebas. */
import * as WebBrowser from 'expo-web-browser';
import * as Linking from 'expo-linking';
import { call } from './api';

const wait = ms => new Promise(r => setTimeout(r, ms));

export async function payOrder(orderId) {
  const pm = await call('/api/v2/payment-mode');
  if (pm.mode !== 'clip') {
    await call('/api/v2/checkout/test-pay', 'POST', { orderId });
    return { paid: true, test: true };
  }
  const r = await call('/api/v2/checkout/clip', 'POST', { orderId, client: 'app' });
  if (!r.checkoutUrl) throw new Error('Clip no devolvió un enlace de pago');
  const back = await WebBrowser.openAuthSessionAsync(r.checkoutUrl, Linking.createURL('pago'));
  const failed = back.type === 'success' && /status=error/.test(back.url || '');
  // El webhook de Clip confirma el pago en el servidor; esperamos la confirmación unos segundos.
  for (let i = 0; i < (failed ? 1 : 20); i++) {
    const st = await call(`/api/v2/orders/${orderId}/payment-status`);
    if (st.verified) return { paid: true };
    if (back.type !== 'success' && i > 3) break;
    await wait(1500);
  }
  return { paid: false, pending: !failed };
}
