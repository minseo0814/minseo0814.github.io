// 가운데서 걷는 사람과 지나가는 프로젝트 배경. 입체 도면을 WebGL2로 그립니다.
(async () => {
const {sin,cos,PI,sqrt,hypot,min,max,abs,exp,floor,atan2}=Math
const INK=[.09,.094,.102], BLUE=[.157,.357,.835], WHITE=[1,1,1], GREY=[.6,.62,.65]
const css=c=>`rgb(${c.map(v=>v*255|0)})`
const clamp=(v,a=0,b=1)=>min(b,max(a,v)), mix=(a,b,u)=>a+(b-a)*u
const ease=(t,a,b)=>{const u=clamp((t-a)/(b-a));return u*u*u*(u*(u*6-15)+10)}
const add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]], sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]]
const mul=(a,k)=>[a[0]*k,a[1]*k,a[2]*k], dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
const norm=a=>mul(a,1/(hypot(...a)||1)), mix3=(a,b,u)=>[mix(a[0],b[0],u),mix(a[1],b[1],u),mix(a[2],b[2],u)]

// ---------- 화면 ----------
const W=600,H=490,S=156,CX=284,FLOOR=456, YAW=.42,PITCH=.17
const cam=[sin(YAW)*cos(PITCH),sin(PITCH),cos(YAW)*cos(PITCH)], right=[cos(YAW),0,-sin(YAW)], up=cross(cam,right)
const project=p=>[CX+dot(p,right)*S,FLOOR-dot(p,up)*S]
const stage=document.querySelector('#stage'), cv=stage.querySelector('#gl'), ov=stage.querySelector('#notes'), g2=ov.getContext('2d')
const play=document.querySelector('#play')
const gl=cv.getContext('webgl2',{antialias:true,stencil:true,alpha:true,premultipliedAlpha:true})
if(!gl){stage.classList.add('no-gl');return}
await Promise.all(['400 20px Pretendard','600 20px Pretendard'].map(f=>document.fonts.load(f,'가A'))).catch(()=>{})

const VS=`#version 300 es
layout(location=0) in vec3 p;layout(location=1) in vec3 n;layout(location=2) in vec2 t;
uniform mat3 R;uniform vec3 T,cR,cU,cC;uniform vec4 V;uniform float grow;out vec3 N;out vec2 U;
void main(){N=R*n;vec3 q=R*p+T;if(grow>0.)q+=normalize(N)*grow-cC*.003;U=t;gl_Position=vec4(V.x+dot(q,cR)*V.z,V.y+dot(q,cU)*V.w,-dot(q,cC)*.08,1.);}`
const FS=`#version 300 es
precision highp float;in vec3 N;in vec2 U;out vec4 o;
uniform vec3 cC,line,fill,shade2;uniform float toon,blk;uniform vec2 size;uniform float dpr,wide,xray,rim;uniform int mode;uniform sampler2D tex;
void main(){
 if(mode==2){if(dot(N,cC)>0.)discard;o=vec4(line,1.);return;}
 if(mode==3){vec2 c=(floor(gl_FragCoord.xy/blk)+.5)*blk;o=vec4(textureLod(tex,c/size,log2(blk)).rgb,1.);return;}
 if(mode==1){o=vec4(texture(tex,U).rgb,1.);return;}
 vec3 n=normalize(N);vec2 f=max(fwidth(U),vec2(1e-5));
 vec2 d=abs(fract(U-.5)-.5)/f;vec2 k=(1.-smoothstep(vec2(wide*dpr*.5-.5),vec2(wide*dpr*.5+.5),d))*(1.-smoothstep(vec2(.22),vec2(.5),f));
 float l=max(k.x,k.y);
 float shade=clamp(.62-.5*dot(n*sign(dot(n,cC)+1e-4),normalize(vec3(-.35,.75,.55))),.42,.95);
 l*=mix(shade,1.,xray);
 float v=abs(dot(n,cC));float e=(1.-smoothstep(.9*dpr,1.7*dpr,v/max(fwidth(v),1e-4)))*rim;
 float a=max(l,e);if(xray>.5){if(a<.05)discard;o=vec4(line*a,a);return;}
 vec3 base=toon>.5?mix(shade2,fill,smoothstep(-.10,.16,dot(n,normalize(vec3(-.42,.55,.72))))):fill;
 o=vec4(mix(base,line,a),1.);}`
const sh=(t,s)=>{const x=gl.createShader(t);gl.shaderSource(x,s);gl.compileShader(x);if(!gl.getShaderParameter(x,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(x));return x}
const pr=gl.createProgram();gl.attachShader(pr,sh(gl.VERTEX_SHADER,VS));gl.attachShader(pr,sh(gl.FRAGMENT_SHADER,FS));gl.linkProgram(pr);gl.useProgram(pr)
const un=n=>gl.getUniformLocation(pr,n), uni={};for(const n of['R','T','cR','cU','cC','V','line','fill','dpr','wide','xray','rim','mode','grow','shade2','toon','blk','size'])uni[n]=un(n)

// ---------- 메시 ----------
class Mesh{
  constructor(){this.v=[];this.i=[]}
  // fn(u,v) 격자. lu, lv 는 표시할 선의 수(0이면 선 없음)
  grid(nu,nv,fn,lu,lv,mid){
    const base=this.v.length/8,P=[]
    for(let a=0;a<=nu;a++)for(let b=0;b<=nv;b++)P.push(fn(a/nu,b/nv))
    const at=(a,b)=>P[a*(nv+1)+b], closed=hypot(...sub(at(nu>>1,0),at(nu>>1,nv)))<1e-6
    const Q=[];let out=0 // 법선이 바깥을 향하도록 통일
    for(let a=0;a<=nu;a++){let c=mid;if(!c&&closed){c=[0,0,0];for(let b=0;b<nv;b++)c=add(c,at(a,b));c=mul(c,1/nv)}
     for(let b=0;b<=nv;b++){
      const du=sub(at(min(nu,a+1),b),at(max(0,a-1),b))
      const dv=closed?sub(at(a,b===nv?1:b+1),at(a,b===0?nv-1:b-1)):sub(at(a,min(nv,b+1)),at(a,max(0,b-1)))
      let n=cross(du,dv); if(hypot(...n)<1e-9) n=cross(sub(at(a?a-1:1,b),at(a?a-1:1,(b+(nv>>1))%nv)),[0,0,1]) 
      n=norm(n);Q.push(n);if(c)out+=dot(n,sub(at(a,b),c))
      if(a<nu&&b<nv){const q=base+a*(nv+1)+b;this.i.push(q,q+nv+1,q+1,q+1,q+nv+1,q+nv+2)}
     }}
    const sg=out<0?-1:1;Q.forEach((n,k)=>{const a=floor(k/(nv+1)),b=k%(nv+1);this.v.push(...P[k],n[0]*sg,n[1]*sg,n[2]*sg,typeof lu==='function'?lu(a/nu,b/nv):lu?a/nu*lu:.5,lv?b/nv*lv:.5)});return this}
  box([x,y,z],[w,h,d],lx=1,ly=1,lz=1){
    const F=(o,a,b,la,lb)=>this.grid(1,1,(u,v)=>add(o,add(mul(a,u),mul(b,v))),la,lb,[x,y,z])
    const o=[x-w/2,y-h/2,z-d/2],X=[w,0,0],Y=[0,h,0],Z=[0,0,d]
    F(o,X,Y,lx,ly);F(add(o,Z),X,Y,lx,ly);F(o,Z,Y,lz,ly);F(add(o,X),Z,Y,lz,ly);F(o,X,Z,lx,lz);F(add(o,Y),X,Z,lx,lz);return this}
  // 곡선을 따라가는 관. rad(t)=[앞뒤, 좌우]
  tube(path,rad,side,lu,lv,nu=20,nv=18){
    return this.grid(nu,nv,(u,v)=>{const p=path(u),t=norm(sub(path(min(1,u+.01)),path(max(0,u-.01))))
      const s=norm(sub(side,mul(t,dot(t,side)))),q=cross(s,t),[a,b]=rad(u),w=(v%1)*2*PI
      return add(p,add(mul(q,cos(w)*a),mul(s,sin(w)*b)))},lu,lv)}
  ribbon(pts,w){const n=pts.length-1;return this.grid(n,1,(u,v)=>{const i=Math.round(u*n),a=pts[max(0,i-1)],b=pts[min(n,i+1)],d=norm(sub(b,a));return add(pts[i],mul([-d[2],0,d[0]],(v-.5)*w))},0,0)}
  up(dyn){const V=new Float32Array(this.v),I=new Uint32Array(this.i);this.n=I.length
    if(!this.vao){this.vao=gl.createVertexArray();this.vb=gl.createBuffer();this.ib=gl.createBuffer()}
    gl.bindVertexArray(this.vao);gl.bindBuffer(gl.ARRAY_BUFFER,this.vb);gl.bufferData(gl.ARRAY_BUFFER,V,dyn?gl.DYNAMIC_DRAW:gl.STATIC_DRAW)
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,this.ib);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,I,dyn?gl.DYNAMIC_DRAW:gl.STATIC_DRAW)
    ;[[0,3,0],[1,3,12],[2,2,24]].forEach(([l,c,o])=>{gl.enableVertexAttribArray(l);gl.vertexAttribPointer(l,c,gl.FLOAT,false,32,o)})
    this.v=[];this.i=[];return this}
}
const ID=[1,0,0,0,1,0,0,0,1]
const rotY=a=>[cos(a),0,-sin(a),0,1,0,sin(a),0,cos(a)], rotZ=a=>[cos(a),sin(a),0,-sin(a),cos(a),0,0,0,1]
const rotX=a=>[1,0,0,0,cos(a),sin(a),0,-sin(a),cos(a)]
const mm=(A,B)=>{const o=[];for(let c=0;c<3;c++)for(let q=0;q<3;q++)o.push(A[q]*B[c*3]+A[3+q]*B[c*3+1]+A[6+q]*B[c*3+2]);return o}
const mv=(A,p)=>[0,1,2].map(q=>A[q]*p[0]+A[3+q]*p[1]+A[6+q]*p[2])
function draw(m,T,o={}){
  gl.uniformMatrix3fv(uni.R,false,o.R||ID);gl.uniform3fv(uni.T,T);gl.uniform3fv(uni.line,o.line||INK);gl.uniform3fv(uni.fill,o.fill||WHITE)
  gl.uniform1f(uni.wide,o.wide||.8);gl.uniform1f(uni.xray,o.xray?1:0);gl.uniform1f(uni.rim,o.rim??1);gl.uniform1i(uni.mode,o.mode||(o.tex?1:0));gl.uniform1f(uni.toon,o.shade?1:0);if(o.shade)gl.uniform3fv(uni.shade2,o.shade)
  if(o.tex)gl.bindTexture(gl.TEXTURE_2D,o.tex)
  gl.bindVertexArray(m.vao)
  if(o.rim!==0&&!o.xray&&!o.tex||o.hull){gl.uniform1i(uni.mode,2);gl.uniform1f(uni.grow,(o.hull||.85)/S);if(!o.line)gl.uniform3fv(uni.line,INK);gl.drawElements(gl.TRIANGLES,m.n,gl.UNSIGNED_INT,0);gl.uniform1i(uni.mode,0);gl.uniform1f(uni.grow,0)}
  gl.drawElements(gl.TRIANGLES,m.n,gl.UNSIGNED_INT,0)}

// ---------- 사람 ----------
const curve=(rows,u)=>{ // 부드러운 단면 보간
  const n=rows.length-1,x=clamp(u)*n,i=min(n-1,floor(x)),f=x-i,at=k=>rows[clamp(k,0,n)]
  return rows[0].map((_,c)=>{const [a,b,d,e]=[at(i-1)[c],at(i)[c],at(i+1)[c],at(i+2)[c]];return b+.5*f*(d-a+f*(2*a-5*b+4*d-e+f*(3*(b-d)+e-a)))})}
