/* Личный контроль внешних обращений. Вызов только для открытого диалога Кристины. */
(()=>{
"use strict";
const views=new WeakMap();
const fmt=s=>s.split("-").reverse().join(".");
const today=()=>new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,10);
function reset(host){
  if(!host)return;
  views.delete(host);
  host.replaceChildren();
}
async function refresh(host,thread,rows,force=false){
  if(!host)return;
  if(window.MPBC?.ready&&!MPBC.me){
    const waiting={};
    views.set(host,waiting);
    await MPBC.ready;
    if(views.get(host)!==waiting||!host.isConnected)return;
  }
  if(!/^(mail|tg|max|avito):.+/.test(thread)||window.MPBC?.me?.name!=="Кристина"||!rows?.length){
    reset(host);return;
  }
  const last=rows.at(-1),key=[thread,last.id,last.files?.length,rows.length].join("|");
  const old=views.get(host);
  if(!force&&old?.key===key)return;
  const token={key,thread};
  views.set(host,token);
  if(old?.thread!==thread)host.replaceChildren();
  const valid=()=>host.isConnected&&views.get(host)===token&&window.MPBC?.me?.name==="Кристина";
  try{
    const {item}=await MPBC.call("/steps/inbox",{body:{thread}});
    if(!valid())return;
    if(!item){host.replaceChildren();return;}
    if(!force&&old?.editing&&old?.mid===item.mid&&old?.kind===item.key&&!item.reminder){
      old.key=key;views.set(host,old);return;
    }
    token.mid=item.mid;token.kind=item.key;
    const close=!!item.reminder;
    const box=document.createElement("section");
    box.className="request-box";
    box.setAttribute("aria-label","Контроль обращения заказчика");
    box.innerHTML='<header><strong></strong><span>Кристина · Мои задачи</span></header>'+
      '<div class="rq-title"></div><small class="rq-meta"></small><small class="rq-warn"></small>'+
      '<details><summary></summary><p></p></details>'+
      '<div class="rq-edit" hidden><label>Что сделать<textarea rows="2" maxlength="240"></textarea></label><label>Срок<input type="date"></label></div>'+
      '<div class="rq-buttons"><button type="button" class="rq-save"></button><button type="button" class="rq-change">Изменить</button><button type="button" class="rq-skip"></button></div>'+
      '<small role="status"></small>';
    const el=s=>box.querySelector(s),action=el("textarea"),day=el("input"),save=el(".rq-save"),skip=el(".rq-skip"),change=el(".rq-change"),status=el("[role=status]");
    el("strong").textContent=close?"ИИ · Похоже, вы ответили заказчику":"ИИ · Просьба заказчика";
    el(".rq-title").textContent=item.action;
    el(".rq-meta").textContent=[item.personalized?"Учтён ваш выбор":"",close?"Проверьте отправку, прежде чем закрыть напоминание":(item.date===today()?"Сегодня":fmt(item.date))+" · "+item.why,item.contracts].filter(Boolean).join(" · ");
    el(".rq-warn").textContent=item.previous||"";
    el("summary").textContent=close?"Просьба и ответ":"Показать просьбу";
    el("p").textContent=item.text+(item.evidence?"\n\nОтвет · "+item.evidence:"");
    save.textContent=close?"Закрыть напоминание":"Создать напоминание";
    skip.textContent=close?"Оставить открытым":"Пропустить";
    day.min=today();day.value=item.date;action.value=item.action;
    change.hidden=close;
    change.onclick=()=>{
      token.editing=!token.editing;
      el(".rq-edit").hidden=!token.editing;
      el(".rq-title").hidden=el(".rq-meta").hidden=token.editing;
      change.textContent=token.editing?"Отменить правку":"Изменить";
      if(token.editing)action.focus();
      else{day.value=item.date;action.value=item.action;status.textContent="";}
    };
    async function decide(op){
      if(!valid()||token.busy)return;
      if(op==="create"&&(!action.value.trim()||!day.value||day.value<today())){status.textContent="Укажите действие и дату не раньше сегодняшней.";return;}
      token.busy=true;
      const controls=box.querySelectorAll("button,input,textarea");
      controls.forEach(b=>b.disabled=true);
      try{
        const body={thread,mid:item.mid,key:item.key,op,reminder:item.reminder||0};
        if(op==="create")Object.assign(body,{action:action.value.trim(),day:day.value});
        const res=await MPBC.call("/steps/inbox/decision",{body});
        if(!valid())return;
        const feedback={create:"Напоминание Кристины сохранено в «Моих задачах» · "+fmt(day.value),skip:"Просьба пропущена",close:"Напоминание закрыто",keep:"Напоминание осталось открытым"};
        box.setAttribute("role","status");box.replaceChildren(document.createTextNode(feedback[op]+(op==="create"?(res.learned?" · Выбор учтён":" · Оценка не записана"):"")));
        setTimeout(()=>{if(valid())refresh(host,thread,rows,true)},1500);
      }catch(err){
        if(!valid())return;
        token.busy=false;controls.forEach(b=>b.disabled=false);status.textContent=String(err.message||err);
      }
    }
    save.onclick=()=>decide(close?"close":"create");
    skip.onclick=()=>decide(close?"keep":"skip");
    host.replaceChildren(box);
  }catch(e){
    if(valid()){reset(host);console.warn("Не удалось проверить входящую просьбу",String(e.message||e));}
  }
}
window.MPBC?.on("logout",()=>document.querySelectorAll(".client-requests").forEach(reset));
window.ClientRequest={refresh,reset};
})();
