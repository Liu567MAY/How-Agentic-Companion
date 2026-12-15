// 3.3 输入预算与内容选择 · 当前小节的源码快照与演示
const budgetLesson = (()=>{
const chapterSource={
  "context": [
    "\"\"\"从完整历史生成一次输入；保留当前轮、有效约束和完整工具交互。\"\"\"",
    "import copy",
    "import json",
    "",
    "import tiktoken",
    "",
    "",
    "class ContextBudgetExceeded(ValueError):",
    "    pass",
    "",
    "",
    "class TaskState:",
    "    def __init__(self):",
    "        self.values = {}",
    "",
    "    def confirm(self, field, value, source):",
    "        # 只由用户确认入口调用；工具正文不经过这里。",
    "        self.values[field] = {\"value\": value, \"source\": source}",
    "",
    "    def message(self):",
    "        return {\"role\": \"user\", \"content\": (",
    "            \"以下是用户已明确确认的当前约束，同一字段以此替代较早要求；\"",
    "            \"未列出的要求仍按原任务。\\n\" + json.dumps(self.values, ensure_ascii=False)",
    "        )}",
    "",
    "",
    "def split_turns(messages):",
    "    \"\"\"以用户消息分轮；一轮中的工具请求和结果不得被拆开。\"\"\"",
    "    system, turns, pending = [], [], set()",
    "    for message in messages:",
    "        role = message[\"role\"]",
    "        if role == \"system\":",
    "            if turns:",
    "                raise ValueError(\"系统消息应位于开头\")",
    "            system.append(message)",
    "            continue",
    "        if role == \"user\":",
    "            if pending:",
    "                raise ValueError(\"上一轮仍有未配对的工具请求\")",
    "            turns.append([])",
    "        if not turns:",
    "            raise ValueError(\"交互必须从用户消息开始\")",
    "        if role == \"tool\":",
    "            call_id = message.get(\"tool_call_id\")",
    "            if call_id not in pending:",
    "                raise ValueError(\"工具结果没有对应的请求\")",
    "            pending.remove(call_id)",
    "        else:",
    "            if pending:",
    "                raise ValueError(\"工具请求尚未取得全部结果\")",
    "            calls = message.get(\"tool_calls\") or []",
    "            ids = [call[\"id\"] for call in calls]",
    "            if len(ids) != len(set(ids)) or any(not isinstance(i, str) or not i for i in ids):",
    "                raise ValueError(\"调用标识缺失或重复\")",
    "            pending.update(ids)",
    "        turns[-1].append(message)",
    "    if pending:",
    "        raise ValueError(\"工具请求尚未取得全部结果\")",
    "    return system, turns",
    "",
    "",
    "class ContextBuilder:",
    "    def __init__(self, state, max_tokens=12000, reserve_tokens=3000):",
    "        if not 0 <= reserve_tokens < max_tokens:",
    "            raise ValueError(\"预留量必须小于总预算\")",
    "        self.state = state",
    "        self.limit = max_tokens - reserve_tokens",
    "        self.encoding = tiktoken.get_encoding(\"cl100k_base\")",
    "",
    "    def estimate(self, messages, tools):",
    "        # 统一参考口径，包含工具定义；不是远端模型的精确 token 数。",
    "        text = json.dumps({\"messages\": messages, \"tools\": tools}, ensure_ascii=False)",
    "        return len(self.encoding.encode(text, disallowed_special=()))",
    "",
    "    def build(self, messages, tools):",
    "        system, turns = split_turns(messages)",
    "        if not turns:",
    "            raise ValueError(\"缺少当前用户任务\")",
    "        state = [self.state.message()] if self.state.values else []",
    "        required = system + state + turns[-1]",
    "        if self.estimate(required, tools) > self.limit:",
    "            raise ContextBudgetExceeded(\"当前任务、约束与新结果已超预算，停止提交。\")",
    "        selected = []",
    "        for turn in reversed(turns[:-1]):",
    "            candidate = turn",
    "            trial = system + candidate + selected + state + turns[-1]",
    "            if self.estimate(trial, tools) > self.limit:",
    "                break",
    "            selected = candidate + selected",
    "        view = copy.deepcopy(system + selected + state + turns[-1])",
    "        return view, {\"estimated_tokens\": self.estimate(view, tools),",
    "                      \"input_limit\": self.limit, \"history_messages\": len(messages),",
    "                      \"input_messages\": len(view)}"
  ]
};

const thresholds=[266,678,1090,1502,1914,2326];

function selection(){
 const rounds=thresholds.filter(n=>n<=limit).length-1;
 return {rounds,stopped:rounds<0,input_limit:limit,history_messages:22,
  estimated_tokens:thresholds[rounds]??null,input_messages:rounds<0?0:3+rounds*4};
}
function lessonSteps(){
 const other=variant!==0;
 const {rounds,stopped,estimated_tokens}=selection();
 return other?[
 ["context",70,73,"同一份 JSON","紧凑写法与缩进写法解析为同一个对象。下方是独立文本的分词结果。","紧凑文本","25 字符"],
 ["context",70,73,"增加排版空白","只改变缩进与换行，用 cl100k_base 对照两份文本。字符数不能直接当 token 数。","紧凑 / 缩进","11 / 18 token"],
 ["context",70,73,"请求还包含工具","实际组装时，estimate 同时序列化 messages 和 tools。聊天模板还可能引入角色和结束标记。","估算范围","messages + tools"]]:[
 ["context",63,68,"先为输出留空间","拖动上方滑块。这里固定预留 1,500，滑块控制扣除预留之后可用的输入额度。","总量 − 预留",(limit+1500)+" − 1500 = "+limit],
 ["context",79,82,stopped?"必选内容放不下":"先放不可丢的内容","系统要求、两项确认状态和当前任务，加上工具定义，合计估算 266 token。","必选",266],
 ...(stopped?[["context",81,82,"停止提交","不能通过截掉当前要求来凑预算。将滑块提高到 266 或以上再看。","ContextBudgetExceeded","未请求模型"]]:[
 ["context",83,89,"从最近一轮向前尝试","五轮构造的旧交互相同。每轮保留完整工具结果，把整轮加入试算，放不下就停。","保留旧轮",rounds+" / 5"],
 ["context",90,93,"查看最终视图","历史里的旧资料仍完整。滑动预算可观察整轮进出，消息条数每次变化 4 条。","估算 / 限额",estimated_tokens+" / "+limit]])];
}
function renderScene(){
 const i=index,other=variant!==0;
 let d=initialGraph.slice(0,initialGraph.indexOf("</defs>")+7);
 let data={};
 const title=(left,right)=>label(38,46,left,"ink",23,"start")+label(880,45,right,"muted",16,"end");
 const row=(y,values,accent)=>values.map((v,j)=>label([72,411,596,780][j],y,v,j===0?"muted":accent,18,j===0?"start":"middle")).join("");
 if(lesson==="budget"&&!other){
  const s=selection(),n=s.rounds;
  data=s;
  d+=title("让旧消息按整轮进出","本地样例 · cl100k_base");
  d+=rect(40,76,840,392);
  d+=label(75,119,"输入额度","muted",17,"start")+label(845,120,limit+" token","blue",22,"end");
  const pos=x=>78+760*x/Math.max(2350,limit);
  d+=rect(78,151,760,52,"plain",4);
  thresholds.forEach((end,j)=>{
   let start=j?thresholds[j-1]:0;
   const on=j<=n && (i>=2||j===0&&i>=1);
   const color=on?(j===0?"blue":"green"):j===0&&s.stopped?"red":"plain";
   d+=rect(pos(start),151,pos(end)-pos(start)-2,52,color,4)+label((pos(end)+pos(start))/2,183,j?"轮 "+(6-j):"必选",on?"ink":"muted",16);
  });
  d+='<path d="M'+pos(limit)+' 134v85" stroke="#cf222e" stroke-width="3"/>';
  d+=label(78,246,"最近一轮优先，每轮 4 条消息","muted",16,"start")+label(842,246,"限额标记 ↑","red",15,"end");
  const readout=i===0?["22","—","—"]:s.stopped?["22","停止","—"]:i===1?["22","3","266"]:["22",s.input_messages,s.estimated_tokens];
  ["完整历史","输入消息","估算 token"].forEach((name,j)=>{d+=label(190+270*j,321,name,"muted")+label(190+270*j,371,readout[j],j===0?"ink":s.stopped?"red":"green",34)});
  d+=label(460,431,s.stopped?"必选内容至少需要 266 token":n===5?"已纳入全部五轮旧交互":"再纳入一轮需要 "+thresholds[n+1]+" token","muted");
 }else if(lesson==="budget"){
  d+=title("相同数据，两种排版","单独编码 · cl100k_base");
  const variants=[['{"km":3,"return":"16:00"}'],['{','  "km": 3,','  "return": "16:00"','}']];
  variants.forEach((lines,j)=>{
   const x=42+430*j;
   d+=rect(x,94,402,305,i>=1&&j?"blue":"plain")+label(x+28,140,j?"缩进 JSON":"紧凑 JSON","muted",18,"start");
   lines.forEach((line,k)=>d+=label(x+32,198+33*k,line,"ink",19,"start"));
   d+=label(x+201,366,j?"34 字符 · 18 token":"25 字符 · 11 token","blue",22);
  });
  d+=label(460,463,i===2?"请求估算还要加入消息外壳和工具定义":"解析结果相同，空白也会影响切分","muted");
  data={compact:variants[0][0],pretty:variants[1].join("\n"),tokens:[11,18]};
 }
 graph.innerHTML=d;
 graph.setAttribute("aria-label",sections[lesson][1]+" · "+steps[i][3]);
 return data;
}

return {chapterSource, lessonSteps, renderScene};
})();