const joint=(a,b,c,r=.3)=>u=>{ // 무릎과 팔꿈치를 둥글게 잇는 경로
  const A=mix3(b,a,r),C=mix3(b,c,r)
  if(u<.36)return mix3(a,A,u/.36);if(u>.64)return mix3(C,c,(u-.64)/.36)
  const t=(u-.36)/.28;return mix3(mix3(A,b,t),mix3(b,C,t),t)}
const ik=(a,c,l1,l2,pole)=>{let d=sub(c,a),L=hypot(...d);const m=(l1+l2)*.997;if(L>m){c=add(a,mul(d,m/L));d=sub(c,a);L=m}
  const x=(l1*l1-l2*l2+L*L)/(2*L),h=sqrt(max(0,l1*l1-x*x)),n=mul(d,1/L),p=norm(sub(pole,mul(n,dot(n,pole))));return[add(add(a,mul(n,x)),mul(p,h)),c]}
const TORSO=[[-.13,.117,.178,.004],[-.08,.121,.181,.003],[0,.113,.171,0],[.11,.104,.160,.002],[.22,.108,.172,.006],[.33,.118,.198,.008],[.41,.110,.212,.002],[.455,.090,.190,-.006],[.485,.068,.122,-.008],[.502,.060,.076,-.004],[.515,.059,.071,0]]
const SHOE=[[-.078,.03,.016],[-.066,.085,.036],[-.02,.105,.043],[.04,.092,.044],[.09,.066,.049],[.14,.052,.050],[.18,.040,.040],[.198,.018,.012]]

function person(q){ // q: 자세
  const body=q.body,legs=q.legs,hair=q.hair,skin=q.skin,Z=[0,0,1],hip=[q.px,q.py,0],TW=y=>q.tw*clamp((y+.05)/.42),spin=([x,z],y)=>{const a=TW(y),c=cos(a),n=sin(a);return[x*c+z*n,z*c-x*n]},mark=(at,k=9)=>u=>1+clamp((u-at)*k,-.45,.45)
  const spine=y=>{const t=clamp(y/.5),a=q.lean*t;return[hip[0]+sin(a)*y,hip[1]+cos(a*.8)*y,q.sz*(1-t*.5)]}
  body.grid(34,34,(u,v)=>{const[y,a,b,x]=curve(TORSO,u),c=spine(y),w=(v%1)*2*PI,e=.88
    const s=sin(w),k=cos(w),[dx,dz]=spin([x+Math.sign(k)*abs(k)**e*a,Math.sign(s)*abs(s)**e*b],y);return[c[0]+dx,c[1]-Math.sign(k)*abs(k)*a*sin(q.lean)*.6,c[2]+dz]},q.suit?0:u=>u<.5?mark(.075)(u):1+mark(.875)(u),0)
  // 다리와 신발
  for(const s of[-1,1]){const f=s<0?q.fl:q.fr,h=[hip[0],hip[1]-.03,s*.084+q.sz]
    const[k,an]=ik(h,[f[0],f[1],s*.090],.44,.42,[1,.12,s*.05])
    legs.tube(joint(h,k,an,.26),u=>{const r=curve([[.076,.074],[.084,.078],[.076,.070],[.067,.062],[.061,.057],[.057,.053],[.056,.053]],u);return r},Z,0,0,30,20)
    const c=cos(f[2]),n=sin(f[2])
    q.shoe.grid(18,18,(u,v)=>{const[x,hh,w]=curve(SHOE,u),t=(v%1)*2*PI,y=max(0,hh*.5+hh*.56*sin(t))-.085;const xx=x;return[an[0]+xx*c-y*n,an[1]+xx*n+y*c,an[2]+cos(t)*w]},0,0)
  }
  // 팔과 손
  const sh=spine(.43),wr=[]
  for(const s of[-1,1]){const h=s<0?q.hl:q.hr,[ax,az]=spin([-.004,s*.190],.43),a=[sh[0]+ax,sh[1]-.012,sh[2]+az]
    const[e,w]=ik(a,h,.285,.255,s<0?q.pl:q.pr)
    body.tube(joint(a,e,w,.3),u=>curve([[.03,.02],[.060,.054],[.057,.051],[.051,.047],[.047,.044],[.043,.041],[.038,.036],[.041,.038]],u),Z,u=>1+clamp((u-.925)*9,-.45,.45),0,28,16)
    wr.push(w);const d=norm(sub(w,e)),dir=norm(add(d,s<0?q.wl:q.wr)),sd=norm(cross(dir,[.2,.3,1])),tip=add(w,mul(dir,.150))
    skin.tube(u=>add(mix3(add(w,mul(d,-.012)),tip,u),mul(sd,-.012*sin(u*PI))),u=>curve([[.022,.027],[.025,.031],[.028,.040],[.027,.042],[.024,.040],[.020,.035],[.012,.022],[.001,.002]],u),sd,0,0,20,16)
    const b=add(w,mul(dir,.035)),tb=add(add(w,mul(dir,.092)),mul(sd,.050));skin.tube(u=>mix3(b,tb,u),u=>curve([[.016,.016],[.014,.014],[.011,.011],[.001,.001]],u),Z,0,0,8,10)
  }
  // 머리
  const HS=1.09,nk=spine(.46),hc=add(spine(.5),[.020+q.nod*.05,.212,0]),cy=cos(q.hy),sy=sin(q.hy),cp=cos(q.nod),sp=sin(q.nod)
  const hd=([x,y,z])=>{x*=HS;y*=HS;z*=HS;const a=x*cp+y*sp,b=y*cp-x*sp;return[hc[0]+a*cy+z*sy,hc[1]+b,hc[2]-a*sy+z*cy]}
  skin.tube(u=>mix3(nk,add(hc,[-.026,-.06,0]),u),u=>[.050,.050],Z,0,0,6,20)
  const skull=(la,lo,g=0)=>{ // 위도, 경도로 만든 두상
    const y=cos(la),rr=y<0?sin(la)**.80:sin(la),x=cos(lo)*rr,z=sin(lo)*rr,dn=max(0,-y)
    let X=x*.104*(x>0?1-.10*dn*dn:1-.40*dn*dn)+.012*dn*dn,Y=y*(y<0?.128:.124),Zz=z*.090*(1-.20*dn**1.6)
    if(!g){const a=atan2(sin(lo),cos(lo));X+=.0115*exp(-((a/.19)**2)-(((Y+.030)/.017)**2))+.006*exp(-((a/.13)**2)-(((Y+.010)/.024)**2))-.004*exp(-((a/.6)**2)-(((Y-.008)/.018)**2))+.004*exp(-((a/.30)**2)-(((Y+.068)/.012)**2))}
    return[X+g*x*1.05,Y+g*y,Zz+g*z]}
  skin.grid(q.lo?26:44,q.lo?36:64,(u,v)=>hd(skull(u*PI,(v%1)*2*PI)),0,0)
  q.face.grid(26,26,(u,v)=>{const p=skull(PI/2-.62+(1-v)*1.67,(u-.5)*2.5),k=1.006;return hd([p[0]*k+.0004,p[1],p[2]*k])},1,1)
  for(const s of[-1,1])skin.grid(10,16,(u,v)=>{const a=u*PI,b=(v%1)*2*PI;return hd([-.010+cos(b)*sin(a)*.017+cos(a)*-.004,-.014+cos(a)*.027,s*(.086+.010*sin(a))+sin(b)*sin(a)*.007])},0,0)
  // 자연스럽게 넘긴 짧은 머리
  const edge=lo=>{const a0=atan2(sin(lo),cos(lo)),a=abs(a0),front=PI/2-.43-.12*sin(a0*1.5+.5)+.045*abs(sin(a0*5.5+.4))
    return a<.95?front:a<1.35?mix(front,PI/2+.10,ease(a,.95,1.28)):a<1.95?PI/2-.10+.16*ease(a,1.72,1.95):mix(PI/2+.06,PI/2+.60,ease(a,1.95,2.5))}
  hair.grid(q.lo?16:22,q.lo?56:96,(u,v)=>{const lo=(v%1)*2*PI,la=u*edge(lo),a=atan2(sin(lo),cos(lo)),tp=sin(min(1,u*1.08)*PI)
    const g=.015+.015*tp+.016*exp(-((a/.9)**2))*sin(u*PI)**1.4+.0035*sin(lo*7+u*5)*tp-(u>.95?.010:0);return hd(skull(la,lo+.30*sin(u*2.2)*(1-u*.55),g))},0,26)
  if(q.tie){const chest=(y,z,g)=>{let a=0,b=1;for(let i=0;i<14;i++){const m=(a+b)/2;curve(TORSO,m)[0]<y?a=m:b=m}const c=spine(y),f=curve(TORSO,a),k=sqrt(max(0,1-(z/f[2])**2)),[dx,dz]=spin([f[3]+f[1]*k**.88+g,z],y);return[c[0]+dx,c[1]+.003,c[2]+dz]}
    q.shirt.grid(18,8,(u,v)=>{const y=mix(.485,.16,u),w=.058*(1-u)**.8+.002;return chest(y,(v-.5)*2*w,.007)},0,0)
    const t=[[.462,.010],[.445,.018],[.43,.010],[.32,.017],[.22,.022],[.185,.003]];q.tie.grid(20,2,(u,v)=>{const[y,w]=curve(t,u);return chest(y,(v-.5)*2*w,.013)},0,0)}
  return{head:hc,wl:wr[0],wr:wr[1]}
}

// ---------- 걸음: 디딘 발은 바닥과 같은 속도로 움직입니다 ----------
const CYCLE=1.26
function foot(p){p-=floor(p);const x0=.265,st=.58,back=x0-st*CYCLE
  const lift=a=>{const bx=.11,by=-.085,c=cos(a),n=sin(a);return[bx-(bx*c-by*n),-(bx*n+by*c)]}
  if(p<st){const x=x0-p*CYCLE,a=p<.1?.26*(1-p/.1):-.72*ease(p,.33,st+.03);const[l,h]=a<0?lift(a):[0,.085+a*.03];return[x+l,h,a]}
  const u=(p-st)/(1-st),a0=-.72*ease(st,.33,st+.03),[l,h]=lift(a0),e=ease(u,0,1)
  return[mix(back+l,x0,u*.35+e*.65),mix(h,.093,u)+.058*sin(PI*u)**1.3,mix(a0-.25*sin(PI*min(1,u*1.6)),.26,ease(u,.15,.95))]}

// ---------- 배경 물체 ----------
const M=(f)=>{const m=new Mesh;f(m);return m.up()}
const loft=(m,rows,lu,lv,nu=40,nv=28)=>m.grid(nu,nv,(u,v)=>{const[x,y0,y1,w,e]=curve(rows,u),t=(v%1)*2*PI,c=cos(t),s=sin(t);return[x,(y0+y1)/2+Math.sign(s)*abs(s)**e*(y1-y0)/2,Math.sign(c)*abs(c)**e*w*(s>0?1-.18*s:1)]},lu,lv)
const naca=(x,side)=>{const p=.4,m=.03,k=m/(x<p?p*p:(1-p)**2),c=k*(x<p?2*p*x-x*x:1-2*p+2*p*x-x*x);return c+side*.7*(.2969*sqrt(x)-.126*x-.3516*x*x+.2843*x**3-.1036*x**4)}
const wingMesh=(m,span,c0,c1,sweep,dih,lu,lv)=>m.grid(24,64,(u,v)=>{const t=(v%1),x=.5+.5*cos(t*2*PI),s=t<.5?1:-1,c=mix(c0,c1,u);return[-(x-.3)*c-sweep*u,naca(x,s)*c+dih*u,span*u]},lu,lv)

const desk=M(m=>{m.box([.77,.735,0],[1.02,.03,.62],14,1,8);for(const x of[.31,1.23])for(const z of[-.27,.27])m.box([x,.36,z],[.032,.72,.032],1,10,1)})
const chair=M(m=>{m.box([-.17,.455,0],[.42,.045,.42],7,1,7);m.tube(u=>[-.36-.07*sin(u*2),.52+u*.46,0],u=>[.016,.19*sin(PI*(.16+.68*u))**.5],[0,0,1],9,14);m.tube(u=>[-.17,.43-u*.34,0],()=>[.024,.024],[0,0,1],6,6)
  for(let i=0;i<5;i++){const a=i*2*PI/5+.3;m.tube(u=>[-.17+cos(a)*u*.26,.09-.035*u,sin(a)*u*.26],()=>[.013,.016],[0,1,0],3,4,6,8)}})
