/* TADAA! Ticket vibrante — Now!, Golden Ticket aleatorio, add-ons, RFC, portales y app de Staff.
 * Se monta desde platform.mjs: los helpers de sesión/permisos llegan en `ctx` para no duplicar
 * la lógica de seguridad. Todo lo comercial vive en PostgreSQL (migración 004).
 */
import crypto from 'node:crypto';
import {invitationsRequest} from './invitations.mjs';
import {accountRequest} from './account.mjs';

// ───────────────────────── helpers puros (cubiertos por features.test.mjs) ─────────────────────────
const RFC_RE=/^([A-ZÑ&]{3,4})(\d{2})(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])([A-Z\d]{2}[A\d])$/;
export function normalizeRfc(x){return String(x??'').toUpperCase().replace(/[\s-]/g,'').slice(0,13)}
export function validRfc(x){const v=normalizeRfc(x);return (v.length===12||v.length===13)&&RFC_RE.test(v)}
export function rollGolden(odds,rand=n=>crypto.randomInt(n)){const n=Math.trunc(Number(odds));if(!Number.isFinite(n)||n<2)return false;return rand(n)===0}
export function nowState(c,at=new Date()){if(!c||c.enabled===false)return 'off';const t=+at;if(t<+new Date(c.opens_at))return 'upcoming';if(c.closes_at&&t>=+new Date(c.closes_at))return 'closed';return 'open'}
export function discounted(baseMinor,pct){return Math.max(0,Math.round(Number(baseMinor)*(100-Number(pct||0))/100))}
export function folio(orderId){return 'TD-'+String(orderId||'').replace(/-/g,'').slice(0,8).toUpperCase()}
export function accountLevel(stats){const xp=(stats.tickets||0)*100+(stats.attended||0)*150+(stats.golden||0)*250+(stats.months||0)*80;const levels=[[0,'Curioso'],[300,'Fan'],[900,'Habitual'],[2000,'Leyenda'],[4000,'Ícono TADAA!']];let i=0;while(i+1<levels.length&&xp>=levels[i+1][0])i++;const next=levels[i+1]?.[0]??null;return {xp,level:i+1,name:levels[i][1],nextAt:next,progress:next?Math.round((xp-levels[i][0])/(next-levels[i][0])*100):100}}
export function accountBadges(stats){const b=[];if(stats.tickets>=1)b.push({key:'primer_plan',title:'Primer plan'});if(stats.attended>=3)b.push({key:'habitual',title:'Siempre llega'});if(stats.golden>=1)b.push({key:'golden',title:'Golden'});if(stats.now>=1)b.push({key:'now',title:'Reflejos Now!'});if(stats.months>=3)b.push({key:'socio',title:'Socio fiel'});if(stats.categories>=3)b.push({key:'explorador',title:'Explorador'});return b}

const BENEFIT_KINDS=['upgrade','meet_greet','ticket','custom'];
const ADDON_KINDS=['merch','combo','food','experience','parking'];
const META_KEYS=['kind','hours','validity','address','open_days','highlight','movies','tadaa_reviews','tadaa_score_pct','video_url','image_position','discount_label','logo_url','tadaa_original','cast','crew','duration','rating','tags','reviews','tadaa_rating','synopsis','category','preventa','proximamente'];

// ───────────────────────── hooks usados por platform.mjs ─────────────────────────
/** Now!: si el tipo de boleto pertenece a una campaña, solo registrados compran, primero en pagar. */
export async function nowGate(c,{userId,ticketType,quantity,invalid}){
 const r=await c.query(`SELECT * FROM now_campaigns WHERE ticket_type_id=$1 AND enabled FOR UPDATE`,[ticketType.id]);const camp=r.rows[0];if(!camp)return null;
 const st=nowState(camp);
 if(st==='upcoming')throw invalid('Now! abre '+new Date(camp.opens_at).toLocaleString('es-MX',{timeZone:'America/Mexico_City',dateStyle:'medium',timeStyle:'short'})+'. Regístrate para entrar.',409);
 if(st==='closed')throw invalid('Esta venta Now! ya cerró',409);
 const sign=await c.query('SELECT 1 FROM now_signups WHERE campaign_id=$1 AND user_id=$2',[camp.id,userId]);if(!sign.rowCount)throw invalid('Now! es solo para registrados. Regístrate antes de que abra.',403);
 const used=await c.query(`SELECT COALESCE(sum(oi.quantity),0)::int total,COALESCE(sum(oi.quantity) FILTER(WHERE o.user_id=$2),0)::int mine FROM orders o JOIN order_items oi ON oi.order_id=o.id WHERE o.metadata->>'nowCampaignId'=$1 AND o.status IN('pending','paid')`,[camp.id,userId]);
 if(used.rows[0].mine+quantity>camp.max_per_user)throw invalid(`Now! permite máximo ${camp.max_per_user} boletos por persona`,409);
 if(used.rows[0].total+quantity>camp.quota)throw invalid('Se agotaron los lugares Now!. Los primeros en pagar se los llevaron.',409);
 return {campaignId:camp.id,unitPriceMinor:camp.price_minor==null?Number(ticketType.price_minor):Number(camp.price_minor)};
}
/** Add-ons: valida stock (stock − pedidos vivos) y regresa líneas con precio del servidor. */
export async function prepareAddons(c,{eventId,addons,invalid}){
 if(addons===undefined||addons===null)return [];
 if(!Array.isArray(addons)||addons.length>12)throw invalid('Add-ons inválidos');
 const lines=[],seen=new Set();
 for(const a of addons){const id=String(a?.id||''),qty=Number(a?.quantity);if(!/^[0-9a-f-]{36}$/i.test(id)||!Number.isInteger(qty)||qty<1||seen.has(id))throw invalid('Add-on inválido');seen.add(id);
  const r=await c.query(`SELECT a.*,a.stock-COALESCE((SELECT sum(x.quantity) FROM order_addons x JOIN orders o ON o.id=x.order_id WHERE x.addon_id=a.id AND o.status IN('pending','paid')),0) available FROM event_addons a WHERE a.id=$1 AND a.event_id=$2 AND a.active FOR UPDATE OF a`,[id,eventId]);
  const row=r.rows[0];if(!row)throw invalid('Ese add-on ya no está disponible',409);if(qty>row.max_per_order)throw invalid(`Máximo ${row.max_per_order} de “${row.title}” por pedido`);if(Number(row.available)<qty)throw invalid(`“${row.title}” se agotó`,409);
  lines.push({id,title:row.title,quantity:qty,unitPriceMinor:Number(row.price_minor),totalMinor:Number(row.price_minor)*qty});}
 return lines;
}
export async function saveAddons(c,orderId,lines){for(const l of lines)await c.query(`INSERT INTO order_addons(order_id,addon_id,title,quantity,unit_price_minor,total_minor) VALUES($1,$2,$3,$4,$5,$6)`,[orderId,l.id,l.title,l.quantity,l.unitPriceMinor,l.totalMinor])}
/** Emite un boleto y tira el dado del Golden Ticket aleatorio del evento. */
export async function issueTicket(c,{itemId,userId,seatId=null,eventId=null,rand}){
 const code=crypto.createHash('sha256').update(crypto.randomBytes(32)).digest('hex');
 let golden=false,benefit=null;
 if(eventId){const g=await c.query(`SELECT * FROM event_golden_config WHERE event_id=$1 AND enabled FOR UPDATE`,[eventId]);const cfg=g.rows[0];
  if(cfg){const won=await c.query(`SELECT count(*)::int n FROM tickets t JOIN order_items oi ON oi.id=t.order_item_id JOIN orders o ON o.id=oi.order_id JOIN reservations r ON r.id=o.reservation_id WHERE r.event_id=$1 AND t.golden`,[eventId]);
   if(won.rows[0].n<cfg.max_winners&&rollGolden(cfg.odds,rand)){golden=true;benefit={kind:cfg.benefit_kind,title:cfg.benefit_title,detail:cfg.benefit_detail||null,eventId:cfg.benefit_event_id||null};}}}
 let delivery='final';if(eventId){const m=await c.query('SELECT ticketing_mode FROM events WHERE id=$1',[eventId]);if(m.rows[0]?.ticketing_mode==='external')delivery='provisional'}
 const t=await c.query(`INSERT INTO tickets(order_item_id,owner_user_id,code_hash,seat_id,golden,golden_benefit,delivery_status) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id`,[itemId,userId,code,seatId,golden,benefit?JSON.stringify(benefit):null,delivery]);
 if(golden)await c.query(`INSERT INTO user_notifications(user_id,kind,title,message,action_url) VALUES($1,'golden_ticket','¡Te salió un Golden Ticket!','Uno de tus boletos se volvió dorado. Ábrelo para descubrir tu beneficio.','/app.html#/boletos')`,[userId]);
 return {id:t.rows[0].id,golden};
}
/** Precio de membresía: $100/mes o el descuento de una oferta abierta (p. ej. salida de convenio). */
/* Estrenos en cartelera: TMDB (API oficial) si hay TMDB_API_KEY; se cachea 6 h. Sin llave → null y el front usa la cartelera del evento. */
let _est={at:0,data:null};
async function estrenos(){if(Date.now()-_est.at<6*3600e3&&_est.data)return _est.data;const key=process.env.TMDB_API_KEY;if(!key)return {source:null,movies:[]};
 try{const auth=key.length>40?{headers:{Authorization:'Bearer '+key}}:{};const q=key.length>40?'':'&api_key='+encodeURIComponent(key);
  const r=await fetch('https://api.themoviedb.org/3/movie/now_playing?language=es-MX&region=MX&page=1'+q,{...auth,signal:AbortSignal.timeout(6000)});if(!r.ok)throw new Error('tmdb '+r.status);const d=await r.json();
  const movies=(d.results||[]).filter(m=>m.poster_path).sort((a,b)=>String(b.release_date).localeCompare(String(a.release_date))).slice(0,4).map(m=>({title:m.title,genre:'',rating:'',runtime:'',release:m.release_date,score:m.vote_average?Math.round(m.vote_average*10)/10:null,poster:'https://image.tmdb.org/t/p/w500'+m.poster_path,overview:m.overview||''}));
  _est={at:Date.now(),data:{source:'tmdb',movies}};return _est.data}catch(e){return _est.data||{source:null,movies:[]}}}
