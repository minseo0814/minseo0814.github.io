// NACA 2412, closed trailing edge. Oblique projection and illustrative flow lines.
const draft = document.querySelector('#draft')
const angle = document.querySelector('#angle')
const modes = [...document.querySelectorAll('.modes button')]
const seq = n => Array.from({length:n+1},(_,i)=>i/n)
const {sin,cos,atan,sqrt,PI} = Math
let mode = 0
function point(x,side,span,a){
  const p=.4, m=.02, k=m/(x<p?p*p:(1-p)**2)
  const camber=k*(x<p?2*p*x-x*x:1-2*p+2*p*x-x*x)
  const slope=atan(2*k*(p-x))
  const thick=side*.6*(.2969*sqrt(x)-.126*x-.3516*x*x+.2843*x**3-.1036*x**4)
  const u=x-.25-thick*sin(slope), v=camber+thick*cos(slope)
  const X=u*cos(a)+v*sin(a), Y=v*cos(a)-u*sin(a)
  if(mode===1)return [202+400*X,190-400*Y]
  const c=318-180*span
  return [138+292*span+c*X,261-211*span+c*(.21*X-Y)]
}
function path(pts,style=''){
  return '<path d="M'+pts.map(([x,y])=>x.toFixed(2)+' '+y.toFixed(2)).join('L')+'" '+style+'/>'
}
function tag([x,y],dx,dy,name){
  const end=x+dx, sign=Math.sign(dx)
  return path([[x,y],[end,y+dy],[end+sign*48,y+dy]],'stroke="#285bd5"')+
    '<circle cx="'+x+'" cy="'+y+'" r="3" fill="#285bd5" stroke="white"/>'+
    '<text x="'+(end+sign*24)+'" y="'+(y+dy-7)+'" text-anchor="middle">'+name+'</text>'
}
function draw(){
  const deg=Number(angle.value), a=deg*PI/180
  document.querySelector('output').value=(deg>0?'+':'')+deg.toFixed(1)+'°'
  if(mode===2){
    orbit.style.transform='rotate('+deg+'deg)'
    return
  }
  const profile=(s,t)=>point(.5-.5*cos(t*2*PI),t<.5?1:-1,s,a)
  let svg=''
  if(mode===0){
    for(const s of seq(35).reverse()){
      svg+=path(seq(90).map(t=>profile(s,t)), 'fill="white" stroke-width="'+(s===0||s===1?1.6:.85)+'"')
    }
    for(const t of seq(25))svg+=path([profile(0,t*.5),profile(1,t*.5)],'stroke-width=".65" opacity=".7"')
    svg+=path([profile(0,0),profile(0,.5)],'stroke="#285bd5" stroke-dasharray="6 4"')
    svg+=tag(profile(1,.12),-52,-12,'TIP')
    svg+=tag(profile(0,.16),-36,90,'ROOT')
  }else{
    for(let i=-10;i<=10;i++){
      if(i===0)continue
      const pts=seq(100).map(t=>{
        const x=600*t,u=Math.min(1,Math.max(0,(x-102)/400))
        const edge=point(u,Math.sign(i),0,a)
        const weight=Math.exp(-((x-edge[0])**2)/5200-Math.abs(i)*.12)
        return [x,190-i*14+weight*(edge[1]-190-Math.sign(i)*10)]
      })
      // Soften the transition at the leading and trailing edges.
      const heights = pts.map(([,y])=>y)
      pts.forEach((pt,k)=>{
        if(k>=3 && k<pts.length-3)
          pt[1]=[1,6,15,20,15,6,1].reduce((sum,w,j)=>sum+w*heights[k+j-3],0)/64
      })
      svg+=path(pts,'class="stream"')
      svg+=path(pts,'class="tracer" style="animation-delay:'+i*.39+'s"')
    }
    svg+=path(seq(140).map(t=>profile(0,t)),'fill="white" stroke-width="2"')
    svg+=path([profile(0,0),profile(0,.5)],'stroke="#285bd5" stroke-dasharray="6 4"')
    svg+=tag(profile(0,.18),60,-74,'2412')
    svg+='<text x="300" y="377" text-anchor="middle">ILLUSTRATIVE FLOW</text>'
  }
  draft.innerHTML=svg
}
function selectView(i){
  mode=i
  modes.forEach((b,k)=>b.setAttribute('aria-pressed',i===k))
  draft.toggleAttribute('hidden',i===2)
  orbit.toggleAttribute('hidden',i!==2)
  document.querySelector('#model').textContent=i===2?'64 ELLIPSES':'NACA 2412'
  document.querySelector('.adjust label').textContent=i===2?'회전각':'받음각'
  draft.setAttribute('aria-label',i===1?'날개 단면과 공기 흐름 개념도':'받음각에 따라 변하는 날개 투상도')
  draw()
}
modes.forEach((button,i)=>button.onclick=()=>selectView(i))
angle.oninput=draw
document.querySelector('.adjust button').onclick=()=>{angle.value=5;draw()}
draw()
