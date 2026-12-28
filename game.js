(()=>{"use strict";
const canvas=document.getElementById("world"),ctx=canvas.getContext("2d");
const W=40,H=40,T=32,saveKey="cozy_valley_safari_v1";
const state={x:19*T+16,y:22*T+16,coins:80,energy:100,day:1,tool:"hoe",inventory:{turnip_seed:8,turnip:0,carrot_seed:0,carrot:0,strawberry_seed:0,strawberry:0},plots:{},keys:{},last:0,toastTimer:0};
const crops={turnip:{name:"Репа",seed:"turnip_seed",days:3,price:12,seedPrice:4,color:"#e5b53c"},carrot:{name:"Морковь",seed:"carrot_seed",days:4,price:19,seedPrice:6,color:"#ed9144"},strawberry:{name:"Клубника",seed:"strawberry_seed",days:5,price:32,seedPrice:9,color:"#e85d72"}};
const plotCells=[];for(let y=7;y<12;y++)for(let x=7;x<14;x++)plotCells.push([x,y]);for(let y=17;y<22;y++)for(let x=17;x<23;x++)plotCells.push([x,y]);
for(const [px,py] of plotCells){const k=plotKey(px,py);if(!state.plots[k])state.plots[k]={tilled:true,crop:null,growth:0,watered:false};}
const trees=[];for(let y=2;y<H-2;y++)for(let x=2;x<W-2;x++){if(((x*17+y*31)%23===0)&&!plotCells.some(p=>p[0]===x&&p[1]===y)&&!(x>=16&&x<=23&&y>=14&&y<=23))trees.push([x,y]);}
const sites=[[7,7,"⌂"],[32,7,"≈"],[7,31,"♣"],[33,31,"◆"],[32,20,"✧"]];
function load(){try{const d=JSON.parse(localStorage.getItem(saveKey)||"null");if(d)Object.assign(state,d); }catch(e){}}
function save(){try{localStorage.setItem(saveKey,JSON.stringify({...state,keys:{}}));}catch(e){}}
function toast(s){const el=document.getElementById("toast");el.textContent=s;el.classList.add("show");clearTimeout(state.toastTimer);state.toastTimer=setTimeout(()=>el.classList.remove("show"),1900)}
function cellAt(x,y){return [Math.floor(x/T),Math.floor(y/T)]}
function plotKey(x,y){return x+","+y}
function plotAt(x,y){const [cx,cy]=cellAt(x,y);return state.plots[plotKey(cx,cy)]?{x:cx,y:cy,p:state.plots[plotKey(cx,cy)]}:null}
function nearPlot(){const [cx,cy]=cellAt(state.x,state.y);let best=null,dist=999;for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const k=plotKey(cx+dx,cy+dy);if(state.plots[k]){const d=Math.abs(dx)+Math.abs(dy);if(d<dist){dist=d;best={x:cx+dx,y:cy+dy,p:state.plots[k]}}}}return best}
function spend(n){if(state.energy<n){toast("Не хватает энергии!");return false}state.energy-=n;return true}
function act(){const q=nearPlot();if(!q){toast("Подойди ближе к грядке.");return}const p=q.p;
 if(state.tool==="hoe"){if(p.crop){toast("Здесь уже что-то растёт.");return}if(!spend(3))return;p.tilled=true;toast("Земля подготовлена!")}
 if(state.tool==="seed"){if(p.crop){toast("На грядке уже растёт культура.");return}const id=state.selectedCrop||"turnip",c=crops[id];if((state.inventory[c.seed]||0)<1){toast("Семена закончились.");return}if(!p.tilled){toast("Сначала обработай землю мотыгой.");return}if(!spend(2))return;state.inventory[c.seed]--;p.crop=id;p.growth=0;p.watered=false;toast("Посажено: "+c.name+" 🌱")}
 if(state.tool==="water"){if(!p.crop){toast("Здесь нечего поливать.");return}if(p.watered){toast("Сегодня уже полито.");return}if(!spend(1))return;p.watered=true;toast("Грядка полита 💧")}
 if(state.tool==="hand"){if(!p.crop){toast("Здесь пока пусто.");return}const c=crops[p.crop];if(p.growth<c.days){toast("Ещё рано собирать!");return}state.inventory[p.crop]=(state.inventory[p.crop]||0)+1;p.crop=null;p.growth=0;p.watered=false;toast("Урожай: "+c.name+"! 🌾")}
 updateUI();save();}
function nextDay(){state.day++;state.energy=100;for(const p of Object.values(state.plots)){if(p.crop&&p.watered)p.growth++;p.watered=false;}updateUI();save();toast("Доброе утро! День "+state.day);}
function updateUI(){document.getElementById("coins").textContent=state.coins;document.getElementById("energy").textContent=state.energy;document.getElementById("season").textContent=(state.day<=28?"Весна":state.day<=56?"Лето":state.day<=84?"Осень":"Зима")+" · День "+state.day;}
function drawTile(x,y,sx,sy){ctx.fillStyle=((x+y)%2)?"#84c96f":"#8bd477";ctx.fillRect(sx,sy,T,T);ctx.fillStyle="#77bd66";ctx.fillRect(sx+((x*7+y*3)%23),sy+((y*11+x)%24),2,2);if((x*13+y*7)%17===0){ctx.fillStyle="#f4e7a4";ctx.fillRect(sx+15,sy+10,3,3)}}
function drawTree(x,y,sx,sy){ctx.fillStyle="#775239";ctx.fillRect(sx+13,sy+15,7,17);ctx.fillStyle="#39734b";ctx.fillRect(sx+3,sy+3,27,22);ctx.fillStyle="#4e9658";ctx.fillRect(sx+7,sy,19,23);ctx.fillStyle="#72b96a";ctx.fillRect(sx+8,sy+4,7,6)}
function draw(){const scale=Math.min(canvas.width/480,canvas.height/640),vw=canvas.width/scale,vh=canvas.height/scale;const camX=Math.max(0,Math.min(W*T-vw,state.x-vw/2)),camY=Math.max(0,Math.min(H*T-vh,state.y-vh/2));ctx.setTransform(scale,0,0,scale,0,0);ctx.clearRect(0,0,vw,vh);
 for(let y=Math.floor(camY/T);y<=Math.ceil((camY+vh)/T);y++)for(let x=Math.floor(camX/T);x<=Math.ceil((camX+vw)/T);x++){const sx=x*T-camX,sy=y*T-camY;drawTile(x,y,sx,sy);
 const k=plotKey(x,y),p=state.plots[k];if(p){ctx.fillStyle="#95613e";ctx.fillRect(sx+2,sy+4,28,24);ctx.fillStyle="#b77c50";for(let i=0;i<3;i++)ctx.fillRect(sx+5,sy+8+i*7,22,2);if(p.crop){const c=crops[p.crop];ctx.fillStyle="#3c8b4e";ctx.fillRect(sx+13,sy+13,5,9);ctx.fillStyle=c.color;ctx.fillRect(sx+8,sy+7,14,9);if(p.growth>=c.days)ctx.fillRect(sx+6,sy+3,18,8); }if(p.watered){ctx.fillStyle="#77c8e8";ctx.fillRect(sx+24,sy+4,4,4)}}}
 for(const [x,y] of trees){const sx=x*T-camX,sy=y*T-camY;if(sx>-40&&sy>-40&&sx<vw&&sy<vh)drawTree(x,y,sx,sy)}
 // cozy cottage
 let hx=18*T-camX,hy=14*T-camY;ctx.fillStyle="#e8d5a5";ctx.fillRect(hx,hy+10,5*T,3*T);ctx.fillStyle="#9b5b4c";ctx.fillRect(hx-5,hy,5*T+10,20);ctx.fillStyle="#bd7658";ctx.fillRect(hx+12,hy+17,35,25);ctx.fillStyle="#6a493c";ctx.fillRect(hx+61,hy+37,19,37);ctx.fillStyle="#f1d98b";ctx.fillRect(hx+100,hy+37,25,22);
 // chicken pen
 let fx=25*T-camX,fy=15*T-camY;ctx.strokeStyle="#f0dfb0";ctx.lineWidth=4;ctx.strokeRect(fx,fy,6*T,7*T);ctx.fillStyle="#fff";ctx.fillRect(fx+22,fy+35,14,12);ctx.fillStyle="#e8a94b";ctx.fillRect(fx+32,fy+31,5,5);
 for(const [x,y,s] of sites){const sx=x*T-camX,sy=y*T-camY;ctx.fillStyle="#d8b66c";ctx.fillRect(sx+3,sy+3,26,26);ctx.fillStyle="#fff1c6";ctx.font="20px serif";ctx.fillText(s,sx+7,sy+23)}
 // player shadow + sprite
 const px=state.x-camX,py=state.y-camY;ctx.fillStyle="#42633c";ctx.fillRect(px-9,py+10,18,5);ctx.fillStyle="#6a4432";ctx.fillRect(px-7,py-12,14,21);ctx.fillStyle="#f1c48b";ctx.fillRect(px-6,py-23,12,12);ctx.fillStyle="#76513b";ctx.fillRect(px-7,py-25,14,5);ctx.fillStyle="#e8b65d";ctx.fillRect(px-8,py-2,16,5);
 // interaction marker
 const q=nearPlot();if(q){ctx.strokeStyle="#ffe58c";ctx.lineWidth=2;ctx.strokeRect(q.x*T-camX+2,q.y*T-camY+2,28,28)}
 ctx.setTransform(1,0,0,1,0,0);
}
function move(dt){let dx=(state.keys.right?1:0)-(state.keys.left?1:0),dy=(state.keys.down?1:0)-(state.keys.up?1:0);if(!dx&&!dy)return;const l=Math.hypot(dx,dy);dx/=l;dy/=l;const nx=state.x+dx*115*dt,ny=state.y+dy*115*dt;if(nx>T&&ny>T&&nx<W*T-T&&ny<H*T-T){state.x=nx;state.y=ny}}
function loop(t){const dt=Math.min(.04,(t-state.last)/1000||0);state.last=t;move(dt);draw();requestAnimationFrame(loop)}
function resize(){const r=canvas.getBoundingClientRect(),d=Math.min(2,window.devicePixelRatio||1);canvas.width=Math.round(r.width*d);canvas.height=Math.round(r.height*d)}
document.querySelectorAll(".tool").forEach(b=>b.addEventListener("click",()=>{document.querySelectorAll(".tool").forEach(x=>x.classList.remove("active"));b.classList.add("active");state.tool=b.dataset.tool;if(state.tool==="seed"){const order=["turnip","carrot","strawberry"];let i=order.indexOf(state.selectedCrop||"turnip");for(let n=1;n<=order.length;n++){const id=order[(i+n)%order.length];if((state.inventory[crops[id].seed]||0)>0){state.selectedCrop=id;break}}toast("Семена: "+crops[state.selectedCrop].name)}}));
document.querySelectorAll("[data-dir]").forEach(b=>{const d=b.dataset.dir;b.addEventListener("pointerdown",e=>{e.preventDefault();state.keys[d]=true;b.setPointerCapture(e.pointerId)});["pointerup","pointercancel","lostpointercapture"].forEach(ev=>b.addEventListener(ev,()=>state.keys[d]=false))});
document.getElementById("action").onclick=act;document.getElementById("sleep").onclick=nextDay;
function showInventory(){const el=document.getElementById("inventory");el.innerHTML="";const names={turnip_seed:"Семена репы",turnip:"Репа",carrot_seed:"Семена моркови",carrot:"Морковь",strawberry_seed:"Семена клубники",strawberry:"Клубника"};for(const [id,n] of Object.entries(state.inventory)){const row=document.createElement("div");row.className="item";row.innerHTML=`<span>${names[id]||id}</span><b>${n}</b>`;el.append(row)}document.getElementById("inventoryModal").classList.remove("hidden")}
document.getElementById("bag").onclick=showInventory;document.querySelectorAll("[data-close]").forEach(b=>b.onclick=()=>b.closest(".modal").classList.add("hidden"));
function sell(){let total=0;for(const id of Object.keys(crops)){const n=state.inventory[id]||0;total+=n*crops[id].price;state.inventory[id]=0}if(!total){toast("Пока нечего продавать.");return}state.coins+=total;updateUI();save();showInventory();toast("Продано на "+total+" монет!")}
document.getElementById("sell").onclick=sell;document.getElementById("sell2").onclick=sell;
window.addEventListener("keydown",e=>{const map={ArrowUp:"up",w:"up",ArrowDown:"down",s:"down",ArrowLeft:"left",a:"left",ArrowRight:"right",d:"right"};if(map[e.key]){state.keys[map[e.key]]=true;e.preventDefault()}if(e.key===" "||e.key==="Enter")act()});
window.addEventListener("keyup",e=>{const map={ArrowUp:"up",w:"up",ArrowDown:"down",s:"down",ArrowLeft:"left",a:"left",ArrowRight:"right",d:"right"};if(map[e.key])state.keys[map[e.key]]=false});
document.addEventListener("visibilitychange",()=>{if(document.hidden)save()});window.addEventListener("beforeunload",save);
load();for(const [px,py] of plotCells){const k=plotKey(px,py);if(!state.plots[k])state.plots[k]={tilled:true,crop:null,growth:0,watered:false};}updateUI();resize();window.addEventListener("resize",resize);requestAnimationFrame(loop);
})();