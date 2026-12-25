const express = require('express');
const multer = require('multer');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const QRCode = require('qrcode');
const app = express();
const PORT = process.env.PORT || 3000;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '2468';
const STORE = process.env.RAILWAY_VOLUME_MOUNT_PATH || path.join(__dirname, 'storage');
const DATA = path.join(STORE, 'data.json');
const UP = path.join(STORE, 'uploads');
fs.mkdirSync(UP, { recursive: true });
if (!fs.existsSync(DATA)) fs.writeFileSync(DATA, JSON.stringify({ orders: [], chats: [] }, null, 2));
const read = () => { try { const d=JSON.parse(fs.readFileSync(DATA,'utf8')); d.orders ||= []; d.chats ||= []; return d; } catch { return {orders:[],chats:[]}; } };
const write = d => { const tmp=DATA+'.tmp'; fs.writeFileSync(tmp,JSON.stringify(d,null,2)); fs.renameSync(tmp,DATA); };
app.use(express.json({limit:'100kb'}));
app.use(express.static(path.join(__dirname,'public')));
app.use('/uploads', express.static(UP));
const disk = multer.diskStorage({destination:(req,file,cb)=>cb(null,UP),filename:(req,file,cb)=>cb(null,Date.now()+'-'+crypto.randomBytes(5).toString('hex')+path.extname(file.originalname).toLowerCase())});
const upload = multer({storage:disk,limits:{fileSize:5*1024*1024},fileFilter:(req,file,cb)=>cb(null,['image/jpeg','image/png','image/webp'].includes(file.mimetype))});
const auth = (req,res,next) => { if(req.headers.authorization !== 'Bearer '+ADMIN_PASSWORD) return res.status(401).json({error:'Password admin salah'}); next(); };
const priceFor = n => n===50 ? 7500 : n*130;
const validAmount = n => Number.isInteger(n) && n>=50 && n<=1000 && n%50===0;
const QRIS_BASE = '00020101021226570011ID.DANA.WWW011893600915000044888202090004488820303UMI51440014ID.CO.QRIS.WWW0215ID10264717104460303UMI520448145303360540475005802ID5910JFFUNStore60040102610517510621960150011ID.DANA.WWW63045845';
function crc16(text){let crc=0xFFFF;for(let i=0;i<text.length;i++){crc^=text.charCodeAt(i)<<8;for(let b=0;b<8;b++)crc=(crc&0x8000)?((crc<<1)^0x1021):(crc<<1);crc&=0xFFFF;}return crc.toString(16).toUpperCase().padStart(4,'0');}
function qrisFor(amount){let i=0,parts=[];while(i<QRIS_BASE.length){const tag=QRIS_BASE.slice(i,i+2),len=Number(QRIS_BASE.slice(i+2,i+4)),value=QRIS_BASE.slice(i+4,i+4+len);i+=4+len;if(tag==='63')continue;if(tag==='54'){const v=String(amount);parts.push('54'+String(v.length).padStart(2,'0')+v);}else parts.push(tag+String(value.length).padStart(2,'0')+value);}const body=parts.join('')+'6304';return body+crc16(body);}
const clean = s => String(s||'').trim().slice(0,1000);
const orderPublic = o => ({id:o.id,status:o.status,robux:o.robux,price:o.price,createdAt:o.createdAt,messages:o.messages||[]});
const masked = s => { s=String(s||''); if(s.length<=3) return s[0]+'***'; return s.slice(0,2)+'***'+s.slice(-1); };

app.get('/api/qris/:robux',async(req,res)=>{const n=Number(req.params.robux);if(!validAmount(n))return res.status(400).json({error:'Nominal tidak valid'});try{const payload=qrisFor(priceFor(n));const dataUrl=await QRCode.toDataURL(payload,{errorCorrectionLevel:'M',margin:2,width:420});res.json({robux:n,amount:priceFor(n),qr:dataUrl});}catch(e){res.status(500).json({error:'QRIS gagal dibuat'});}});

app.post('/api/roblox/check', async (req,res)=>{
  const username=clean(req.body.username).slice(0,40);
  if(!/^[A-Za-z0-9_]{3,20}$/.test(username)) return res.status(400).json({error:'Username Roblox harus 3–20 karakter (huruf, angka, atau _).'});
  try {
    const r=await fetch('https://users.roblox.com/v1/usernames/users',{method:'POST',headers:{'Content-Type':'application/json','Accept':'application/json'},body:JSON.stringify({usernames:[username],excludeBannedUsers:false})});
    if(!r.ok) throw new Error('Roblox sedang tidak bisa dihubungi. Coba lagi.');
    const d=await r.json(), u=d.data?.[0];
    if(!u || u.name.toLowerCase()!==username.toLowerCase()) return res.status(404).json({error:'Username Roblox tidak ditemukan. Periksa ejaan username.'});
    res.json({ok:true,id:u.id,username:u.name,displayName:u.displayName,profile:'https://www.roblox.com/users/'+u.id+'/profile'});
  } catch(e) { res.status(503).json({error:e.message||'Gagal memeriksa username Roblox.'}); }
});

