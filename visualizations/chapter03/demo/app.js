"use strict";
// 3.1 源码快照，保留原文件行号，支持直接打开本地页面。
const snapshot = {
  "context": [
    [1, "\"\"\"第 3.1 节教学重建：沿用上游的分轮检查，暂时保留所有轮次。\"\"\""],
    [2, "import copy"],
    [3, ""],
    [4, ""],
    [5, "def split_turns(messages):"],
    [6, "    \"\"\"以用户消息分轮；一轮中的工具请求和结果不得被拆开。\"\"\""],
    [7, "    system, turns, pending = [], [], set()"],
    [8, "    for message in messages:"],
    [9, "        role = message[\"role\"]"],
    [10, "        if role == \"system\":"],
    [11, "            if turns:"],
    [12, "                raise ValueError(\"系统消息应位于开头\")"],
    [13, "            system.append(message)"],
    [14, "            continue"],
    [15, "        if role == \"user\":"],
    [16, "            if pending:"],
    [17, "                raise ValueError(\"上一轮仍有未配对的工具请求\")"],
    [18, "            turns.append([])"],
    [19, "        if not turns:"],
    [20, "            raise ValueError(\"交互必须从用户消息开始\")"],
    [21, "        if role == \"tool\":"],
    [22, "            call_id = message.get(\"tool_call_id\")"],
    [23, "            if call_id not in pending:"],
    [24, "                raise ValueError(\"工具结果没有对应的请求\")"],
    [25, "            pending.remove(call_id)"],
    [26, "        else:"],
    [27, "            if pending:"],
    [28, "                raise ValueError(\"工具请求尚未取得全部结果\")"],
    [29, "            calls = message.get(\"tool_calls\") or []"],
    [30, "            ids = [call[\"id\"] for call in calls]"],
    [31, "            if len(ids) != len(set(ids)) or any(not isinstance(i, str) or not i for i in ids):"],
    [32, "                raise ValueError(\"调用标识缺失或重复\")"],
    [33, "            pending.update(ids)"],
    [34, "        turns[-1].append(message)"],
    [35, "    if pending:"],
    [36, "        raise ValueError(\"工具请求尚未取得全部结果\")"],
    [37, "    return system, turns"],
    [38, ""],
    [39, ""],
    [40, "class ContextBuilder:"],
    [41, "    def build(self, messages, tools):"],
    [42, "        system, turns = split_turns(messages)"],
    [43, "        if not turns:"],
    [44, "            raise ValueError(\"缺少当前用户任务\")"],
    [45, ""],
    [46, "        # 只给模型一份独立的输入视图，循环继续向原始历史追加消息。"],
    [47, "        view = copy.deepcopy(system + [message for turn in turns for message in turn])"],
    [48, "        return view, {"],
    [49, "            \"history_messages\": len(messages),"],
    [50, "            \"input_messages\": len(view),"],
    [51, "            \"tool_definitions\": len(tools),"],
    [52, "        }"]
  ],
  "main": [
    [47, "    if args.maps:"],
    [48, "        system = (\"你是旅行规划助手。先搜索地点，用 POI ID 查询详情，核对入口后再按坐标规划步行路线。\""],
    [49, "                  \"核对业务状态、距离和时间单位，区分估计与承诺。不要编造路线数据。\""],
    [50, "                  \"写入前读取行程版本，保存后回读。\")"],
    [51, "    else:"],
    [52, "        from tavily import TavilyClient"],
    [53, "        search_client = TavilyClient(api_key=config[\"TAVILY_API_KEY\"])"],
    [54, "    messages = [{\"role\": \"system\", \"content\": system}, {\"role\": \"user\", \"content\": task}]"],
    [55, ""],
    [56, "    output.mkdir(parents=True)"],
    [57, "    print(\"本次输出目录：\", output)"],
    [58, "    try:"],
    [59, "        answer = asyncio.run(run_agent("]
  ],
  "harness": [
    [54, "        yield registry, hint"],
    [55, ""],
    [56, ""],
    [57, "async def run_agent(messages, config, search_client, output, *, mcp=False, maps=False, skill=False, discovery=False):"],
    [58, "    async with assemble("],
    [59, "        search_client, output, mcp=mcp, maps=maps, skill=skill, discovery=discovery,"],
    [60, "    ) as (registry, hint):"],
    [61, "        if hint:"],
    [62, "            messages[0][\"content\"] += \"\\n\" + hint"],
    [63, ""],
    [64, "        builder = ContextBuilder()"],
    [65, ""],
    [66, "        def model(current):"],
    [67, "            tools = registry.definitions()"],
    [68, "            view, diagnostics = builder.build(current, tools)"],
    [69, "            request = {\"messages\": view, \"tools\": tools}"],
    [70, "            with (output / \"requests.jsonl\").open(\"a\", encoding=\"utf-8\") as stream:"],
    [71, "                stream.write(json.dumps(request, ensure_ascii=False) + \"\\n\")"],
    [72, "            with (output / \"diagnostics.jsonl\").open(\"a\", encoding=\"utf-8\") as stream:"],
    [73, "                stream.write(json.dumps(diagnostics, ensure_ascii=False) + \"\\n\")"],
    [74, "            reply, usage = call_model(view, config, tools)"],
    [75, "            with (output / \"usage.jsonl\").open(\"a\", encoding=\"utf-8\") as stream:"],
    [76, "                stream.write(json.dumps(usage, ensure_ascii=False) + \"\\n\")"],
    [77, "            return reply"],
    [78, ""],
    [79, "        # 同步循环在工作线程等待结果，让事件循环继续处理 MCP 请求。"],
    [80, "        return await asyncio.to_thread("],
    [81, "            agent_loop, messages, model, registry.execute, 20 if maps else 10,"],
    [82, "        )"]
  ],
  "travel_tools": [
    [6, "def read_document(name):"],
    [7, "    if not isinstance(name, str) or not name.strip():"],
    [8, "        raise ValueError(\"name 必须是非空的相对文件路径\")"],
    [9, "    relative = Path(name)"],
    [10, "    base = (ROOT / \"documents\").resolve()"],
    [11, "    path = (base / relative).resolve()"],
    [12, "    if relative.is_absolute() or relative.drive or not path.is_relative_to(base):"],
    [13, "        raise ValueError(\"只允许读取资料目录内的文件\")"],
    [14, "    if not path.is_file():"],
    [15, "        raise ValueError(\"文件不存在或路径不是文件\")"],
    [16, "    return {"],
    [17, "        \"ok\": True,"],
    [18, "        \"name\": path.relative_to(base).as_posix(),"],
    [19, "        \"text\": path.read_text(encoding=\"utf-8\"),"],
    [20, "    }"]
  ],
  "loop": [
    [1, "\"\"\"沿用第一章的行动循环；插件不改变这里的调用顺序。\"\"\""],
    [2, ""],
    [3, "def agent_loop(messages, model, run_tool, max_calls=6):"],
    [4, "    for _ in range(max_calls):"],
    [5, "        reply = model(messages)"],
    [6, "        messages.append(reply)"],
    [7, "        calls = reply.get(\"tool_calls\") or []"],
    [8, "        if not calls:"],
    [9, "            return reply.get(\"content\") or \"\""],
    [10, "        for call in calls:"],
    [11, "            result = run_tool(call)"],
    [12, "            messages.append({"],
    [13, "                \"role\": \"tool\", \"tool_call_id\": call[\"id\"], \"content\": result,"],
    [14, "            })"],
    [15, "    raise RuntimeError(\"已达到模型调用上限\")"]
  ],
  "previous": [
    [63, "        def model(current):"],
    [64, "            tools = registry.definitions()"],
    [65, "            with (output / \"requests.jsonl\").open(\"a\", encoding=\"utf-8\") as stream:"],
    [66, "                stream.write(json.dumps({\"messages\": current, \"tools\": tools}, ensure_ascii=False) + \"\\n\")"],
    [67, "            reply, usage = call_model(current, config, tools)"]
  ]
};
function highlight(line) {
  const escaped = line.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
  return escaped.replace(/#[^\n]*|"[^"]*"|\b(?:for|from|import|if|else|elif|return|def|class|in|not|and|or|is|raise|try|except|as|with|finally|True|False|None|nonlocal)\b|\b\w+(?=\()/g, token=>{
    const tag = token.startsWith("#")?"s":token.startsWith('"')?"u":/^(for|from|import|if|else|elif|return|def|class|in|not|and|or|is|raise|try|except|as|with|finally|True|False|None|nonlocal)$/.test(token)?"b":"q";
    return "<"+tag+">"+token+"</"+tag+">";
  });
}
const $=selector=>document.querySelector(selector);
const initial=[{role:"system",content:"你是旅行规划助手。"}, {role:"user",content:"读取 A.md，告诉我每天最多步行多远。"}];
const call={id:"read-a",type:"function",function:{name:"read_document",arguments:'{"name":"A.md"}'}};
const result={ok:true,name:"A.md",text:"每天步行不超过 8 公里，长距离移动优先使用公共交通。"};
const historyRows=[...initial,{role:"assistant",tool_calls:[call]},
  {role:"tool",tool_call_id:call.id,content:JSON.stringify(result)},
  {role:"assistant",content:"每天步行不超过 8 公里。"}];