const laptop=M(m=>{m.box([.55,.758,0],[.22,.014,.32],1,1,1)
  m.grid(1,1,(u,v)=>[.66+u*.075,.765+u*.21,(v-.5)*.32],6,9);m.grid(1,1,(u,v)=>[.668+u*.075,.763+u*.21,(v-.5)*.32],6,9);m.grid(1,1,(u,v)=>[.66+u*.075+v*.008,.765+u*.21,.16],1,1);m.grid(1,1,(u,v)=>[.735+v*.008,.975,(u-.5)*.32],1,1)})
const boardFrame=M(m=>{m.box([0,0,-.022],[1.56,1.06,.04],1,1,1);for(const x of[-.55,.55]){m.box([x,-1.0,-.02],[.03,.96,.03],1,12,1);m.box([x,-1.49,-.02],[.04,.025,.44],1,1,6)}})
const quad=(w,h)=>M(m=>{m.grid(1,1,(u,v)=>[(u-.5)*w,(v-.5)*h,0],1,1)})
const boardFace=quad(1.5,1)
const mirrorFrame=M(m=>{const w=.88,h=1.98,b=.05;m.box([-w/2,h/2+.03,0],[b,h,.06],1,22,1);m.box([w/2,h/2+.03,0],[b,h,.06],1,22,1);m.box([0,h+.03,0],[w+b,b,.06],10,1,1);m.box([0,.045,0],[w+b,b,.06],10,1,1);m.box([0,.02,0],[w*.7,.03,.42],6,1,5)})
const mirrorGlass=quad(.86,1.94)
const binShell=M(m=>{const prof=u=>{const t=u*2*PI,c=cos(t),s=sin(t);return[Math.sign(s)*abs(s)**.55*.21,Math.sign(c)*abs(c)**.5*.23+(s<0?.03*c:0)]}
  m.grid(16,40,(u,v)=>{const[y,z]=prof(v%1);return[(u-.5)*1.1,y,z]},13,18)})
const binEnds=M(m=>{for(const x of[-.55,.55])m.grid(1,40,(u,v)=>{const t=(v%1)*2*PI,c=cos(t),s=sin(t);return[x,u*Math.sign(s)*abs(s)**.55*.21,u*Math.sign(c)*abs(c)**.5*.23]},0,0)})
const rig=M(m=>{for(const x of[-.68,.68]){m.box([x,1.0,0],[.045,2.0,.045],1,20,1);m.box([x,.02,0],[.07,.035,.6],1,1,8)}m.box([0,2.02,0],[1.42,.045,.045],18,1,1)})
const hanger=M(m=>{for(const x of[-.4,.4])m.box([x,.10,0],[.025,.22,.025],1,3,1)})
const bag=M(m=>{m.box([0,0,0],[.42,.25,.26],8,5,5);m.tube(u=>[-.07+.14*u,.125+.045*sin(u*PI),0],()=>[.009,.009],[0,0,1],0,0)})
const bag2=M(m=>{m.box([0,0,0],[.28,.19,.24],5,4,4);m.tube(u=>[-.05+.1*u,.095+.035*sin(u*PI),0],()=>[.008,.008],[0,0,1],0,0)})
const lock=M(m=>{m.box([0,0,0],[.13,.07,.06],1,1,1)})
const car=M(m=>{loft(m,[[-.90,.20,.36,.24,.7],[-.86,.15,.44,.33,.6],[-.72,.13,.50,.37,.6],[-.52,.13,.60,.38,.62],[-.30,.13,.685,.38,.66],[-.05,.13,.70,.38,.66],[.18,.13,.66,.38,.64],[.38,.13,.53,.38,.62],[.60,.13,.46,.375,.6],[.78,.14,.42,.35,.6],[.88,.17,.36,.28,.7],[.90,.20,.32,.22,.8]],34,26,60,40)
  for(const x of[-.55,.55])for(const s of[-1,1]){m.grid(1,28,(u,v)=>{const a=(v%1)*2*PI;return[x+cos(a)*.145,.145+sin(a)*.145,s*(.30+u*.095)]},1,14);m.grid(3,28,(u,v)=>{const a=(v%1)*2*PI;return[x+cos(a)*.145*u,.145+sin(a)*.145*u,s*.396]},3,10)}
  })
const lidar=M(m=>{m.tube(u=>[-.05,.70+u*.12,0],u=>[.055,.055],[0,0,1],3,12,4,20);m.grid(1,20,(u,v)=>[-.05+cos(v*2*PI)*.055*u,.82,sin(v*2*PI)*.055*u],0,0)})
const sedan=car
const cone=M(m=>{m.tube(u=>[0,.03+u*.42,0],u=>[mix(.13,.02,u),mix(.13,.02,u)],[0,0,1],7,14);m.box([0,.015,0],[.32,.03,.32],1,1,1)})
const wing=M(m=>wingMesh(m,2.1,1.15,.62,.42,.42,26,34))
const drone=M(m=>{m.tube(u=>[mix(-.2,.2,u),0,0],u=>[.055*sin(PI*(.08+.84*u))**.5,.09*sin(PI*(.08+.84*u))**.5],[0,0,1],10,14);for(const a of[.7,2.44,-.7,-2.44]){m.tube(u=>[cos(a)*(.07+u*.27),.01+.02*u,sin(a)*(.07+u*.27)],()=>[.014,.014],[0,1,0],6,6);m.tube(u=>[cos(a)*.34,.01+u*.06,sin(a)*.34],()=>[.026,.026],[0,0,1],2,8)}
  for(const s of[-1,1])m.tube(u=>[mix(-.17,.17,u),-.14,s*.12],()=>[.008,.008],[0,0,1],0,0);for(const s of[-1,1])for(const x of[-.09,.09])m.tube(u=>[x,-.03-u*.11,s*mix(.05,.12,u)],()=>[.007,.007],[0,0,1],0,0)})
const rotor=M(m=>{m.box([0,0,0],[.36,.006,.026],1,1,1);m.grid(1,40,(u,v)=>{const a=v*2*PI;return[cos(a)*(.19-.006*u),0,sin(a)*(.19-.006*u)]},0,0)})
const plane=M(m=>{loft(m,[[-1,.02,.10,.02,1],[-.8,-.03,.115,.06,1],[-.5,-.09,.12,.105,1],[-.1,-.11,.12,.115,1],[.4,-.11,.12,.115,1],[.68,-.105,.11,.105,1],[.86,-.08,.055,.07,1],[.95,-.04,-.01,.012,1]],36,18)
  const w=new Mesh;for(const s of[1,-1]){m.grid(12,36,(u,v)=>{const t=v%1,x=.5+.5*cos(t*2*PI),c=mix(.46,.15,u);return[.22-(x-.3)*c-.42*u,-.05+naca(x,t<.5?1:-1)*c*.8+.10*u,s*(.06+1.0*u)]},12,12);m.grid(8,30,(u,v)=>{const t=v%1,x=.5+.5*cos(t*2*PI),c=mix(.24,.11,u);return[-.82-(x-.3)*c-.16*u,.05+naca(x,t<.5?1:-1)*c*.7+.03*u,s*(.02+.36*u)]},5,8)
    m.tube(u=>[mix(-.02,.30,u),-.135,s*.36],u=>[.058*sin(PI*(.22+.6*u)),.058*sin(PI*(.22+.6*u))],[0,0,1],6,12)}
  m.grid(8,30,(u,v)=>{const t=v%1,x=.5+.5*cos(t*2*PI),c=mix(.30,.14,u);return[-.76-(x-.3)*c-.22*u,.09+.36*u,naca(x,t<.5?1:-1)*c*.6]},6,8)})
const mast=M(m=>{m.tube(u=>[0,u*1.25,0],u=>[mix(.022,.012,u),mix(.022,.012,u)],[0,0,1],14,6);for(let i=0;i<4;i++){const a=i*PI/2+.5;m.tube(u=>[cos(a)*.24*u,.92+.03*u,sin(a)*.24*u],()=>[.007,.007],[0,1,0],0,0)}for(let i=0;i<3;i++){const a=i*2*PI/3;m.tube(u=>[cos(a)*.3*u,.42-u*.42,sin(a)*.3*u],()=>[.011,.011],[0,1,0],5,5)}m.box([.0,.5,0],[.13,.17,.09],4,5,3)})
const panel=M(m=>{m.box([0,0,-.035],[.60,.60,.07],1,1,1);m.box([0,-.80,-.05],[.05,1.0,.05],1,13,1);m.box([0,-1.31,-.02],[.40,.03,.40],5,1,5)})
const knob=M(m=>{m.tube(u=>[0,0,u*.022],()=>[.024,.024],[1,0,0],0,0,3,18);m.grid(2,18,(u,v)=>[cos(v*2*PI)*.024*u,sin(v*2*PI)*.024*u,.022],0,0)})
const plc=M(m=>{m.box([0,0,-.05],[.50,.24,.10],1,1,1);for(let i=0;i<5;i++)m.box([-.19+i*.095,0,.012],[.080,.20,.045],1,5,1)})
const bench=M(m=>{m.box([0,.70,0],[1.02,.05,.56],14,1,8);for(const x of[-.47,.47])for(const z of[-.24,.24])m.box([x,.34,z],[.04,.68,.04],1,9,1);m.tube(u=>[-.32,.725+u*.07,.02],()=>[.075,.075],[0,0,1],2,16)})
const rack=M(m=>{for(let i=0;i<5;i++){m.box([0,.13+i*.17,0],[.34,.145,.46],1,1,1);m.box([0,.13+i*.17,.236],[.16,.022,.014],1,1,1)}m.box([0,.91,0],[.37,.03,.49],5,1,7);for(const x of[-.11,0,.11])for(const z of[-.14,.0,.14])if(x||z)m.tube(u=>[x,.925+u*.06,z],()=>[.036,.036],[0,0,1],1,12,3,16)})
const rbase=M(m=>{m.tube(u=>[0,u*.13,0],u=>[mix(.095,.075,u),mix(.095,.075,u)],[0,0,1],4,16)})
const link=(L,a,b)=>M(m=>m.tube(u=>[0,u*L,0],u=>{const q=mix(a,b,u);return[q,q]},[0,0,1],10,12,16,20))
const L1=.44,L2=.40,link1=link(L1,.060,.050),link2=link(L2,.050,.038)
const knuckle=q=>M(m=>{m.tube(u=>[0,0,(u-.5)*q*2.5],()=>[q,q],[1,0,0],3,14,6,24);for(const e of[-1,1])m.grid(2,24,(u,v)=>[cos(v*2*PI)*q*u,sin(v*2*PI)*q*u,e*q*1.25],0,0)})
const kn1=knuckle(.078),kn2=knuckle(.064),kn3=knuckle(.046)
const grip=M(m=>{m.tube(u=>[0,-u*.07,0],()=>[.030,.030],[0,0,1],2,10);m.box([0,-.08,0],[.11,.022,.05],1,1,1);for(const x of[-1,1])m.box([x*.046,-.125,0],[.016,.08,.03],1,1,1)})
const part=M(m=>{m.tube(u=>[0,(u-.5)*.055,0],()=>[.034,.034],[0,0,1],1,10,3,18);m.grid(1,18,(u,v)=>[cos(v*2*PI)*.034*u,.0275,sin(v*2*PI)*.034*u],0,0)})
const hmi=quad(.52,.36)
const PN=x=>-1.72+.50*exp(-(((x-.35)/.42)**2)), R3=(f,n=60)=>Array.from({length:n+1},(_,i)=>{const x=mix(-2.1,2.3,i/n);return[x,.006,f(x)]})
const route=M(m=>m.ribbon(R3(PN),.030)), fan=M(m=>{for(let i=-5;i<=5;i++)if(i)m.ribbon(R3(x=>-1.72+i*.10*exp(-(((x-.35)/.42)**2)),44),.007)})
const lanes=M(m=>{m.ribbon(R3(()=>-.92,2),.012);m.ribbon(R3(()=>-2.45,2),.012)})
const floor1=M(m=>{for(let i=0;i<=16;i++)for(let k=0;k<9;k++){const x=i*.3,z=-2.1+k*.3;m.ribbon([[x-.007,0,z],[x+.007,0,z]],.014)}})
const plus=M(m=>{m.ribbon([[-.05,.002,0],[.05,.002,0]],.008);m.ribbon([[0,.002,-.05],[0,.002,.05]],.008)})