app.post('/api/orders', upload.single('proof'), (req,res)=>{
  try {
    const customer=clean(req.body.customer).slice(0,60), roblox=clean(req.body.roblox).slice(0,40), robloxId=String(req.body.robloxId||'');
    const robux=Number(req.body.robux);
    if(!customer||!roblox||!validAmount(robux)) return res.status(400).json({error:'Data pesanan atau nominal Robux tidak valid.'});
    if(!req.file) return res.status(400).json({error:'Unggah bukti pembayaran JPG, PNG, atau WEBP (maks. 5 MB).'});
    const db=read();
    const order={id:'JFF-'+crypto.randomBytes(4).toString('hex').toUpperCase(),customer,roblox,robloxId,robux,price:priceFor(robux),proof:'/uploads/'+req.file.filename,status:'Menunggu verifikasi',createdAt:new Date().toISOString(),messages:[]};
    db.orders.unshift(order); write(db); res.json({ok:true,id:order.id});
  } catch(e) { res.status(500).json({error:'Gagal menyimpan pesanan.'}); }
});
app.get('/api/orders/:id',(req,res)=>{const o=read().orders.find(x=>x.id===req.params.id);if(!o)return res.status(404).json({error:'Pesanan tidak ditemukan'});res.json(orderPublic(o));});
app.post('/api/orders/:id/message',(req,res)=>{const db=read(),o=db.orders.find(x=>x.id===req.params.id);if(!o)return res.status(404).json({error:'Pesanan tidak ditemukan'});const t=clean(req.body.text);if(!t)return res.status(400).json({error:'Pesan kosong'});o.messages||=[];o.messages.push({from:'Customer',text:t,at:new Date().toISOString()});write(db);res.json({ok:true});});
app.get('/api/leaderboard',(req,res)=>{const orders=read().orders.filter(o=>o.status==='Selesai');const map={};for(const o of orders){const k=o.roblox;map[k]=(map[k]||0)+Number(o.robux||0);}res.json(Object.entries(map).map(([username,robux])=>({username:masked(username),robux})).sort((a,b)=>b.robux-a.robux).slice(0,10));});
app.get('/api/history',(req,res)=>res.json(read().orders.filter(o=>o.status==='Selesai').slice(0,12).map(o=>({username:masked(o.roblox),robux:o.robux,at:o.createdAt}))));

// Customer live chat, available before or after an order.
app.post('/api/chats',(req,res)=>{const db=read(),visitorId=clean(req.body.visitorId).slice(0,80),text=clean(req.body.text);if(!visitorId||!text)return res.status(400).json({error:'Pesan dan sesi chat wajib ada.'});let c=db.chats.find(x=>x.visitorId===visitorId);if(!c){c={visitorId,name:clean(req.body.name).slice(0,60)||'Customer',messages:[],createdAt:new Date().toISOString()};db.chats.unshift(c);}c.messages.push({from:'Customer',text,at:new Date().toISOString()});c.updatedAt=new Date().toISOString();write(db);res.json({ok:true});});
app.get('/api/chats/:visitorId',(req,res)=>{const c=read().chats.find(x=>x.visitorId===req.params.visitorId);res.json({messages:c?.messages||[]});});
app.post('/api/chats/:visitorId/message',(req,res)=>{const db=read(),c=db.chats.find(x=>x.visitorId===req.params.visitorId),text=clean(req.body.text);if(!c)return res.status(404).json({error:'Chat belum ditemukan'});if(!text)return res.status(400).json({error:'Pesan kosong'});c.messages.push({from:'Customer',text,at:new Date().toISOString()});c.updatedAt=new Date().toISOString();write(db);res.json({ok:true});});

app.get('/api/admin/orders',auth,(req,res)=>res.json(read().orders));
app.post('/api/admin/orders/:id/status',auth,(req,res)=>{const allowed=['Menunggu verifikasi','Diproses','Selesai','Ditolak'];const db=read(),o=db.orders.find(x=>x.id===req.params.id);if(!o)return res.status(404).json({error:'Pesanan tidak ditemukan'});if(!allowed.includes(req.body.status))return res.status(400).json({error:'Status tidak valid'});o.status=req.body.status;write(db);res.json({ok:true});});
app.post('/api/admin/orders/:id/reply',auth,(req,res)=>{const db=read(),o=db.orders.find(x=>x.id===req.params.id);if(!o)return res.status(404).json({error:'Pesanan tidak ditemukan'});const t=clean(req.body.text);if(!t)return res.status(400).json({error:'Pesan kosong'});o.messages||=[];o.messages.push({from:'Admin',text:t,at:new Date().toISOString()});write(db);res.json({ok:true});});
app.get('/api/admin/chats',auth,(req,res)=>res.json(read().chats));
app.post('/api/admin/chats/:visitorId/reply',auth,(req,res)=>{const db=read(),c=db.chats.find(x=>x.visitorId===req.params.visitorId),t=clean(req.body.text);if(!c)return res.status(404).json({error:'Chat tidak ditemukan'});if(!t)return res.status(400).json({error:'Pesan kosong'});c.messages.push({from:'Admin',text:t,at:new Date().toISOString()});c.updatedAt=new Date().toISOString();write(db);res.json({ok:true});});
app.listen(PORT,()=>console.log('JFFUNSTORE.id berjalan di port '+PORT));