const tools=["search_web","read_plan","save_plan","read_document"];
// 每步分别保留完整历史、已组装视图和最近一次发送的消息数。
const common=[
  ["memory","","main",54,54,2,0,0,"先看磁盘和历史","A.md 写着步行上限，用户只给了文件名。此时历史中有系统要求和用户任务。"],
  ["build","collect","context",42,48,2,2,0,"第一次组装","按用户消息分轮，复制出独立的 view。工具定义单独提供，文件内容仍然在磁盘上。"],
  ["request","send","harness",67,74,2,2,2,"第一次发送","模型收到 2 条消息和 4 个工具定义。它知道怎样读取文件，还不知道步行上限。"],
  ["model","infer","loop",5,6,3,2,2,"模型请求读取 A.md","回复中的 read-a 已追加到历史。右侧仍保留第一次发出的请求。"],
  ["decision","decide","loop",7,10,3,2,2,"检查工具请求","tool_calls 中有一项。循环把请求交给登记表，并保留编号 read-a。"],
  ["read","invoke","travel_tools",16,20,3,2,2,"读到正文","程序拿到了 8 公里。先看 result，再看 messages 的最后一条，它还是读取请求。"]
];
const normal=[
  ["memory","return","loop",12,14,4,2,2,"把结果写回历史","tool_call_id 与 read-a 配对。历史增加到 4 条，第一次发出的 2 条消息保持原样。"],
  ["build","collect","context",40,52,4,4,2,"第二次组装","读取请求与结果通过配对检查。新 view 包含 4 条消息，此时尚未发送。"],
  ["request","send","harness",67,74,4,4,4,"第二次发送","本次请求带上工具正文。现在模型才有依据回答步行上限。"],
  ["model","infer","loop",5,6,5,4,4,"模型返回答案","回答追加到历史，成为第 5 条消息。生成它的请求中仍然只有 4 条。"],
  ["decision","decide","loop",7,8,5,4,4,"再检查一次","这次没有工具请求，循环走向返回分支。"],
  ["answer","finish","loop",8,9,5,4,4,"返回回答","比较完整历史和最后一次请求。相差的那一条，正是模型刚生成的回答。"]
];
const missing=[
  ["memory","","loop",12,14,3,2,2,"模拟漏掉回填","故意跳过高亮的 append。文件已读到，但历史中只有请求，没有编号 read-a 的结果。"],
  ["build","collect","context",35,36,3,0,2,"组装被拦截","pending 里还留着 read-a。split_turns 抛出异常，没有生成新视图，也没有发出第二次请求。"]
];
let steps,index=0,timer=null,comparing=false,broken=false;