const gate=M(m=>{for(const x of[-1.0,1.0]){m.box([x,1.02,0],[.06,2.04,.06],1,20,1);m.box([x,.02,0],[.12,.035,.5],1,1,7)}m.box([0,1.87,-.03],[2.0,.36,.05],1,1,1)})
const sign=quad(1.94,.30)
const pole=M(m=>{m.tube(u=>[0,.03+u*.9,0],()=>[.018,.018],[0,0,1],8,6);m.tube(u=>[0,u*.03,0],()=>[.13,.13],[0,0,1],1,14);m.tube(u=>[0,.93+u*.035,0],()=>[.028,.028],[0,0,1],1,8)})
const rope=M(m=>m.tube(u=>[u*.72,.90-.16*sin(u*PI),0],()=>[.013,.013],[0,0,1],0,0,24,8))
const stand=M(m=>{m.tube(u=>[0,.03+u*.86,0],u=>[mix(.03,.022,u),mix(.03,.022,u)],[0,0,1],9,8);m.tube(u=>[0,u*.03,0],()=>[.15,.15],[0,0,1],1,16);m.tube(u=>[0,.88+u*.10,0],u=>[mix(.05,.085,u),mix(.05,.085,u)],[0,0,1],2,14)})
const wrap=M(m=>{m.tube(u=>[0,-.13+u*.27,0],u=>[mix(.016,.098,u**1.25),mix(.016,.098,u**1.25)],[0,0,1],7,16);m.tube(u=>[0,-.045+u*.02,0],()=>[.038,.038],[0,0,1],0,0)})
const FL=[[0,.20,0,.046],[.062,.17,.02,.040],[-.058,.175,.026,.041],[.018,.165,.066,.040],[-.022,.165,-.062,.040],[.046,.17,-.050,.036],[-.05,.16,-.034,.034]]
const bloom=M(m=>{for(const[x,y,z,q]of FL)m.grid(12,24,(u,v)=>{const a=u*PI,b=(v%1)*2*PI,k=q*(1+.10*sin(b*5));return[x+cos(b)*sin(a)*k,y+cos(a)*q*.86,z+sin(b)*sin(a)*k]},5,10)})
const leaf=M(m=>{for(let i=0;i<7;i++){const a=i*.9+.3;m.grid(8,2,(u,v)=>{const w=(v-.5)*.05*sin(PI*min(1,u*.9+.1)),q=.05+u*.085;return[cos(a)*q-sin(a)*w,.10+u*.10-.05*u*u,sin(a)*q+cos(a)*w]},4,2)}})
const trolley=M(m=>{m.box([0,.36,0],[.24,.54,.38],5,11,8);for(const z of[-.12,.12])m.tube(u=>[-.05,.63+u*.30,z],()=>[.008,.008],[0,0,1],0,0);m.tube(u=>[-.05,.93,mix(-.125,.125,u)],()=>[.012,.012],[1,0,0],0,0);for(const z of[-.15,.15])for(const x of[-.08,.08])m.grid(3,14,(u,v)=>{const a=(v%1)*2*PI;return[x+cos(a)*.035,.04+sin(a)*.035,z+(u-.5)*.03]},0,0)})
const legsUnder=(m,w,b,z=-.02)=>{for(const x of[-w,w]){m.box([x,b/2+.02,z],[.03,b-.04,.03],1,max(4,Math.round(b*14)),1);m.box([x,b+.012,z],[.04,.025,.40],1,1,6)}}
const onLegs=(w,h,y,lx)=>M(m=>{m.box([0,0,-.002],[w,h,.045],1,1,1);const L=y-h/2;for(const x of[-lx,lx]){m.box([x,-h/2-L/2,-.01],[.03,L,.03],1,Math.round(L*15),1);m.box([x,-y+.012,-.01],[.04,.025,.40],1,1,6)}})
const arpBox=onLegs(.80,1.10,1.12,.28),arpFace=quad(.76,1.055),trackBox=onLegs(1.56,1.08,1.20,.55),trackFace=quad(1.50,1.02),planBox=onLegs(2.00,.86,1.60,.75),planFace=quad(1.94,.802)
const lockBox=M(m=>m.box([0,0,0],[1.32,.66,.045],1,1,1)),lockFace=quad(1.26,.63)
const refl=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,refl);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE)
const screenBox=M(m=>{m.box([0,0,-.022],[1.36,.90,.04],1,1,1);m.box([0,-.93,-.03],[.05,.96,.04],1,14,1);m.box([0,-1.40,-.03],[.62,.03,.42],7,1,5)})
const screenFace=quad(1.30,.84)

// ---------- 화면에 붙는 그림 ----------
function sheet(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d'),t=gl.createTexture()
  return{x,w,h,t,push(){gl.bindTexture(gl.TEXTURE_2D,t);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,c);gl.generateMipmap(gl.TEXTURE_2D);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);const A=gl.getExtension('EXT_texture_filter_anisotropic');if(A)gl.texParameterf(gl.TEXTURE_2D,A.TEXTURE_MAX_ANISOTROPY_EXT,8)}}}
const text=(x,s,X,Y,size,col=css(INK),al='left',wt=400)=>{x.font=`${wt} ${size}px Pretendard,sans-serif`;x.fillStyle=col;x.textAlign=al;x.fillText(s,X,Y)}
const vis=sheet(900,600), ad=sheet(910,588), arr=sheet(1164,180), pnl=sheet(512,336)
let seen=-1
function drawVision(t){t=min(t,5.4);if(t===seen)return;seen=t;const{x,w,h}=vis;x.fillStyle='#fff';x.fillRect(0,0,w,h);x.lineWidth=2.5;x.strokeStyle=css(INK);x.lineJoin='round'
  const second=t>1.9,word=second?'vehicle':'car',n=second?ease(t,1.9,2.4)*7:3,cnt=second?0:floor(clamp((t-.5)/.9)*6.01),up=ease(t,2.7,3.4)
  text(x,'“'+word.slice(0,Math.ceil(n))+'”',44,78,44,css(INK),'left',600);text(x,cnt+'개 검출',w-44,78,40,css(BLUE),'right',600)
  x.globalAlpha=1;x.beginPath();x.moveTo(44,106);x.lineTo(w-44,106);x.stroke()
  const k=1-up*.52
  for(let i=0;i<6;i++){const cw=(w-88)/3,X=44+(i%3)*cw,Y=132+floor(i/3)*214*k;x.save();x.translate(X+cw/2,Y+100*k);x.scale(k*1.02,k*1.02)
    const c=new Path2D('M-104 46V14Q-102 2 -84 -2L-58 -8L-30 -42Q-26 -47 -18 -47H34Q42 -47 48 -41L76 -9L96 -3Q106 1 106 14V46Z');x.stroke(c)
    x.lineWidth=1.2;for(let j=-90;j<=90;j+=18){x.beginPath();x.moveTo(j,46);x.lineTo(j,j<-58||j>76?0:j<-26?-8-(j+58)*1.05:j>46?-40+(j-46)*1.05:-46);x.stroke()}for(let j=10;j<46;j+=12){x.beginPath();x.moveTo(-104,j);x.lineTo(105,j);x.stroke()}
    x.lineWidth=2.5;for(const q of[-60,62]){x.fillStyle='#fff';x.beginPath();x.arc(q,46,21,0,7);x.fill();x.stroke();x.beginPath();x.arc(q,46,9,0,7);x.stroke()}
    if(i<cnt){x.strokeStyle=css(BLUE);x.lineWidth=5;x.strokeRect(-120,-66,240,142);x.strokeStyle=css(INK)}x.restore();x.lineWidth=2.5}
  if(up>0){const y=mix(h+20,h-46,up),X0=250,X1=w-150,L=X1-X0,v=.18/.4*ease(t,3.3,3.9);x.fillStyle='#fff';x.fillRect(0,y-150,w,230)
    text(x,'후보 900개',44,y-72,33);text(x,'최고 점수',44,y-34,33);x.strokeRect(X0,y-92,L,52);x.fillStyle=css(BLUE);x.fillRect(X0,y-92,L*v,52);text(x,'0.18',X0+L*v+14,y-54,36,css(BLUE),'left',600)
    const lo=ease(t,4.2,4.9),th=X0+L*mix(.35,.30,lo)/.4;x.setLineDash([9,7]);x.beginPath();x.moveTo(th,y-118);x.lineTo(th,y-14);x.stroke();x.setLineDash([]);text(x,lo>.5?'0.30으로 낮춰도 0개':'기준 0.35',min(th,w-150),y+26,34,css(lo>.5?BLUE:INK),'center',lo>.5?600:400)}
  vis.push()}
let hSeen=-1
function drawHmi(t){t=min(t,3);if(t===hSeen)return;hSeen=t;const{x,w,h}=pnl,run=t>1.25;x.fillStyle='#fff';x.fillRect(0,0,w,h);x.strokeStyle=css(INK);x.lineWidth=5;x.strokeRect(3,3,w-6,h-6);x.lineWidth=2.5
  text(x,'설비 모니터링',28,62,38,css(INK),'left',600);x.beginPath();x.moveTo(28,82);x.lineTo(w-28,82);x.stroke()
  const v=[t>.0?'연결':'',t>1.9?'가동':'대기',t>1.6?'정상':'대기'];['PLC 통신','로봇','가공기'].forEach((n,i)=>{const y=132+i*52,o=v[i]!=='대기';text(x,n,60,y,33);x.beginPath();x.arc(40,y-11,9,0,7);x.fillStyle=css(o?BLUE:GREY);x.fill();text(x,v[i],w-32,y,33,css(o?BLUE:INK),'right',600)})
  x.fillStyle=run?css(BLUE):'#fff';x.strokeStyle=css(BLUE);x.lineWidth=4;x.fillRect(28,262,w-56,52);x.strokeRect(28,262,w-56,52);text(x,run?'운전 중':'시작',w/2,301,34,run?'#fff':css(BLUE),'center',600);pnl.push()}
// ARP 단계판
const arp=sheet(720,1000), lok=sheet(1200,600), trk=sheet(1200,816), pln=sheet(1500,620)
let arpKey=''
function drawArp(L,T){const k=T>=3.1&&T<99?ease(T,3.1,4.1):T===99?1:0,key=L+'|'+k.toFixed(3);if(key===arpKey)return;arpKey=key;const{x,w,h}=arp;x.fillStyle='#fff';x.fillRect(0,0,w,h);x.strokeStyle=css(INK);x.lineWidth=3
  text(x,'ARP',40,92,84,css(BLUE),'left',600);text(x,'Adaptive Resolution',222,58,35);text(x,'Pipeline · 자체 개발',222,98,35)
  ;[['L3','얼굴 인식','640×480','30 fps'],['L2','얼굴 감지','320×240','15 fps'],['L1','사람 감지','160×120','5 fps'],['L0','대기','32×32','0.5 fps']].forEach(([a,b,c,f],i)=>{const y=134+i*138,o=3-i===L;x.fillStyle=o?css(BLUE):'#fff';x.fillRect(40,y,w-80,120);x.strokeStyle=css(o?BLUE:INK);x.strokeRect(40,y,w-80,120);const col=o?'#fff':css(INK)
    text(x,a,64,y+76,48,col,'left',600);text(x,b,150,y+74,40,col);text(x,c,w-64,y+54,40,col,'right',600);text(x,f,w-64,y+98,34,col,'right')})
  text(x,'평균 CPU 사용률',40,748,40,css(INK),'left',600);const bar=(y,l,v,c)=>{text(x,l,40,y+38,36);x.fillStyle=c;x.fillRect(210,y,(w-250)*v,50)}
  bar(776,'항상 L3',1,'#c9cdd4');bar(846,'ARP',mix(1,.495,k),css(BLUE));if(k>.6)text(x,'−50.5%',w-40,888,50,css(BLUE),'right',600);text(x,'대기 시간이 86.8%인 환경에서 측정',40,962,33,'#64676c');arp.push()}
