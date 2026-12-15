const codeLinks=[
  "https://github.com/Liu567MAY/How-Agentic-Companion/tree/17abf10699732f72fa358b03ad67584cac2206f4/travel_assistant",
  "https://github.com/Liu567MAY/How-Agentic-Companion/tree/38f5535272de456f9dc7bf4f548dc917cae286f4/travel_assistant",
  "https://github.com/Liu567MAY/How-Agentic-Companion/tree/5231c3f4a72ffefef3b5cc10e7963284093d003f/travel_assistant",
  "https://github.com/Liu567MAY/How-Agentic-Companion/tree/3c3b86cb20c65ecdad17b3c6b4bd275f9d7dc2a0/travel_assistant",
  "https://github.com/Liu567MAY/How-Agentic-Companion/tree/25e115a77fdadee9adc0c4e5b7f9a1db10c876ba/travel_assistant",
  "https://github.com/Liu567MAY/How-Agentic-Companion/tree/chapter-04/travel_assistant/"
];
function selectSection(){
 const key=Object.hasOwn(lessons,location.hash.slice(1))?location.hash.slice(1):"sources";
 lesson=lessons[key];
 ({chapterSource,changes,scenes,N}=lesson);
 for(const a of document.querySelectorAll(".stage,#compact a")) {
  if(a.hash==="#"+key)a.setAttribute("aria-current","page");
  else a.removeAttribute("aria-current");
 }
 $(".guide").href="https://github.com/Liu567MAY/How-Agentic-Companion/blob/main/docs/chapter04.md#"+key;
 document.querySelectorAll(".guide")[1].href=codeLinks[N-1];
 $("#section").textContent=lesson.title;
 $("#files").replaceChildren();
 $(".scenarios").replaceChildren();
 $(".runtime").scrollTop=0;
 $("#history summary span").textContent="JSON · 当前数据";
 for(const name of Object.keys(changes).sort())$("#files").add(new Option(name+".py",name));
 $("#files").onchange=()=>{source(steps[index]);$("#code").scrollTop=0};
 $("#compare").onclick=()=>{
  pause();comparing=!comparing;
  if(comparing)$("#files").value=changes[steps[index][0]]?steps[index][0]:"practice";
  render();if(comparing)$("#code").scrollTop=0;
 };
 Object.keys(scenes).forEach((key,i)=>{
  const btn=document.createElement("button");btn.textContent=key;$(".scenarios").append(btn);
  btn.onclick=()=>{variant=i;steps=scenes[key];comparing=false;
   for(const b of $(".scenarios").children)b.setAttribute("aria-pressed",btn===b);
   move(0)};
 });
 $(".scenarios button").click();

}
window.addEventListener("hashchange",selectSection);
selectSection();
