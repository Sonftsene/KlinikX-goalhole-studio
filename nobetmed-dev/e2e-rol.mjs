// Üç rolün yetki sınırları (5.12.2) — uydurma verilerle, çok birimli hazır site:
//   node e2e-rol.mjs http://localhost:8240/ <çıktı klasörü> <site klasörü>
import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path';
const { chromium } = createRequire(import.meta.url)('playwright');
const BASE=process.argv[2], OUT=process.argv[3];
const b=await chromium.launch({args:['--host-resolver-rules=MAP localhost 127.0.0.1']});
async function open(e,pw){const c=await b.newContext({viewport:{width:1360,height:900}});await c.addInitScript(()=>{try{localStorage.setItem('nm-tour','done')}catch(e){}});const p=await c.newPage();p.on('pageerror',x=>console.log('PAGEERR',e,x.message));await p.goto(BASE);await p.fill('[data-form=login] [name=email]',e);await p.fill('[data-form=login] [name=password]',pw);await p.click('[data-form=login] button[type=submit]');await p.waitForFunction(()=>typeof S!=='undefined'&&S.me);return p;}
const call=(p,a,d={})=>p.evaluate(([x,y])=>api(x,y).then(r=>({ok:1,r}),e=>({ok:0,e:e.message,s:e.status})),[a,d]);
const a=await open('ayse@test.com','Sifre1234'); const st=Date.now();
for(const r of ['editor','member']) await call(a,'admin.user.save',{name:'Deneme '+(r==='editor'?'Sorumlu':'Uye'),email:r+st+'@ornek.com',password:'DenemeSifre12',role:r,status:'active'});
const e=await open(`editor${st}@ornek.com`,'DenemeSifre12'), m=await open(`member${st}@ornek.com`,'DenemeSifre12');
for(const p of [e,m]){await call(p,'me.password',{password:'DenemeYeni34'});await p.reload();await p.waitForFunction(()=>typeof S!=='undefined'&&S.me);}

const {execFileSync}=await import('node:child_process'); const SITE=process.argv[4];
const php=(sql)=>execFileSync('php',['-r','$d=new PDO("sqlite:".glob($argv[1]."/data/merkez/*.sqlite")[0]);$d->setAttribute(3,2);$d->exec($argv[2]);',SITE,sql]).toString();

let bad=0; const check=(ok,s,x)=>{console.log(ok?'✓':'✗',s,ok||x===undefined?'':JSON.stringify(x).slice(0,300)); if(!ok) bad++;};
const no=(r)=>!r.ok&&r.s===403;
const reload=async(p)=>{await p.reload();await p.waitForFunction(()=>typeof S!=='undefined'&&S.me);};
// 1) Yalnız yöneticiye açık uçlar: üye ve sorumlu 403 alır, yönetici almaz
const ADM=['admin.users','admin.user.save','admin.user.resetpw','admin.user.delete','admin.tfa.reset','tax.save','tax.delete','settings.get','settings.save','brand.save','audit.list','mail.log','home.default.save','notif.policy.get','notif.policy.save','presence.cfg','ui.labels.save','ui.layout.save','mail.design.save','phonebook.share','ku.stats','chat.admin.all','chat.admin.delete','issue.cfg','issue.cats','issue.log.del','tfa.policy','roles.list','roles.save','roles.delete','roles.assign','backup.list','backup.create','backup.delete','gsync.source.mask','move.release'];
const many=(p,L)=>p.evaluate(async(L)=>{const o={};for(const x of L)o[x]=await api(x,{}).then(()=>200,(e)=>e.status);return o;},L);
const rm=await many(m,ADM), re=await many(e,ADM);
check(ADM.every(x=>rm[x]===403),'üye: yönetici uçlarının hepsi kapalı',Object.entries(rm).filter(x=>x[1]!==403));
check(ADM.every(x=>re[x]===403),'sorumlu: yönetici uçlarının hepsi kapalı',Object.entries(re).filter(x=>x[1]!==403));
const ra=await many(a,['admin.users','settings.get','roles.list','audit.list','backup.list']); check(Object.values(ra).every(x=>x===200),'yönetici: aynı bölümler açık',ra);
// 2) Sorumlunun nöbet işleri açık, üyeye kapalı
const ROS=['rosters.cfg.get','gsync.get','names.list','staff.pending','invites.list','report.reads','history.list','notif.sent','callout.meta'];
const r1=await many(e,ROS), r2=await many(m,ROS);
check(ROS.every(x=>r1[x]===200),'sorumlu: nöbet, ekip ve rapor uçları açık',r1); check(ROS.every(x=>r2[x]===403),'üye: aynı uçlar kapalı',r2);
// 3) Liste adı düzeltme yöneticinin hesap adını değiştirmez, üyeninkini değiştirir
const ad=await a.evaluate(()=>S.me.name);
let r=await call(e,'names.rename',{old:ad,new:'Degisen Yonetici'}); await reload(a);
check(r.ok&&await a.evaluate(()=>S.me.name)===ad,'sorumlu yöneticinin hesap adını değiştiremez',r);
r=await call(e,'names.rename',{old:'Burak Demir',new:'Burak Demirci'}); check(r.ok&&r.r.name==='Burak Demirci','sorumlu üyenin liste adını düzeltebilir',r);
// 4) Sistem yöneticisi kişi yönetimini kapatınca: davet ve onay iki rolde de kapalı, kart kalkar
const ins=(c,k,l)=>php(`INSERT INTO perm_cfg (scope,sid,uid,cls,module,lvl) VALUES ('g',0,0,'${c}','${k}','${l}')`), del=(c,k)=>php(`DELETE FROM perm_cfg WHERE cls='${c}' AND module='${k}' AND scope='g'`);
const card=async(ms)=>{await reload(e);await e.evaluate(()=>{location.hash='#/';});return e.locator('[data-act=tm-inv]').first().waitFor({timeout:ms}).then(()=>true,()=>false);};
check(await card(8000),'sorumlu: “Ekibiniz” kartı var');
ins('admin','y_kisi','off');
check(no(await call(e,'invites.general',{days:3}))&&no(await call(e,'staff.decide',{id:4,act:'approve'})),'kişi yönetimi kapalı: sorumlu davet edemez, onaylayamaz');
check(no(await call(a,'invites.general',{days:3}))&&no(await call(a,'staff.decide',{id:4,act:'approve'})),'kişi yönetimi kapalı: yönetici davet edemez, onaylayamaz');
check(!(await card(3500)),'kişi yönetimi kapalı: “Ekibiniz” kartı yok'); del('admin','y_kisi');
check((await call(e,'staff.decide',{id:4,act:'approve'})).ok,'yeniden açılınca sorumlu onaylar');
// 5) Duyuru bandı içerik yetkisine bağlı
const bant=()=>e.locator('#sidebar a[href="#/yonetim/duyuru"]').count(); const bn={banner_on:1,banner_text:'deneme'};
check((await call(e,'banner.save',bn)).ok&&await bant()===1,'içerik açık: sorumlu bandı düzenler');
ins('editor','icerik','off'); await reload(e);
check(no(await call(e,'banner.save',bn))&&await bant()===0,'içerik kapalı: sorumlu bandı düzenleyemez, menüde yok');
check((await call(a,'banner.save',bn)).ok,'yönetici bandı düzenler'); del('editor','icerik');
await b.close(); if(bad){console.log('\nHATA: '+bad);process.exit(1);} console.log('\nTÜM KONTROLLER GEÇTİ');