// G-Lock 원리판: 컵 속 구슬이 움직이면 레버가 올라가 잠김
let lokKey=''
function drawLock(r,s,L){const key=r.toFixed(3)+s.toFixed(2)+L.toFixed(2);if(key===lokKey)return;lokKey=key;const{x,w,h}=lok;x.fillStyle='#fff';x.fillRect(0,0,w,h);x.strokeStyle=css(INK);x.lineCap=x.lineJoin='round'
  const bx=clamp(r*1700,-118,118),C=[330,400],by=C[1]-70-Math.abs(bx)*.52;x.save();x.translate(...C);x.rotate(-r*1.6);x.translate(-C[0],-C[1]);x.lineWidth=7
  x.beginPath();x.moveTo(C[0]-190,C[1]-120);x.lineTo(C[0]-46,C[1]-26);x.quadraticCurveTo(C[0],C[1]-4,C[0]+46,C[1]-26);x.lineTo(C[0]+190,C[1]-120);x.stroke();x.lineWidth=5;x.strokeRect(C[0]-190,C[1]+8,380,34);x.beginPath();x.moveTo(C[0],C[1]-8);x.lineTo(C[0],C[1]+8);x.stroke()
  x.fillStyle=css(BLUE);x.beginPath();x.arc(C[0]+bx,by,44,0,7);x.fill()
  const lift=L*58;x.lineWidth=7;x.beginPath();x.moveTo(C[0]-215,C[1]-150-lift*.25);x.lineTo(C[0]+215,C[1]-150-lift);x.stroke();x.fillStyle=L>.5?css(BLUE):'#fff';x.strokeStyle=css(BLUE);x.lineWidth=6;x.fillRect(C[0]+196,C[1]-232-lift,46,82);x.strokeRect(C[0]+196,C[1]-232-lift,46,82);x.restore();x.strokeStyle=css(INK)
  const cur=L>.5?2:Math.abs(bx)>24?1:s>.05?0:-1;['난기류로 선반이 흔들림','구슬이 컵 위로 굴러 레버를 밂','두 번째 잠금이 걸림'].forEach((n,i)=>{const y=170+i*128,o=i<=cur;x.fillStyle=o?css(BLUE):'#fff';x.strokeStyle=css(o?BLUE:INK);x.lineWidth=3;x.beginPath();x.arc(650,y-14,31,0,7);x.fill();x.stroke();text(x,String(i+1),650,y,40,o?'#fff':css(INK),'center',600);text(x,n,700,y,40,css(o?BLUE:INK),'left',o?600:400)})
  lok.push()}
// 실시간 항공기 추적 화면
const route2=k=>{const u=mix(.10,.90,k);return[u,.60-.34*u+.10*sin(u*5.2)]}
let trkSeen=-1
function drawTrack(T,k){T=min(T,6);const key=T+k*7;if(key===trkSeen)return;trkSeen=key;const{x,w,h}=trk,mh=650;x.fillStyle='#fff';x.fillRect(0,0,w,h);x.save();x.beginPath();x.rect(0,0,w,mh);x.clip();x.lineWidth=1.5;x.strokeStyle='#d5d8dd';for(let i=1;i<12;i++){x.beginPath();x.moveTo(i*100,0);x.lineTo(i*100,mh);x.moveTo(0,i*100);x.lineTo(w,i*100);x.stroke()}
  x.fillStyle='#eceef1';x.strokeStyle='#8d929a';x.lineWidth=3;const poly=p=>{x.beginPath();p.forEach(([a,b],i)=>i?x.lineTo(a,b):x.moveTo(a,b));x.closePath();x.fill();x.stroke()}
  poly([[430,-10],[400,60],[445,120],[380,170],[410,240],[352,300],[398,352],[370,430],[436,470],[410,560],[470,660],[1220,660],[1220,-10]]);poly([[250,230],[312,214],[330,262],[284,300],[240,276]]);poly([[150,420],[196,404],[214,444],[170,470]])
  x.lineWidth=2;for(const R of[120,230,340]){x.strokeStyle='#b9bec6';x.beginPath();x.arc(640,360,R,0,7);x.stroke()}x.fillStyle=css(INK);x.beginPath();x.arc(640,360,9,0,7);x.fill();text(x,'수신기',656,392,32)
  const craft=(X,Y,a,c,s)=>{x.save();x.translate(X,Y);x.rotate(a);x.scale(s,s);x.fillStyle=c;x.beginPath();for(const[a1,b1]of[[34,0],[22,-5],[6,-6],[-10,-34],[-18,-34],[-9,-6],[-24,-5],[-32,-16],[-38,-16],[-33,0],[-38,16],[-32,16],[-24,5],[-9,6],[-18,34],[-10,34],[6,6],[22,5]])x.lineTo(a1,b1);x.closePath();x.fill();x.restore()}
  for(const[a,b,dx,dy]of[[200,90,150,60],[1080,560,-170,-50],[900,120,-60,170]]){const X=a+dx*k,Y=b+dy*k;x.strokeStyle='#9aa0a9';x.lineWidth=3;x.setLineDash([4,10]);x.beginPath();x.moveTo(a-dx*.5,b-dy*.5);x.lineTo(X,Y);x.stroke();x.setLineDash([]);craft(X,Y,atan2(dy,dx),'#4a4e57',.9)}
  const at2=q=>{const[u,v]=route2(q);return[u*w,v*h]},[X,Y]=at2(k),[X2,Y2]=at2(k+.01);x.strokeStyle=css(BLUE);x.lineWidth=6;x.beginPath();for(let q=0;q<=k;q+=.02){const[a,b]=at2(q);q?x.lineTo(a,b):x.moveTo(a,b)}x.lineTo(X,Y);x.stroke();for(let q=.06;q<k;q+=.10){const[a,b]=at2(q);x.fillStyle='#fff';x.beginPath();x.arc(a,b,8,0,7);x.fill();x.stroke()}craft(X,Y,atan2(Y2-Y,X2-X),css(BLUE),1.45)
  const lx=X>w*.68?X-330:X+44,ly=max(70,Y-100);x.fillStyle='#fff';x.strokeStyle=css(BLUE);x.lineWidth=3;x.fillRect(lx,ly-48,286,92);x.strokeRect(lx,ly-48,286,92);text(x,'위도 · 경도 · 고도',lx+16,ly-10,33,css(BLUE),'left',600);text(x,'실시간 갱신',lx+16,ly+30,31);x.restore()
  x.strokeStyle=css(INK);x.lineWidth=3;x.beginPath();x.moveTo(0,mh);x.lineTo(w,mh);x.stroke();const cur=T<.5?-1:min(3,floor((T-.5)/.55));['1090 MHz 수신','DF17 해독','CPR 위치 계산','WebSocket 지도'].forEach((n,i)=>{const X=22+i*296,o=i<=cur;x.fillStyle=o?css(BLUE):'#fff';x.strokeStyle=css(o?BLUE:INK);x.fillRect(X,mh+44,268,82);x.strokeRect(X,mh+44,268,82);text(x,n,X+134,mh+97,35,o?'#fff':css(INK),'center',600);if(i<3){x.strokeStyle=css(INK);x.beginPath();x.moveTo(X+270,mh+85);x.lineTo(X+292,mh+85);x.stroke()}});trk.push()}
// 경로계획 비교판
let plnSeen=-1
function drawPlan(T){T=T===99?6:T;if(T===plnSeen)return;plnSeen=T;const{x,w,h}=pln;x.fillStyle='#fff';x.fillRect(0,0,w,h);x.strokeStyle=css(INK);const cur=T<.8?-1:min(3,floor((T-.8)/.6))
  ;['Dijkstra 전역 경로','LiDAR 장애물','MPPI 회피 경로','LTV-MPC 제어'].forEach((n,i)=>{const X=30+i*366,o=i<=cur;x.lineWidth=3;x.fillStyle=o?css(BLUE):'#fff';x.strokeStyle=css(o?BLUE:INK);x.fillRect(X,34,336,88);x.strokeRect(X,34,336,88);text(x,n,X+168,92,38,o?'#fff':css(INK),'center',600);if(i<3){x.beginPath();x.moveTo(X+340,78);x.lineTo(X+362,78);x.stroke()}})
  const k=ease(T,3.0,3.9);text(x,'횡방향 RMS 오차',30,206,40,css(INK),'left',600);text(x,'평균 계산 시간',790,206,40,css(INK),'left',600)
  const row=(X,y,l,v,s,c,b)=>{text(x,l,X,y+44,40,css(b?BLUE:INK),'left',b?600:400);x.fillStyle=c;x.fillRect(X+150,y,340*v*k,60);if(k>.7)text(x,s,X+164+340*v,y+45,42,css(b?BLUE:INK),'left',600)}
  row(30,250,'Frenet',1,'0.174 m','#c9cdd4');row(30,340,'MPPI',.53,'0.092 m',css(BLUE),1);row(790,250,'Frenet',.042,'8.74 ms','#c9cdd4');row(790,340,'MPPI',1,'206.76 ms',css(BLUE),1)
  text(x,'정확도는 MPPI, 속도는 Frenet이 우세',30,510,44,css(INK),'left',600);text(x,'같은 시뮬레이션에서 측정',30,570,36,'#64676c');pln.push()}
{const{x,w,h}=arr;x.fillStyle='#fff';x.fillRect(0,0,w,h);text(x,'ARRIVALS',46,124,96,css(INK),'left',600);text(x,'INCHEON AIRPORT',w-46,117,56,css(BLUE),'right',600);arr.push()}
let adSeen=-1
function drawAd(t){t=min(t,4.6);if(t===adSeen)return;adSeen=t;const{x,w,h}=ad;x.fillStyle='#fff';x.fillRect(0,0,w,h);x.strokeStyle=css(INK);x.lineWidth=2.5;x.lineJoin='round'
  // 사양 → 전략 → 영상
  const st=t<1.1?0:t<2.2?1:2;['제품 사양','타깃·전략','AI 광고 영상'].forEach((n,i)=>{const X=36+i*284;text(x,n,X,64,37,css(i===st?BLUE:INK),'left',i===st?600:400);x.fillStyle=css(i===st?BLUE:GREY);x.fillRect(X,84,250,i===st?6:2)})
  const row=(y,l,v,k)=>{text(x,l,60,y,34);x.strokeRect(300,y-30,540,36);x.fillStyle=css(BLUE);x.fillRect(300,y-30,540*v*k,36)}
  if(st===0){const k=ease(t,.2,.9);row(180,'비행 시간',.72,k);row(270,'카메라',.88,k);row(360,'무게',.40,k);row(450,'안전 거리',.62,k)}
  else if(st===1){const k=ease(t,1.15,1.9),C=[455,330];x.beginPath();for(let q=1;q<4;q++){x.moveTo(C[0]+q*62,C[1]);x.arc(C[0],C[1],q*62,0,7)}x.moveTo(C[0]-250,C[1]);x.lineTo(C[0]+250,C[1]);x.moveTo(C[0],C[1]-200);x.lineTo(C[0],C[1]+200);x.stroke()
    const px=mix(C[0]+190,C[0]+34,k),py=mix(C[1]-150,C[1]-30,k);x.fillStyle=css(BLUE);x.beginPath();x.arc(px,py,17,0,7);x.fill();text(x,'타깃 고객',px+30,py+12,36,css(BLUE),'left',600)}
  else{const k=clamp((t-2.2)/2.4);x.save();x.beginPath();x.rect(36,112,838,372);x.clip();x.lineWidth=2
    for(let q=0;q<3;q++){x.beginPath();for(let i=0;i<=60;i++){const X=36+i*14,Y=430-q*52-46*sin((X+k*(320-q*90))*.011+q*2)-20*sin((X+k*(320-q*90))*.027+q);i?x.lineTo(X,Y):x.moveTo(X,Y)}x.lineTo(880,500);x.lineTo(30,500);x.closePath();x.fillStyle='#fff';if(q===0)x.fill();x.stroke()}
    const X=mix(180,650,k),Y=205+16*sin(k*9);x.lineWidth=5;x.beginPath();x.ellipse(X,Y,58,24,0,0,7);x.fillStyle='#fff';x.fill();x.stroke();for(const q of[-1,1]){x.beginPath();x.moveTo(X+q*48,Y-10);x.lineTo(X+q*112,Y-26);x.stroke();x.beginPath();x.ellipse(X+q*112,Y-40,58,8,0,0,7);x.stroke()}x.beginPath();x.arc(X,Y+34,13,0,7);x.fillStyle=css(BLUE);x.fill();x.restore()
    x.lineWidth=2.5;x.strokeRect(36,112,838,372);x.fillStyle=css(INK);x.beginPath();x.moveTo(42,512);x.lineTo(42,552);x.lineTo(74,532);x.fill();x.fillStyle='#d9dbdf';x.fillRect(100,528,774,8);x.fillStyle=css(BLUE);x.fillRect(100,528,774*k,8);x.beginPath();x.arc(100+774*k,532,13,0,7);x.fill()}
  ad.push()}