export const MEMBERSHIP_PRICE_MINOR=Math.max(100,Number(process.env.MEMBERSHIP_PRICE_MINOR)||5000);
export async function membershipQuote(c,userId,baseMinor=MEMBERSHIP_PRICE_MINOR){
 const r=await c.query(`SELECT id,discount_pct FROM membership_offers WHERE user_id=$1 AND months_used<months_total AND expires_at>now() ORDER BY discount_pct DESC LIMIT 1`,[userId]);const o=r.rows[0];
 return o?{priceMinor:discounted(baseMinor,o.discount_pct),offerId:o.id,discountPct:o.discount_pct}:{priceMinor:baseMinor,offerId:null,discountPct:0};
}
export async function consumeMembershipOffer(c,orderId){const r=await c.query(`SELECT metadata->>'offerId' offer FROM orders WHERE id=$1`,[orderId]);const id=r.rows[0]?.offer;if(id)await c.query(`UPDATE membership_offers SET months_used=months_used+1,expires_at=GREATEST(expires_at,now()+interval '45 days') WHERE id=$1 AND months_used<months_total`,[id])}
/** Baja de convenio: solo inactiva beneficios y ofrece “Un pajarito nos contó…”. */
export async function employeeExit(c,{orgId,employee}){
 if(!employee?.claimed_by)return false;
 await c.query(`INSERT INTO membership_offers(user_id,kind,discount_pct,months_total,source_organization_id) VALUES($1,'company_exit',50,3,$2) ON CONFLICT DO NOTHING`,[employee.claimed_by,orgId]);
 await c.query(`INSERT INTO user_notifications(user_id,kind,title,message,action_url) VALUES($1,'company_exit','Un pajarito nos contó…','Tus beneficios de convenio se pausaron, pero tu cuenta sigue aquí. Te regalamos 3 meses de membresía al 50%.','/app.html#/membresia')`,[employee.claimed_by]);
 return true;
}
/** Re-afiliación por RFC: liga el registro de colaborador con la cuenta existente, sin duplicar. */
export async function linkEmployeeByRfc(c,{orgId,code,rfc}){
 if(!rfc)return null;const u=await c.query(`SELECT user_id FROM user_profiles WHERE upper(rfc)=upper($1)`,[rfc]);if(!u.rowCount)return null;
 await c.query(`UPDATE company_employees SET claimed_by=$1,approved_at=COALESCE(approved_at,now()),updated_at=now() WHERE organization_id=$2 AND employee_code=$3 AND (claimed_by IS NULL OR claimed_by=$1)`,[u.rows[0].user_id,orgId,code]);return u.rows[0].user_id;
}
/** Info pública extra de la ficha de evento. */
export async function eventPublicExtras(p,eventId){
 const [addons,golden,now]=await Promise.all([
  p.query(`SELECT a.id,a.kind,a.title,a.description,a.price_minor,a.max_per_order,a.image_url,GREATEST(a.stock-COALESCE((SELECT sum(x.quantity) FROM order_addons x JOIN orders o ON o.id=x.order_id WHERE x.addon_id=a.id AND o.status IN('pending','paid')),0),0)::int available FROM event_addons a WHERE a.event_id=$1 AND a.active ORDER BY a.sort_order,a.price_minor`,[eventId]),
  p.query(`SELECT enabled,odds,benefit_kind,benefit_title,benefit_detail FROM event_golden_config WHERE event_id=$1 AND enabled`,[eventId]),
  p.query(`SELECT n.id,n.ticket_type_id,n.function_label,n.opens_at,n.closes_at,COALESCE(n.price_minor,t.price_minor) price_minor,n.quota,n.max_per_user,n.enabled,t.name ticket_type,(SELECT count(*)::int FROM now_signups s WHERE s.campaign_id=n.id) signups FROM now_campaigns n JOIN ticket_types t ON t.id=n.ticket_type_id WHERE n.event_id=$1 AND n.enabled AND (n.closes_at IS NULL OR n.closes_at>now()) ORDER BY n.opens_at`,[eventId])]);
 return {addons:addons.rows,golden:golden.rows[0]||null,now:now.rows.map(x=>({...x,state:nowState(x)}))};
}

// ───────────────────────── rutas ─────────────────────────
async function isStaff(ctx,userId,org){if(await ctx.canManage(userId,org))return true;const r=await ctx.getPool().query(`SELECT 1 FROM organization_members WHERE user_id=$1 AND organization_id=$2 AND role IN('staff','scanner')`,[userId,org]);return r.rowCount>0}
async function staffUser(req,ctx,org){const s=await ctx.requireUser(req);if(!ctx.uuid(org)||!(await isStaff(ctx,s.user_id,org)))throw ctx.invalid('No eres staff de esa organización',403);return s}
async function producerUser(req,ctx,org){const s=await ctx.organizationManager(req,org);const a=await ctx.getPool().query(`SELECT 1 FROM partner_agreements WHERE organization_id=$1 AND kind='producer' AND status='active'`,[org]);if(!a.rowCount)throw ctx.invalid('La organización no tiene convenio de productor activo',403);return s}
async function ownEvent(ctx,org,eventId){if(!ctx.uuid(eventId))throw ctx.invalid('Evento inválido');const r=await ctx.getPool().query('SELECT id,title,starts_at,ticketing_mode,metadata FROM events WHERE id=$1 AND organization_id=$2',[eventId,org]);if(!r.rowCount)throw ctx.invalid('Evento no encontrado en tu organización',404);return r.rows[0]}
async function syncFlags(p,eventId){await p.query(`UPDATE events SET metadata=metadata||jsonb_build_object('now_enabled',EXISTS(SELECT 1 FROM now_campaigns WHERE event_id=$1 AND enabled AND (closes_at IS NULL OR closes_at>now())),'golden_enabled',EXISTS(SELECT 1 FROM event_golden_config WHERE event_id=$1 AND enabled),'addons_enabled',EXISTS(SELECT 1 FROM event_addons WHERE event_id=$1 AND active)),updated_at=now() WHERE id=$1`,[eventId])}
const EVENT_ORDERS=`FROM orders o JOIN reservations r ON r.id=o.reservation_id JOIN events e ON e.id=r.event_id LEFT JOIN app_users u ON u.id=o.user_id LEFT JOIN user_profiles up ON up.user_id=u.id`;
const ORDER_FIELDS=`o.id,o.status,o.total_minor,o.created_at,o.metadata->>'nowCampaignId' now_campaign_id,e.id event_id,e.title event_title,e.ticketing_mode,u.full_name buyer_name,u.email buyer_email,
 (SELECT COALESCE(sum(oi.quantity),0)::int FROM order_items oi WHERE oi.order_id=o.id) quantity,
 (SELECT json_agg(json_build_object('id',t.id,'status',t.status,'delivery_status',t.delivery_status,'golden',t.golden,'used_at',t.used_at,'external_reference',t.external_reference) ORDER BY t.created_at) FROM tickets t JOIN order_items oi ON oi.id=t.order_item_id WHERE oi.order_id=o.id) tickets,
 (SELECT json_agg(json_build_object('id',x.id,'title',x.title,'quantity',x.quantity,'total_minor',x.total_minor,'delivered_at',x.delivered_at)) FROM order_addons x WHERE x.order_id=o.id) addons,
 (SELECT COALESCE(sum(people),0)::int FROM order_access_checks ac WHERE ac.order_id=o.id) people_checked`;
const withFolio=rows=>rows.map(x=>({...x,folio:folio(x.id)}));