function source(step){
  const [file,from,to]=lesson?step:step.slice(2,5);
  const lines=lesson?{[file]:lessons[lesson].chapterSource[file].map((t,i)=>[i+1,t])}:snapshot;
  const pane=$("#code");
  $("#file").textContent=comparing?"harness.py · 第二章 → 第三章":file+".py"+(lesson?"":" · 3.1 快照");
  $("#line").textContent=comparing?"3.1":"L"+from+"–"+to;
  $("#compare").textContent=comparing?"跟随执行":"对比第二章";
  $("#compare").setAttribute("aria-pressed",comparing);
  const line=(n,text,cls)=>'<pre class="'+cls+'"><em>'+n+'</em><span>'+highlight(text)+'</span></pre>';
  if(comparing){
    pane.innerHTML="<h4>第二章 · 传入当前历史</h4>"+snapshot.previous.map(([n,t])=>line(n,t,"old")).join("")+
      "<h4>第三章 · 先组装，再发送</h4>"+snapshot.harness.filter(([n])=>n>=64 && n<=74).map(([n,t])=>line(n,t,"new")).join("");
    pane.scrollTop=0;
    return;
  }
  pane.innerHTML=lines[file].map(([n,t])=>line(n,t,n>=from&&n<=to?(broken && index>=6?"failed":"hit"):"")).join("");
  const hit=pane.querySelector(".hit,.failed");
  pane.scrollTop+=hit.getBoundingClientRect().top-pane.getBoundingClientRect().top-pane.clientHeight*.32;
}
function list(id,n){
  const labels=["system   旅行助手","user       询问步行上限","assistant   请求 read-a","tool       每天 ≤ 8 公里","assistant   给出回答"];
  $(id+" .list").innerHTML='<text x="133" y="30">'+(n?n+" 条消息":"尚未发送")+'</text>'+
    labels.slice(0,5).map((text,i)=>'<text x="20" y="'+(59+28*i)+'" class="entry '+(i>=n?"empty":i===3?"evidence":"")+'">'+(i<n?text:"·  ·  ·")+'</text>').join("");
}
function render(){
  if(lesson)return renderLesson();
  const s=steps[index];
  const [node,path,,,,n,v,sent,title,note]=s;
  const failed=broken&&index===7;
  const skipped=broken&&index>=6;
  document.querySelectorAll(".node").forEach(el=>{
    el.classList.toggle("active",el.id===node);
    el.classList.toggle("bad",el.id===node&&skipped);
  });
  document.querySelectorAll("#graph path[id]").forEach(el=>el.setAttribute("class",el.id===path?"edge used live":""));
  const canvas=$(".canvas");
  if(canvas.scrollWidth>canvas.clientWidth){
    const focus=$(".node.active").getBoundingClientRect();
    canvas.scrollLeft+=focus.left+focus.width/2-canvas.getBoundingClientRect().left-canvas.clientWidth/2;
  }
  list("#memory",n);list("#request",sent);
  $("#builder-label").textContent=failed?"缺少 read-a 的结果":v?"view · "+v+" 条消息":"等待组装";
  $("#diagnosis").textContent=failed?"停止发送":n>=4?"read-a 已配对":n===3?"read-a 等待结果":"";
  $("#read-label").textContent=index>=5?"result · 8 公里":"等待请求";
  $("#write-label").textContent=skipped?"漏写":"回填";
  $("#known").textContent=sent===4?"已看到 8 公里":"未见文件正文";
  $("#answer-label").textContent=node==="answer"?"每天最多走 8 公里":"返回回答";
  $("#title").textContent=title;$("#note").textContent=note;
  $("#variable").textContent=failed?"pending":index===5?"result.text":"历史 / 已发送";
  $("#value").textContent=failed?'{"read-a"}':index===5?"每天步行不超过 8 公里":n+" 条 / "+sent+" 条";
  const sets={messages:historyRows.slice(0,n),view:v?historyRows.slice(0,v):null,
    request:sent?{messages:historyRows.slice(0,sent),tools:tools.map(name=>({type:"function",function:{name}}))}:null};
  const records=$("#records");
  const field=$("#inspect").value;
  const text=JSON.stringify(sets[field],null,2);
  if(records.textContent!==text){
    records.textContent=text;
    records.scrollTop=field==="request"?0:records.scrollHeight;
  }
  $("#count").textContent=(index+1)+" / "+steps.length;
  $(".meter div").style.width=(index+1)/steps.length*100+"%";
  $("#prev").disabled=!index;$("#next").disabled=index===steps.length-1;
  $("#play").textContent=timer?"Ⅱ 暂停播放":$("#next").disabled?"▶ 再播放":"▶ 播放流程";
  $("#total").textContent=(index+1)+" STEPS";
  $("#log").textContent=steps.slice(0,index+1).map((r,i)=>(i+1)+"  "+r[2]+".py:"+r[3]+"   "+r[8]).join("\n");
  $("#log").scrollTop=$("#log").scrollHeight;
  source(s);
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
$("#compare").onclick=()=>{comparing=!comparing;move(index)};
$("#inspect").onchange=render;
$("#history").ontoggle=()=>{if($("#history").open)$("#records").scrollTop=$("#records").scrollHeight};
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
const lessons = {
  state: stateLesson,
  budget: budgetLesson,
  recover: recoverLesson,
  cache: cacheLesson,
  evaluate: evaluateLesson,
  summary: summaryLesson,
};
const sections = {
 state:["3.2","上下文内容与任务状态",["用户确认","资料中的建议"]],
 budget:["3.3","输入预算与内容选择",["输入预算","排版与计数"]],
 recover:["3.4","上下文压缩与恢复",["正常回读","归档缺失","原文变化"]],
 cache:["3.5","缓存与计算复用",["KV 缓存","跨请求前缀"]],
 evaluate:["3.6","上下文设计与评价",["本地核对","教材实验"]],
 summary:["3.7","本章小结",["完整流程","预算不足"]]
};
let lesson="",variant=0,limit=900;
const graph=$("#graph"), initialGraph=graph.innerHTML;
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
function renderLesson(){
 const [file,from,to,title,note,key,value]=steps[index];
 const data=lessons[lesson].renderScene();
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
function selectSection(){
 const id=location.hash.slice(1);
 $(".runtime").scrollTop=0;
 lesson=Object.hasOwn(sections,id)?id:"";
 const section=sections[lesson]||["3.1","上下文与系统状态",["正常回填","漏掉回填"]];
 document.querySelectorAll(".stage,#compact a").forEach(a=>a.toggleAttribute("aria-current",a.hash==="#"+(lesson||"context")));
 $(".guide").href="https://github.com/Liu567MAY/How-Agentic-Companion/blob/main/docs/chapter03.md#"+(lesson||"context");
 $("#section").textContent=section[0]+" · "+section[1];
 $("#compare").hidden=!!lesson;
 $("#inspect").hidden=!!lesson;
 $("#history summary span").textContent=lesson?"JSON · 当前数据":"JSON · 模拟节选";
 $("#history").open=true;
 if(!lesson){
  graph.innerHTML=initialGraph;
  graph.setAttribute("aria-label","历史经过组装生成请求，工具结果回填后重新组装");
  $("#inspect").value="messages";
 }
 const group=$(".scenarios");
 group.replaceChildren();
 section[2].forEach((name,j)=>{
  const button=document.createElement("button");
  button.textContent=name;
  group.append(button);
  button.onclick=()=>{
   variant=j;
   broken=!lesson&&j===1;
   comparing=false;
   for(const b of group.children)b.setAttribute("aria-pressed",b===button);
   $("#budget-panel").hidden=lesson!=="budget"||j!==0;
   steps=lesson?lessons[lesson].lessonSteps():common.concat(broken?missing:normal);
   move(0);
  };
 });
 group.firstElementChild.click();
}
$("#limit").oninput=e=>{
 if(lesson!=="budget")return;
 limit=Number(e.target.value);
 $("#limit-value").textContent=limit;
 steps=lessons[lesson].lessonSteps();
 move(steps.length-1);
};
window.addEventListener("hashchange",selectSection);
selectSection();
