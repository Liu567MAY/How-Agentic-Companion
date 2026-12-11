const NS = 'http://www.w3.org/2000/svg';
const make = (tag, attrs = {}) => {
  const element = document.createElementNS(NS, tag);
  for (const [key, value] of Object.entries(attrs)) element.setAttribute(key, value);
  return element;
};

// The same SVG nodes are kept throughout replay and step changes.
const nodes = {
  input:    { title:'用户任务', sub:'预设 TASK', source:'input', x:70, y:28, w:180, h:64 },
  messages: { title:'messages', sub:'累积消息与工具结果', source:'messages', x:70, y:160, w:180, h:68, dashed:true },
  model:    { title:'大模型', sub:'读取消息 · 生成响应', source:'model', x:340, y:155, w:190, h:76 },
  decision: { title:'需要调用工具？', sub:'检查模型响应', source:'decision', x:335, y:278, w:200, h:86, diamond:true },
  tool:     { title:'执行工具', sub:'运行工具 · 获取结果', source:'tool', x:340, y:425, w:190, h:68 },
  result:   { title:'返回回答', sub:'循环结束', source:'result', x:600, y:289, w:145, h:64, pill:true },
};
const paths = {
  input_messages: { d:'M 160 92 V 160', target:'messages' },
  messages_model: { d:'M 250 194 H 340', target:'model' },
  model_decision: { d:'M 435 231 V 278', target:'decision' },
  decision_tool: { d:'M 435 364 V 425', target:'tool' },
  tool_messages: { d:'M 340 459 H 35 V 194 H 70', target:'messages', dashed:true },
  decision_result: { d:'M 535 321 H 600', target:'result' },
};
const eventPaths = {
  USER_INPUT_RECEIVED:'input_messages',
  LLM_REQUEST_STARTED:'messages_model',
  TOOL_CALL_DETECTED:'model_decision',
  TOOL_EXECUTION_STARTED:'decision_tool',
  TOOL_RESULT_RETURNED:'tool_messages',
  LLM_REQUEST_AGAIN:'messages_model',
  SECOND_RESPONSE_CHECKED:'model_decision',
  LLM_FINAL_RESPONSE:'decision_result',
};

