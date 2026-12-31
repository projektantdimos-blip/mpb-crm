/* Представления писем и навигация раздела «Переписка». */
(function(){
  "use strict";
  const paths={
    plus:'M5 12h14M12 5v14', pencil:'M14 5l5 5M4 20l5-1L21 7a2 2 0 0 0-5-5L4 14z',
    search:'M18 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M16 16l5 5',
    menu:'M4 6h16M4 12h16M4 18h16',down:'M6 9l6 6 6-6',
    more:'M5 12h.2M12 12h.2M19 12h.2', reply:'M10 5l-7 6 7 6M4 11h9c6 0 8 4 8 8',
    back:'M20 12H4m7-7-7 7 7 7',close:'M6 6l12 12M6 18 18 6',
    mail:'M3 5h18v14H3z M3 6l9 7 9-7',chat:'M4 4h16v13H9l-5 4z',
    spark:'M10 3l2.2 6.8L19 12l-6.8 2.2L10 21l-2.2-6.8L1 12l6.8-2.2L10 3z M19 2v6 M16 5h6 M20 17v4 M18 19h4',
    panel:'M3 4h18v16H3zM14 4v16',
    case:'M3 7h18v13H3zM9 7V4h6v3M3 12c6 2 12 2 18 0',
    read:'M3 9l9-6 9 6v11H3V9z M3 9l9 6 9-6',photo:'M3 7h4l2-3h6l2 3h4v13H3z M16 13a4 4 0 1 1-8 0 4 4 0 0 1 8 0'
  };
  function icon(id){
    return '<svg class="mv-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="'+(id==='more'?4:1.75)+'" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[id]+'"/></svg>';
  }
  const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  function pref(k,d){try{return localStorage.getItem("mpb:mail:"+k)||d;}catch{return d;}}
  function store(k,v){try{localStorage.setItem("mpb:mail:"+k,v);}catch{}}
  const begin=/^(?:-{2,}\s*(?:original message|исходное сообщение|пересылаемое сообщение|forwarded message)|begin forwarded message:|on .+ wrote:|.{1,190}\b(?:wrote):$|.{1,190}\s(?:написал(?:а|\(а\))?|пишет):\s*$|от кого:|(?:from|от):\s*.+@|\d{1,2}[./]\d{1,2}[./]\d{2,4},?\s+\d{1,2}:\d{2}.*:\s*$)/i;
  const sign=/^(?:с уважением(?:[,\s.!]|$)|с наилучшими пожеланиями|best regards|kind regards|regards|отправлено (?:из|с) |sent (?:from|using) |--$)/i;
  // Строки с ответами между цитатами остаются на своих местах.
  function parts(text){
    const lines=String(text||"").replace(/\r\n?/g,"\n").split("\n"), blocks=[];
    let kind="body",quoted=false;
    for(let i=0;i<lines.length;i++){
      const line=lines[i],s=line.trim(),next=lines[i+1]?.trim()||"";
      if(!quoted&&(begin.test(s)||(/^(?:_{4,}|-{4,})$/.test(s)&&begin.test(next)))){
        let j=i+1;
        if(/^(?:_{4,}|-{4,})$/.test(s))j++;
        while(j<lines.length&&!lines[j].trim())j++;
        kind="quote";quoted=!lines[j]?.trim().startsWith(">");
      }else if(!quoted){
        if(s.startsWith(">"))kind="quote";
        else if(s){
          if(kind==="quote")kind="body";
          if(sign.test(s)&&blocks.some(b=>b.kind==="body"&&b.text.trim()))kind="signature";
        }
      }
      if(blocks.at(-1)?.kind!==kind)blocks.push({kind,text:""});
      blocks.at(-1).text+=line+"\n";
    }
    const result=blocks.map(b=>({...b,text:b.text.trim()})).filter(b=>b.text);
    if(!result.some(b=>b.kind==="body"))return [{kind:"body",text:lines.join("\n").trim()}];
    return result;
  }
  function main(text){return parts(text).filter(b=>b.kind==="body").map(b=>b.text).join("\n\n");}
  const opened=new Set();
  function fold(key,title,content,cls){
    return '<details class="'+cls+'" data-block="'+key+'"'+(opened.has(key)?" open":"")+'><summary>'+icon("down")+esc(title)+'</summary>'+content+'</details>';
  }
  function initials(name){
    const words=String(name||"").replace(/^(?:ООО|ИП|ПАО|АО|ОАО|ЗАО|БЦ)\s+/i,"").match(/[а-яёa-z0-9]+/gi)||[];
    return words.slice(0,2).map(w=>w[0]).join("").toUpperCase()||"?";
  }
  function author(m,t){
    if(m.direction==="out")return "МПБ";
    return (m.sender||t.title||t.peer||"Заказчик").replace(/<[^<>]+@[^<>]+>/g,"").trim().replace(/^"|"$/g,"").trim()||t.title||t.peer||"Заказчик";
  }
  function render(m,t,parent,files,actions,stamp){
    const out=m.direction==="out", name=author(m,t),reply=parent&&parent.id!==m.id;
    const topic=m.subject?.trim(), partsList=parts(m.text);
    const heading=topic&&(!reply||!/^re\s*:/i.test(topic))?'<div class="mv-topic">'+esc(topic)+'</div>':"";
    const blocks=partsList.map((b,i)=>b.kind==="body"?'<div class="mv-body">'+esc(b.text)+'</div>':
        fold(m.id+"-"+i,b.kind==="signature"?"Подпись":"Цитата из переписки",'<div class="mv-old">'+esc(b.text)+'</div>',"mv-fold")).join("");
    const context=reply?fold(m.id+"-reply","В ответ на письмо · "+author(parent,t),
      '<div class="mv-old">'+(parent.subject?'<b>'+esc(parent.subject)+'</b><br>':"")+esc(main(parent.text))+'</div>',"mv-fold mv-ref"):"";
    const meta='<div class="mv-meta"><strong>'+esc(name)+'</strong><time>'+esc(stamp)+'</time></div>';
    const details=heading+blocks+
      (files?'<div class="mv-files">'+files+'</div>':"")+context+
      '<div class="mv-actions">'+(out?'':'<button type="button" class="rep" data-rep="'+m.id+'">'+icon("reply")+'Ответить</button>')+actions+'</div>';
    return '<article class="cm letter '+(out?'out':'in')+'" data-letter="'+m.id+'">'+meta+details+'</article>';
  }
  function bind(wrap){
    wrap.addEventListener("toggle",e=>{
      const key=e.target.dataset.block;
      if(key && e.target.isConnected){if(e.target.open)opened.add(key);else opened.delete(key);}
    },true);
    const nav=document.getElementById("topnav");
    if(!nav||document.getElementById("mvNav"))return;
    const toggle=document.createElement("button");
    toggle.type="button";toggle.id="mvNav";toggle.innerHTML=icon("menu")+'<span>Свернуть меню</span>';
    nav.before(toggle);
    function layout(open){
      document.body.classList.toggle("mv-wide",open);
      toggle.setAttribute("aria-expanded",String(open));
      toggle.title=open?"Свернуть меню":"Развернуть меню";toggle.setAttribute("aria-label",toggle.title);
    }
    function titles(){
      nav.querySelectorAll("button[data-goto]").forEach(b=>{
        const text=b.querySelector("span:not(.nav-badge):not(.chat-badge)")?.textContent?.trim();
        if(text&&!b.title)b.title=text;
      });
    }
    titles();new MutationObserver(titles).observe(nav,{childList:true});
    layout(pref("nav","small")==="wide");
    toggle.onclick=()=>{const open=!document.body.classList.contains("mv-wide");store("nav",open?"wide":"small");layout(open);};
  }
  window.MPBMailView={icon,bind,render,main,initials};
})();
