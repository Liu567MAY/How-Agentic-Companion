import { createRuntime } from './runtime.js';

// 只追踪一次读取，消息内容按教学需要节选。
const trace = [
  ['system', '先读取指定资料，再按偏好与约束搜索。'],
  ['user', '读取 A.md 和 B.md，安排杭州两日游。'],
  ['assistant', 'call_01 → read_document({"name":"A.md"})'],
  ['tool', 'tool_call_id: call_01 · A.md · 每天步行不超过 8 公里'],
  ['assistant', '已读到每天步行不超过 8 公里的偏好。']
];
const steps = [
  {title:'准备消息', description:'这次只追踪 A.md 的一次读取。任务里虽然提到了文件名，正文仍在磁盘上。', node:'input', event:'USER_INPUT_RECEIVED', start:172,end:182,line:175,symbol:'main()', variable:'messages',value:'[system, user]', packet:'2 条消息',count:2},
  {title:'第一次模型调用', description:'消息和工具说明一起发出。模型现在知道可以请求读取文件。', node:'model',event:'LLM_REQUEST_STARTED',start:104,end:110,line:107,symbol:'call_model()',variable:'payload.tools',value:'read_document  ·  search_web',packet:'工具说明',count:2},
  {title:'模型请求读取 A.md', description:'模型的回复已追加到消息列表。call_01 是本次模拟为这条请求分配的 ID。',node:'decision',event:'TOOL_CALL_DETECTED',start:156,end:169,line:160,symbol:'agent_loop()',variable:'reply.tool_calls[0]',value:'call_01 → read_document({"name":"A.md"})',packet:'call_01',count:3},
  {title:'工具读到了正文',description:'程序已经拿到文件内容。看下方的消息列表，此时仍然只有 3 条。',node:'tool',event:'TOOL_EXECUTION_STARTED',start:24,end:35,line:35,symbol:'read_document()',variable:'工具返回值 · 正文节选',value:'A.md → “每天步行不超过 8 公里，长距离移动优先使用公共交通。”',packet:'A.md',count:3},
  {title:'把工具结果写回消息',description:'新增的 tool 消息用 call_01 对应上面的读取请求。正文现在已经准备好，可以随下一轮请求发出。',node:'messages',event:'TOOL_RESULT_RETURNED',start:156,end:169,line:167,symbol:'agent_loop()',variable:'messages[3]',value:'role: tool   ·   tool_call_id: call_01   ·   content: 文件读取结果',packet:'工具结果',count:4},
  {title:'模型收到 A.md 的内容',description:'同一个模型函数再次被调用。这次输入有 4 条消息，模型可以依据步行偏好作答。',node:'model',event:'LLM_REQUEST_AGAIN',start:156,end:169,line:158,symbol:'agent_loop()',variable:'model(messages)',value:'[system, user, assistant, tool] → 模型',packet:'4 条消息',count:4},
  {title:'预测下一步',description:'模拟回复里没有新的工具请求。读一下右侧条件：接下来会再次执行工具，还是返回文本？点下一步揭晓。',node:'decision',event:'SECOND_RESPONSE_CHECKED',start:156,end:169,line:161,symbol:'agent_loop()',variable:'calls',value:'[]',packet:'calls = []',count:5},
  {title:'返回回复，结束循环',description:'空列表满足 if not calls，循环返回回复文本。这条简化轨迹到此结束。',node:'result',event:'LLM_FINAL_RESPONSE',start:156,end:169,line:162,symbol:'agent_loop()',variable:'return reply.get("content")',value:trace[4][1],packet:'回复文本',count:5}
];
const $ = selector => document.querySelector(selector);
const runtime = createRuntime($('#runtime'), () => {});
let position = 0;
let lines = [];
let timer = null;
const escape = text => text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
function display(){
  const step=steps[position];
  $('#step-count').textContent=String(position+1).padStart(2,'0')+' / '+String(steps.length).padStart(2,'0');
  $('#step-title').textContent=step.title;
  $('#step-description').textContent=step.description;
  $('#source-symbol').textContent=step.symbol;
  $('#variable').textContent=step.variable;
  $('#value').textContent=step.value;
  $('#message-count').textContent=step.count+' 条';
  const added=position===0 ? 0 : steps[position-1].count;
  $('#history').replaceChildren(...trace.slice(0,step.count).map(([role,excerpt],index)=>{
    const row=document.createElement('li');
    if(index>=added) row.className='new-message';
    const label=document.createElement('code');
    label.textContent=role;
    row.append(label,document.createTextNode(excerpt));
    return row;
  }));
  $('#prev').disabled=position===0;
  $('#next').disabled=position===steps.length-1;
  runtime.update(0,step.node,false,step.node);
  requestAnimationFrame(()=>runtime.animateEvent(step.event,step.packet));
  if(!lines.length){$('#code').textContent='源码加载失败，请在项目目录中打开此页面。';return;}
  $('#code').innerHTML=lines.slice(step.start-1,step.end).map((text,i)=>{
    const n=step.start+i;
    return '<div class="code-line'+(n===step.line?' active':'')+'"><span class="line-no">'+n+'</span><span>'+escape(text)+'</span></div>';
  }).join('');
  const active=$('#code .active');
  if(active){const view=$('#code'), row=active.getBoundingClientRect(), box=view.getBoundingClientRect();if(row.top<box.top)view.scrollTop-=box.top-row.top;else if(row.bottom>box.bottom)view.scrollTop+=row.bottom-box.bottom;}
}
function stopPlayback(){
  if(timer !== null){clearInterval(timer); timer=null;}
  $('#play').textContent=position===steps.length-1?'▶ 重新播放':'▶ 播放流程';
}
$('#prev').addEventListener('click',()=>{stopPlayback();if(position>0){position--;display();}stopPlayback();});
$('#next').addEventListener('click',()=>{stopPlayback();if(position<steps.length-1){position++;display();}stopPlayback();});
$('#reset').addEventListener('click',()=>{stopPlayback();position=0;display();stopPlayback();});
$('#play').addEventListener('click',()=>{
  if(timer !== null){stopPlayback();return;}
  if(position===steps.length-1){position=0;display();}
  $('#play').textContent='Ⅱ 暂停播放';
  timer=setInterval(()=>{
    if(position<steps.length-1){position++;display();}
    if(position===steps.length-1)stopPlayback();
  },3600);
});
try{
  const response=await fetch('../../../travel_assistant/main.py');
  if(!response.ok)throw new Error('Unable to load source');
  lines=(await response.text()).replace(/\r\n/g,'\n').split('\n');
}catch(error){console.error(error);}
display();
