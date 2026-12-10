const DAYS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const MONTHS_L = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

const pad = n => String(n).padStart(2, '0');

export const money = minor => {
  const n = Number(minor || 0) / 100;
  return '$' + n.toLocaleString('es-MX', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });
};
export const money2 = minor => '$' + (Number(minor || 0) / 100).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function when(iso) {
  if (!iso) return 'Fecha por anunciar';
  const d = new Date(iso);
  return `${DAYS[d.getDay()]} ${d.getDate()} de ${MONTHS[d.getMonth()]} · ${d.getHours()}:${pad(d.getMinutes())}`;
}
export function dayMonth(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  return `${d.getDate()} de ${MONTHS_L[d.getMonth()]} de ${d.getFullYear()}`;
}
export function shortDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  return `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`;
}
export function ago(iso) {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return 'Ahora';
  if (s < 3600) return `Hace ${Math.floor(s / 60)} min`;
  if (s < 86400) return `Hace ${Math.floor(s / 3600)} h`;
  if (s < 86400 * 7) return `Hace ${Math.floor(s / 86400)} d`;
  return shortDate(iso);
}
export function clock(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(s / 86400);
  const hms = `${pad(Math.floor((s % 86400) / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
  return d ? `${d} d ${hms}` : hms;
}

export const firstName = u => String(u?.given_name || u?.full_name || u?.email || '').trim().split(/\s+/)[0];
export const initial = u => (String(u?.full_name || u?.email || 'T').trim().charAt(0) || 'T').toUpperCase();
export const folio = id => 'TD-' + String(id || '').replace(/-/g, '').slice(0, 8).toUpperCase();

/** Precio regular guardado en la descripción del tipo de boleto (lo usa el sitio para mostrar el descuento). */
export function regularPrice(tt) {
  try { return Number(JSON.parse(tt.description || '{}').regular_price_minor) || 0; } catch { return 0; }
}
export const category = ev => ev?.metadata?.category || 'Evento';