export function createRuntime(container, onSelect) {
  const svg = make('svg', { viewBox:'0 0 770 520', role:'group', 'aria-label':'Agent 循环：输入进入消息，模型判断是否调用工具；工具结果回写消息并重新请求模型，或返回最终回答。' });
  svg.classList.add('runtime-svg');
  const style = make('style');
  style.textContent = `
    .runtime-svg{display:block;width:100%;height:auto;overflow:visible;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","Microsoft YaHei",sans-serif}
    .rt-edge{fill:none;stroke:#8c959f;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
    .rt-edge.return{stroke-dasharray:7 5}
    .rt-node{cursor:pointer;transition:opacity .25s}.rt-edge{transition:opacity .25s}.rt-box{fill:#fff;stroke:#afb8c1;stroke-width:1.5;transition:fill .2s,stroke .2s}
    .rt-node:hover .rt-box{stroke:#57606a}.rt-node:focus-visible{outline:none}.rt-node:focus-visible .rt-box{stroke:#0969da;stroke-width:3}
    .rt-node.active .rt-box{fill:#dafbe1;stroke:#1f883d;stroke-width:2.5}
    .rt-node text{fill:#1f2328;text-anchor:middle;pointer-events:none}.rt-node .title{font-size:17px;font-weight:600}.rt-node .sub{fill:#59636e;font-size:13px}
    .rt-label{fill:#57606a;font-size:13px}.rt-event-edge{fill:none;stroke:#1f883d;stroke-width:3;stroke-linecap:round;stroke-linejoin:round;pointer-events:none}.rt-signal{fill:#1f883d;pointer-events:none}
    @media(prefers-reduced-motion:reduce){.rt-box,.rt-node,.rt-edge{transition:none}}
  `;
  svg.append(style);
  const defs = make('defs');
  const arrow = make('marker', { id:'runtime-arrow', viewBox:'0 0 10 10', refX:'9', refY:'5', markerWidth:'7', markerHeight:'7', orient:'auto' });
  arrow.append(make('path', { d:'M0 0 L10 5 L0 10Z', fill:'#8c959f' }));
  defs.append(arrow); svg.append(defs);
  const edgeLayer = make('g', { 'aria-hidden':'true' }), nodeLayer = make('g');
  svg.append(edgeLayer, nodeLayer);
  const edges = {}, elements = {};
  for (const [id, value] of Object.entries(paths)) {
    const path = make('path', { class:'rt-edge'+(value.dashed?' return':''), d:value.d, 'marker-end':'url(#runtime-arrow)' });
    edgeLayer.append(path); edges[id] = path;
  }
  for (const [id, def] of Object.entries(nodes)) {
    const group = make('g', { class:'rt-node', transform:`translate(${def.x} ${def.y})`, 'aria-label':`${def.title}：${def.sub}`, 'aria-pressed':'false' });
    const shape = def.diamond
      ? make('polygon', { class:'rt-box', points:`${def.w/2},0 ${def.w},${def.h/2} ${def.w/2},${def.h} 0,${def.h/2}` })
      : make('rect', { class:'rt-box', width:def.w, height:def.h, rx:def.pill?32:6, ...(def.dashed?{'stroke-dasharray':'6 4'}:{}) });
    const title = make('text', { class:'title', x:def.w/2, y:def.h/2-4 }); title.textContent=def.title;
    const sub = make('text', { class:'sub', x:def.w/2, y:def.h/2+17 }); sub.textContent=def.sub;
    group.append(shape,title,sub);
    function select(){ lastClicked=id; onSelect(def.source, undefined, id); }


    nodeLayer.append(group); elements[id]=group;
  }
  const labels = make('g', { 'aria-hidden':'true' });
  for (const [value,x,y] of [['是',448,392],['否',560,312],['工具结果写回 messages',58,344]]) {
    const label=make('text',{class:'rt-label',x,y});label.textContent=value;labels.append(label);
  }
  svg.append(labels);
  const eventLine=make('path',{class:'rt-event-edge',visibility:'hidden'}), signal=make('circle',{class:'rt-signal',r:5,visibility:'hidden'});
  const packet=make('text',{class:'rt-packet',visibility:'hidden','aria-hidden':'true'});
  svg.append(eventLine,signal,packet);container.replaceChildren(svg);
  let lastClicked=null, signalFrame=0, signalToken=0, replayToken=0;
  function highlight(id) {
    for(const [node,element] of Object.entries(elements)){
      const selected=node===id;element.classList.toggle('active',selected);element.setAttribute('aria-pressed',String(selected));
    }
  }
  function cancelSignal(){signalToken++;cancelAnimationFrame(signalFrame);eventLine.setAttribute('visibility','hidden');signal.setAttribute('visibility','hidden');packet.setAttribute('visibility','hidden');}
  function update(_chapter,active,replay=false,physicalNode=null) {
    cancelSignal();
    const token=++replayToken;
    for(const element of Object.values(elements))element.style.opacity='1';
    for(const element of Object.values(edges))element.style.opacity='1';
    labels.style.opacity='1';
    const selection=physicalNode && nodes[physicalNode]?.source===active ? physicalNode : lastClicked && nodes[lastClicked].source===active ? lastClicked : nodes[active] ? active : 'input';
    lastClicked=null;highlight(selection);
    if(!replay)return;
    const sequence=['input','messages','model','decision','tool','result'];
    for(const element of Object.values(elements))element.style.opacity='0';
    for(const element of Object.values(edges))element.style.opacity='0';
    labels.style.opacity='0';
    const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
    sequence.forEach((id,index)=>setTimeout(()=>{if(token===replayToken)elements[id].style.opacity='1';},reduced?0:index*110));
    const edgeSequence=['input_messages','messages_model','model_decision','decision_tool','tool_messages','decision_result'];
    edgeSequence.forEach((id,index)=>setTimeout(()=>{if(token===replayToken)edges[id].style.opacity='1';},reduced?0:(index+1)*110));
    setTimeout(()=>{if(token===replayToken)labels.style.opacity='1';},reduced?0:sequence.length*110);
  }
  function animateEvent(name,caption) {
    const id=eventPaths[name]; if(!id)return;
    cancelSignal();const token=signalToken,path=edges[id],length=path.getTotalLength(),start=performance.now();
    const duration=matchMedia('(prefers-reduced-motion: reduce)').matches?0:900;
    eventLine.setAttribute('d',paths[id].d);eventLine.setAttribute('visibility','visible');signal.setAttribute('visibility','visible');packet.textContent=caption;packet.setAttribute('visibility','visible');
    function tick(now){
      if(token!==signalToken)return;
      const t=duration?Math.min(1,(now-start)/duration):1,point=path.getPointAtLength(length*t);
      packet.setAttribute('x',point.x+9);packet.setAttribute('y',point.y-9);signal.setAttribute('cx',point.x);signal.setAttribute('cy',point.y);
      if(t<1)signalFrame=requestAnimationFrame(tick);
      else {highlight(paths[id].target);setTimeout(()=>{if(token===signalToken){eventLine.setAttribute('visibility','hidden');signal.setAttribute('visibility','hidden');packet.setAttribute('visibility','hidden');}},350);}
    }
    signalFrame=requestAnimationFrame(tick);
  }
  return { update, animateEvent };
}