export async function featureRequest(req,res,pathname,url,parts,ctx){
 const {getPool,response,invalid,reqBody,clean,uuid,requireUser,requireAdmin,audit}=ctx;const p=getPool();const M=req.method;
 if(await invitationsRequest(req,res,url,parts,ctx,{producerUser,staffUser,ownEvent}))return true;
 if(await accountRequest(req,res,url,parts,ctx))return true;
 if(parts[2]==='admin'&&parts[3]==='minisite-requests'&&M==='GET'){requireAdmin(req);const r=await p.query(`SELECT m.*,o.name org_name,u.email requested_email FROM minisite_requests m JOIN organizations o ON o.id=m.organization_id LEFT JOIN app_users u ON u.id=m.requested_by ORDER BY m.slot DESC LIMIT 200`);return response(res,200,{requests:r.rows}),true}

 // ── Now! (usuarios) ──
 if(pathname==='/api/v2/now'&&M==='GET'){const s=await ctx.session(req);const r=await p.query(`SELECT n.id,n.event_id,n.ticket_type_id,n.function_label,n.opens_at,n.closes_at,COALESCE(n.price_minor,t.price_minor) price_minor,t.price_minor regular_price_minor,n.quota,n.max_per_user,n.enabled,t.name ticket_type,e.title,e.slug,e.starts_at,e.metadata,v.name venue,ex.hero_url,ex.poster_url,
  (SELECT count(*)::int FROM now_signups s WHERE s.campaign_id=n.id) signups,
  GREATEST(n.quota-(SELECT COALESCE(sum(oi.quantity),0) FROM orders o JOIN order_items oi ON oi.order_id=o.id WHERE o.metadata->>'nowCampaignId'=n.id::text AND o.status IN('pending','paid')),0)::int remaining,
  EXISTS(SELECT 1 FROM now_signups s WHERE s.campaign_id=n.id AND s.user_id=$1) signed
  FROM now_campaigns n JOIN ticket_types t ON t.id=n.ticket_type_id JOIN events e ON e.id=n.event_id LEFT JOIN venues v ON v.id=e.venue_id LEFT JOIN event_extras ex ON ex.event_id=e.id
  WHERE n.enabled AND e.status='published' AND (n.closes_at IS NULL OR n.closes_at>now()) ORDER BY n.opens_at LIMIT 60`,[s?.user_id||null]);
  return response(res,200,{campaigns:r.rows.map(x=>({...x,state:nowState(x)})),serverTime:new Date().toISOString()}),true}
 if(parts[2]==='now'&&uuid(parts[3])&&parts[4]==='signup'&&(M==='POST'||M==='DELETE')){const s=await requireUser(req);const r=await p.query(`SELECT n.*,e.status FROM now_campaigns n JOIN events e ON e.id=n.event_id WHERE n.id=$1`,[parts[3]]);const camp=r.rows[0];if(!camp||camp.status!=='published'||!camp.enabled)throw invalid('Campaña Now! no disponible',404);
  if(M==='DELETE'){await p.query('DELETE FROM now_signups WHERE campaign_id=$1 AND user_id=$2',[camp.id,s.user_id]);return response(res,200,{ok:true,signed:false}),true}
  if(nowState(camp)==='closed')throw invalid('Esta venta Now! ya cerró',409);
  if(nowState(camp)==='open')throw invalid('El registro cerró: Now! ya abrió para los registrados',409);
  await p.query('INSERT INTO now_signups(campaign_id,user_id) VALUES($1,$2) ON CONFLICT DO NOTHING',[camp.id,s.user_id]);return response(res,201,{ok:true,signed:true,opensAt:camp.opens_at}),true}

 // ── Golden reveal + cuenta ──
 if(parts[2]==='tickets'&&uuid(parts[3])&&parts[4]==='reveal'&&M==='POST'){const s=await requireUser(req);const r=await p.query(`UPDATE tickets SET golden_revealed_at=COALESCE(golden_revealed_at,now()) WHERE id=$1 AND owner_user_id=$2 AND golden RETURNING id,golden_benefit,golden_revealed_at`,[parts[3],s.user_id]);if(!r.rowCount)throw invalid('Este boleto no es dorado',404);return response(res,200,{ok:true,benefit:r.rows[0].golden_benefit,revealedAt:r.rows[0].golden_revealed_at}),true}
 if(pathname==='/api/v2/me/account'&&M==='GET'){const s=await requireUser(req);const [prof,st,offers]=await Promise.all([
   p.query('SELECT rfc FROM user_profiles WHERE user_id=$1',[s.user_id]),
   p.query(`SELECT count(*)::int tickets,count(*) FILTER(WHERE t.status='used')::int attended,count(*) FILTER(WHERE t.golden)::int golden,count(DISTINCT o.id) FILTER(WHERE o.metadata ? 'nowCampaignId')::int now,count(DISTINCT e.metadata->>'category')::int categories,
    (SELECT COALESCE(sum(GREATEST(1,round(extract(epoch FROM (LEAST(current_period_end,now())-current_period_start))/2592000))),0)::int FROM memberships WHERE user_id=$1 AND current_period_start IS NOT NULL) months
    FROM tickets t JOIN order_items oi ON oi.id=t.order_item_id JOIN orders o ON o.id=oi.order_id JOIN reservations r ON r.id=o.reservation_id JOIN events e ON e.id=r.event_id WHERE t.owner_user_id=$1`,[s.user_id]),
   p.query(`SELECT id,kind,discount_pct,months_total,months_used,expires_at FROM membership_offers WHERE user_id=$1 AND months_used<months_total AND expires_at>now()`,[s.user_id])]);
  const stats=st.rows[0];return response(res,200,{rfc:prof.rows[0]?.rfc||null,stats,level:accountLevel(stats),badges:accountBadges(stats),offers:offers.rows}),true}
 if(pathname==='/api/v2/me/orgs'&&M==='GET'){const s=await requireUser(req);const r=await p.query(`SELECT o.id,o.name,o.slug,m.role,COALESCE(array_agg(DISTINCT a.kind) FILTER(WHERE a.kind IS NOT NULL),'{}') kinds,(SELECT count(*)::int FROM events e WHERE e.organization_id=o.id AND e.status='published') events FROM organization_members m JOIN organizations o ON o.id=m.organization_id LEFT JOIN partner_agreements a ON a.organization_id=o.id AND a.status='active' WHERE m.user_id=$1 GROUP BY o.id,m.role ORDER BY o.name`,[s.user_id]);return response(res,200,{organizations:r.rows}),true}
 if(pathname==='/api/v2/me/rfc'&&M==='PUT'){const s=await requireUser(req),d=await reqBody(req),rfc=normalizeRfc(d.rfc);if(!validRfc(rfc))throw invalid('RFC inválido: revisa los 12 o 13 caracteres');
  const dup=await p.query('SELECT user_id FROM user_profiles WHERE upper(rfc)=$1 AND user_id<>$2',[rfc,s.user_id]);if(dup.rowCount)throw invalid('Ese RFC ya está ligado a otra cuenta TADAA!. Inicia sesión con ella para reactivar tus beneficios.',409);
  await p.query(`INSERT INTO user_profiles(user_id,rfc) VALUES($1,$2) ON CONFLICT(user_id) DO UPDATE SET rfc=EXCLUDED.rfc,updated_at=now()`,[s.user_id,rfc]);
  const linked=await p.query(`UPDATE company_employees SET claimed_by=$1,updated_at=now() WHERE upper(rfc)=$2 AND claimed_by IS NULL RETURNING organization_id`,[s.user_id,rfc]);
  await audit(s.user_id,'profile.rfc','user',s.user_id,{linked:linked.rowCount});return response(res,200,{ok:true,rfc,linkedAgreements:linked.rowCount}),true}

 // ── Productores ──
 if(parts[2]==='orgs'&&uuid(parts[3])&&parts[4]==='producer'){const org=parts[3];
  if(parts[5]==='summary'&&M==='GET'){await producerUser(req,ctx,org);const ev=url.searchParams.get('eventId');const args=[org];let f='e.organization_id=$1';if(uuid(ev)){args.push(ev);f+=' AND e.id=$2'}
   const [days,k,evs]=await Promise.all([
    p.query(`SELECT to_char(d,'YYYY-MM-DD') AS day,COALESCE((SELECT sum(oi.quantity) FROM orders o JOIN order_items oi ON oi.order_id=o.id JOIN reservations r ON r.id=o.reservation_id JOIN events e ON e.id=r.event_id WHERE ${f} AND o.status='paid' AND date_trunc('day',o.created_at AT TIME ZONE 'America/Mexico_City')=d),0)::int tickets,
      EXISTS(SELECT 1 FROM orders o JOIN reservations r ON r.id=o.reservation_id JOIN events e ON e.id=r.event_id WHERE ${f} AND o.status='paid' AND o.metadata ? 'nowCampaignId' AND date_trunc('day',o.created_at AT TIME ZONE 'America/Mexico_City')=d) now_day
      FROM generate_series(date_trunc('day',now() AT TIME ZONE 'America/Mexico_City')-interval '13 days',date_trunc('day',now() AT TIME ZONE 'America/Mexico_City'),interval '1 day') d ORDER BY d`,args),
    p.query(`SELECT count(DISTINCT o.id)::int orders,COALESCE(sum(oi.quantity),0)::int tickets,COALESCE(sum(oi.total_minor),0)::bigint gross_minor,
      (SELECT COALESCE(sum(x.total_minor),0)::bigint FROM order_addons x JOIN orders o2 ON o2.id=x.order_id JOIN reservations r2 ON r2.id=o2.reservation_id JOIN events e ON e.id=r2.event_id WHERE ${f} AND o2.status='paid') addons_minor,
      (SELECT count(*)::int FROM tickets t JOIN order_items oi2 ON oi2.id=t.order_item_id JOIN orders o3 ON o3.id=oi2.order_id JOIN reservations r3 ON r3.id=o3.reservation_id JOIN events e ON e.id=r3.event_id WHERE ${f} AND t.status='used') checked_in
      FROM orders o JOIN order_items oi ON oi.order_id=o.id JOIN reservations r ON r.id=o.reservation_id JOIN events e ON e.id=r.event_id WHERE ${f} AND o.status='paid'`,args),
    p.query(`SELECT e.id,e.title,e.starts_at,e.ticketing_mode,e.metadata,x.hero_url FROM events e LEFT JOIN event_extras x ON x.event_id=e.id WHERE e.organization_id=$1 AND e.status IN('published','draft') ORDER BY e.starts_at NULLS LAST`,[org])]);
   return response(res,200,{days:days.rows,kpis:k.rows[0],events:evs.rows}),true}
  if(parts[5]==='purchases'&&M==='GET'){await producerUser(req,ctx,org);const ev=url.searchParams.get('eventId'),q=clean(url.searchParams.get('q'),80);const args=[org];let where=`e.organization_id=$1 AND o.status='paid'`;if(uuid(ev)){args.push(ev);where+=` AND e.id=$${args.length}`}if(q){args.push('%'+q.toLowerCase()+'%');where+=` AND (lower(u.full_name) LIKE $${args.length} OR lower(u.email) LIKE $${args.length} OR lower(o.id::text) LIKE $${args.length})`}
   const r=await p.query(`SELECT ${ORDER_FIELDS} ${EVENT_ORDERS} WHERE ${where} ORDER BY o.created_at DESC LIMIT 300`,args);
   const totals=await p.query(`SELECT count(DISTINCT o.id)::int orders,COALESCE(sum(o.total_minor),0)::bigint gross_minor,(SELECT count(*)::int FROM tickets t JOIN order_items oi ON oi.id=t.order_item_id JOIN orders o2 ON o2.id=oi.order_id JOIN reservations r2 ON r2.id=o2.reservation_id JOIN events e2 ON e2.id=r2.event_id WHERE e2.organization_id=$1 AND t.golden) golden ${EVENT_ORDERS} WHERE e.organization_id=$1 AND o.status='paid'`,[org]);
   return response(res,200,{purchases:withFolio(r.rows),totals:totals.rows[0]}),true}
  if(parts[5]==='events'&&uuid(parts[6])&&parts[7]==='features'&&M==='GET'){await producerUser(req,ctx,org);const e=await ownEvent(ctx,org,parts[6]);const [golden,now,addons,types]=await Promise.all([
    p.query('SELECT * FROM event_golden_config WHERE event_id=$1',[e.id]),
    p.query(`SELECT n.*,t.name ticket_type,(SELECT count(*)::int FROM now_signups s WHERE s.campaign_id=n.id) signups FROM now_campaigns n JOIN ticket_types t ON t.id=n.ticket_type_id WHERE n.event_id=$1 ORDER BY n.opens_at`,[e.id]),
    p.query(`SELECT a.*,(SELECT COALESCE(sum(x.quantity),0)::int FROM order_addons x JOIN orders o ON o.id=x.order_id WHERE x.addon_id=a.id AND o.status='paid') sold FROM event_addons a WHERE a.event_id=$1 ORDER BY a.sort_order,a.created_at`,[e.id]),
    p.query(`SELECT t.id,t.name,t.price_minor,t.quantity_total,t.quantity_reserved,(SELECT COALESCE(sum(oi.quantity),0)::int FROM order_items oi JOIN orders o ON o.id=oi.order_id WHERE oi.ticket_type_id=t.id AND o.status='paid') sold,(SELECT COALESCE(sum(oi.quantity*oi.unit_price_minor),0)::bigint FROM order_items oi JOIN orders o ON o.id=oi.order_id WHERE oi.ticket_type_id=t.id AND o.status='paid') gross_minor FROM ticket_types t WHERE t.event_id=$1 ORDER BY t.price_minor`,[e.id])]);
   return response(res,200,{event:e,golden:golden.rows[0]||{enabled:false,odds:100,max_winners:10,benefit_kind:'upgrade',benefit_title:'Upgrade de sección'},now:now.rows.map(x=>({...x,state:nowState(x)})),addons:addons.rows,ticketTypes:types.rows}),true}
  if(parts[5]==='events'&&uuid(parts[6])&&parts[7]==='golden'&&M==='PUT'){const s=await producerUser(req,ctx,org),e=await ownEvent(ctx,org,parts[6]),d=await reqBody(req);const kind=BENEFIT_KINDS.includes(d.benefitKind)?d.benefitKind:'upgrade',title=clean(d.benefitTitle,120)||'Upgrade de sección',odds=Math.max(2,Math.min(100000,Math.trunc(Number(d.odds)||100))),max=Number.isFinite(Number(d.maxWinners))&&d.maxWinners!==''&&d.maxWinners!==null?Math.max(0,Math.min(10000,Math.trunc(Number(d.maxWinners)))):10;
   if(kind==='ticket'&&d.benefitEventId&&!uuid(d.benefitEventId))throw invalid('Evento de regalo inválido');
   await p.query(`INSERT INTO event_golden_config(event_id,enabled,odds,max_winners,benefit_kind,benefit_title,benefit_detail,benefit_event_id,updated_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT(event_id) DO UPDATE SET enabled=EXCLUDED.enabled,odds=EXCLUDED.odds,max_winners=EXCLUDED.max_winners,benefit_kind=EXCLUDED.benefit_kind,benefit_title=EXCLUDED.benefit_title,benefit_detail=EXCLUDED.benefit_detail,benefit_event_id=EXCLUDED.benefit_event_id,updated_by=EXCLUDED.updated_by,updated_at=now()`,[e.id,d.enabled===true,odds,max,kind,title,clean(d.benefitDetail,500)||null,kind==='ticket'&&uuid(d.benefitEventId)?d.benefitEventId:null,s.user_id]);
   await syncFlags(p,e.id);await audit(s.user_id,'producer.golden.config','event',e.id,{enabled:d.enabled===true,odds,kind});return response(res,200,{ok:true}),true}
  if(parts[5]==='events'&&uuid(parts[6])&&parts[7]==='now'&&M==='POST'){const s=await producerUser(req,ctx,org),e=await ownEvent(ctx,org,parts[6]),d=await reqBody(req);if(!uuid(d.ticketTypeId))throw invalid('Elige el tipo de boleto para Now!');const tt=await p.query('SELECT id FROM ticket_types WHERE id=$1 AND event_id=$2',[d.ticketTypeId,e.id]);if(!tt.rowCount)throw invalid('Tipo de boleto no pertenece al evento',404);
   let opens=d.opensAt?new Date(d.opensAt):null;if(!opens&&Number(d.hoursBefore)>0&&e.starts_at)opens=new Date(+new Date(e.starts_at)-Number(d.hoursBefore)*3600000);if(!opens||Number.isNaN(+opens))throw invalid('Indica cuándo abre Now! (fecha u horas antes del evento)');
   const closes=d.closesAt?new Date(d.closesAt):(e.starts_at?new Date(e.starts_at):null);const quota=Math.trunc(Number(d.quota)),maxU=Math.max(1,Math.min(8,Math.trunc(Number(d.maxPerUser)||2)));if(!(quota>0))throw invalid('Cupo Now! requerido');const price=d.priceMinor===undefined||d.priceMinor===null||d.priceMinor===''?null:Math.trunc(Number(d.priceMinor));if(price!==null&&!(price>=0))throw invalid('Precio inválido');
   const r=await p.query(`INSERT INTO now_campaigns(event_id,ticket_type_id,function_label,opens_at,closes_at,price_minor,quota,max_per_user,enabled,created_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) ON CONFLICT(ticket_type_id) DO UPDATE SET function_label=EXCLUDED.function_label,opens_at=EXCLUDED.opens_at,closes_at=EXCLUDED.closes_at,price_minor=EXCLUDED.price_minor,quota=EXCLUDED.quota,max_per_user=EXCLUDED.max_per_user,enabled=EXCLUDED.enabled,updated_at=now() RETURNING id`,[e.id,d.ticketTypeId,clean(d.functionLabel,80)||null,opens,closes,price,quota,maxU,d.enabled!==false,s.user_id]);
   await syncFlags(p,e.id);await audit(s.user_id,'producer.now.upsert','event',e.id,{campaignId:r.rows[0].id});return response(res,201,{campaignId:r.rows[0].id}),true}
  if(parts[5]==='now'&&uuid(parts[6])&&M==='PATCH'){const s=await producerUser(req,ctx,org),d=await reqBody(req);const r=await p.query(`UPDATE now_campaigns n SET enabled=COALESCE($1,n.enabled),updated_at=now() FROM events e WHERE n.id=$2 AND e.id=n.event_id AND e.organization_id=$3 RETURNING n.event_id`,[typeof d.enabled==='boolean'?d.enabled:null,parts[6],org]);if(!r.rowCount)throw invalid('Campaña no encontrada',404);await syncFlags(p,r.rows[0].event_id);await audit(s.user_id,'producer.now.toggle','now_campaign',parts[6],{enabled:d.enabled});return response(res,200,{ok:true}),true}
  if(parts[5]==='events'&&uuid(parts[6])&&parts[7]==='addons'&&M==='POST'){const s=await producerUser(req,ctx,org),e=await ownEvent(ctx,org,parts[6]),d=await reqBody(req);const title=clean(d.title,100),price=Math.trunc(Number(d.priceMinor)),stock=Math.trunc(Number(d.stock));if(title.length<2||!(price>=0)||!(stock>=0))throw invalid('Nombre, precio en centavos y stock requeridos');
   const r=await p.query(`INSERT INTO event_addons(event_id,kind,title,description,price_minor,stock,max_per_order,image_url,sort_order) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,[e.id,ADDON_KINDS.includes(d.kind)?d.kind:'merch',title,clean(d.description,400)||null,price,stock,Math.max(1,Math.min(20,Math.trunc(Number(d.maxPerOrder)||4))),/^https:\/\//.test(String(d.imageUrl||''))?clean(d.imageUrl,500):null,Math.trunc(Number(d.sortOrder)||0)]);
   await syncFlags(p,e.id);await audit(s.user_id,'producer.addon.create','event',e.id,{addonId:r.rows[0].id});return response(res,201,{addonId:r.rows[0].id}),true}
  if(parts[5]==='addons'&&uuid(parts[6])&&M==='PATCH'){const s=await producerUser(req,ctx,org),d=await reqBody(req);const num=x=>x===undefined||x===null||x===''?null:Math.max(0,Math.trunc(Number(x)));const r=await p.query(`UPDATE event_addons a SET active=COALESCE($1,a.active),stock=COALESCE($2,a.stock),price_minor=COALESCE($3,a.price_minor) FROM events e WHERE a.id=$4 AND e.id=a.event_id AND e.organization_id=$5 RETURNING a.event_id`,[typeof d.active==='boolean'?d.active:null,num(d.stock),num(d.priceMinor),parts[6],org]);if(!r.rowCount)throw invalid('Add-on no encontrado',404);await syncFlags(p,r.rows[0].event_id);await audit(s.user_id,'producer.addon.update','event_addon',parts[6]);return response(res,200,{ok:true}),true}
  if(parts[5]==='tickets'&&uuid(parts[6])&&parts[7]==='delivery'&&M==='PATCH'){const s=await producerUser(req,ctx,org),d=await reqBody(req);if(!['provisional','delivering','final'].includes(d.status))throw invalid('Estado de entrega inválido');const r=await p.query(`UPDATE tickets t SET delivery_status=$1,external_reference=COALESCE($2,t.external_reference) FROM order_items oi,orders o,reservations re,events e WHERE t.id=$3 AND oi.id=t.order_item_id AND o.id=oi.order_id AND re.id=o.reservation_id AND e.id=re.event_id AND e.organization_id=$4 RETURNING t.owner_user_id`,[d.status,clean(d.externalReference,120)||null,parts[6],org]);if(!r.rowCount)throw invalid('Boleto no encontrado',404);
   if(d.status==='final'&&r.rows[0].owner_user_id)await p.query(`INSERT INTO user_notifications(user_id,kind,title,message,action_url) VALUES($1,'ticket_final','Tu boleto final está listo','Ya puedes usar tu boleto final en la entrada.','/app.html#/boletos')`,[r.rows[0].owner_user_id]);
   await audit(s.user_id,'producer.ticket.delivery','ticket',parts[6],{status:d.status});return response(res,200,{ok:true}),true}
 }

 // ── Empresas ──
 if(parts[2]==='orgs'&&uuid(parts[3])&&parts[4]==='company'){const org=parts[3];
  if(parts[5]==='stats'&&M==='GET'){await ctx.organizationManager(req,org);const [emp,use,top,monthly]=await Promise.all([
    p.query(`SELECT count(*)::int total,count(*) FILTER(WHERE active)::int active,count(*) FILTER(WHERE NOT active)::int inactive,count(*) FILTER(WHERE active AND claimed_by IS NOT NULL)::int claimed,count(*) FILTER(WHERE active AND approved_at IS NOT NULL)::int approved FROM company_employees WHERE organization_id=$1`,[org]),
    p.query(`SELECT count(DISTINCT o.id)::int orders,count(DISTINCT o.user_id)::int buyers,COALESCE(sum(o.total_minor),0)::bigint spend_minor FROM orders o JOIN company_employees ce ON ce.claimed_by=o.user_id AND ce.organization_id=$1 AND ce.active WHERE o.status='paid' AND o.created_at>now()-interval '90 days'`,[org]),
    p.query(`SELECT e.title,count(DISTINCT o.id)::int orders FROM orders o JOIN company_employees ce ON ce.claimed_by=o.user_id AND ce.organization_id=$1 AND ce.active JOIN reservations r ON r.id=o.reservation_id JOIN events e ON e.id=r.event_id WHERE o.status='paid' GROUP BY e.title ORDER BY orders DESC LIMIT 6`,[org]),
    p.query(`SELECT to_char(date_trunc('month',o.created_at),'YYYY-MM') AS month,count(DISTINCT o.id)::int orders FROM orders o JOIN company_employees ce ON ce.claimed_by=o.user_id AND ce.organization_id=$1 WHERE o.status='paid' AND o.created_at>now()-interval '6 months' GROUP BY 1 ORDER BY 1`,[org])]);
   const e=emp.rows[0];return response(res,200,{employees:e,adoptionPct:e.active?Math.round(e.claimed/e.active*100):0,usage:use.rows[0],topEvents:top.rows,monthly:monthly.rows}),true}
  if(parts[5]==='employees'&&M==='GET'){await ctx.organizationManager(req,org);const q=clean(url.searchParams.get('q'),80).toLowerCase();const r=await p.query(`SELECT ce.id,ce.employee_code,ce.given_name,ce.rfc,ce.active,ce.claimed_by IS NOT NULL claimed,ce.approved_at,ce.deactivated_at,ce.updated_at,u.full_name account_name FROM company_employees ce LEFT JOIN app_users u ON u.id=ce.claimed_by WHERE ce.organization_id=$1 AND ($2='' OR lower(ce.given_name||' '||ce.employee_code||' '||COALESCE(ce.rfc,'')) LIKE '%'||$2||'%') ORDER BY ce.active DESC,ce.updated_at DESC LIMIT 500`,[org,q]);return response(res,200,{employees:r.rows}),true}
  if(parts[5]==='employees'&&parts.length===6&&M==='POST'){const s=await ctx.organizationManager(req,org),d=await reqBody(req);const code=clean(d.employeeCode,64),name=clean(d.givenName,80),rfc=d.rfc?normalizeRfc(d.rfc):null;if(!/^[-_a-z0-9.]{1,64}$/i.test(code)||!name)throw invalid('Número de colaborador y nombre requeridos');if(rfc&&!validRfc(rfc))throw invalid('RFC inválido');
   const c=await p.connect();try{await c.query('BEGIN');const r=await c.query(`INSERT INTO company_employees(organization_id,employee_code,given_name,rfc,active) VALUES($1,$2,$3,$4,true) ON CONFLICT(organization_id,employee_code) DO UPDATE SET given_name=EXCLUDED.given_name,rfc=COALESCE(EXCLUDED.rfc,company_employees.rfc),active=true,deactivated_at=NULL,updated_at=now() RETURNING id`,[org,code,name,rfc]);const linked=await linkEmployeeByRfc(c,{orgId:org,code,rfc});await c.query('COMMIT');await audit(s.user_id,'employee.alta','organization',org,{code,linked:!!linked});return response(res,201,{employeeId:r.rows[0].id,linkedExistingAccount:!!linked}),true}catch(e){await c.query('ROLLBACK');throw e}finally{c.release()}}
  if(parts[5]==='employees'&&uuid(parts[6])&&(parts[7]==='deactivate'||parts[7]==='reactivate')&&M==='POST'){const s=await ctx.organizationManager(req,org);const c=await p.connect();try{await c.query('BEGIN');const on=parts[7]==='reactivate';const r=await c.query(`UPDATE company_employees SET active=$1,deactivated_at=CASE WHEN $1 THEN NULL ELSE now() END,approved_at=CASE WHEN $1 THEN approved_at ELSE NULL END,updated_at=now() WHERE id=$2 AND organization_id=$3 AND active<>$1 RETURNING *`,[on,parts[6],org]);if(!r.rowCount)throw invalid('Colaborador no encontrado o sin cambios',404);let promo=false;if(!on)promo=await employeeExit(c,{orgId:org,employee:r.rows[0]});await c.query('COMMIT');await audit(s.user_id,on?'employee.reactivate':'employee.baja','employee',parts[6]);return response(res,200,{ok:true,active:on,exitOfferSent:promo,note:on?'Beneficios reactivados en la misma cuenta':'Solo se inactivaron los beneficios; la cuenta del colaborador sigue activa'}),true}catch(e){await c.query('ROLLBACK');throw e}finally{c.release()}}
 }

 // ── Staff ──
 if(parts[2]==='staff'){
  if(parts[3]==='me'&&M==='GET'){const s=await requireUser(req);const r=await p.query(`SELECT o.id,o.name,m.role,COALESCE((SELECT json_agg(json_build_object('id',e.id,'title',e.title,'starts_at',e.starts_at,'ticketing_mode',e.ticketing_mode,'total',(SELECT count(*) FROM tickets t JOIN order_items oi ON oi.id=t.order_item_id JOIN orders o2 ON o2.id=oi.order_id AND o2.status='paid' JOIN reservations r ON r.id=o2.reservation_id WHERE r.event_id=e.id AND t.status IN('valid','used')),'inside',(SELECT count(*) FROM tickets t JOIN order_items oi ON oi.id=t.order_item_id JOIN orders o2 ON o2.id=oi.order_id JOIN reservations r ON r.id=o2.reservation_id WHERE r.event_id=e.id AND t.status='used')) ORDER BY e.starts_at) FROM events e WHERE e.organization_id=o.id AND e.status='published' AND (e.starts_at IS NULL OR e.starts_at>now()-interval '2 days')),'[]') events FROM organization_members m JOIN organizations o ON o.id=m.organization_id WHERE m.user_id=$1 AND m.role IN('owner','admin','manager','staff','scanner') ORDER BY o.name`,[s.user_id]);return response(res,200,{user:{name:s.full_name,email:s.email},organizations:r.rows}),true}
  const org=parts[3];
  if(uuid(org)&&parts[4]==='events'&&uuid(parts[5])&&parts[6]==='scan'&&M==='POST'){const s=await staffUser(req,ctx,org),e=await ownEvent(ctx,org,parts[5]),d=await reqBody(req),id=ctx.verifiedTicket(clean(d.qrPayload,3000));if(!id)throw invalid('QR inválido o vencido: pide que actualicen el boleto',403);
   const c=await p.connect();try{await c.query('BEGIN');const r=await c.query(`SELECT t.id,t.status,t.delivery_status,t.golden,t.golden_benefit,o.id order_id,u.full_name,tt.name ticket_type,es.section_name,es.row_label,es.seat_label FROM tickets t JOIN order_items oi ON oi.id=t.order_item_id JOIN orders o ON o.id=oi.order_id JOIN reservations re ON re.id=o.reservation_id LEFT JOIN ticket_types tt ON tt.id=oi.ticket_type_id LEFT JOIN app_users u ON u.id=t.owner_user_id LEFT JOIN event_seats es ON es.id=t.seat_id WHERE t.id=$1 AND re.event_id=$2 FOR UPDATE OF t`,[id,e.id]);const t=r.rows[0];
    if(!t){await c.query('ROLLBACK');throw invalid('Boleto de otro evento',409)}
    if(t.status!=='valid'){await c.query(`INSERT INTO ticket_scans(ticket_id,scanned_by,result) VALUES($1,$2,'rejected')`,[id,s.user_id]);await c.query('COMMIT');return response(res,409,{accepted:false,error:t.status==='used'?'Boleto ya utilizado':'Boleto no válido',ticket:{...t,folio:folio(t.order_id)}}),true}
    await c.query(`UPDATE tickets SET status='used',used_at=now() WHERE id=$1`,[id]);await c.query(`INSERT INTO ticket_scans(ticket_id,scanned_by,result) VALUES($1,$2,'accepted')`,[id,s.user_id]);const ad=await c.query(`SELECT id,title,quantity,delivered_at FROM order_addons WHERE order_id=$1`,[t.order_id]);await c.query('COMMIT');
    return response(res,200,{accepted:true,ticket:{...t,folio:folio(t.order_id)},addons:ad.rows}),true}catch(err){await c.query('ROLLBACK').catch(()=>{});throw err}finally{c.release()}}
  if(uuid(org)&&parts[4]==='events'&&uuid(parts[5])&&parts[6]==='lookup'&&M==='GET'){await staffUser(req,ctx,org);const e=await ownEvent(ctx,org,parts[5]);const raw=clean(url.searchParams.get('q'),80);const q=raw.toLowerCase().replace(/^td-/,'');if(q.length<3)throw invalid('Escribe al menos 3 caracteres: folio, nombre o correo');
   const r=await p.query(`SELECT ${ORDER_FIELDS} ${EVENT_ORDERS} WHERE e.id=$1 AND o.status='paid' AND (replace(o.id::text,'-','') LIKE $2||'%' OR lower(u.full_name) LIKE '%'||$2||'%' OR lower(u.email) LIKE '%'||$2||'%' OR EXISTS(SELECT 1 FROM tickets t JOIN order_items oi ON oi.id=t.order_item_id WHERE oi.order_id=o.id AND lower(t.external_reference)=$2)) ORDER BY o.created_at DESC LIMIT 25`,[e.id,q]);
   return response(res,200,{event:{id:e.id,title:e.title,ticketing_mode:e.ticketing_mode},orders:withFolio(r.rows)}),true}
  if(uuid(org)&&parts[4]==='events'&&uuid(parts[5])&&parts[6]==='orders'&&uuid(parts[7])&&parts[8]==='access'&&M==='POST'){const s=await staffUser(req,ctx,org),e=await ownEvent(ctx,org,parts[5]),d=await reqBody(req);const c=await p.connect();try{await c.query('BEGIN');const o=await c.query(`SELECT o.id FROM orders o JOIN reservations r ON r.id=o.reservation_id WHERE o.id=$1 AND r.event_id=$2 AND o.status='paid' FOR UPDATE OF o`,[parts[7],e.id]);if(!o.rowCount)throw invalid('Compra no encontrada para este evento',404);
    const pending=await c.query(`SELECT t.id FROM tickets t JOIN order_items oi ON oi.id=t.order_item_id WHERE oi.order_id=$1 AND t.status='valid' ORDER BY t.created_at FOR UPDATE OF t`,[o.rows[0].id]);const people=Math.max(1,Math.min(pending.rowCount||1,Math.trunc(Number(d.people)||pending.rowCount||1)));if(!pending.rowCount)throw invalid('Todos los accesos de esta compra ya se usaron',409);
    const ids=pending.rows.slice(0,people).map(x=>x.id);await c.query(`UPDATE tickets SET status='used',used_at=now() WHERE id=ANY($1::uuid[])`,[ids]);for(const id of ids)await c.query(`INSERT INTO ticket_scans(ticket_id,scanned_by,result) VALUES($1,$2,'accepted_manual')`,[id,s.user_id]);
    await c.query(`INSERT INTO order_access_checks(order_id,event_id,checked_by,people,notes) VALUES($1,$2,$3,$4,$5)`,[o.rows[0].id,e.id,s.user_id,ids.length,clean(d.notes,300)||null]);await c.query('COMMIT');return response(res,200,{ok:true,admitted:ids.length,remaining:pending.rowCount-ids.length}),true}catch(err){await c.query('ROLLBACK');throw err}finally{c.release()}}
  if(uuid(org)&&parts[4]==='order-addons'&&uuid(parts[5])&&parts[6]==='deliver'&&M==='POST'){const s=await staffUser(req,ctx,org);const r=await p.query(`UPDATE order_addons x SET delivered_at=now(),delivered_by=$1 FROM event_addons a,events e WHERE x.id=$2 AND a.id=x.addon_id AND e.id=a.event_id AND e.organization_id=$3 AND x.delivered_at IS NULL RETURNING x.id,x.title,x.quantity,x.delivered_at`,[s.user_id,parts[5],org]);if(!r.rowCount)throw invalid('Add-on no encontrado o ya entregado',409);return response(res,200,{ok:true,addon:r.rows[0]}),true}
 }

 // ── Studio (admin de TADAA!) ──
 if(parts[2]==='admin'&&parts[3]==='studio'&&M==='GET'){requireAdmin(req);const [k,ev,now,reqs,chk,orgs]=await Promise.all([
   p.query(`SELECT (SELECT count(DISTINCT oi.order_id)::int FROM tickets t JOIN order_items oi ON oi.id=t.order_item_id WHERE t.delivery_status='provisional' AND t.status='valid') provisional,
     (SELECT count(DISTINCT oi.order_id)::int FROM tickets t JOIN order_items oi ON oi.id=t.order_item_id WHERE t.delivery_status='delivering' AND t.status='valid') delivering,
     (SELECT count(*)::int FROM tickets WHERE delivery_status='final' AND created_at>=date_trunc('day',now() AT TIME ZONE 'America/Mexico_City') AT TIME ZONE 'America/Mexico_City') finals_today,
     (SELECT COALESCE(sum(total_minor),0)::bigint FROM orders WHERE status='paid' AND created_at>now()-interval '7 days') week_minor,
     (SELECT COALESCE(sum(total_minor),0)::bigint FROM orders WHERE status='paid' AND created_at BETWEEN now()-interval '14 days' AND now()-interval '7 days') prev_week_minor`),
   p.query(`SELECT e.id,e.title,e.slug,e.status,e.ticketing_mode,e.starts_at,e.metadata,v.name venue,x.hero_url,
     (SELECT COALESCE(sum(quantity_total),0)::int FROM ticket_types t WHERE t.event_id=e.id) cap,(SELECT COALESCE(sum(quantity_reserved),0)::int FROM ticket_types t WHERE t.event_id=e.id) sold,
     EXISTS(SELECT 1 FROM now_campaigns n WHERE n.event_id=e.id) has_now,EXISTS(SELECT 1 FROM now_campaigns n WHERE n.event_id=e.id AND n.enabled AND (n.closes_at IS NULL OR n.closes_at>now())) now_on
     FROM events e LEFT JOIN venues v ON v.id=e.venue_id LEFT JOIN event_extras x ON x.event_id=e.id WHERE e.status IN('published','draft') ORDER BY (e.status='published') DESC,e.starts_at NULLS LAST LIMIT 60`),
   p.query(`SELECT n.*,e.title,t.name ticket_type,(SELECT count(*)::int FROM now_signups s WHERE s.campaign_id=n.id) signups FROM now_campaigns n JOIN events e ON e.id=n.event_id JOIN ticket_types t ON t.id=n.ticket_type_id WHERE n.enabled AND (n.closes_at IS NULL OR n.closes_at>now()) ORDER BY n.opens_at LIMIT 1`),
   p.query(`SELECT o.id,e.title,tt.name zone,count(t.id)::int qty,min(t.delivery_status) status,o.created_at FROM tickets t JOIN order_items oi ON oi.id=t.order_item_id JOIN orders o ON o.id=oi.order_id JOIN reservations r ON r.id=o.reservation_id JOIN events e ON e.id=r.event_id LEFT JOIN ticket_types tt ON tt.id=oi.ticket_type_id WHERE t.delivery_status IN('provisional','delivering') AND t.status='valid' GROUP BY o.id,e.title,tt.name,o.created_at ORDER BY o.created_at LIMIT 8`),
   p.query(`SELECT e.title,count(t.id)::int total,count(t.id) FILTER(WHERE t.status='used')::int inside FROM events e JOIN reservations r ON r.event_id=e.id JOIN orders o ON o.reservation_id=r.id AND o.status='paid' JOIN order_items oi ON oi.order_id=o.id JOIN tickets t ON t.order_item_id=oi.id WHERE e.ticketing_mode='tadaa' AND e.starts_at>now()-interval '1 day' GROUP BY e.id,e.title,e.starts_at ORDER BY e.starts_at LIMIT 1`),
   p.query(`SELECT o.id,o.name,o.slug,array_agg(DISTINCT a.kind) kinds,(SELECT count(*)::int FROM organization_members m WHERE m.organization_id=o.id) members FROM organizations o LEFT JOIN partner_agreements a ON a.organization_id=o.id AND a.status='active' WHERE o.status='active' GROUP BY o.id ORDER BY o.name LIMIT 100`)]);
  return response(res,200,{kpis:k.rows[0],events:ev.rows,now:now.rows[0]||null,requests:withFolio(reqs.rows),checkin:chk.rows[0]||null,organizations:orgs.rows}),true}
 if(parts[2]==='admin'&&parts[3]==='events'&&uuid(parts[4])&&parts[5]==='now'&&M==='PATCH'){requireAdmin(req);const d=await reqBody(req);const r=await p.query(`UPDATE now_campaigns SET enabled=$1,updated_at=now() WHERE event_id=$2 RETURNING id`,[d.enabled===true,parts[4]]);if(!r.rowCount)throw invalid('Este evento no tiene campañas Now!. Créala desde el portal del productor.',404);await syncFlags(p,parts[4]);await audit(null,'admin.now.toggle','event',parts[4],{enabled:d.enabled===true});return response(res,200,{ok:true,campaigns:r.rowCount}),true}
 if(parts[2]==='admin'&&parts[3]==='orders'&&uuid(parts[4])&&['confirm','deliver','reject'].includes(parts[5])&&M==='POST'){requireAdmin(req);const d=await reqBody(req);const act=parts[5];
  const set=act==='confirm'?`delivery_status='delivering'`:act==='deliver'?`delivery_status='final'`:`status='cancelled'`;
  const r=await p.query(`UPDATE tickets t SET ${set},external_reference=COALESCE($2,t.external_reference) FROM order_items oi WHERE oi.id=t.order_item_id AND oi.order_id=$1 AND t.status='valid' RETURNING t.owner_user_id`,[parts[4],clean(d.externalReference,120)||null]);if(!r.rowCount)throw invalid('Solicitud no encontrada',404);
  const u=r.rows[0].owner_user_id;const msg={confirm:['Tu solicitud fue confirmada','El productor confirmó tus lugares. Te avisamos cuando lleguen tus boletos oficiales.'],deliver:['Tus boletos están listos','Ya puedes ver tu acceso en Mi Wallet.'],reject:['Tu solicitud no pudo confirmarse','No hubo disponibilidad. Se reembolsará tu pago.']}[act];
  if(u)await p.query(`INSERT INTO user_notifications(user_id,kind,title,message,action_url) VALUES($1,'request_'||$2,$3,$4,'/index.html#wallet')`,[u,act,msg[0],msg[1]]);
  if(act==='reject')await p.query(`UPDATE orders SET status='refunded',updated_at=now() WHERE id=$1`,[parts[4]]);
  await audit(null,'admin.request.'+act,'order',parts[4]);return response(res,200,{ok:true,tickets:r.rowCount}),true}
 if(parts[2]==='admin'&&parts[3]==='orgs'&&uuid(parts[4])&&parts[5]==='members'&&M==='POST'){requireAdmin(req);const d=await reqBody(req);const email=clean(d.email,254).toLowerCase(),role=['owner','admin','manager','staff','scanner'].includes(d.role)?d.role:'staff';
  const u=await p.query('SELECT id,full_name FROM app_users WHERE email=$1',[email]);if(!u.rowCount)throw invalid('Esa persona primero debe crear su cuenta TADAA! con ese correo',404);
  await p.query(`INSERT INTO organization_members(organization_id,user_id,role) VALUES($1,$2,$3) ON CONFLICT(organization_id,user_id) DO UPDATE SET role=EXCLUDED.role`,[parts[4],u.rows[0].id,role]);
  await p.query(`INSERT INTO user_notifications(user_id,kind,title,message,action_url) VALUES($1,'org_invite','Te agregaron a un equipo',$2,$3)`,[u.rows[0].id,'Ahora tienes rol '+role+' en una organización de TADAA!.',role==='staff'||role==='scanner'?'/index.html#staff':'/index.html#productor']);
  await audit(null,'admin.org.member','organization',parts[4],{role});return response(res,201,{ok:true,name:u.rows[0].full_name,role}),true}
 if(parts[2]==='admin'&&parts[3]==='orgs'&&uuid(parts[4])&&parts[5]==='members'&&M==='GET'){requireAdmin(req);const r=await p.query(`SELECT m.role,u.email,u.full_name FROM organization_members m JOIN app_users u ON u.id=m.user_id WHERE m.organization_id=$1 ORDER BY m.created_at`,[parts[4]]);return response(res,200,{members:r.rows}),true}

 // ── Admin TADAA! ──
 if(parts[2]==='admin'&&parts[3]==='events'&&uuid(parts[4])&&parts[5]==='flags'&&M==='PATCH'){requireAdmin(req);const d=await reqBody(req);const patch={};for(const k of META_KEYS)if(d[k]!==undefined)patch[k]=k==='tadaa_original'||k==='preventa'||k==='proximamente'?d[k]===true:d[k];if(patch.logo_url&&!/^(https:\/\/|\/|img\/)/.test(String(patch.logo_url)))throw invalid('Logo debe ser https o ruta relativa');
  const s=JSON.stringify(patch);if(s.length>60000)throw invalid('Metadata demasiado grande');const r=await p.query(`UPDATE events SET metadata=metadata||$1::jsonb,updated_at=now() WHERE id=$2 RETURNING metadata`,[s,parts[4]]);if(!r.rowCount)throw invalid('Evento no encontrado',404);if(typeof d.hero_url==='string'){const h=d.hero_url.trim().slice(0,500);if(h&&!/^(https:\/\/|\/|img\/)/.test(h))throw invalid('Imagen debe ser https o ruta relativa');await p.query(`INSERT INTO event_extras(event_id,hero_url,poster_url) VALUES($1,$2,$2) ON CONFLICT(event_id) DO UPDATE SET hero_url=EXCLUDED.hero_url,poster_url=COALESCE(NULLIF(EXCLUDED.poster_url,''),event_extras.poster_url)`,[parts[4],h])}return response(res,200,{ok:true,metadata:r.rows[0].metadata}),true}
 if(pathname==='/api/v2/membership/plan'&&M==='GET'){const ss=await ctx.session(req).catch(()=>null);let quote=null;if(ss?.user_id){const c=await p.connect();try{quote=await membershipQuote(c,ss.user_id)}finally{c.release()}}return response(res,200,{priceMinor:MEMBERSHIP_PRICE_MINOR,currency:'MXN',period:'mes',quote}),true}
 if(pathname==='/api/v2/cine/estrenos'&&M==='GET')return response(res,200,await estrenos()),true;
 // ── Landings de obras y presentaciones por prospecto ──
 const SLUG=/^[a-z0-9-]{2,80}$/;
 // Pase de invitación con QR dinámico (cambia cada minuto). Es una credencial de cortesía para la landing:
 // la firma permite que el staff verifique que el código salió de TADAA! y en qué minuto se generó.
 if(parts[2]==='landings'&&parts[4]==='invite-qr'&&parts.length===5&&M==='GET'){const sl=String(parts[3]||'');if(!SLUG.test(sl))throw invalid('Landing no encontrada',404);
  const g=clean(url.searchParams.get('g')||'Invitado',80),n=Math.max(1,Math.min(10,parseInt(url.searchParams.get('n'),10)||1)),m=Math.floor(Date.now()/60000);
  const body=['TADAA','PRENSA',sl,n,g,m].join('|'),sig=crypto.createHmac('sha256',process.env.QR_SECRET||process.env.SESSION_SECRET||'tadaa-invite').update(body).digest('base64url').slice(0,12);
  const {default:QR}=await import('qrcode');const svg=await QR.toString(body+'|'+sig,{type:'svg',margin:1,errorCorrectionLevel:'M',color:{dark:'#14050A',light:'#FFFFFF'}});
  res.writeHead(200,{'Content-Type':'image/svg+xml; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(svg);return true}
 if(parts[2]==='landings'&&parts.length===4&&M==='GET'){const sl=String(parts[3]||'');if(!SLUG.test(sl))throw invalid('Landing no encontrada',404);
  const r=await p.query(`SELECT slug,title,config,status,updated_at FROM show_landings WHERE slug=$1 AND status<>'archived'`,[sl]);if(!r.rowCount)throw invalid('Landing no encontrada',404);return response(res,200,{landing:r.rows[0]}),true}
 if(parts[2]==='pitch'&&parts.length===4&&M==='GET'){const sl=String(parts[3]||'');if(!SLUG.test(sl))throw invalid('Presentación no encontrada',404);
  const r=await p.query(`UPDATE pitch_decks d SET views=views+1,last_viewed_at=now() WHERE slug=$1 AND status<>'archived' RETURNING d.slug,d.prospect,d.contact_name,d.logo_url,d.message,d.landing_slug,d.config`,[sl]);if(!r.rowCount)throw invalid('Presentación no encontrada',404);
  const d=r.rows[0];let landing=null;if(d.landing_slug){const l=await p.query(`SELECT slug,title,config->'hero' hero,config->'theme' theme,config->'card' card FROM show_landings WHERE slug=$1`,[d.landing_slug]);landing=l.rows[0]||null}
  return response(res,200,{deck:{...d,landing}}),true}
 if(parts[2]==='pitch'&&parts[4]==='lead'&&parts.length===5&&M==='POST'){const d=await reqBody(req);const name=clean(d.name,120),email=clean(d.email,160).toLowerCase(),org=clean(d.organization,160);
  if(!name||!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))throw invalid('Escribe tu nombre y un correo válido');
  const k=await p.query(`SELECT id FROM pitch_decks WHERE slug=$1`,[String(parts[3])]);const recent=await p.query(`SELECT count(*)::int n FROM pitch_leads WHERE email=$1 AND created_at>now()-interval '10 minutes'`,[email]);if(recent.rows[0].n>3)throw invalid('Ya recibimos tus datos, gracias',429);
  await p.query(`INSERT INTO pitch_leads(deck_id,name,organization,email) VALUES($1,$2,$3,$4)`,[k.rows[0]?.id||null,name,org||null,email]);return response(res,201,{ok:true}),true}
 if(parts[2]==='admin'&&parts[3]==='landings'){requireAdmin(req);
  if(parts.length===4&&M==='GET'){const r=await p.query(`SELECT l.id,l.slug,l.title,l.status,l.config,l.updated_at,(SELECT count(*)::int FROM pitch_decks d WHERE d.landing_slug=l.slug) decks FROM show_landings l ORDER BY l.updated_at DESC`);return response(res,200,{landings:r.rows}),true}
  if(parts.length===4&&M==='POST'){const d=await reqBody(req);const sl=clean(d.slug,80).toLowerCase();if(!SLUG.test(sl))throw invalid('Slug inválido: minúsculas, números y guiones');const title=clean(d.title,160);if(!title)throw invalid('Escribe el nombre de la obra');
   let cfg=d.config&&typeof d.config==='object'?d.config:{};if(d.copyFrom){const c=await p.query(`SELECT config FROM show_landings WHERE slug=$1`,[String(d.copyFrom)]);if(c.rowCount)cfg={...c.rows[0].config,...cfg}}
   cfg.hero={...(cfg.hero||{}),title};
   const r=await p.query(`INSERT INTO show_landings(slug,title,config,status) VALUES($1,$2,$3,'draft') RETURNING id,slug`,[sl,title,JSON.stringify(cfg)]).catch(e=>{if(e.code==='23505')throw invalid('Ya existe una landing con ese slug',409);throw e});return response(res,201,r.rows[0]),true}
  if(parts.length===5&&M==='PATCH'){const d=await reqBody(req);const sets=[],vals=[];
   if(d.title!==undefined){vals.push(clean(d.title,160));sets.push('title=$'+vals.length)}
   if(d.status!==undefined){if(!['draft','published','archived'].includes(d.status))throw invalid('Estado inválido');vals.push(d.status);sets.push('status=$'+vals.length)}
   if(d.config!==undefined){if(!d.config||typeof d.config!=='object'||Array.isArray(d.config))throw invalid('La configuración debe ser un objeto JSON');if(JSON.stringify(d.config).length>200000)throw invalid('La configuración es demasiado grande');vals.push(JSON.stringify(d.config));sets.push('config=$'+vals.length)}
   if(!sets.length)throw invalid('Nada que actualizar');vals.push(parts[4]);const r=await p.query(`UPDATE show_landings SET ${sets.join(',')},updated_at=now() WHERE id=$${vals.length} RETURNING id,slug,title,status`,vals);if(!r.rowCount)throw invalid('Landing no encontrada',404);return response(res,200,r.rows[0]),true}
 }
 if(parts[2]==='admin'&&parts[3]==='pitches'){requireAdmin(req);
  if(parts.length===4&&M==='GET'){const r=await p.query(`SELECT d.*,l.title landing_title,(SELECT count(*)::int FROM pitch_leads x WHERE x.deck_id=d.id) leads FROM pitch_decks d LEFT JOIN show_landings l ON l.slug=d.landing_slug ORDER BY d.updated_at DESC`);return response(res,200,{pitches:r.rows}),true}
  const fields=d=>{const o={};for(const k of ['prospect','contact_name','contact_email','logo_url','message','landing_slug','status'])if(d[k]!==undefined)o[k]=d[k]===''?null:clean(String(d[k]),k==='message'?600:200);
   if(o.logo_url&&!/^(https:\/\/|\/|img\/|landings\/)/.test(o.logo_url))throw invalid('El logo debe ser https o ruta relativa');if(o.status&&!['draft','sent','won','lost','archived'].includes(o.status))throw invalid('Estado inválido');if(o.contact_email&&!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(o.contact_email))throw invalid('Correo inválido');return o};
  if(parts.length===4&&M==='POST'){const d=await reqBody(req);const sl=clean(d.slug,80).toLowerCase();if(!SLUG.test(sl))throw invalid('Slug inválido: minúsculas, números y guiones');const f=fields(d);if(!f.prospect)throw invalid('Escribe el nombre del prospecto');
   const cols=['slug',...Object.keys(f)],vals=[sl,...Object.values(f)];if(d.config&&typeof d.config==='object'){cols.push('config');vals.push(JSON.stringify(d.config))}
   const r=await p.query(`INSERT INTO pitch_decks(${cols.join(',')}) VALUES(${cols.map((_,i)=>'$'+(i+1)).join(',')}) RETURNING id,slug`,vals).catch(e=>{if(e.code==='23505')throw invalid('Ya existe una presentación con ese slug',409);if(e.code==='23503')throw invalid('La landing elegida no existe');throw e});return response(res,201,r.rows[0]),true}
  if(parts.length===5&&M==='PATCH'){const d=await reqBody(req);const f=fields(d);const sets=Object.keys(f).map((k,i)=>k+'=$'+(i+1)),vals=Object.values(f);if(d.config&&typeof d.config==='object'){vals.push(JSON.stringify(d.config));sets.push('config=$'+vals.length)}
   if(!sets.length)throw invalid('Nada que actualizar');vals.push(parts[4]);const r=await p.query(`UPDATE pitch_decks SET ${sets.join(',')},updated_at=now() WHERE id=$${vals.length} RETURNING id,slug`,vals).catch(e=>{if(e.code==='23503')throw invalid('La landing elegida no existe');throw e});if(!r.rowCount)throw invalid('Presentación no encontrada',404);return response(res,200,r.rows[0]),true}
  if(parts.length===6&&parts[5]==='leads'&&M==='GET'){const r=await p.query(`SELECT name,organization,email,created_at FROM pitch_leads WHERE deck_id=$1 ORDER BY created_at DESC LIMIT 200`,[parts[4]]);return response(res,200,{leads:r.rows}),true}
 }
 if(parts[2]==='admin'&&parts[3]==='features'&&M==='GET'){requireAdmin(req);const r=await p.query(`SELECT (SELECT count(*)::int FROM now_campaigns WHERE enabled) now_active,(SELECT count(*)::int FROM now_signups) now_signups,(SELECT count(*)::int FROM event_golden_config WHERE enabled) golden_events,(SELECT count(*)::int FROM tickets WHERE golden) golden_issued,(SELECT count(*)::int FROM event_addons WHERE active) addons_active,(SELECT count(*)::int FROM membership_offers WHERE months_used<months_total) offers_open,(SELECT count(*)::int FROM events WHERE (metadata->>'tadaa_original')::boolean IS TRUE) originals`);return response(res,200,r.rows[0]),true}
 return false;
}
