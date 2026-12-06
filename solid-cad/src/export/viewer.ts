// Ficheiro de consulta (só leitura) para telemóvel ou tablet: um único .html, sem instalar nada e sem
// internet, com os modelos 3D (visualizador WebGL próprio: rodar, aproximar, tocar numa peça para ver
// o nome), as folhas dos esquemas (SVG com zoom) e a lista de material. Puro (sem DOM): devolve HTML.

import type { Mesh } from "./ifc.ts";

export interface ViewerPart {
  name: string;
  color: string;
  mesh: Mesh;
}
export interface ViewerModel {
  name: string;
  parts: ViewerPart[];
}
export interface ViewerSheet {
  name: string;
  svg: string;
}
export interface ViewerData {
  title: string;
  date: string;
  models: ViewerModel[];
  sheets: ViewerSheet[];
  bom: { head: string[]; rows: (string | number)[][] } | null;
}

const esc = (s: unknown) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** base64 de um array tipado (funciona no browser e no Node). */
export function b64(a: Float32Array | Uint32Array | Uint16Array): string {
  const u8 = new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
  let s = "";
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000));
  return btoa(s);
}

export function viewerHtml(d: ViewerData): string {
  const models = d.models.map((m) => ({
    name: m.name,
    parts: m.parts.filter((p) => p.mesh.tri.length).map((p) => ({ n: p.name, c: p.color, p: b64(new Float32Array(p.mesh.pos)), t: p.mesh.pos.length / 3 < 65536 ? b64(new Uint16Array(p.mesh.tri)) : b64(new Uint32Array(p.mesh.tri)), w: p.mesh.pos.length / 3 < 65536 ? 2 : 4 })),
  }));
  const tabs: [string, string][] = [];
  if (models.length) tabs.push(["m3d", "Modelo 3D"]);
  if (d.sheets.length) tabs.push(["sh", "Folhas"]);
  if (d.bom?.rows.length) tabs.push(["bom", "Material"]);
  const sheets = d.sheets.map((s, i) => `<section class="sheet" id="s${i}"><h3>${i + 1}. ${esc(s.name)}</h3><div class="sv" data-z="1">${s.svg.replace(/^<\?xml[^>]*>/, "")}</div></section>`).join("");
  const bom = d.bom ? `<table><tr>${d.bom.head.map((x) => `<th>${esc(x)}</th>`).join("")}</tr>${d.bom.rows.map((r) => `<tr>${r.map((x) => `<td>${esc(x)}</td>`).join("")}</tr>`).join("")}</table>` : "";
  return `<!doctype html>
<html lang="pt"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(d.title)}</title>
<style>
:root{--bg:#f3f5f8;--fg:#18202a;--mut:#6a7380;--acc:#1f6feb;--card:#fff}
@media (prefers-color-scheme:dark){:root{--bg:#14181d;--fg:#e6e9ee;--mut:#97a0ab;--card:#1e242b}}
*{box-sizing:border-box}html,body{margin:0;height:100%;background:var(--bg);color:var(--fg);font:15px system-ui,-apple-system,Segoe UI,Roboto,sans-serif}
header{position:sticky;top:0;z-index:3;background:var(--card);padding:10px 14px calc(0px);box-shadow:0 1px 3px #0002}
header h1{font-size:17px;margin:0}header small{color:var(--mut)}
nav{display:flex;gap:4px;margin-top:8px;overflow:auto}nav button{flex:1;border:0;background:none;color:var(--mut);padding:9px 6px;font:inherit;border-bottom:3px solid transparent;white-space:nowrap}
nav button.on{color:var(--acc);border-color:var(--acc);font-weight:600}
.pane{display:none}.pane.on{display:block}
#m3d{position:relative;height:calc(100dvh - 92px)}#gl{width:100%;height:100%;display:block;touch-action:none}
.bar{position:absolute;left:8px;right:8px;top:8px;display:flex;gap:6px;flex-wrap:wrap;pointer-events:none}
.bar>*{pointer-events:auto}select,.btn{font:inherit;font-size:14px;padding:6px 10px;border-radius:8px;border:1px solid #8884;background:var(--card);color:var(--fg)}
#pick{position:absolute;left:8px;bottom:calc(8px + env(safe-area-inset-bottom));background:var(--card);padding:6px 10px;border-radius:8px;box-shadow:0 1px 4px #0003;display:none}
#help{position:absolute;right:8px;bottom:calc(8px + env(safe-area-inset-bottom));color:var(--mut);font-size:12px;text-align:right}
.sheet{margin:10px;background:var(--card);border-radius:10px;padding:8px;box-shadow:0 1px 3px #0002}.sheet h3{margin:2px 4px 8px;font-size:15px}
.sv{overflow:auto;-webkit-overflow-scrolling:touch;background:#fff;border-radius:6px}.sv svg{display:block;width:100%;height:auto}
.zbar{display:flex;gap:6px;justify-content:flex-end;margin:0 4px 6px}
#bom{padding:10px;overflow:auto}table{border-collapse:collapse;width:100%;background:var(--card);font-size:13px}td,th{border:1px solid #8884;padding:5px 6px;text-align:left}th{background:#8881}
</style></head><body>
<header><h1>${esc(d.title)}</h1><small>Consulta · ${esc(d.date)} · só leitura</small>
<nav>${tabs.map(([k, l], i) => `<button data-t="${k}"${i ? "" : ' class="on"'}>${l}</button>`).join("")}</nav></header>
${models.length ? `<div class="pane on" id="m3d"><canvas id="gl"></canvas><div class="bar">${models.length > 1 ? `<select id="msel">${models.map((m, i) => `<option value="${i}">${esc(m.name)}</option>`).join("")}</select>` : ""}<button class="btn" id="fit">Ajustar</button></div><div id="pick"></div><div id="help">1 dedo roda · 2 dedos aproximam e arrastam<br>toque numa peça para ver o nome</div></div>` : ""}
${d.sheets.length ? `<div class="pane${models.length ? "" : " on"}" id="sh">${sheets}</div>` : ""}
${d.bom?.rows.length ? `<div class="pane${models.length || d.sheets.length ? "" : " on"}" id="bom">${bom}</div>` : ""}
<script>
const MODELS=${JSON.stringify(models).replace(/</g, "\\u003c")};
document.querySelectorAll("nav button").forEach(b=>b.onclick=()=>{document.querySelectorAll("nav button").forEach(x=>x.classList.toggle("on",x===b));document.querySelectorAll(".pane").forEach(p=>p.classList.toggle("on",p.id===b.dataset.t));if(b.dataset.t==="m3d")draw();});
document.querySelectorAll(".sv").forEach(sv=>{const bar=document.createElement("div");bar.className="zbar";const svg=sv.querySelector("svg");let z=1;const set=v=>{z=Math.max(1,Math.min(8,v));svg.style.width=(z*100)+"%";};for(const[l,f]of[["−",()=>set(z/1.5)],["+",()=>set(z*1.5)],["1:1",()=>set(1)]]){const b=document.createElement("button");b.className="btn";b.textContent=l;b.onclick=f;bar.append(b);}sv.before(bar);});
const dec=(s,T)=>{const b=atob(s),u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return new T(u.buffer);};
const cv=document.getElementById("gl");let gl,prog,parts=[],box,cam={yaw:-0.7,pitch:0.5,dist:1,tx:0,ty:0,tz:0},sel=-1;
function hex(c){const n=parseInt((c||"#b4b8bf").slice(1),16);return[(n>>16)/255,(n>>8&255)/255,(n&255)/255];}
function init(){if(!cv)return;gl=cv.getContext("webgl",{antialias:true});if(!gl){document.getElementById("help").textContent="Este navegador não suporta WebGL.";return;}
const vs="attribute vec3 p;attribute vec3 n;uniform mat4 m;varying vec3 vn;void main(){vn=n;gl_Position=m*vec4(p,1.);}";
const fs="precision mediump float;varying vec3 vn;uniform vec3 c;uniform vec3 l;void main(){vec3 N=normalize(vn);float d=abs(dot(N,l));gl_FragColor=vec4(c*(.35+.65*d),1.);}";
const sh=(t,s)=>{const o=gl.createShader(t);gl.shaderSource(o,s);gl.compileShader(o);return o;};prog=gl.createProgram();gl.attachShader(prog,sh(gl.VERTEX_SHADER,vs));gl.attachShader(prog,sh(gl.FRAGMENT_SHADER,fs));gl.linkProgram(prog);gl.useProgram(prog);gl.enable(gl.DEPTH_TEST);load(0);}
function load(i){parts=[];let mn=[1e30,1e30,1e30],mx=[-1e30,-1e30,-1e30];
for(const q of MODELS[i].parts){const P=dec(q.p,Float32Array),T=dec(q.t,q.w===2?Uint16Array:Uint32Array);const n=T.length,pos=new Float32Array(n*3),nor=new Float32Array(n*3);
for(let k=0;k<n;k+=3){const a=T[k]*3,b=T[k+1]*3,c=T[k+2]*3;const ux=P[b]-P[a],uy=P[b+1]-P[a+1],uz=P[b+2]-P[a+2],vx=P[c]-P[a],vy=P[c+1]-P[a+1],vz=P[c+2]-P[a+2];let nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;const L=Math.hypot(nx,ny,nz)||1;nx/=L;ny/=L;nz/=L;
for(let j=0;j<3;j++){const s=T[k+j]*3;for(let e=0;e<3;e++){const v=P[s+e];pos[(k+j)*3+e]=v;if(v<mn[e])mn[e]=v;if(v>mx[e])mx[e]=v;}nor[(k+j)*3]=nx;nor[(k+j)*3+1]=ny;nor[(k+j)*3+2]=nz;}}
const bp=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,bp);gl.bufferData(gl.ARRAY_BUFFER,pos,gl.STATIC_DRAW);const bn=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,bn);gl.bufferData(gl.ARRAY_BUFFER,nor,gl.STATIC_DRAW);
parts.push({name:q.n,col:hex(q.c),bp,bn,n,pos});}
box={mn,mx};sel=-1;document.getElementById("pick").style.display="none";fit();}
function fit(){const c=[0,1,2].map(e=>(box.mn[e]+box.mx[e])/2);cam.tx=c[0];cam.ty=c[1];cam.tz=c[2];const asp=cv.clientWidth/Math.max(1,cv.clientHeight);cam.dist=Math.max(1,Math.hypot(box.mx[0]-box.mn[0],box.mx[1]-box.mn[1],box.mx[2]-box.mn[2]))*0.72/Math.min(1,asp);draw();}
function mats(){const w=cv.clientWidth,h=cv.clientHeight;const cy=Math.cos(cam.yaw),sy=Math.sin(cam.yaw),cp=Math.cos(cam.pitch),sp=Math.sin(cam.pitch);
// Z para cima: olho em coordenadas esféricas à volta do alvo
const e=[cam.tx+cam.dist*cp*cy,cam.ty+cam.dist*cp*sy,cam.tz+cam.dist*sp];const f=norm([cam.tx-e[0],cam.ty-e[1],cam.tz-e[2]]);const r=norm(cross(f,[0,0,1]));const u=cross(r,f);
const V=[r[0],u[0],-f[0],0,r[1],u[1],-f[1],0,r[2],u[2],-f[2],0,-dot(r,e),-dot(u,e),dot(f,e),1];const near=cam.dist/100,far=cam.dist*10,t=1/Math.tan(0.4),a=w/h;
const Pm=[t/a,0,0,0,0,t,0,0,0,0,(far+near)/(near-far),-1,0,0,2*far*near/(near-far),0];return{M:mul(Pm,V),e,f,r,u,t,a};}
const norm=v=>{const l=Math.hypot(...v)||1;return v.map(x=>x/l);},cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
function mul(A,B){const o=new Array(16).fill(0);for(let i=0;i<4;i++)for(let j=0;j<4;j++)for(let k=0;k<4;k++)o[j*4+i]+=A[k*4+i]*B[j*4+k];return o;}
function draw(){if(!gl||!box)return;const dpr=Math.min(2,devicePixelRatio||1);const w=cv.clientWidth*dpr|0,h=cv.clientHeight*dpr|0;if(!w||!h)return;if(cv.width!==w||cv.height!==h){cv.width=w;cv.height=h;}
gl.viewport(0,0,w,h);const dark=matchMedia("(prefers-color-scheme:dark)").matches;gl.clearColor(dark?.08:.93,dark?.09:.95,dark?.11:.97,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
const m=mats();gl.uniformMatrix4fv(gl.getUniformLocation(prog,"m"),false,new Float32Array(m.M));gl.uniform3fv(gl.getUniformLocation(prog,"l"),new Float32Array(norm([m.f[0]-m.u[0]*.4+m.r[0]*.3,m.f[1]-m.u[1]*.4+m.r[1]*.3,m.f[2]-m.u[2]*.4+m.r[2]*.3])));
const ap=gl.getAttribLocation(prog,"p"),an=gl.getAttribLocation(prog,"n"),uc=gl.getUniformLocation(prog,"c");
parts.forEach((q,i)=>{gl.bindBuffer(gl.ARRAY_BUFFER,q.bp);gl.enableVertexAttribArray(ap);gl.vertexAttribPointer(ap,3,gl.FLOAT,false,0,0);gl.bindBuffer(gl.ARRAY_BUFFER,q.bn);gl.enableVertexAttribArray(an);gl.vertexAttribPointer(an,3,gl.FLOAT,false,0,0);
gl.uniform3fv(uc,new Float32Array(i===sel?[1,.55,.1]:q.col));gl.drawArrays(gl.TRIANGLES,0,q.n);});}
// toque / rato
const pts=new Map();let last=null,moved=0;
cv&&cv.addEventListener("pointerdown",e=>{cv.setPointerCapture(e.pointerId);pts.set(e.pointerId,[e.clientX,e.clientY]);moved=0;last=snap();});
cv&&cv.addEventListener("pointermove",e=>{if(!pts.has(e.pointerId))return;pts.set(e.pointerId,[e.clientX,e.clientY]);const s=snap();if(!last||s.n!==last.n){last=s;return;}
const dx=s.x-last.x,dy=s.y-last.y;moved+=Math.abs(dx)+Math.abs(dy);
if(s.n===1&&!e.shiftKey&&e.button!==2&&!(e.buttons&2)){cam.yaw-=dx*0.008;cam.pitch=Math.max(-1.55,Math.min(1.55,cam.pitch+dy*0.008));}
else{const m=mats(),k=cam.dist*0.8/cv.clientHeight;for(let i=0;i<3;i++){const v=-m.r[i]*dx*k+m.u[i]*dy*k;if(i===0)cam.tx+=v;else if(i===1)cam.ty+=v;else cam.tz+=v;}if(s.n===2&&last.d)cam.dist*=last.d/s.d;}
last=s;draw();});
const up=e=>{if(pts.has(e.pointerId)&&pts.size===1&&moved<6)pick(e.clientX,e.clientY);pts.delete(e.pointerId);last=snap();};
cv&&cv.addEventListener("pointerup",up);cv&&cv.addEventListener("pointercancel",e=>{pts.delete(e.pointerId);last=null;});
cv&&cv.addEventListener("wheel",e=>{e.preventDefault();cam.dist*=Math.exp(e.deltaY*0.001);draw();},{passive:false});
cv&&cv.addEventListener("contextmenu",e=>e.preventDefault());
function snap(){const v=[...pts.values()];if(!v.length)return null;const x=v.reduce((s,p)=>s+p[0],0)/v.length,y=v.reduce((s,p)=>s+p[1],0)/v.length;const d=v.length>1?Math.hypot(v[0][0]-v[1][0],v[0][1]-v[1][1]):0;return{n:v.length,x,y,d};}
function pick(cx,cy){const rc=cv.getBoundingClientRect(),m=mats();const nx=((cx-rc.left)/rc.width*2-1)*m.a/m.t,ny=(1-(cy-rc.top)/rc.height*2)/m.t;
const dir=norm([m.f[0]+m.r[0]*nx+m.u[0]*ny,m.f[1]+m.r[1]*nx+m.u[1]*ny,m.f[2]+m.r[2]*nx+m.u[2]*ny]),o=m.e;let best=1e30,bi=-1;
parts.forEach((q,i)=>{const P=q.pos;for(let k=0;k<P.length;k+=9){const a=[P[k],P[k+1],P[k+2]],e1=[P[k+3]-a[0],P[k+4]-a[1],P[k+5]-a[2]],e2=[P[k+6]-a[0],P[k+7]-a[1],P[k+8]-a[2]];const h=cross(dir,e2),det=dot(e1,h);if(Math.abs(det)<1e-12)continue;const f=1/det,s=[o[0]-a[0],o[1]-a[1],o[2]-a[2]],u=f*dot(s,h);if(u<0||u>1)continue;const q2=cross(s,e1),v=f*dot(dir,q2);if(v<0||u+v>1)continue;const t=f*dot(e2,q2);if(t>0&&t<best){best=t;bi=i;}}});
sel=bi===sel?-1:bi;const el=document.getElementById("pick");el.style.display=sel<0?"none":"block";el.textContent=sel<0?"":parts[sel].name;draw();}
addEventListener("resize",draw);const ms=document.getElementById("msel");if(ms)ms.onchange=()=>load(+ms.value);const fb=document.getElementById("fit");if(fb)fb.onclick=fit;
if(MODELS.length)init();
</script></body></html>`;
}
