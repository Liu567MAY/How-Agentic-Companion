// 3.5 缓存与计算复用 · 当前小节的源码快照与演示
const cacheLesson = (()=>{
const chapterSource={
  "cache_demo": [
    "\"\"\"3.5 的小型数值对照。只计算一个注意力头，不测真实模型延迟。\"\"\"",
    "from math import exp, isclose, sqrt",
    "",
    "import tiktoken",
    "",
    "",
    "def attention(query, cache):",
    "    scores = [sum(q * k for q, k in zip(query, key)) / sqrt(len(query))",
    "              for key, value in cache]",
    "    peak = max(scores)",
    "    weights = [exp(score - peak) for score in scores]",
    "    return sum(w * value for w, (_, value) in zip(weights, cache)) / sum(weights)",
    "",
    "",
    "def compare_kv():",
    "    # 每个位置给定一对 (K, V)。固定新增位置的 Q、K、V，对比两种计算路径。",
    "    prefix = [((1, 0), 2), ((0, 1), 4), ((1, 1), 6)]",
    "    new_pair = ((2, 1), 8)",
    "    query = (1, 2)",
    "    full = attention(query, prefix + [new_pair])",
    "    cache = prefix.copy()",
    "    cache.append(new_pair)",
    "    reused = attention(query, cache)",
    "    stale = attention(query, cache[:-1])",
    "    assert isclose(full, reused) and not isclose(full, stale)",
    "    return {\"full\": full, \"reused\": reused, \"missing_new_kv\": stale}",
    "",
    "",
    "def common_prefix(left, right):",
    "    for i, (a, b) in enumerate(zip(left, right)):",
    "        if a != b:",
    "            return i",
    "    return min(len(left), len(right))",
    "",
    "",
    "def compare_prefix():",
    "    encoding = tiktoken.get_encoding(\"cl100k_base\")",
    "    stable = \"杭州两日游。资料仅作依据，保留返程约束。\\n\" * 8",
    "    layouts = {\"代号在前\": \"代号 {code}\\n\" + stable,",
    "               \"资料在前\": stable + \"代号 {code}\\n\"}",
    "    for name, template in layouts.items():",
    "        a, b = [encoding.encode(template.format(code=x)) for x in (\"A\", \"B\")]",
    "        yield name, common_prefix(a, b), len(a), len(b)",
    "",
    "",
    "if __name__ == \"__main__\":",
    "    print(compare_kv())",
    "    for name, common, first, second in compare_prefix():",
    "        print(name, \"共同前缀\", common, \"两次输入长度\", first, second)"
  ]
};


function lessonSteps(){
 const other=variant!==0;
 return other?[
 ["cache_demo",36,41,"只交换字段位置","比较两次请求，唯一变化是代号 A 变成 B。两种布局都使用同一段旅行资料。","两次输入","204 / 204 token"],
 ["cache_demo",29,33,"从第一个 token 开始比较","遇到第一个不同的位置就停止。即使后面再次相同，也不计入连续共同前缀。","代号在前","2 / 204"],
 ["cache_demo",41,43,"把稳定资料放在前面","共同前缀增长到 202。这里只计算连续相同的 token，无法据此断言服务端实际命中。","资料在前","202 / 204"]]:[
 ["cache_demo",15,19,"准备三个历史位置","用一个简化的注意力头观察 K、V。固定下一位置的查询向量，两条路径处理相同的数据。","Q",[1,2]],
 ["cache_demo",20,23,"追加新位置","完整路径读取四对数据。复用路径保留旧的三对 K、V，再追加第四对。新 Q 仍要与全部可见 K 计算得分。","可见位置",4],
 ["cache_demo",7,12,"对比加权结果","两条路径的输入相同，所以加权结果相同。这里演示单头计算，不包含模型的投影、位置编码和计时。","完整 / 复用","6.55724 / 6.55724"],
 ["cache_demo",23,25,"反例：漏掉新位置","少传一对 K、V，结果变为 4.87189。这是检查输入是否一致的负对照。","漏项结果",4.87189]];
}
function renderScene(){
 const i=index,other=variant!==0;
 let d=initialGraph.slice(0,initialGraph.indexOf("</defs>")+7);
 let data={};
 const title=(left,right)=>label(38,46,left,"ink",23,"start")+label(880,45,right,"muted",16,"end");
 const row=(y,values,accent)=>values.map((v,j)=>label([72,411,596,780][j],y,v,j===0?"muted":accent,18,j===0?"start":"middle")).join("");
 if(lesson==="cache"&&!other){
  d+=title("一个新查询，需要多少对 K、V？","单头数值示例 · 固定 Q = (1, 2)");
  ["全量输入","复用旧值","漏掉新值"].forEach((t,j)=>{
   const y=114+j*113;
   d+=label(47,y+33,t,"ink",18,"start");
   for(let k=0;k<4;k++){
    if(k===3&&i===0){d+=rect(171+k*120,y-9,104,76)+label(223+k*120,y+35,"待追加","muted",16);continue}
    const missing=k===3&&j===2;
    const col=missing?"red":j===1&&k<3?"green":k===3?"blue":"plain";
    d+=rect(171+k*120,y-9,104,76,col)+label(223+k*120,y+20,missing?"缺失":"K "+["(1,0)","(0,1)","(1,1)","(2,1)"][k],"ink",16)+label(223+k*120,y+48,missing?"—":"V = "+(k+1)*2,"muted",16);
   }
   d+=label(774,y+34,i<(j===2?3:2)?"待计算":j===2?"4.87189":"6.55724",i<2?"muted":j===2?"red":"green",22);
  });
  d+=label(460,481,"绿色为复用位置，蓝色为新增位置。新 Q 仍需读取全部可见位置。","muted",17);
  data={Q:[1,2],K:[[1,0],[0,1],[1,1],[2,1]],V:[2,4,6,8],output:i>=2?6.55724:null};
 }else if(lesson==="cache"){
  d+=title("第一处变化在哪里？","代号 A → B · 每次 204 token");
  [2,202].forEach((length,j)=>{
   const y=97+184*j;
   d+=label(56,y,j?"资料在前":"代号在前","ink",20,"start")+label(859,y,length+" / 204 相同","green",19,"end");
   for(let k=0;k<2;k++){
    d+=label(69,y+49+k*54,k?"B":"A","muted");
    d+=rect(100,y+24+k*54,748,35,"plain",5)+rect(100,y+24+k*54,748*length/204,35,"green",3);
   }
  });
  d+=label(460,478,"绿色表示共同前缀长度。服务端命中量需查看实际返回。","muted",17);
  data={encoding:"cl100k_base",common_prefix:[2,202],server_hits:null};
 }
 graph.innerHTML=d;
 graph.setAttribute("aria-label",sections[lesson][1]+" · "+steps[i][3]);
 return data;
}

return {chapterSource, lessonSteps, renderScene};
})();