// 얼굴: 눈을 뜬 그림과 감은 그림
const faces=[0,1].map(shut=>{const f=sheet(512,512),{x}=f,I=css(INK);x.fillStyle='#fff';x.fillRect(0,0,512,512);x.strokeStyle=x.fillStyle=I;x.lineCap='round';x.lineJoin='round'
  for(const q of[-1,1]){const X=256+q*92,Y=222;x.save();x.translate(X,Y);x.scale(1.28,1.32);x.translate(-X,-Y);x.lineWidth=13
    x.beginPath();if(shut){x.moveTo(X-30,Y+6);x.quadraticCurveTo(X,Y+20,X+30,Y+6);x.stroke()}else{
      x.save();x.beginPath();x.moveTo(X-34,Y+4);x.quadraticCurveTo(X,Y-34,X+34,Y+2);x.quadraticCurveTo(X,Y+30,X-34,Y+4);x.clip();x.beginPath();x.ellipse(X,Y,19,24,0,0,7);x.fill();x.fillStyle='#fff';x.beginPath();x.arc(X+7,Y-8,6,0,7);x.fill();x.fillStyle=I;x.restore()
      x.beginPath();x.moveTo(X-q*30,Y+4);x.quadraticCurveTo(X-q*2,Y-34,X+q*37,Y+2);x.stroke()}
    x.restore();x.lineWidth=17;x.beginPath();x.moveTo(X-q*34,Y-66);x.quadraticCurveTo(X+q*4,Y-84,X+q*46,Y-62);x.stroke()}
  x.lineWidth=9;x.beginPath();x.moveTo(238,308);x.quadraticCurveTo(256,320,274,308);x.stroke()
  x.lineWidth=13;x.beginPath();x.moveTo(204,372);x.quadraticCurveTo(256,408,308,372);x.stroke();f.push();return f.t})

// ---------- 시간과 위치 ----------
const SP=CYCLE*5, WALK=4.6
const plan=[ // 제목, 설명, 머무는 시간
  ['컴퓨터비전','Grounding DINO가 놓친 이유를 후보 900개의 점수로 분석',6.0],
  ['항공드론 캡스톤디자인','자체 개발한 ARP로 CPU 사용률 50.5% 절감 · 우수상',6.0],
  ['DRONE × AI Challenge','가상 드론의 사양 분석부터 AI 광고 영상까지 · 우수상',5.6],
  ['AIRBUS 101','흔들림을 감지하는 기계식 이중 잠금장치 G-Lock · 5위',5.4],
  ['항공ICT공학','항공 신호를 직접 해독해 실시간으로 위치 추적',6.0],
  ['2026 세계장관포럼','인천국제공항 주요 인사 의전',6.2],
  ['','',6.0],
  ['KAUVOY','자율주행 장애물 회피 · MPPI와 Frenet 비교',6.2],
  ['ROBOTIS 현장실습','로봇 자동화 셀의 HMI와 PLC 통신 연결',6.2]]
const N=plan.length, LOOP=SP*N, starts=[];let total=0;for(const p of plan){starts.push(total);total+=p[2]+WALK}
function travel(t){const r=.6,u=clamp(t,0,WALK),v=1/(WALK-r) // 부드럽게 출발하고 멈춤
  const a=u<r?v*(u*u/(2*r)):u>WALK-r?1-v*((WALK-u)**2/(2*r)):v*(u-r/2);return[a*SP,clamp(min(u,WALK-u)/r)]}
const notes=[]
const note=(p,dx,dy,s,w)=>notes.push([project(p),dx,dy,s,w])
// 걷는 자세: 발, 팔, 골반, 어깨가 같은 박자로 움직임
function gait(q,ph,w,time){
  const a=foot(ph),b=foot(ph+.5),sw=.40*cos((ph-.02)*2*PI)*w,idle=(1-w)
  q.py=mix(.977,.940+.012*cos(ph*4*PI+.4),w)+.003*sin(time*2.1)*idle;q.lean=mix(.02,.045,w);q.tw=.34*sw;q.sz=.013*sin(ph*2*PI)*w+.010*sin(time*.8)*idle
  q.fl=[mix(.035,a[0],w),mix(.085,a[1],w),a[2]*w];q.fr=[mix(-.025,b[0],w),mix(.085,b[1],w),b[2]*w]
  const arm=(s,g)=>[.035+sin(g)*.46+max(0,g)*.05,q.py+.418-.505*cos(g)+max(0,g)*.13,s*(.235-max(0,g)*.12)]
  q.hl=arm(-1,-sw);q.hr=arm(1,sw)}
const to=mix3
// 귀빈의 위치: 입국장 → 함께 이동 → 차량
function guestX(T,a0,mid,end,lag){const A=plan[5][2],B=T-A-WALK
  if(T<A)return a0;if(B<0){const u=T-A;return travel(u)[0]+mix(a0,mid,ease(u,.1+lag,WALK))}
  return SP+mix(mid,end,ease(B,.2+lag,2.9+lag))}

