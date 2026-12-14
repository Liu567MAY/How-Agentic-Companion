"use strict";
function highlight(line) {
  const escaped = line.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
  return escaped.replace(/#[^\n]*|"[^"]*"|\b(?:for|from|import|if|else|elif|return|def|class|in|not|and|or|is|raise|try|except|as|with|finally|True|False|None|nonlocal)\b|\b\w+(?=\()/g, token=>{
    const tag = token.startsWith("#")?"s":token.startsWith('"')?"u":/^(for|from|import|if|else|elif|return|def|class|in|not|and|or|is|raise|try|except|as|with|finally|True|False|None|nonlocal)$/.test(token)?"b":"q";
    return "<"+tag+">"+token+"</"+tag+">";
  });
}
const $=selector=>document.querySelector(selector);
let steps,index=0,timer=null,comparing=false,broken=false;

function source(step){
  const [file,from,to]=step;
  $("#files").hidden=!comparing;
  $("#file").hidden=comparing;
  $("#compare").textContent=comparing?"跟随执行":N===1?"对比第三章":"对比上一节";
  $("#compare").setAttribute("aria-pressed",comparing);
  if(comparing){
   const name=$("#files").value;
   $("#line").textContent=N===1?"3 → 4.1":"4."+(N-1)+" → 4."+N;
   $("#code").innerHTML=changes[name].map(t=>'<pre class="'+(t.startsWith("+")?"plus":t.startsWith("-")?"minus":t.startsWith("@")?"chunk":"")+'"><em>'+t[0]+'</em><span>'+highlight(t.slice(1))+'</span></pre>').join("");
   return;
  }
  const lines={[file]:chapterSource[file].map((t,i)=>[i+1,t])};
  const pane=$("#code");
  $("#file").textContent=file+".py";
  $("#line").textContent="L"+from+"–"+to;

  $("#compare").setAttribute("aria-pressed",comparing);
  const line=(n,text,cls)=>'<pre class="'+cls+'"><em>'+n+'</em><span>'+highlight(text)+'</span></pre>';
  pane.innerHTML=lines[file].map(([n,t])=>line(n,t,n>=from&&n<=to?(broken && index>=6?"failed":"hit"):"")).join("");
  const hit=pane.querySelector(".hit,.failed");
  pane.scrollTop+=hit.getBoundingClientRect().top-pane.getBoundingClientRect().top-pane.clientHeight*.32;
}
function pause(){clearInterval(timer);timer=null}
function move(i){pause();index=i;render()}
$("#prev").onclick=()=>move(index-1);
$("#next").onclick=()=>move(index+1);
$("#reset").onclick=()=>{comparing=false;move(0)};
$("#play").onclick=()=>{
  if(timer)return move(index);
  if(index===steps.length-1)index=0;
  comparing=false;
  timer=setInterval(()=>{index++;if(index===steps.length-1)pause();render()},3200);
  render();
};


$("#history").ontoggle=()=>{if($("#history").open)$("#records").scrollTop=0};
function splitter(id,getPanel){
  const bar=$("#split-"+id);
  const horizontal=bar.getAttribute("aria-orientation")==="horizontal";
  const coord=horizontal?"clientY":"clientX";
  const direction=id==="left"?1:-1;
  function start(){
    const [panel,property,min,max]=getPanel();
    const size=id==="bottom" && !$("#trace").open ? 0 : horizontal?panel.offsetHeight:panel.offsetWidth;
    const owner=id==="bottom"?$("#trace"):$("main");
    return delta=>{
      const value=Math.max(min,Math.min(max,size+direction*delta));
      if(id==="bottom") owner.open=true;
      owner.style.setProperty(property,value+"px");
    };
  }
  bar.onpointerdown=e=>{
    if(e.button!==0 || !e.isPrimary) return;
    const resize=start();
    bar.setPointerCapture(e.pointerId);
    bar.classList.add("moving");
    bar.onpointermove=ev=>{
      if(ev.pointerId===e.pointerId) resize(ev[coord]-e[coord]);
    };
  };
  bar.onlostpointercapture=()=>{
    bar.onpointermove=null;
    bar.classList.remove("moving");
  };
  bar.onkeydown=e=>{
    const keys=horizontal?["ArrowUp","ArrowDown"]:["ArrowLeft","ArrowRight"];
    if(!keys.includes(e.key)) return;
    e.preventDefault();
    start()(e.key===keys[0]?-16:16);
  };
  bar.ondblclick=()=>{
    const [,property]=getPanel();
    (id==="bottom"?$("#trace"):$("main")).style.removeProperty(property);
  };
}
splitter("left",()=>[$("#timeline"),"--left-drag",174,$("main").clientWidth-$("#source").offsetWidth-500]);
splitter("right",()=>[$("#source"),"--right-drag",260,$("main").clientWidth-$("#timeline").offsetWidth-500]);
splitter("bottom",()=>[$("#log"),"--log-size",40,innerHeight*.4]);
splitter("info",()=>[$(".step-info"),"--info-size",80,$(".runtime").clientHeight-370]);

