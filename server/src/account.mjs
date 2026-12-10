/* TADAA! — Mi cuenta: perfil, membresía (convenio o pago) con historial de pagos, configuración y foto de perfil. */
const INTERESTS=['Teatro','Conciertos','Musicales','Cine','Gastronomía','Familia','Cultura','Deportes','Experiencias','Parques'];
const MIMES={'image/webp':1,'image/jpeg':1,'image/png':1};

async function companyLink(p,uid){const r=await p.query(`SELECT o.name org,e.employee_code,e.approved_at FROM company_employees e JOIN organizations o ON o.id=e.organization_id JOIN partner_agreements a ON a.organization_id=e.organization_id
  WHERE e.claimed_by=$1 AND e.active AND a.status='active' AND (a.ends_at IS NULL OR a.ends_at>now()) ORDER BY e.approved_at DESC NULLS LAST LIMIT 1`,[uid]);return r.rows[0]||null}

export async function accountRequest(req,res,url,parts,ctx){
 const {getPool,response,invalid,reqBody,clean,requireUser,uuid,audit}=ctx;const p=getPool();const M=req.method,path=url.pathname;
 if(path==='/api/v2/me/push-token'&&(M==='POST'||M==='DELETE')){const s=await requireUser(req),d=await reqBody(req).catch(()=>({}));const token=String(d.token||'');
  if(!/^Expo(nent)?PushToken\[[A-Za-z0-9_-]{10,200}\]$/.test(token))throw invalid('Token de notificaciones inválido');
  if(M==='DELETE'){await p.query('DELETE FROM user_push_tokens WHERE token=$1 AND user_id=$2',[token,s.user_id]);return response(res,200,{ok:true}),true}
  const platform=['ios','android'].includes(d.platform)?d.platform:null;
  await p.query(`INSERT INTO user_push_tokens(token,user_id,platform) VALUES($1,$2,$3) ON CONFLICT (token) DO UPDATE SET user_id=EXCLUDED.user_id,platform=EXCLUDED.platform,last_seen_at=now()`,[token,s.user_id,platform]);
  return response(res,200,{ok:true}),true}
 if(path==='/api/v2/me/profile'&&M==='GET'){const s=await requireUser(req);
  const [u,co,m,ent,pay,av]=await Promise.all([
   p.query(`SELECT u.email,u.phone,u.full_name,u.created_at,pr.given_name,pr.middle_names,pr.paternal_surname,pr.maternal_surname,pr.address,pr.interests,pr.preferences,pr.rfc FROM app_users u LEFT JOIN user_profiles pr ON pr.user_id=u.id WHERE u.id=$1`,[s.user_id]),
   companyLink(p,s.user_id),
   p.query(`SELECT status,source,price_minor,current_period_start,current_period_end,auto_renew_authorized,cancel_at_period_end FROM memberships WHERE user_id=$1 ORDER BY created_at DESC LIMIT 1`,[s.user_id]),
   p.query(`SELECT source,starts_at,ends_at FROM membership_entitlements WHERE user_id=$1 AND status='active' AND ends_at>now() ORDER BY ends_at DESC LIMIT 1`,[s.user_id]),
   p.query(`SELECT o.id,o.status,o.total_minor,o.currency,o.created_at,py.provider,py.status payment_status,py.provider_reference FROM orders o LEFT JOIN LATERAL (SELECT provider,status,provider_reference FROM payments WHERE order_id=o.id ORDER BY created_at DESC LIMIT 1) py ON true
     WHERE o.user_id=$1 AND o.source='membership' ORDER BY o.created_at DESC LIMIT 36`,[s.user_id]),
   p.query('SELECT extract(epoch FROM updated_at)::bigint v FROM user_avatars WHERE user_id=$1',[s.user_id])]);
  const x=u.rows[0]||{},mm=m.rows[0],en=ent.rows[0];
  const kind=co&&co.approved_at?'company':co?'company_pending':mm&&mm.status==='active'&&new Date(mm.current_period_end)>new Date()?'paid':en?'gift':'none';
  return response(res,200,{profile:{email:x.email,phone:x.phone,fullName:x.full_name,since:x.created_at,givenName:x.given_name,middleNames:x.middle_names,paternalSurname:x.paternal_surname,maternalSurname:x.maternal_surname,address:x.address||{},interests:x.interests||[],rfc:x.rfc,
    privacy:{marketingEmail:x.preferences?.privacy?.marketingEmail!==false,whatsapp:!!x.preferences?.privacy?.whatsapp,personalized:x.preferences?.privacy?.personalized!==false},avatarUrl:av.rows[0]?`/api/v2/avatars/${s.user_id}?v=${av.rows[0].v}`:null},
   locked:kind==='company'||kind==='company_pending',interestOptions:INTERESTS,
   membership:{kind,company:co?{name:co.org,employeeCode:co.employee_code,approved:!!co.approved_at}:null,status:mm?.status||null,priceMinor:mm?.price_minor??null,periodStart:mm?.current_period_start||null,periodEnd:mm?.current_period_end||en?.ends_at||null,autoRenew:!!mm?.auto_renew_authorized,cancelAtEnd:!!mm?.cancel_at_period_end,giftSource:en?.source||null},
   payments:pay.rows.map(r=>({id:r.id,date:r.created_at,amountMinor:Number(r.total_minor),currency:r.currency,status:r.status,provider:r.provider,paymentStatus:r.payment_status,reference:r.provider_reference}))}),true}
 if(path==='/api/v2/me/profile'&&M==='PUT'){const s=await requireUser(req),d=await reqBody(req);const co=await companyLink(p,s.user_id);
  const interests=Array.isArray(d.interests)?d.interests.filter(i=>INTERESTS.includes(i)).slice(0,10):null;
  const privacy=d.privacy&&typeof d.privacy==='object'?{marketingEmail:d.privacy.marketingEmail!==false,whatsapp:!!d.privacy.whatsapp,personalized:d.privacy.personalized!==false}:null;
  const wantsData=['givenName','middleNames','paternalSurname','maternalSurname','phone','address'].some(k=>d[k]!==undefined);
  if(wantsData&&co)throw invalid('Tus datos personales los administra tu empresa por el convenio. Pide cualquier cambio a Recursos Humanos.',403);
  await p.query('INSERT INTO user_profiles(user_id) VALUES($1) ON CONFLICT(user_id) DO NOTHING',[s.user_id]);
  if(wantsData){const g=clean(d.givenName,60),pa=clean(d.paternalSurname,60);if(!g||!pa)throw invalid('Escribe tu nombre y tu apellido paterno');
   const phone=clean(d.phone,24).replace(/[^\d+ ]/g,'')||null,ad=d.address||{};const addr={street:clean(ad.street,160),city:clean(ad.city,80),postalCode:clean(ad.postalCode,10).replace(/\D/g,'')};
   const mid=clean(d.middleNames,80),ma=clean(d.maternalSurname,60);
   await p.query('UPDATE user_profiles SET given_name=$2,middle_names=$3,paternal_surname=$4,maternal_surname=$5,address=$6,updated_at=now() WHERE user_id=$1',[s.user_id,g,mid||null,pa,ma||null,addr]);
   await p.query('UPDATE app_users SET full_name=$2,phone=$3,updated_at=now() WHERE id=$1',[s.user_id,[g,mid,pa,ma].filter(Boolean).join(' '),phone])}
  if(interests)await p.query('UPDATE user_profiles SET interests=$2,updated_at=now() WHERE user_id=$1',[s.user_id,interests]);
  if(privacy)await p.query(`UPDATE user_profiles SET preferences=COALESCE(preferences,'{}'::jsonb)||jsonb_build_object('privacy',$2::jsonb),updated_at=now() WHERE user_id=$1`,[s.user_id,JSON.stringify(privacy)]);
  await audit(s.user_id,'user.profile.update','user',s.user_id,{data:wantsData,interests:!!interests,privacy:!!privacy});return response(res,200,{ok:true}),true}
 if(path==='/api/v2/me/avatar'&&(M==='PUT'||M==='DELETE')){const s=await requireUser(req);
  if(M==='DELETE'){await p.query('DELETE FROM user_avatars WHERE user_id=$1',[s.user_id]);return response(res,200,{ok:true,avatarUrl:null}),true}
  const d=await reqBody(req);const m=/^data:(image\/(?:webp|jpeg|png));base64,([A-Za-z0-9+/=]+)$/.exec(String(d.dataUrl||''));if(!m||!MIMES[m[1]])throw invalid('Sube una imagen JPG, PNG o WebP');
  const buf=Buffer.from(m[2],'base64');if(buf.length>320000)throw invalid('La imagen pesa demasiado. Usa una de menos de 300 KB.');
  const sig=buf.subarray(0,12).toString('hex');if(!(sig.startsWith('ffd8ff')||sig.startsWith('89504e47')||(sig.startsWith('52494646')&&buf.subarray(8,12).toString()==='WEBP')))throw invalid('El archivo no es una imagen válida');
  const r=await p.query(`INSERT INTO user_avatars(user_id,mime,data) VALUES($1,$2,$3) ON CONFLICT(user_id) DO UPDATE SET mime=EXCLUDED.mime,data=EXCLUDED.data,updated_at=now() RETURNING extract(epoch FROM updated_at)::bigint v`,[s.user_id,m[1],buf]);
  return response(res,200,{ok:true,avatarUrl:`/api/v2/avatars/${s.user_id}?v=${r.rows[0].v}`}),true}
 if(parts[2]==='avatars'&&uuid(parts[3])&&parts.length===4&&M==='GET'){await requireUser(req);const r=await p.query('SELECT mime,data FROM user_avatars WHERE user_id=$1',[parts[3]]);if(!r.rowCount)throw invalid('Sin foto',404);
  res.writeHead(200,{'Content-Type':r.rows[0].mime,'Cache-Control':'private, max-age=31536000, immutable','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'"});res.end(r.rows[0].data);return true}
 return false}

/* Push: cada 20 s manda por Expo las notificaciones nuevas (cualquier parte del servidor que inserte en user_notifications llega al teléfono). */
const appPath=u=>{const h=String(u||'').split('#')[1]||'';return h?'/'+h.replace(/^\/+/,''):'/'};
export function startPushDispatcher(getPool){
 let busy=false;
 const tick=async()=>{if(busy)return;const p=getPool();if(!p)return;busy=true;
  try{const r=await p.query(`WITH due AS (SELECT id FROM user_notifications WHERE pushed_at IS NULL ORDER BY created_at LIMIT 200 FOR UPDATE SKIP LOCKED)
    UPDATE user_notifications n SET pushed_at=now() FROM due WHERE n.id=due.id RETURNING n.id,n.user_id,n.title,n.message,n.action_url,n.created_at`);
   const fresh=r.rows.filter(n=>Date.now()-new Date(n.created_at).getTime()<3600000);if(!fresh.length)return;
   const t=await p.query('SELECT token,user_id FROM user_push_tokens WHERE user_id=ANY($1::uuid[])',[[...new Set(fresh.map(n=>n.user_id))]]);if(!t.rowCount)return;
   const msgs=[];for(const n of fresh)for(const x of t.rows)if(x.user_id===n.user_id)msgs.push({to:x.token,title:n.title,body:n.message||'',sound:'default',data:{id:n.id,path:appPath(n.action_url)}});
   for(let i=0;i<msgs.length;i+=100){const resp=await fetch('https://exp.host/--/api/v2/push/send',{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify(msgs.slice(i,i+100))});
    const out=await resp.json().catch(()=>({}));const dead=(out.data||[]).map((x,k)=>x?.details?.error==='DeviceNotRegistered'?msgs[i+k].to:null).filter(Boolean);
    if(dead.length)await p.query('DELETE FROM user_push_tokens WHERE token=ANY($1)',[dead])}
  }catch(e){console.error('Push:',e.message)}finally{busy=false}};
 setInterval(tick,20000).unref();
}