function frame(time){
  time=((time%total)+total)%total
  let i=N-1;while(starts[i]>time)i--
  const t=time-starts[i],STOP=plan[i][2],stop=t<STOP,[d,wk]=travel(t-STOP),X=i*SP+d,w=stop?0:wk*wk*(3-2*wk)
  const e=stop?ease(t,.05,.85)*(1-ease(t,STOP-.8,STOP)):0, span=(a,b,r=.55)=>ease(t,a,a+r)*(1-ease(t,b-r,b)), on=k=>stop&&i===k
  const at=x=>{let r=x-X;r-=LOOP*Math.round(r/LOOP);return r}, near=(x,m=3.6)=>abs(at(x))<m
  const blink=(time%3.7)<.13,q={...me,...rest()};gait(q,d/CYCLE+.33,w,time);let yaw=0
  if(on(0)){yaw=.42*e;q.hy=.40*e;const c=span(2.9,STOP-.2,.8),tap=span(.4,2.5,.7)
    q.hr=to(to(q.hr,[.44,1.31+.02*sin(t*5),.13],tap),[.150,1.415,.050],c);q.hl=to(q.hl,[.19,1.085,.10],c);q.pr=to([-1,-.3,.4],[.55,-1,.45],c);q.pl=to(q.pl,[-.3,-1,-.6],c);q.wr=[0,.25*c,-.2*c];q.nod+=.06*c;q.wl=[0,.1*c,.4*c]}
  if(on(1)){yaw=1.10*e;q.hy=-.55*span(3.1,5.5,.6);const c=span(1.5,3.2);q.hr=to(q.hr,[.27,1.40,.30+.045*sin(t*7)*c],c);q.pr=to(q.pr,[-.1,-1,.6],c);q.wr=[0,.9*c,0]}
  if(on(2)){yaw=.50*e;q.hy=.35*e;const tap=span(.5,2.5,.7),c=span(2.7,5.1,.7)
    q.hr=to(q.hr,[.42,1.34+.03*sin(t*4),.16],tap);q.pr=to(q.pr,[-.4,-1,.4],max(tap,c))
    q.hr=to(q.hr,[.36,1.50,.15],c);q.hl=to(q.hl,[.36,1.50,-.15],c);q.pl=to(q.pl,[-.2,-1,-.6],c);q.wr=[-.2*c,1.1*c,-.1*c];q.wl=[-.2*c,1.1*c,.1*c]}
  if(on(3)){yaw=.35*e;q.hy=.45*e;const p=span(.5,2.9,.7),c=span(2.9,5.0,.6);q.hr=to(q.hr,[.40,1.50,.14],p);q.pr=to(q.pr,[-.3,-1,.5],max(p,c));q.hr=to(q.hr,[.42,1.12+.02*sin(t*5),.16],c);q.wr=[0,.15*p,0];q.nod+=.10*c}
  if(on(4)){yaw=.45*e;const l=span(.2,2.0,.6);q.nod=-.20*l;q.hy=.35*e;const p=span(1.9,4.9,.7);q.hr=to(q.hr,[.43,1.30+.05*sin(t*1.6),.12],p);q.pr=to(q.pr,[-.4,-1,.4],p)}
  // 의전
  const T5=((time-starts[5]+total*1.5)%total)-total/2, P5=at(SP*5), A=plan[5][2], TB=T5-A-WALK, guests=abs(P5)<3.8||abs(at(SP*6))<3.8||i===5
  const fs=P5-1.75,STZ=-.42,home=[fs,1.10,STZ];let grab=T5>=0?1:0,give=ease(T5,2.35,2.95)
  if(T5<0&&P5<3){grab=1-ease(fs,.10,.40);const reach=(1-ease(fs,.42,1.0))*(1-grab);q.hl=to(q.hl,[max(.12,min(.48,fs)),1.05,STZ+.02],reach);q.pl=to(q.pl,[-.6,-1,-.6],reach)}
  if(abs(P5)<3&&grab>0&&T5<3.6){const c=grab*(1-ease(T5,2.8,3.4)),both=T5>=0?1:ease(-fs,.1,.8);q.hl=to(q.hl,[.27,1.12,-.05],c);q.hr=to(q.hr,[.27,1.09,.06],c*both);q.pl=to(q.pl,[-.6,-1,-.6],c);q.pr=to(q.pr,[-.6,-1,.6],c)}
  let bow=0,bowG=0
  if(on(5)){const f=ease(t,.05,.85)*(1-ease(t,4.6,5.5));yaw=.56*f;const g=span(1.9,3.2,.6),c=span(4.1,6.2,.6);bow=span(.75,1.95,.55)+.55*span(3.3,4.3,.5);bowG=.7*span(3.1,4.2,.5)
    q.hl=to(q.hl,[.45,1.19,-.05],g);q.hr=to(q.hr,[.45,1.16,.06],g);q.hr=to(q.hr,[.36,1.10,.30],c);q.pr=to(q.pr,[-.5,-1,.5],c);q.wr=[.1*c,.10*c,.35*c];q.hy=.55*c}
  if(on(6)){yaw=.62*e;const c=span(.1,3.1,.6);q.hl=to(q.hl,[.38,1.13,-.24],c);q.pl=to(q.pl,[-.5,-1,-.5],c);q.wl=[.1*c,.1*c,-.2*c];q.hy=mix(.9,.05,ease(t,.8,2.8))*e;bow=span(3.7,5.0,.55);bowG=.85*span(3.8,5.0,.55)}
  if(bow){q.lean+=.46*bow;q.nod+=.20*bow;q.px-=.07*bow;if(!(on(5)&&t<2.4)){q.hl=to(q.hl,[.20,.86,-.17],bow);q.hr=to(q.hr,[.20,.86,.17],bow)}}
  const slide=on(7)?ease(t,0,.8)*(1-ease(t,STOP-.8,STOP)):0,sit=on(7)?ease(t,.65,1.5)*(1-ease(t,STOP-1.6,STOP-.75)):0
  if(sit>0){q.px=-.15*sit;q.py=mix(q.py,.585,sit);q.lean=mix(q.lean,.17,sit)+.25*sin(sit*PI);q.fl=[mix(q.fl[0],.27,sit),.085,0];q.fr=[mix(q.fr[0],.20,sit),.085,0]
    const ty=k=>.010*max(0,sin(t*k));q.hl=to(q.hl,[.405,.80+ty(17),-.085],sit);q.hr=to(q.hr,[.405,.80+ty(21),.085],sit);q.pl=[-.5,-1,-.5];q.pr=[-.5,-1,.5];q.wl=[0,-.05,.1*sit];q.wr=[0,-.05,-.1*sit];q.nod=mix(q.nod,.15-.17*span(2.6,4.4,.5),sit);q.hy=.35*span(2.6,4.4,.5)}
  if(on(8)){yaw=.95*e;const c=span(.6,3.0,.6),k=.035*ease(t,1.15,1.32)*(1-ease(t,1.4,1.6));q.hr=to(q.hr,[.38+k,1.25,.03],c);q.pr=to(q.pr,[-.4,-1,.6],c);q.hy=(.1-.6*ease(t,2.4,3.2))*e}
  // 몸을 돌릴 때 제자리에서 발을 옮겨 딛기
  const shuffle=(a,L)=>{if(a>0&&a<L){const u=a/L;return[.05*max(0,sin(clamp(u*2)*PI)),.05*max(0,sin(clamp(u*2-1)*PI))]}return[0,0]}
  if(stop&&i!==7&&abs(yaw)>.0){const[a,b]=shuffle(t,.85),[c,f]=shuffle(t-(i===5?4.6:STOP-.8),.8);q.fl[1]+=a+c;q.fr[1]+=b+f}
  const pose=person(q);upAll(me)
  const RY=rotY(yaw),turn=(v,k=yaw)=>[v[0]*cos(k)+v[2]*sin(k),v[1],-v[0]*sin(k)+v[2]*cos(k)]
  let VP,AP,VYv=0,VYa=0,bq=null,troll=null
  if(guests){const face=-2.43,set=(kit,a0,mid,end,lag,ph)=>{const x=guestX(T5,a0,mid,end,lag),v=(guestX(T5+.04,a0,mid,end,lag)-guestX(T5-.04,a0,mid,end,lag))/.08,g={...kit,...rest(),lo:1};gait(g,x/CYCLE+ph,clamp(v/1.0),time+ph*9);return[g,P5+x]}
    const turnY=lag=>TB<0?face*(1-ease(T5,4.7+lag,5.8+lag)):face*ease(TB,2.8+lag,3.7+lag)
    const[v,vx]=set(vip,.74,-.66,.70,0,.1),[g,ax]=set(aide,1.27,-1.36,1.27,.12,.62)
    const rc=ease(T5,2.0,2.8);v.hl=to(v.hl,[.27,1.12,-.05],rc);v.hr=to(v.hr,[.27,1.08,.07],rc);v.pl=to(v.pl,[-.5,-1,-.6],rc);v.pr=to(v.pr,[-.5,-1,.6],rc)
    for(const g1 of[v,g]){g1.lean+=.30*bowG;g1.nod+=.16*bowG+.02;g1.px-=.05*bowG}
    g.hr=[-.17,.955,.30];g.pr=[-1,-.2,.4];VYv=turnY(0);VYa=turnY(.15);VP=[vx,0,-.66];AP=[ax,0,-1.02]
    const vp=person(v);upAll(vip);person(g);upAll(aide)
    const c2=[.09,.05,0],hand=turn(add(mul(add(pose.wl,pose.wr),.5),c2)),lone=turn(add(pose.wl,[.09,.05,.02])),vh=add(turn(add(mul(add(vp.wl,vp.wr),.5),c2),VYv),VP)
    bq=to(to(home,to(lone,hand,T5>=0?1:ease(-fs,.1,.8)),grab),vh,give);troll=add(AP,turn([-.17,0,.32],VYa))}

  const scene=()=>{notes.length=0
  gl.viewport(0,0,cv.width,cv.height);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT|gl.STENCIL_BUFFER_BIT)
  draw(floor1,[-(X%.3)-2.4,0,0],{line:[.70,.72,.75],fill:[.70,.72,.75],rim:0})
  for(let k=0;k<N*2;k++)if(near(k*SP/2+1.8))draw(plus,[at(k*SP/2+1.8),0,.42],{fill:GREY,rim:0})
  const st=k=>on(k)?t:i===k?99:0
  plan.forEach(([n,m],k)=>{if(!n)return;let r=at(k*SP);if(k===5){if(i===5||i===6&&stop)r=0;else if(i===6)r=at(SP*6)}const x=CX+16+r*cos(YAW)*S*1.05;if(x>-260&&x<W+260)notes.push(['title',x,n,m])})
  // 컴퓨터비전
  if(near(0)){const x=at(0)+.80,T=st(0);drawVision(T);draw(boardFrame,[x,1.52,-.95]);draw(boardFace,[x,1.52,-.925],{tex:vis.t})}
  // 스마트 미러: 거리가 가까워질수록 거울 속 해상도가 올라감 (ARP L0~L3)
  if(near(SP)){const r=at(SP),x=r+.34,z=-.72,T=st(1),far=abs(r),L=T===99?(far>1.5?0:far>.7?1:2):far>1.7?0:far>.75?1:T<1.15?2:3
    gl.enable(gl.STENCIL_TEST);gl.stencilFunc(gl.ALWAYS,1,255);gl.stencilOp(gl.KEEP,gl.KEEP,gl.REPLACE);draw(mirrorGlass,[x,1.02,z],{rim:0,line:[.8,.81,.83]})
    gl.stencilFunc(gl.EQUAL,1,255);gl.stencilOp(gl.KEEP,gl.KEEP,gl.KEEP);gl.clear(gl.DEPTH_BUFFER_BIT)
    figure(me,[RY[0],RY[1],-RY[2],0,1,0,RY[6],RY[7],-RY[8]],[0,0,2*z],{blink})
    if(L<3){gl.bindTexture(gl.TEXTURE_2D,refl);gl.copyTexImage2D(gl.TEXTURE_2D,0,gl.RGBA,0,0,cv.width,cv.height,0);gl.generateMipmap(gl.TEXTURE_2D);gl.clear(gl.DEPTH_BUFFER_BIT)
      gl.uniform2f(uni.size,cv.width,cv.height);gl.uniform1f(uni.blk,[9.4,5,2.6][L]*cv.width/W);draw(mirrorGlass,[x,1.02,z],{tex:refl,mode:3})}
    gl.disable(gl.STENCIL_TEST);gl.clear(gl.DEPTH_BUFFER_BIT);gl.colorMask(false,false,false,false);draw(mirrorGlass,[x,1.02,z]);gl.colorMask(true,true,true,true)
    draw(mirrorFrame,[x,0,z]);drawArp(L,T);draw(arpBox,[x+.93,1.12,z-.05]);draw(arpFace,[x+.93,1.12,z-.024],{tex:arp.t})
    const h=turn(pose.head),o=T!==99?ease(T,1.15,1.5):0;if(o>0&&T<4.9){const[c,y]=project([h[0],h[1],2*z-h[2]]);notes.push(['box',c,y,mix(42,26,o)])}}
  // DRONE × AI
  if(near(SP*2)){const x=at(SP*2)+.86,T=st(2);drawAd(T);draw(screenBox,[x,1.42,-.98]);draw(screenFace,[x,1.42,-.955],{tex:ad.t})
    const dx=x-1.72,y=1.90+.04*sin(time*2.2),z=-1.0,R=rotZ(-.04+.03*sin(time*1.7));draw(drone,[dx,y,z],{R});[.7,2.44,-.7,-2.44].forEach((a,k)=>draw(rotor,[dx+cos(a)*.34,y+.075-.04*cos(a)*.34,z+sin(a)*.34],{R:rotY(time*(k%2?23:-23)),wide:.6}));note([dx-.05,y-.05,z],-10,54,'가상 제품')}
  // AIRBUS 101: 흔들림 → 구슬 이동 → 이중 잠금
  if(near(SP*3)){const x=at(SP*3)+.86,z=-.95,T=st(3),s=T!==99?ease(T,1.0,1.4)*(1-ease(T,3.9,4.4)):0,r=.085*s*sin(time*8.4),y=1.72+.018*s*sin(time*13),R=rotZ(r),L=T!==99?ease(T,1.7,1.95)*(1-ease(T,4.4,4.7)):0
    const p=(u,v,k=0)=>[x+u*cos(r)-v*sin(r),y+u*sin(r)+v*cos(r),z+k],m=.035*s*sin(time*8.4-1)
    draw(rig,[x,0,z]);draw(hanger,p(0,.17),{R});draw(bag,p(-.24+m,-.075),{R,wide:.6});draw(bag2,p(.20+m*1.2,-.105),{R,wide:.6});draw(binEnds,p(0,0),{R,xray:1});draw(binShell,p(0,0),{R,xray:1,wide:.55})
    for(const u of[-.36,.36])draw(lock,p(u,mix(-.27,-.215,L),.2),{R,line:BLUE,fill:L>.5?BLUE:WHITE,wide:1.6})
    drawLock(r,s,L);draw(lockBox,[x,.94,z]);draw(lockFace,[x,.94,z+.026],{tex:lok.t})}
  // 항공ICT공학: 수신 → 해독 → 지도 표시
  if(near(SP*4,4.6)){const x=at(SP*4)+.90,T=st(4),k=T===99?1:ease(T,.3,5.4)*.94+.03,z=-1.0;drawTrack(T,k);draw(trackBox,[x,1.20,z]);draw(trackFace,[x,1.20,z+.026],{tex:trk.t})
    const[u,v]=route2(k),pl=[x+(u-.5)*1.05,2.05+.05*sin(k*PI),z-.25];draw(plane,pl,{R:mm(rotY(-.18),mm(rotX(.22),[.36,0,0,0,.36,0,0,0,.36])),wide:.45})
    notes.push(['link',project(add(pl,[0,-.06,0])),project([x+(u-.5)*1.50,1.20+(.5-v)*1.02,z+.03])])}
  // 의전
  if(near(SP*5,3.9)){const x=P5;draw(gate,[x+.46,0,-1.46]);draw(sign,[x+.46,1.87,-1.455],{tex:arr.t});draw(stand,[fs,0,STZ])
    for(const k of[0,1])draw(pole,[x-1.0+k*.72,0,-1.46]);draw(rope,[x-1.0,0,-1.46])}
  if(near(SP*6,4))draw(sedan,[at(SP*6)+1.05,0,-1.75],{R:[1.18,0,0,0,1.25,0,0,0,1.18],wide:.55})
  if(guests){figure(aide,rotY(VYa),AP,{suit:2,blink:((time+2.2)%4.6)<.13});figure(vip,rotY(VYv),VP,{suit:1,grey:1,blink:((time+1.3)%4.1)<.13});draw(trolley,troll,{R:rotY(VYa)})
    if(bq&&abs(bq[0])<3.6){const R=mm(rotY(give>.5?VYv:yaw),rotZ(-.42*grab));draw(wrap,bq,{R,wide:.6});draw(leaf,bq,{R,wide:.6});draw(bloom,bq,{R,fill:BLUE,line:WHITE,wide:.7})}}
  // KAUVOY
  if(near(SP*7,4)){const x=at(SP*7),T=st(7),k=T===99?1:clamp((T-1.0)/4.4),cx=mix(-.95,1.10,k*k*(3-2*k)),f=(PN(cx+.02)-PN(cx-.02))/.04
    for(const[m,c]of[[fan,GREY],[lanes,INK],[route,BLUE]])draw(m,[x,m===route?.004:0,0],{fill:c,line:c,rim:0})
    drawPlan(T);draw(planBox,[x-.16,1.60,-2.75]);draw(planFace,[x-.16,1.60,-2.724],{tex:pln.t})
    draw(cone,[x+.35,0,-1.80]);draw(car,[x+cx,0,PN(cx)],{R:rotY(-atan2(f,1)),wide:.55});draw(lidar,[x+cx,0,PN(cx)])
    const dz=-.86*(1-slide);draw(desk,[x,0,dz]);draw(chair,[x,0,dz]);draw(laptop,[x-.02,0,dz])}
  // ROBOTIS: HMI 시작 → PLC 통신 → 로봇 동작
  if(near(SP*8)){const x=at(SP*8),T=st(8),tt=T===99?6.2:T;drawHmi(tt)
    const hx=x+.46,hz=-.62,rx=x+.90,rz=-1.28;draw(bench,[rx,0,rz]);draw(rack,[rx+.56,0,rz])
    draw(panel,[hx,1.36,hz]);draw(hmi,[hx,1.43,hz+.003],{tex:pnl.t});for(let j=0;j<5;j++)draw(knob,[hx-.20+j*.10,1.145,hz],{fill:j===4||j===0&&tt>1.35?BLUE:WHITE})
    draw(plc,[hx,.62,hz+.05])
    const P=[[-.10,1.38],[.58,1.32],[.58,1.115],[.58,1.115],[.58,1.36],[-.30,1.30],[-.30,.985],[-.30,.985],[-.10,1.38]],K=[0,.6,1.0,1.15,1.5,2.4,2.9,3.05,3.7],g=clamp(tt-2.1,0,3.7);let n=0;while(n<7&&K[n+1]<g)n++
    const f=ease(g,K[n],K[n+1]),tx=mix(P[n][0],P[n+1][0],f),ty=mix(P[n][1],P[n+1][1],f),sh=[0,.93,0],[el,wrs]=ik(sh,[tx,ty,0],L1,L2,[-.55,1,0]),ang=(a,b)=>-atan2(b[0]-a[0],b[1]-a[1]),W3=q=>[rx+q[0]-.02,q[1],rz+q[2]]
    draw(rbase,[rx-.02,.725,rz]);draw(kn1,W3(sh));draw(link1,W3(sh),{R:rotZ(ang(sh,el))});draw(kn2,W3(el));draw(link2,W3(el),{R:rotZ(ang(el,wrs))});draw(kn3,W3(wrs));draw(grip,W3(wrs))
    const pp=g<1.08?[.58,.960,0]:g<2.98?[wrs[0],wrs[1]-.155,0]:[-.30,.830,0];draw(part,W3(pp),{fill:BLUE,line:WHITE})
    const c1=u=>[hx+.13+.10*sin(u*PI),mix(1.06,.74,u),hz+.02],c2=u=>{const A=[hx+.25,.60,hz+.03],B=[rx-.05,.80,rz+.12];return[mix(A[0],B[0],u),mix(A[1],B[1],u)-.05*sin(u*PI)+.05*sin(u*PI*2),mix(A[2],B[2],u)]}
    const sg=tt>1.35?(tt<2.2?[clamp((tt-1.35)/.45),clamp((tt-1.75)/.45)]:[(tt*1.1)%1,(tt*1.1+.5)%1]):[-1,-1]
    notes.push(['wire',[c1,c2].map(c=>Array.from({length:17},(_,i)=>project(c(i/16)))),[sg[0]>0&&sg[0]<1?project(c1(sg[0])):0,sg[1]>0&&sg[1]<1?project(c2(sg[1])):0]])
    note([hx+.27,1.62,hz],20,-26,'HMI',600);note([hx+.20,.53,hz+.10],26,44,'PLC · MC Protocol 3E',600)}
  draw(shadow,[0,.003,0],{fill:[.87,.88,.90],rim:0});if(guests)for(const g of[VP,AP])draw(shadow,[g[0],.003,g[2]],{fill:[.87,.88,.90],rim:0})
  figure(me,RY,[0,0,0],{blink})}
  scene()
  const hit=notes.some(n=>{if(typeof n[0]==='string')return n[0]==='wire'&&abs(n[1][0][0][0]-CX)<120;const[[x],dx,,t]=n,a=x+dx,b=a+(dx<0?-1:1)*(t.length*11+8);return min(x,a,b)<CX+70&&max(x,a,b)>CX-65})
  if(hit){if(mask.width!==cv.width||mask.height!==cv.height){mask.width=cv.width;mask.height=cv.height}
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);figure(me,RY,[0,0,0]);mk.clearRect(0,0,mask.width,mask.height);mk.drawImage(cv,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);scene()}
  paint(hit)
}
const mask=document.createElement('canvas'),mk=mask.getContext('2d')
const kit=()=>({body:new Mesh,legs:new Mesh,shoe:new Mesh,hair:new Mesh,skin:new Mesh,face:new Mesh}), me=kit(), vip=kit(), aide=kit();for(const k of[vip,aide]){k.tie=new Mesh;k.shirt=new Mesh}
const upAll=k=>{for(const n in k)k[n].up(1)}
const CLOTH=[[[1,1,1],[.885,.895,.915],[.235,.25,.285],[.155,.165,.19]],[[.25,.265,.30],[.165,.175,.20],[.25,.265,.30],[.165,.175,.20]],[[.62,.64,.68],[.49,.51,.55],[.62,.64,.68],[.49,.51,.55]]]
function figure(k,R,T,o={}){const c=CLOTH[o.suit||0];draw(k.legs,T,{R,rim:0,hull:1.15,fill:c[2],shade:c[3]});draw(k.body,T,{R,wide:1.1,rim:0,hull:1.15,fill:c[0],shade:c[1]});draw(k.shoe,T,{R,rim:0,hull:1.15,fill:o.suit?INK:WHITE,shade:o.suit?INK:[.88,.89,.91]});if(k.shirt)draw(k.shirt,T,{R,rim:0});draw(k.skin,T,{R,rim:0,hull:1.15,fill:WHITE,shade:[.915,.92,.935]});draw(k.face,T,{R,tex:faces[o.blink?1:0]});draw(k.hair,T,{R,fill:o.grey?WHITE:INK,line:o.grey?INK:[.36,.38,.42],wide:o.grey?.8:.5,rim:0,hull:o.grey?1.1:0});if(k.tie)draw(k.tie,T,{R,fill:BLUE,line:BLUE,rim:0})}
const rest=()=>({tw:0,sz:0,px:0,py:.977,lean:.015,nod:0,hy:0,fl:[.03,.085,0],fr:[-.02,.085,0],hl:[.03,.876,-.25],hr:[.03,.876,.25],wl:[0,0,0],wr:[0,0,0],pl:[-1,-.1,-.25],pr:[-1,-.1,.25]})