for(const button of document.querySelectorAll(".fold")){
  const panel=document.getElementById(button.getAttribute("aria-controls"));
  const name=panel.id==="timeline"?"学习路线":"源码";
  button.onclick=()=>{
    const folded=panel.classList.toggle("folded");
    button.setAttribute("aria-expanded",String(!folded));
    button.title=(folded?"展开":"收起")+name;
    button.setAttribute("aria-label",button.title);
    if(!folded && panel.id==="source") source(steps[index]);
  };
}
$("#trace").ontoggle=()=>{
  if($("#trace").open) $("#log").scrollTop=$("#log").scrollHeight;
};
const lessons={};
let chapterSource,changes,scenes,N,variant=0,lesson;
const tone={ink:"#1f2328",muted:"#59636e",blue:"#0969da",green:"#1a7f37",red:"#cf222e"};
const colors={plain:["#fff","#b6c5d4"],blue:["#eff6ff","#80b4ee"],green:["#dafbe1","#2da44e"],red:["#ffebe9","#e57370"]};
function rect(x,y,w,h,c="plain",r=10){
 const [fill,stroke]=colors[c];
 return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" stroke="${stroke}" stroke-width="1.5"/>`;
}
function label(x,y,t,color="ink",size=18,anchor="middle"){
 return `<text x="${x}" y="${y}" style="text-anchor:${anchor};font-size:${size}px;fill:${tone[color]};font-weight:${color==="muted"?400:600}">${t}</text>`;
}
function box(x,y,w,title,detail,c="plain"){
 return rect(x,y,w,82,c)+label(x+w/2,y+33,title,c==="plain"?"ink":c,20)+label(x+w/2,y+62,detail,"muted",16);
}
function arrow(d,active=false){
 return `<path d="${d}" class="edge${active?" used live":""}"/>`;
}
const graph=$("#graph"),initialGraph=graph.innerHTML;
function renderScene(){
 const i=index,j=variant,[f,a,b,t,note,key,value,data]=steps[i];
 const output={svg:initialGraph.slice(0,initialGraph.indexOf("</defs>")+7)};
 const edge=(path,on)=>output.svg+=arrow(path,on);
 const node=(x,y,w,name,text,on,style="plain")=>output.svg+=box(x,y,w,name,text,on?"green":style);
 const cap=(x,y,text,col="muted",sz=16)=>output.svg+=label(x,y,text,col,sz,"start");
 const panel=(x,y,w,h)=>output.svg+=rect(x,y,w,h,"plain",15);
 const band=(left,right,bad=false)=>{output.svg+=rect(32,431,856,70,bad?"red":"blue");cap(57,474,left,bad?"red":"blue",19);output.svg+=label(858,474,right,"ink",18,"end")};
 const top=(a,b)=>{cap(35,38,a,"blue",18);output.svg+=label(883,38,b,"muted",16,"end")};
 lesson.draw({i,j,edge,node,cap,panel,band,top,output});
 const d=output.svg;
 graph.innerHTML=d;graph.setAttribute("aria-label",t+" · "+value);return data;
}
function render(){
 const [file,from,to,title,note,key,value]=steps[index];
 const data=renderScene();
 $("#title").textContent=title;
 $("#note").textContent=note;
 $("#variable").textContent=key;
 $("#value").textContent=Array.isArray(value)?value.join(" / "):String(value);
 $("#records").textContent=JSON.stringify(data,null,2);
 $("#records").scrollTop=0;
 $("#count").textContent=(index+1)+" / "+steps.length;
 $(".meter div").style.width=(index+1)/steps.length*100+"%";
 $("#prev").disabled=!index;
 $("#next").disabled=index===steps.length-1;
 $("#play").textContent=timer?"Ⅱ 暂停播放":$("#next").disabled?"▶ 再播放":"▶ 播放流程";
 $("#total").textContent=(index+1)+" STEPS";
 $("#log").textContent=steps.slice(0,index+1).map(([f,a,b,t],j)=>(j+1)+"  "+f+".py:"+a+"   "+t).join("\n");
 $("#log").scrollTop=$("#log").scrollHeight;
 source(steps[index]);
}
