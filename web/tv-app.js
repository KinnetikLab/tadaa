/* TADAA! Ticket vibrante — app web fiel a los mockups aprobados.
 * Renderiza las plantillas de design/mockups (tv-screens.js): escritorio (D*) ≥ 900 px, móvil (M*) < 900 px.
 * Los adaptadores (tv-adapters.js) conectan cada pantalla con la API real. */
(function(){
'use strict';
const SCREENS=window.TV_SCREENS||{};
const ROUTES={
 inicio:{D:'DHome',M:'Main'},explorar:{D:'DExplorar',M:'MExplorar'},evento:{D:'DEvento',M:'MEvento'},
 asientos:{M:'MAsientos'},addons:{M:'MAddons'},now:{D:'DRush',M:'MRush'},wallet:{D:'DWallet',M:'MWallet'},
 pase:{M:'MPase'},cuenta:{D:'DCuenta',M:'MCuenta'},logro:{M:'MLogro'},golden:{D:'DGolden',M:'MGolden'},baja:{M:'MBaja'},
 staff:{M:'MCheckin'},productor:{D:'DPartner'},empresa:{D:'DEmpresa'},admin:{D:'DAdmin'},pitch:{D:'DPitch'},membresia:{D:'RMembresia',M:'RMembresia'}
};
const EXTERNAL={};
const QS=new URLSearchParams(location.search),PREVIEW=QS.has('preview'),FORCE=QS.get('mode');
/* Vista previa (pitch deck): portales y pantallas personales con datos de muestra del diseño, sin sesión ni llamadas privadas. */
const SAMPLE=new Set(['DAdmin','DPartner','DEmpresa','MCheckin','DWallet','MWallet','MPase','DCuenta','MCuenta','DGolden','MGolden','MBaja','MLogro']);
const AUTH=new Set(['wallet','pase','cuenta','logro','golden','baja','productor','empresa','staff']);
const MOBILE_BP=900;
const $host=()=>document.getElementById('tv');

/* ───── motor de plantillas (subset del formato .dc) ───── */
class DCLogic{constructor(p){this.props=p||{};this.state={}}setState(patch){Object.assign(this.state,typeof patch==='function'?patch(this.state):patch);schedule()}componentDidMount(){}componentWillUnmount(){}}
const HOLE=/\{\{([^}]+)\}\}/g,WHOLE=/^\s*\{\{([^}]+)\}\}\s*$/;
function lookup(expr,scope){expr=expr.trim();if(expr==='true')return true;if(expr==='false')return false;if(expr==='null')return null;if(/^-?\d+(\.\d+)?$/.test(expr))return Number(expr);if(/^(['"]).*\1$/.test(expr))return expr.slice(1,-1);let v=scope;for(const k of expr.split('.')){if(v==null)return undefined;v=v[k]}return v}
function proc(node,scope,out,item){
 if(node.nodeType===3){out.appendChild(document.createTextNode(node.nodeValue.replace(HOLE,(_,e)=>{const v=lookup(e,scope);return v==null?'':String(v)})));return}
 if(node.nodeType!==1)return;
 let tag=node.tagName.toLowerCase();let kids=node.childNodes;if(tag==='template'&&node.dataset&&node.dataset.sc){tag='sc-'+node.dataset.sc;kids=node.content?node.content.childNodes:node.childNodes}
 if(tag==='sc-if'){const m=(node.getAttribute('value')||'').match(WHOLE);if(m&&lookup(m[1],scope))for(const c of kids)proc(c,scope,out,item);return}
 if(tag==='sc-for'){const m=(node.getAttribute('list')||'').match(WHOLE),as=node.getAttribute('as')||'item',list=m?lookup(m[1],scope):[];(list||[]).forEach((it,i)=>{const s=Object.create(scope);s[as]=it;s.index=i;for(const c of kids)proc(c,s,out,it)});return}
 const el=node.namespaceURI==='http://www.w3.org/2000/svg'?document.createElementNS(node.namespaceURI,node.tagName):document.createElement(node.tagName);
 for(const a of node.attributes){if(a.name.startsWith('hint-'))continue;const w=a.value.match(WHOLE);
  if(/^on[a-z]/i.test(a.name)){const fn=w?lookup(w[1],scope):null;if(typeof fn==='function'){let ev=a.name.slice(2).toLowerCase();if(ev==='change'&&/input|textarea/i.test(tag))ev='input';(el.__tvH=el.__tvH||{})[ev]=fn;bindH(el,ev)}continue}
  let v=w?lookup(w[1],scope):a.value.replace(HOLE,(_,e)=>{const x=lookup(e,scope);return x==null?'':String(x)});
  if(v===false||v==null){if(a.name.startsWith('aria-'))el.setAttribute(a.name,'false');continue}
  if(v===true&&!a.name.startsWith('aria-'))v='';
  try{el.setAttribute(a.name,String(v))}catch{}
 }
 if(item)el.__tvItem=item;
 for(const c of node.childNodes)proc(c,scope,el,item);
 out.appendChild(el);
}

/* Manejadores: un solo listener por tipo que llama a la función vigente (sobrevive al morph). */
function bindH(el,ev){el.__tvB=el.__tvB||{};if(el.__tvB[ev])return;el.__tvB[ev]=true;el.addEventListener(ev,e=>{const fn=el.__tvH&&el.__tvH[ev];if(!fn)return;if(ev==='click'||ev==='submit')e.preventDefault();fn(e)})}
/* Morph: actualiza el DOM existente en lugar de reemplazarlo (sin parpadeos, conserva videos, foco y scroll). */
function syncAttrs(o,n){for(const a of [...o.attributes]){if(!n.hasAttribute(a.name))o.removeAttribute(a.name)}for(const a of n.attributes){if(o.getAttribute(a.name)!==a.value)o.setAttribute(a.name,a.value)}
 o.__tvItem=n.__tvItem;o.__tvH=n.__tvH;if(n.__tvH)for(const ev in n.__tvH)bindH(o,ev);
 if(o.tagName==='INPUT'||o.tagName==='TEXTAREA'){if(document.activeElement!==o&&o.value!==(n.getAttribute('value')||''))o.value=n.getAttribute('value')||''}}
function morph(oldP,newP){const oc=[...oldP.childNodes],nc=[...newP.childNodes];const len=Math.max(oc.length,nc.length);
 for(let i=0;i<len;i++){const o=oc[i],n=nc[i];if(!n){o.remove();continue}if(!o){oldP.appendChild(n);continue}
  if(o.nodeType!==n.nodeType||o.nodeName!==n.nodeName||(o.nodeType===1&&o.tagName==='VIDEO'&&o.getAttribute('src')!==n.getAttribute('src'))){oldP.replaceChild(n,o);continue}
  if(o.nodeType===3||o.nodeType===8){if(o.nodeValue!==n.nodeValue)o.nodeValue=n.nodeValue;continue}
  if(o.nodeType===1){syncAttrs(o,n);morph(o,n)}}}
/* ───── estado de la vista ───── */
let cur=null,comp=null,tplNode=null,pending=false,mode=null,screenName=null;
function schedule(){if(pending)return;pending=true;requestAnimationFrame(()=>{pending=false;paint(false)})}
function compile(name){const sc=SCREENS[name];if(!sc)return null;const tpl=sc.tpl.replace(/<sc-(for|if)\b/g,'<template data-sc="$1"').replace(/<\/sc-(for|if)>/g,'</template>');const doc=new DOMParser().parseFromString('<body>'+tpl+'</body>','text/html');return {css:sc.css,node:doc.body.firstElementChild,code:sc.code}}
function makeComponent(name,code,params){let C=class extends DCLogic{renderVals(){return {}}};if(code.includes('class Component')){try{C=new Function('DCLogic',code+'\nreturn Component;')(DCLogic)}catch(e){console.error('[tv] plantilla',name,e)}}
 if(PREVIEW&&SAMPLE.has(name)&&!window.TVAdapters?.preview?.[name]){const B=C;C=class extends B{renderVals(){return {TVini:'TD',...super.renderVals()}}};return new C({route:cur,params})}
 const adapt=(window.TVAdapters||{})[name];if(adapt){try{C=adapt(C,TV)}catch(e){console.error('[tv] adaptador',name,e)}}
 const c=new C({route:cur,params});return c}
function paint(first){const host=$host();if(!tplNode)return;let vals={};try{vals=comp?comp.renderVals():{}}catch(e){console.error('[tv] renderVals',screenName,e)}
 const prevRoot=host.firstElementChild;const keep=[...(prevRoot?.querySelectorAll('[data-tv-scroll]')||[])].map(e=>[e.scrollLeft,e.scrollTop]);
 const frag=document.createDocumentFragment();proc(tplNode,vals,frag,null);if(first||!host.firstElementChild)host.replaceChildren(frag);else morph(host,frag);layout();
 [...host.querySelectorAll('[data-tv-scroll]')].forEach((e,i)=>{if(keep[i]){e.scrollLeft=keep[i][0];e.scrollTop=keep[i][1]}});
 host.querySelectorAll('video').forEach(v=>{v.muted=true;v.playsInline=true;if(v.paused)v.play?.().catch(()=>{})});
 try{comp?.afterPaint?.(host.firstElementChild,first)}catch(e){console.error(e)}
 if(first)window.TadaaMotion?.enhance?.(host)}

/* ───── maquetación: escritorio fluido, móvil escalado a lo ancho ───── */
function layout(){const host=$host(),root=host.firstElementChild;if(!root)return;const vw=document.documentElement.clientWidth;const isM=screenName&&screenName[0]==='M'||screenName==='Main';
 document.body.dataset.tvMode=isM?(mode==='M'?'m':'m-desk'):(mode==='M'?'d-mob':'d');
 host.style.zoom='';root.style.removeProperty('height');
 if(isM){const w=mode==='M'?vw:Math.min(430,vw);const z=w/390;host.style.zoom=String(z);root.style.width='390px';root.style.height='auto';root.style.minHeight=Math.ceil((mode==='M'?innerHeight:Math.max(844,innerHeight-40))/z)+'px';root.style.overflow='hidden';root.style.position='relative';
  [...root.children].forEach(c=>{const s=c.style;if(s.position==='absolute'&&s.bottom!==''&&s.top===''&&mode==='M'){const L=parseFloat(s.left)||0,R=parseFloat(s.right);s.position='fixed';s.zIndex=s.zIndex||'30';s.left=L+'px';if(!isNaN(R)){s.width=(390-L-R)+'px';s.right='auto'}else if(!s.width)s.width=(390-L)+'px';s.bottom='calc('+(s.bottom||'0px')+' + env(safe-area-inset-bottom))'}});
 }else{root.style.width='100%';root.style.minHeight='100vh';if((mode==='M'||FORCE==='d')&&screenName[0]!=='R'&&screenName!=='DPitch'){const z=vw/1280;if(z<1){host.style.zoom=String(z);root.style.minHeight=Math.ceil(innerHeight/z)+'px'}}}
 root.querySelectorAll('*').forEach(e=>{const cs=e.style;if((cs.overflowX==='auto'||cs.overflow==='auto'||cs.overflowX==='scroll')&&!e.hasAttribute('data-tv-scroll'))e.setAttribute('data-tv-scroll','')})}

/* ───── coreografía de páginas (principios Apple / Disney): resortes críticamente amortiguados,
   salida ease-in corta, entrada por roles (cabecera, títulos, medios, tarjetas, botones), dirección según navegación ───── */
const REDUCE=matchMedia('(prefers-reduced-motion: reduce)').matches;
const HAS_LINEAR=window.CSS&&CSS.supports&&CSS.supports('animation-timing-function','linear(0, 1)');
const springs={};
function spring(damping=1,response=.4){const key=damping+'|'+response;if(springs[key])return springs[key];const w=2*Math.PI/response,z=damping,wd=w*Math.sqrt(Math.max(0,1-z*z));
 const x=t=>z>=1?1-Math.exp(-w*t)*(1+w*t):1-Math.exp(-z*w*t)*(Math.cos(wd*t)+(z*w/wd)*Math.sin(wd*t));
 let T=0;for(let t=0;t<3;t+=.004){if(Math.abs(1-x(t))>.002)T=t}T=Math.max(.2,T+.004);
 const pts=[];const N=36;for(let k=0;k<=N;k++)pts.push(+x(T*k/N).toFixed(4));pts[N]=1;
 return springs[key]={easing:HAS_LINEAR?'linear('+pts.join(', ')+')':'cubic-bezier(.2,.8,.2,1)',duration:Math.round(T*1000)}}
let navDir=1;
const LEAF=/^(H1|H2|H3|H4|P|IMG|VIDEO|BUTTON|A|INPUT|SELECT|TEXTAREA|LABEL|NAV|HEADER|ASIDE|ARTICLE|LI|TABLE|FORM|IFRAME|SVG)$/;
function pickRole(el,r,vw){const t=el.tagName;if(t==='HEADER'||t==='NAV'&&r.top<140)return 'chrome';if(t==='H1'||(t==='H2'&&r.height>40))return 'title';if(t==='IMG'||t==='VIDEO'||t==='IFRAME')return r.width>220?'media':'pop';if(t==='ASIDE')return 'side';
 if((t==='BUTTON'||t==='A'||t==='INPUT'||t==='SELECT')&&r.height<72&&r.width<420)return 'pop';return 'card'}
/* Transición tipo app (push): la página anterior queda como capa fantasma y se desliza/desvanece,
   la nueva entra desde el lado de la navegación con un resorte; dentro, pocos bloques clave suben con
   escalonado corto (≤30 ms). Nunca hay pantalla vacía entre páginas. */
let ghost=null;
function snapshot(host){if(REDUCE||!host.firstElementChild)return;dropGhost();const g=document.createElement('div');g.setAttribute('aria-hidden','true');g.style.cssText='position:fixed;inset:0;z-index:60;pointer-events:none;overflow:hidden;contain:strict';
 const st=document.createElement('style');st.textContent=document.getElementById('tv-css').textContent;g.appendChild(st);
 const c=host.cloneNode(true);c.removeAttribute('id');c.style.position='absolute';c.style.left='0';c.style.right='0';c.style.top=(-window.scrollY)+'px';c.style.margin='0 auto';
 c.querySelectorAll('video').forEach(v=>{v.removeAttribute('autoplay');v.pause?.()});c.querySelectorAll('iframe').forEach(f=>f.remove());g.appendChild(c);document.body.appendChild(g);
 const r=host.getBoundingClientRect();c.style.width=r.width+'px';c.style.left=r.left+'px';c.style.right='auto';
 ghost={g,c};host.style.visibility='hidden'}
function dropGhost(){if(ghost){ghost.g.remove();ghost=null}}
function choreograph(host,first){host.style.visibility='';host.style.opacity='';const root=host.firstElementChild;if(!root){dropGhost();return}
 if(REDUCE){dropGhost();root.animate([{opacity:0,offset:0},{opacity:1}],{duration:180,easing:'ease-out'});return}
 const S=spring(1,.26),dir=navDir;
 if(ghost){const {g,c}=ghost;ghost=null;c.animate([{transform:'none',opacity:1},{transform:'translateX('+(-40*dir)+'px)',opacity:0}],{duration:150,easing:'cubic-bezier(.4,0,1,1)',fill:'forwards'}).finished.then(()=>g.remove(),()=>g.remove());
  root.animate([{opacity:0,offset:0},{opacity:1}],{duration:140,easing:'cubic-bezier(0,0,.2,1)'});root.animate([{transform:'translateX('+(36*dir)+'px)'},{transform:'none'}],{duration:S.duration,easing:S.easing})}
 else root.animate([{opacity:0,transform:'translateY(16px)',offset:0},{opacity:1,transform:'none'}],{duration:S.duration,easing:S.easing});
 const vh=innerHeight,picks=[];
 root.querySelectorAll('h1, h2, [data-tv-link], aside, article, section > div > a').forEach(el=>{if(picks.length>=14)return;const r=el.getBoundingClientRect();if(r.width<120||r.height<40||r.top>vh||r.bottom<0)return;if(picks.some(p=>p.contains(el)||el.contains(p)))return;picks.push(el)});
 picks.sort((a,b)=>a.getBoundingClientRect().top-b.getBoundingClientRect().top).forEach((el,k)=>{const o={duration:S.duration,delay:(first?40:0)+k*16,easing:S.easing,fill:'backwards'};try{el.animate([{opacity:0,offset:0}],{...o,duration:160,easing:'cubic-bezier(0,0,.2,1)'});el.animate([{transform:'translateY(12px)'},{transform:'none'}],{...o,composite:'add'})}catch{}});
 const io=new IntersectionObserver(es=>es.forEach(e=>{if(!e.isIntersecting)return;io.unobserve(e.target);const o={duration:S.duration,easing:S.easing,fill:'backwards'};try{e.target.animate([{opacity:0,offset:0}],{...o,duration:200,easing:'cubic-bezier(0,0,.2,1)'});e.target.animate([{transform:'translateY(16px)'},{transform:'none'}],{...o,composite:'add'})}catch{}}),{rootMargin:'0px 0px -8% 0px'});
 root.querySelectorAll('section, aside, article, h2, [data-tv-link]').forEach(el=>{const r=el.getBoundingClientRect();if(r.top>vh&&r.height>40)io.observe(el)})}

/* ───── enrutador ───── */
function parseHash(){const h=decodeURIComponent(location.hash.replace(/^#\/?/,'').split('?')[0]);const [r,...rest]=h.split('/');return {route:ROUTES[r]?r:(r?r:'inicio'),params:rest}}
async function go(route,params=[],{replace=false}={}){
 if(!ROUTES[route])route='inicio';
 const hash='#'+[route,...params].map(encodeURIComponent).join('/');
 if(location.hash!==hash){(replace?history.replaceState:history.pushState).call(history,null,'',hash)}
 await show(route,params)}
let navTok=0;
async function show(route,params){
 const tok=++navTok;
 mode=FORCE==='d'?'D':FORCE==='m'?'M':document.documentElement.clientWidth<MOBILE_BP?'M':'D';
 if(AUTH.has(route)&&!PREVIEW){await TV.session();if(!TV.user){location.href='login.html?next='+encodeURIComponent('index.html#'+[route,...params].join('/'));return}}
 const def=ROUTES[route];const name=def[mode]||def.D||def.M;
 snapshot($host());
 if(PREVIEW&&window.TVAdapters?.preview?.[name]){try{window.TVAdapters.preview[name]()}catch(e){console.warn(e)}}else if(!(PREVIEW&&SAMPLE.has(name)))try{await (window.TVAdapters?.load?.[name]||(()=>null))(TV,params)}catch(e){console.warn('[tv] datos',name,e)}
 if(tok!==navTok)return;
 comp?.componentWillUnmount?.();comp=null;cur=route;screenName=name;
 const c=compile(name);if(!c){dropGhost();$host().style.visibility='';$host().textContent='Pantalla no disponible';return}
 document.getElementById('tv-css').textContent=c.css;tplNode=c.node;comp=makeComponent(name,c.code,params);
 const host=$host();
 window.scrollTo({top:0,behavior:'instant'});paint(true);comp?.componentDidMount?.();const firstLoad=!document.body.classList.contains('tv-ready');document.body.classList.add('tv-ready');
 if(firstLoad){choreograph(host,true)}else choreograph(host,false);navDir=1;
 document.title=(TV.titles[route]||'TADAA!')+' · TADAA!';userbar(route,mode)}

/* enlaces internos */
document.addEventListener('click',e=>{const a=e.target.closest('[data-tv-link]');if(!a||e.defaultPrevented&&!a.hasAttribute('data-tv-link'))return;const route=a.getAttribute('data-tv-link');
 let el=a,item=null;while(el&&el!==document.body){if(el.__tvItem){item=el.__tvItem;break}el=el.parentElement}
 e.preventDefault();const params=item&&(item.slug||item.id)&&['evento','pase','golden'].includes(route)?[item.slug||item.id]:(['evento','addons','asientos'].includes(route)&&TV.currentEvent?[TV.currentEvent]:[]);
 go(route,params)});
addEventListener('popstate',()=>{navDir=-1;const {route,params}=parseHash();show(route,params)});
let lastMode=null;addEventListener('resize',()=>{const m=document.documentElement.clientWidth<MOBILE_BP?'M':'D';if(cur&&m!==mode){const {route,params}=parseHash();show(route,params)}else layout()});

/* ───── datos compartidos ───── */
const api=window.TadaaApi;
const TV=window.TV={
 user:null,_s:null,events:[],eventsLoaded:false,detail:{},tickets:[],account:null,now:[],paymentMode:'internal_test',currentEvent:null,
 titles:{inicio:'¿Qué plan hay hoy?',explorar:'Cartelera',evento:'Evento',now:'Now!',wallet:'Mi Wallet',pase:'Mi pase',cuenta:'Mi cuenta',golden:'Golden Ticket',addons:'Add-ons',asientos:'Asientos',baja:'Un pajarito nos contó…',admin:'Studio',productor:'Portal de productores',empresa:'Portal de empresas',staff:'Staff · Check-in',pitch:'Pitch',membresia:'Membresía'},
 api,go,rerender:()=>schedule(),
 async session(){if(this._s)return this._s;this._s=api.refresh().then(r=>{this.user=r.authenticated?r.user:null;return r}).catch(()=>({})).then(r=>{document.body.classList.toggle('tv-auth',!!this.user);document.body.classList.toggle('tv-guest',!this.user);return r});return this._s},
 async catalog(){if(this.eventsLoaded)return this.events;try{const r=await api.call('/api/v2/catalog');this.events=(r.events||r.items||[]).filter(e=>!e.sample)}catch{this.events=[]}this.eventsLoaded=true;return this.events},
 async event(id){if(!id)return null;if(this.detail[id])return this.detail[id];try{this.detail[id]=await api.call('/api/v2/events/'+encodeURIComponent(id))}catch{this.detail[id]=null}return this.detail[id]},
 async loadTickets(){try{this.tickets=(await api.call('/api/v2/tickets')).tickets||[]}catch{this.tickets=[]}return this.tickets},
 async loadAccount(){try{this.account=await api.call('/api/v2/me/account')}catch{this.account=null}return this.account},
 async loadNow(){try{this.now=(await api.call('/api/v2/now')).campaigns||[]}catch{this.now=[]}return this.now},
 async loadPaymentMode(){try{this.paymentMode=(await api.call('/api/v2/payment-mode')).mode||'internal_test'}catch{}return this.paymentMode},
 toast(msg,kind){let t=document.getElementById('tv-toast');if(!t){t=document.createElement('div');t.id='tv-toast';t.setAttribute('role','status');document.body.appendChild(t)}t.textContent=msg;t.className='on '+(kind||'');clearTimeout(t._h);t._h=setTimeout(()=>t.className='',3200)},
 money:m=>'$'+Math.round(Number(m||0)/100).toLocaleString('en-US'),
 requireLogin(next){location.href='login.html?next='+encodeURIComponent(next||('index.html'+location.hash))},
 /* Sin sesión: en vez de mandar al login, invitamos a unirse con las dos formas de acceso. */
 join(next,why){next=next||('index.html'+location.hash);const q=m=>'login.html?register=1&mode='+m+'&next='+encodeURIComponent(next);
  const ov=document.createElement('div');ov.className='tv-modal tv-join';ov.setAttribute('role','dialog');ov.setAttribute('aria-modal','true');ov.setAttribute('aria-label','Únete a TADAA!');
  ov.innerHTML=`<div class="tv-modal-card"><img src="img/tv/logo-tadaa.png" alt="TADAA!" class="tj-logo"><h2>Únete a TADAA!</h2><p>${why||'Para comprar boletos y entrar a Now! necesitas una cuenta TADAA!. Elige cómo quieres entrar.'}</p>
   <a class="tj-opt" href="${q('company')}"><span class="tj-ic"><svg viewBox="0 0 256 256"><path d="M239.73,208H224V96a16,16,0,0,0-16-16H164a4,4,0,0,0-4,4V208H144V32.41a16.43,16.43,0,0,0-6.16-13,16,16,0,0,0-18.72-.69L39.12,72A16,16,0,0,0,32,85.34V208H16.27A8.18,8.18,0,0,0,8,215.47,8,8,0,0,0,16,224H240a8,8,0,0,0,8-8.53A8.18,8.18,0,0,0,239.73,208ZM76,184a8,8,0,0,1-8.53,8A8.18,8.18,0,0,1,60,183.72V168.27A8.19,8.19,0,0,1,67.47,160,8,8,0,0,1,76,168Zm0-56a8,8,0,0,1-8.53,8A8.19,8.19,0,0,1,60,127.72V112.27A8.19,8.19,0,0,1,67.47,104,8,8,0,0,1,76,112Zm40,56a8,8,0,0,1-8.53,8,8.18,8.18,0,0,1-7.47-8.26V168.27a8.19,8.19,0,0,1,7.47-8.26,8,8,0,0,1,8.53,8Zm0-56a8,8,0,0,1-8.53,8,8.19,8.19,0,0,1-7.47-8.26V112.27a8.19,8.19,0,0,1,7.47-8.26,8,8,0,0,1,8.53,8Z"/></svg></span><span><b>Por convenio de tu empresa</b><small>Si tu empresa tiene convenio, tu acceso no te cuesta. Necesitas tu número de colaborador.</small></span></a>
   <a class="tj-opt hot" href="${q('membership')}"><span class="tj-ic"><svg viewBox="0 0 256 256"><path d="M239.75,90.81c0,.11,0,.21-.07.32L217,195a16,16,0,0,1-15.72,13H54.71A16,16,0,0,1,39,195L16.32,91.13c0-.11-.05-.21-.07-.32A16,16,0,0,1,44,77.39l33.67,36.29,35.8-80.29a1,1,0,0,0,0-.1,16,16,0,0,1,29.06,0,1,1,0,0,0,0,.1l35.8,80.29L212,77.39a16,16,0,0,1,27.71,13.42Z"/></svg></span><span><b>Con tu membresía · $50 al mes</b><small>Precios de socio, Now! de tercera llamada, Golden Tickets y tu Wallet.</small></span></a>
   <p class="tj-in">¿Ya tienes cuenta? <a href="login.html?next=${encodeURIComponent(next)}">Inicia sesión</a></p><button class="tj-x" aria-label="Cerrar">×</button></div>`;
  document.body.appendChild(ov);requestAnimationFrame(()=>ov.classList.add('on'));const close=()=>{ov.classList.add('out');ov.classList.remove('on');setTimeout(()=>ov.remove(),200);removeEventListener('keydown',key)};const key=e=>{if(e.key==='Escape')close()};addEventListener('keydown',key);
  ov.addEventListener('click',e=>{if(e.target===ov||e.target.closest('.tj-x'))close()});ov.querySelector('.tj-opt').focus()}
};


/* ───── Barra de usuario de escritorio: campana de notificaciones y menú de cuenta ─────
   Vive fuera de las plantillas (se monta una vez en <body>) para que el re-render no la borre. */
const UB_ROUTES=new Set(['inicio','explorar','evento','now','wallet','pase','cuenta','golden','addons','asientos','baja','membresia']);
const UBI={"bell": "M225.29,165.93C216.61,151,212,129.57,212,104a84,84,0,0,0-168,0c0,25.58-4.59,47-13.27,61.93A20.08,20.08,0,0,0,30.66,186,19.77,19.77,0,0,0,48,196H84.18a44,44,0,0,0,87.64,0H208a19.77,19.77,0,0,0,17.31-10A20.08,20.08,0,0,0,225.29,165.93ZM128,212a20,20,0,0,1-19.6-16h39.2A20,20,0,0,1,128,212ZM54.66,172C63.51,154,68,131.14,68,104a60,60,0,0,1,120,0c0,27.13,4.48,50,13.33,68Z", "user-circle": "M128,20A108,108,0,1,0,236,128,108.12,108.12,0,0,0,128,20ZM79.57,196.57a60,60,0,0,1,96.86,0,83.72,83.72,0,0,1-96.86,0ZM100,120a28,28,0,1,1,28,28A28,28,0,0,1,100,120ZM194,179.94a83.48,83.48,0,0,0-29-23.42,52,52,0,1,0-74,0,83.48,83.48,0,0,0-29,23.42,84,84,0,1,1,131.9,0Z", "ticket": "M232,108a12,12,0,0,0,12-12V64a20,20,0,0,0-20-20H32A20,20,0,0,0,12,64V96a12,12,0,0,0,12,12,20,20,0,0,1,0,40,12,12,0,0,0-12,12v32a20,20,0,0,0,20,20H224a20,20,0,0,0,20-20V160a12,12,0,0,0-12-12,20,20,0,0,1,0-40ZM36,170.34a44,44,0,0,0,0-84.68V68H88V188H36Zm184,0V188H112V68H220V85.66a44,44,0,0,0,0,84.68Z", "crown-simple": "M232.63,70a19.82,19.82,0,0,0-23.55,4.71l-29.52,31.82L146.22,31.76l-.06-.14a20,20,0,0,0-36.32,0l-.06.14L76.44,106.52,46.92,74.7a20,20,0,0,0-34.6,16.81c0,.16.06.31.09.47L35.07,195.76A20,20,0,0,0,54.71,212H201.29a20,20,0,0,0,19.64-16.24L243.59,92c0-.16.07-.31.09-.47A19.82,19.82,0,0,0,232.63,70ZM198.06,188H57.94L39.06,101.51,71.2,136.16A12,12,0,0,0,91,132.89l37-83.07,37,83.07a12,12,0,0,0,19.76,3.27l32.14-34.65Z", "gear": "M128,76a52,52,0,1,0,52,52A52.06,52.06,0,0,0,128,76Zm0,80a28,28,0,1,1,28-28A28,28,0,0,1,128,156Zm92-27.21v-1.58l14-17.51a12,12,0,0,0,2.23-10.59A111.75,111.75,0,0,0,225,71.89,12,12,0,0,0,215.89,66L193.61,63.5l-1.11-1.11L190,40.1A12,12,0,0,0,184.11,31a111.67,111.67,0,0,0-27.23-11.27A12,12,0,0,0,146.3,22L128.79,36h-1.58L109.7,22a12,12,0,0,0-10.59-2.23A111.75,111.75,0,0,0,71.89,31.05,12,12,0,0,0,66,40.11L63.5,62.39,62.39,63.5,40.1,66A12,12,0,0,0,31,71.89,111.67,111.67,0,0,0,19.77,99.12,12,12,0,0,0,22,109.7l14,17.51v1.58L22,146.3a12,12,0,0,0-2.23,10.59,111.75,111.75,0,0,0,11.29,27.22A12,12,0,0,0,40.11,190l22.28,2.48,1.11,1.11L66,215.9A12,12,0,0,0,71.89,225a111.67,111.67,0,0,0,27.23,11.27A12,12,0,0,0,109.7,234l17.51-14h1.58l17.51,14a12,12,0,0,0,10.59,2.23A111.75,111.75,0,0,0,184.11,225a12,12,0,0,0,5.91-9.06l2.48-22.28,1.11-1.11L215.9,190a12,12,0,0,0,9.06-5.91,111.67,111.67,0,0,0,11.27-27.23A12,12,0,0,0,234,146.3Zm-24.12-4.89a70.1,70.1,0,0,1,0,8.2,12,12,0,0,0,2.61,8.22l12.84,16.05A86.47,86.47,0,0,1,207,166.86l-20.43,2.27a12,12,0,0,0-7.65,4,69,69,0,0,1-5.8,5.8,12,12,0,0,0-4,7.65L166.86,207a86.47,86.47,0,0,1-10.49,4.35l-16.05-12.85a12,12,0,0,0-7.5-2.62c-.24,0-.48,0-.72,0a70.1,70.1,0,0,1-8.2,0,12.06,12.06,0,0,0-8.22,2.6L99.63,211.33A86.47,86.47,0,0,1,89.14,207l-2.27-20.43a12,12,0,0,0-4-7.65,69,69,0,0,1-5.8-5.8,12,12,0,0,0-7.65-4L49,166.86a86.47,86.47,0,0,1-4.35-10.49l12.84-16.05a12,12,0,0,0,2.61-8.22,70.1,70.1,0,0,1,0-8.2,12,12,0,0,0-2.61-8.22L44.67,99.63A86.47,86.47,0,0,1,49,89.14l20.43-2.27a12,12,0,0,0,7.65-4,69,69,0,0,1,5.8-5.8,12,12,0,0,0,4-7.65L89.14,49a86.47,86.47,0,0,1,10.49-4.35l16.05,12.85a12.06,12.06,0,0,0,8.22,2.6,70.1,70.1,0,0,1,8.2,0,12,12,0,0,0,8.22-2.6l16.05-12.85A86.47,86.47,0,0,1,166.86,49l2.27,20.43a12,12,0,0,0,4,7.65,69,69,0,0,1,5.8,5.8,12,12,0,0,0,7.65,4L207,89.14a86.47,86.47,0,0,1,4.35,10.49l-12.84,16.05A12,12,0,0,0,195.88,123.9Z", "sign-out": "M124,216a12,12,0,0,1-12,12H48a12,12,0,0,1-12-12V40A12,12,0,0,1,48,28h64a12,12,0,0,1,0,24H60V204h52A12,12,0,0,1,124,216Zm108.49-96.49-40-40a12,12,0,0,0-17,17L195,116H112a12,12,0,0,0,0,24h83l-19.52,19.51a12,12,0,0,0,17,17l40-40A12,12,0,0,0,232.49,119.51Z", "buildings": "M240,204H228V96a20,20,0,0,0-20-20H172V32a20,20,0,0,0-28.45-18.12l-104,48.54A20.06,20.06,0,0,0,28,80.55V204H16a12,12,0,0,0,0,24H240a12,12,0,0,0,0-24ZM204,100V204H172V100ZM52,83.09,148,38.3V204H52ZM132,112v12a12,12,0,0,1-24,0V112a12,12,0,0,1,24,0Zm-40,0v12a12,12,0,0,1-24,0V112a12,12,0,0,1,24,0Zm0,52v12a12,12,0,0,1-24,0V164a12,12,0,0,1,24,0Zm40,0v12a12,12,0,0,1-24,0V164a12,12,0,0,1,24,0Z", "briefcase": "M100,100a12,12,0,0,1,12-12h32a12,12,0,0,1,0,24H112A12,12,0,0,1,100,100ZM236,68V196a20,20,0,0,1-20,20H40a20,20,0,0,1-20-20V68A20,20,0,0,1,40,48H76V40a28,28,0,0,1,28-28h48a28,28,0,0,1,28,28v8h36A20,20,0,0,1,236,68ZM100,48h56V40a4,4,0,0,0-4-4H104a4,4,0,0,0-4,4ZM44,72v35.23A180.06,180.06,0,0,0,128,128a180,180,0,0,0,84-20.78V72ZM212,192V133.94A204.27,204.27,0,0,1,128,152a204.21,204.21,0,0,1-84-18.06V192Z", "qr-code": "M100,36H56A20,20,0,0,0,36,56v44a20,20,0,0,0,20,20h44a20,20,0,0,0,20-20V56A20,20,0,0,0,100,36ZM96,96H60V60H96Zm4,40H56a20,20,0,0,0-20,20v44a20,20,0,0,0,20,20h44a20,20,0,0,0,20-20V156A20,20,0,0,0,100,136Zm-4,60H60V160H96ZM200,36H156a20,20,0,0,0-20,20v44a20,20,0,0,0,20,20h44a20,20,0,0,0,20-20V56A20,20,0,0,0,200,36Zm-4,60H160V60h36Zm-60,76V148a12,12,0,0,1,24,0v24a12,12,0,0,1-24,0Zm84-8a12,12,0,0,1-12,12H196v32a12,12,0,0,1-12,12H148a12,12,0,0,1,0-24h24V148a12,12,0,0,1,24,0v4h12A12,12,0,0,1,220,164Z", "check": "M232.49,80.49l-128,128a12,12,0,0,1-17,0l-56-56a12,12,0,1,1,17-17L96,183,215.51,63.51a12,12,0,0,1,17,17Z", "lightning": "M219.71,117.38a12,12,0,0,0-7.25-8.52L161.28,88.39l10.59-70.61a12,12,0,0,0-20.64-10l-112,120a12,12,0,0,0,4.31,19.33l51.18,20.47L84.13,238.22a12,12,0,0,0,20.64,10l112-120A12,12,0,0,0,219.71,117.38ZM113.6,203.55l6.27-41.77a12,12,0,0,0-7.41-12.92L68.74,131.37,142.4,52.45l-6.27,41.77a12,12,0,0,0,7.41,12.92l43.72,17.49Z", "star": "M243,96a20.33,20.33,0,0,0-17.74-14l-56.59-4.57L146.83,24.62a20.36,20.36,0,0,0-37.66,0L87.35,77.44,30.76,82A20.45,20.45,0,0,0,19.1,117.88l43.18,37.24-13.2,55.7A20.37,20.37,0,0,0,79.57,233L128,203.19,176.43,233a20.39,20.39,0,0,0,30.49-22.15l-13.2-55.7,43.18-37.24A20.43,20.43,0,0,0,243,96ZM172.53,141.7a12,12,0,0,0-3.84,11.86L181.58,208l-47.29-29.08a12,12,0,0,0-12.58,0L74.42,208l12.89-54.4a12,12,0,0,0-3.84-11.86L41.2,105.24l55.4-4.47a12,12,0,0,0,10.13-7.38L128,41.89l21.27,51.5a12,12,0,0,0,10.13,7.38l55.4,4.47Z", "gift": "M216,68H190.06A33.82,33.82,0,0,0,196,49.69,36.62,36.62,0,0,0,158.31,12,33.44,33.44,0,0,0,134,23.25a54.65,54.65,0,0,0-6,8.3,54.65,54.65,0,0,0-6-8.3A33.44,33.44,0,0,0,97.69,12,36.62,36.62,0,0,0,60,49.69,33.82,33.82,0,0,0,65.94,68H40A20,20,0,0,0,20,88v32a20,20,0,0,0,16,19.6V200a20,20,0,0,0,20,20H200a20,20,0,0,0,20-20V139.6A20,20,0,0,0,236,120V88A20,20,0,0,0,216,68Zm-4,48H140V92h72ZM152,39.17A9.59,9.59,0,0,1,159,36h.35A12.62,12.62,0,0,1,172,49,9.59,9.59,0,0,1,168.83,56c-6.9,6.12-18.25,9.26-27.63,10.76C142.7,57.42,145.84,46.07,152,39.17ZM87.7,39.7A12.8,12.8,0,0,1,96.61,36H97A9.59,9.59,0,0,1,104,39.17c6.12,6.9,9.26,18.24,10.75,27.61C105.45,65.27,94,62.13,87.17,56A9.59,9.59,0,0,1,84,49,12.72,12.72,0,0,1,87.7,39.7ZM44,92h72v24H44Zm16,48h56v56H60Zm80,56V140h56v56Z", "sparkle": "M199,125.31l-49.88-18.39L130.69,57a19.92,19.92,0,0,0-37.38,0L74.92,106.92,25,125.31a19.92,19.92,0,0,0,0,37.38l49.88,18.39L93.31,231a19.92,19.92,0,0,0,37.38,0l18.39-49.88L199,162.69a19.92,19.92,0,0,0,0-37.38Zm-63.38,35.16a12,12,0,0,0-7.11,7.11L112,212.28l-16.47-44.7a12,12,0,0,0-7.11-7.11L43.72,144l44.7-16.47a12,12,0,0,0,7.11-7.11L112,75.72l16.47,44.7a12,12,0,0,0,7.11,7.11L180.28,144ZM140,40a12,12,0,0,1,12-12h12V16a12,12,0,0,1,24,0V28h12a12,12,0,0,1,0,24H188V64a12,12,0,0,1-24,0V52H152A12,12,0,0,1,140,40ZM252,88a12,12,0,0,1-12,12h-4v4a12,12,0,0,1-24,0v-4h-4a12,12,0,0,1,0-24h4V72a12,12,0,0,1,24,0v4h4A12,12,0,0,1,252,88Z", "wallet": "M196,136a16,16,0,1,1-16-16A16,16,0,0,1,196,136Zm40-36v80a32,32,0,0,1-32,32H60a32,32,0,0,1-32-32V60.92A32,32,0,0,1,60,28H192a12,12,0,0,1,0,24H60a8,8,0,0,0-8,8.26v.08A8.32,8.32,0,0,0,60.48,68H204A32,32,0,0,1,236,100Zm-24,0a8,8,0,0,0-8-8H60.48A33.72,33.72,0,0,1,52,90.92V180a8,8,0,0,0,8,8H204a8,8,0,0,0,8-8Z", "storefront": "M236,96a12,12,0,0,0-.44-3.3L221.2,42.51A20.08,20.08,0,0,0,202,28H54A20.08,20.08,0,0,0,34.8,42.51L20.46,92.7A12,12,0,0,0,20,96h0v16a43.94,43.94,0,0,0,16,33.92V216a12,12,0,0,0,12,12H208a12,12,0,0,0,12-12V145.92A43.94,43.94,0,0,0,236,112V96ZM57.05,52H199l9.14,32H47.91Zm91,56v4a20,20,0,0,1-40,0v-4ZM53,128.71A20,20,0,0,1,44,112v-4H84v4a20,20,0,0,1-20,20,19.76,19.76,0,0,1-9.07-2.2A11.54,11.54,0,0,0,53,128.71ZM196,204H60V155.81c1.32.12,2.65.19,4,.19a43.86,43.86,0,0,0,32-13.85,43.89,43.89,0,0,0,64,0A43.86,43.86,0,0,0,192,156c1.35,0,2.68-.07,4-.19Zm16-92a20,20,0,0,1-9,16.71,11.66,11.66,0,0,0-1.88,1.09A20,20,0,0,1,172,112v-4h40Z", "caret-down": "M216.49,104.49l-80,80a12,12,0,0,1-17,0l-80-80a12,12,0,0,1,17-17L128,159l71.51-71.52a12,12,0,0,1,17,17Z"};
const ubi=n=>`<svg viewBox="0 0 256 256" aria-hidden="true"><path d="${UBI[n]}"/></svg>`;
const KIND_IC={golden_ticket:'star',golden_winner:'star',ticket_final:'ticket',now_open:'lightning',membership_granted:'crown-simple',membership_expiring:'crown-simple',cashback_pending:'gift',payment_confirmed:'check',org_invite:'buildings',company_exit:'buildings'};
let UB=null,NOTIF={list:[],unread:0,t:0};
const escH=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ago=d=>{const m=Math.round((Date.now()-new Date(d))/60000);return m<1?'ahora':m<60?'hace '+m+' min':m<1440?'hace '+Math.round(m/60)+' h':new Date(d).toLocaleDateString('es-MX',{day:'numeric',month:'short'})};
async function loadNotif(force){if(!TV.user)return;if(!force&&Date.now()-NOTIF.t<60000)return;try{const r=await fetch('/api/v2/notifications',{credentials:'same-origin'});if(!r.ok)return;const d=await r.json();NOTIF={list:d.notifications||[],unread:d.unread??(d.notifications||[]).filter(n=>!n.read_at).length,t:Date.now()};paintBell()}catch{}}
function paintBell(){if(!UB)return;const b=UB.querySelector('.ub-bell');if(!b)return;const n=NOTIF.unread;b.querySelector('.ub-dot').textContent=n>9?'9+':n||'';b.classList.toggle('has',n>0);b.setAttribute('aria-label',n?`Notificaciones: ${n} sin leer`:'Notificaciones')}
function closeUB(){UB?.querySelectorAll('.ub-pop').forEach(p=>p.remove());UB?.querySelectorAll('[aria-expanded="true"]').forEach(b=>b.setAttribute('aria-expanded','false'))}
function pop(btn,html){const open=btn.getAttribute('aria-expanded')==='true';closeUB();if(open)return null;btn.setAttribute('aria-expanded','true');const p=document.createElement('div');p.className='ub-pop';p.setAttribute('role','dialog');p.innerHTML=html;UB.appendChild(p);
 if(!matchMedia('(prefers-reduced-motion: reduce)').matches)p.animate([{opacity:0,transform:'translateY(-6px) scale(.98)'},{opacity:1,transform:'none'}],{duration:180,easing:'cubic-bezier(.2,.8,.2,1)'});return p}
async function openNotif(btn){const p=pop(btn,`<div class="ub-h"><b>Notificaciones</b><button class="ub-link" data-act="readall">Marcar como leídas</button></div><div class="ub-list"><p class="ub-empty">Cargando…</p></div>`);if(!p)return;await loadNotif(true);
 const L=NOTIF.list;p.querySelector('.ub-list').innerHTML=L.length?L.slice(0,12).map(n=>`<a class="ub-n${n.read_at?'':' new'}" href="${escH(n.action_url||'#')}" data-id="${n.id}"><span class="ub-ni">${ubi(KIND_IC[n.kind]||'sparkle')}</span><span><b>${escH(n.title)}</b><small>${escH(n.message)}</small><em>${ago(n.created_at)}</em></span></a>`).join('')
  :`<div class="ub-empty"><span class="ub-ni">${ubi('bell')}</span><b>Todo al día</b><small>Aquí te avisamos cuando abra un Now! al que te inscribiste, cuando tu boleto final esté listo, si te sale un Golden Ticket o cuando tu membresía esté por vencer.</small></div>`;
 p.querySelector('[data-act="readall"]').onclick=async()=>{await fetch('/api/v2/notifications/read',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json','x-tadaa-csrf':window.TadaaApi?.csrf?.()||''},body:'{}'}).catch(()=>{});NOTIF.list.forEach(n=>n.read_at=n.read_at||new Date().toISOString());NOTIF.unread=0;paintBell();p.querySelectorAll('.ub-n.new').forEach(x=>x.classList.remove('new'))};
 p.querySelectorAll('.ub-n').forEach(a=>a.addEventListener('click',()=>{fetch('/api/v2/notifications/read',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json','x-tadaa-csrf':window.TadaaApi?.csrf?.()||''},body:JSON.stringify({id:a.dataset.id})}).catch(()=>{});closeUB()}))}
const ubAv=()=>{const u=TV.user||{};return u.avatar_url?`<span class="ub-av"><img src="${escH(u.avatar_url)}" alt=""></span>`:`<span class="ub-av">${escH((u.full_name||u.email||'T').trim().charAt(0).toUpperCase())}</span>`};
addEventListener('tv-user',()=>{if(UB&&!UB.hidden)userbar(cur,mode)});
async function openMenu(btn){const u=TV.user||{};let orgs=[];try{orgs=await TV.myOrgs()}catch{}
 const role=k=>orgs.some(o=>(o.kinds||[]).includes(k)||o.kind===k);const staff=orgs.some(o=>['owner','admin','staff'].includes(o.role));
 const item=(href,ic,label,sub)=>`<a class="ub-i" href="${href}">${ubi(ic)}<span>${label}${sub?`<small>${sub}</small>`:''}</span></a>`;
 const p=pop(btn,`<div class="ub-me">${ubAv()}<span><b>${escH(u.full_name||u.email||'Tu cuenta')}</b><small>${escH(u.email||'')}</small></span></div>
  <div class="ub-g">${item('#cuenta','user-circle','Mi cuenta','Nivel, badges y beneficios')}${item('#wallet','wallet','Mi Wallet','Boletos y pases con QR')}${item('#cuenta/membresia','crown-simple','Mi membresía','Detalle y pagos')}${item('#cuenta/configuracion','gear','Configuración','Datos, intereses y privacidad')}</div>
  ${orgs.length?`<div class="ub-g"><span class="ub-gl">Mis portales</span>${role('producer')?item('#productor','storefront','Portal de productores'):''}${role('company')||role('institution')?item('#empresa','briefcase','Portal de empresas'):''}${staff?item('#staff','qr-code','App de staff'):''}</div>`:''}
  <div class="ub-g"><button class="ub-i" data-act="logout">${ubi('sign-out')}<span>Cerrar sesión</span></button></div>`);if(!p)return;
 p.querySelector('[data-act="logout"]').onclick=async()=>{try{await window.TadaaApi.call('/api/v2/auth/logout','POST',{})}catch{}location.href='index.html'};
 p.querySelectorAll('a.ub-i').forEach(a=>a.addEventListener('click',closeUB))}
function userbar(route,mode){const show=mode==='D'&&UB_ROUTES.has(route);
 if(!UB){UB=document.createElement('div');UB.className='ub';UB.setAttribute('aria-label','Tu cuenta');document.body.appendChild(UB);
  document.addEventListener('click',e=>{if(UB&&!UB.contains(e.target))closeUB()});addEventListener('keydown',e=>{if(e.key==='Escape')closeUB()})}
 closeUB();UB.hidden=!show;if(!show)return;UB.dataset.theme=route==='now'?'dark':'blue';
 const lvl=TV.account?.level?.name||'';if(TV.user&&!TV.account&&!TV._acctP)TV._acctP=TV.loadAccount().then(()=>{if(UB&&!UB.hidden)userbar(cur,mode)});
 UB.innerHTML=TV.user?`<button class="ub-bell" aria-haspopup="dialog" aria-expanded="false">${ubi('bell')}<span class="ub-dot"></span></button>
   <button class="ub-pill" aria-haspopup="menu" aria-expanded="false">${ubAv()}<span class="ub-nm"><b>${escH((TV.user.full_name||TV.user.email||'').split(/\s+/)[0])}</b><small>${escH(lvl?'Nivel '+lvl:'Mi cuenta')}</small></span>${ubi('caret-down')}</button>`
  :`<a class="ub-in" href="login.html?next=${encodeURIComponent('index.html'+location.hash)}">Entrar</a><button class="ub-join">Únete</button>`;
 UB.querySelector('.ub-bell')?.addEventListener('click',e=>openNotif(e.currentTarget));UB.querySelector('.ub-pill')?.addEventListener('click',e=>openMenu(e.currentTarget));UB.querySelector('.ub-join')?.addEventListener('click',()=>TV.join());
 paintBell();loadNotif()}
/* Regreso de Clip */
{const q=new URLSearchParams(location.search);const pm=q.get('payment');if(pm){history.replaceState(null,'',location.pathname+location.hash);setTimeout(()=>TV.toast(pm==='return'?'Estamos confirmando tu pago con Clip. Tus boletos aparecen en tu Wallet en cuanto se acredite.':'El pago no se completó. Puedes intentarlo de nuevo desde el evento.',pm==='return'?'ok':'err'),900)}}

/* arranque */
(async()=>{await TV.session();const {route,params}=parseHash();await go(route,params,{replace:true})})();
})();