const shadow=M(m=>m.grid(1,40,(u,v)=>[cos(v*2*PI)*.30*u,0,sin(v*2*PI)*.17*u],0,0))
function paint(hit){const k=ov.width/W;g2.setTransform(k,0,0,k,0,0);g2.clearRect(0,0,W,H);g2.strokeStyle=g2.fillStyle=css(BLUE);g2.lineJoin='round'
  const order=[...notes.filter(n=>n[0]!=='box'),0,...notes.filter(n=>n[0]==='box')]
  for(const n of order){g2.lineWidth=1.2;if(!n){if(!hit)continue;g2.globalCompositeOperation='destination-out';g2.drawImage(mask,0,0,W,H);g2.globalCompositeOperation='source-over';continue}
    if(n[0]==='title'){const[,x,a,b]=n;g2.textAlign='center';g2.fillStyle=css(INK);g2.font='600 22px Pretendard,sans-serif';g2.fillText(a,x,30);g2.fillStyle='#64676c';g2.font='400 13.5px Pretendard,sans-serif';g2.fillText(b,x,52);g2.fillStyle=css(BLUE);continue}
    if(n[0]==='wire'){g2.lineWidth=1.5;for(const c of n[1]){g2.beginPath();c.forEach(([x,y],i)=>i?g2.lineTo(x,y):g2.moveTo(x,y));g2.stroke()}for(const p of n[2])if(p){g2.beginPath();g2.arc(p[0],p[1],4.2,0,7);g2.fill()}continue}
    if(n[0]==='link'){g2.lineWidth=1.3;g2.setLineDash([3,4]);g2.beginPath();g2.moveTo(...n[1]);g2.lineTo(...n[2]);g2.stroke();g2.setLineDash([]);continue}
    if(n[0]==='box'){const[,x,y,r]=n,c=9;g2.lineWidth=2;g2.beginPath();for(const a of[-1,1])for(const b of[-1,1]){g2.moveTo(x+a*r,y+b*(r+4)-b*c);g2.lineTo(x+a*r,y+b*(r+4));g2.lineTo(x+a*r-a*c,y+b*(r+4))}g2.stroke();continue}
    if(n[0]==='wave'){const[,[x,y],t]=n;for(let j=0;j<3;j++){const r=((t*.7+j/3)%1)*44+6;g2.globalAlpha=1-r/52;g2.beginPath();g2.arc(x,y,r,-1.5,-.1);g2.stroke()}g2.globalAlpha=1;continue}
    const[[x,y],dx,dy,s,wt=500]=n,sg=dx<0?-1:1;g2.font=`${wt} 13px Pretendard,sans-serif`;const L=g2.measureText(s).width+4,ex=x+dx,ey=y+dy
    g2.beginPath();g2.moveTo(x,y);g2.lineTo(ex,ey);g2.lineTo(ex+sg*L,ey);g2.stroke();g2.beginPath();g2.arc(x,y,2.6,0,7);g2.fill()
    g2.textAlign='left';const tx=sg>0?ex+2:ex-L+2;g2.lineWidth=4;g2.strokeStyle='#fff';g2.strokeText(s,tx,ey-6);g2.strokeStyle=css(BLUE);g2.fillText(s,tx,ey-6)}
}
function size(){const w=stage.clientWidth,full=min(2,max(1.5,devicePixelRatio||1));for(const c of[cv,ov]){const dpr=c===ov?full:max(1.25,full*quality);c.width=Math.round(w*dpr);c.height=Math.round(w*H/W*dpr)}
  const k=cv.width/W;gl.uniform1f(uni.dpr,k);gl.uniform4f(uni.V,CX/W*2-1,1-FLOOR/H*2,S*2/W,S*2/H);gl.uniform3fv(uni.cR,right);gl.uniform3fv(uni.cU,up);gl.uniform3fv(uni.cC,cam)}
gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL)

let quality=1,slow=16,count=0 // 느린 기기에서는 선명도를 조금 낮춰 움직임을 부드럽게 유지
let clock=0,last=0,raf=0,visible=true,running=!matchMedia('(prefers-reduced-motion: reduce)').matches
function loop(now){raf=0;if(!running||!visible)return;const raw=now-last,dt=clamp(raw/1000,0,.05);last=now;if(raw<200){slow=slow*.97+raw*.03;if(slow>34&&quality>.6&&++count>60){quality-=.2;count=0;slow=20;size()}}clock=(clock+dt)%total;frame(clock);raf=requestAnimationFrame(loop)}
function kick(){if(!raf&&running&&visible){last=performance.now();raf=requestAnimationFrame(loop)}}
function setRun(v){running=v;play.textContent=v?'일시정지':'재생';kick()}
play.onclick=()=>setRun(!running)
new ResizeObserver(()=>{size();frame(clock)}).observe(stage)
new IntersectionObserver(([x])=>{visible=x.isIntersecting;kick()}).observe(stage)
window.seekScene=v=>{setRun(false);clock=v;frame(v)}
size();if(!running)clock=3.4;frame(clock);setRun(running)
})()
