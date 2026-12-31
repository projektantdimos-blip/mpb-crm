/* Личные подсказки после успешной отправки. Отправка и повторная проверка не создают задач. */
(function(){
  "use strict";
  const pending=new Map(), latest=new Map();
  let activeThread="";
  const eligible=()=>window.MPBC?.me?.name==="Кристина";
  const fmt=d=>d.split("-").reverse().join(".");
  const day=n=>addDays(todayISO(),n);

  function chat(id){
    activeThread=id||"";
    const slot=document.getElementById("chatQuote"), box=pending.get(id)||null;
    if(slot && slot.firstElementChild!==box)slot.replaceChildren(...(box?[box]:[]));
  }
  function mount(ctx){
    const box=document.createElement("section");
    box.className="quote-step";
    box.setAttribute("aria-label","Следующий шаг");
    box.textContent="ИИ проверяет сообщение…";
    box.dismiss=()=>{
      if(pending.get(ctx.threadId)===box)pending.delete(ctx.threadId);
      box.remove();
    };
    if(ctx.host){
      ctx.host.querySelector(".quote-step")?.dismiss();
      ctx.host.querySelector("form")?.before(box);
    }else{
      pending.set(ctx.threadId,box);
      if(activeThread===ctx.threadId)chat(activeThread);
    }
    return box;
  }
  document.addEventListener("DOMContentLoaded",()=>window.MPBC?.on("logout",()=>{
    latest.clear();
    pending.clear();
    document.querySelectorAll(".quote-step").forEach(box=>box.dismiss?.());
  }),{once:true});

  function notice(box,text){
    const label=document.createElement("small"),close=document.createElement("button");
    label.textContent=text;
    close.type="button";close.textContent="Закрыть";close.onclick=box.dismiss;
    box.replaceChildren(label,close);
    return label;
  }
  function button(box,label,handler){
    const el=document.createElement("button");
    el.type="button";el.textContent=label;el.onclick=handler;
    box.append(el);
  }
  function finish(box,text,revision){
    const label=notice(box,text);
    if(!revision){setTimeout(box.dismiss,4200);return;}
    const timer=setTimeout(box.dismiss,8500);
    button(box,"Отменить оценку",async ev=>{
      clearTimeout(timer);
      ev.target.disabled=true;
      try{
        await MPBC.call("/steps/undo",{body:{revision}});
        label.textContent="Оценка исключена из обучения. Сохранённые напоминания не изменились.";
        setTimeout(box.dismiss,4000);
      }catch(e){label.textContent=String(e.message||e);}
    });
  }

  function suggest(ctx,box,analysis){
    const options=analysis.options;
    if(!options.length){
      if(!ctx.replay){box.dismiss();return;}
      notice(box,analysis.reason||"Дополнительное напоминание не требуется.");
      if(analysis.learningId)button(box,"Добавить своё действие",()=>{
        options.push({key:"none",title:"Своё действие",action:"",date:day(1),dateWhy:"Укажите срок"});
        suggest(ctx,box,analysis);box.querySelector(".qs-action").focus();
      });
      return;
    }
    box.innerHTML='<header><strong></strong><button type="button" class="qs-close" aria-label="Закрыть без оценки" title="Закрыть без оценки">×</button></header>'+
      '<label class="qs-type">Что проверить<select></select></label><small class="qs-why"></small>'+
      '<label>Следующее действие<textarea class="qs-action" rows="2" maxlength="260"></textarea></label>'+
      '<div class="qs-days"><button type="button" data-recommended></button><button type="button" data-days="1">Завтра</button><button type="button" data-days="3">Через 3 дня</button><button type="button" data-days="7">Через неделю</button><button type="button" data-custom>Своя дата</button><button type="button" class="qs-reject" title="Запомнить отказ для такой формулировки">Не предлагать</button></div>'+
      '<div class="qs-date" hidden><input aria-label="Дата контакта" type="date"><button type="button" data-save>Сохранить</button></div>'+
      '<small role="status"></small>';
    const el=s=>box.querySelector(s),type=el("select"),action=el(".qs-action"),date=el("[type=date]"),status=el("[role=status]");
    const selected=()=>options[type.selectedIndex]||options[0];
    el(".qs-close").onclick=box.dismiss;
    el(".qs-type").hidden=options.length<2;
    el(".qs-reject").hidden=!analysis.learningId||!options[0].action;
    options.forEach(o=>type.add(new Option(o.title,o.key)));
    const source=ctx.replay?(ctx.text||ctx.files.map(f=>f.name).join(", ")).replace(/\s+/g," ").trim():"";
    const excerpt=source?"«"+source.slice(0,84)+(source.length>84?"…":"")+"»":"";
    function fill(){
      const opt=selected();
      el("strong").textContent="Следующий шаг · "+opt.title;
      el(".qs-why").textContent=[excerpt,analysis.kind==="review"?analysis.reason:"",opt.why,opt.dateWhy].filter(Boolean).join(" · ");
      action.value=opt.action;
      date.min=todayISO();date.value=opt.date;
      el("[data-recommended]").textContent="Напомнить · "+fmt(opt.date);
      status.textContent="";
    }
    type.onchange=fill;fill();
    let saving=false;
    const lock=value=>{
      saving=value;
      box.querySelectorAll("button,input,textarea,select").forEach(ctrl=>ctrl.disabled=value);
    };
    async function vote(value,opt,title="",days=0){
      if(!analysis.learningId)return null;
      const res=await MPBC.call("/steps/feedback",{body:{learningId:analysis.learningId,selected:opt.key,value,action:title,days}});
      return res.revision;
    }
    el(".qs-reject").onclick=async()=>{
      if(saving||!eligible())return;
      lock(true);
      try{
        const rev=await vote("dismissed",selected());
        finish(box,"Отказ учтён для этой формулировки.",rev);
      }catch(e){lock(false);status.textContent=String(e.message||e);}
    };
    el("[data-custom]").onclick=()=>{el(".qs-date").hidden=false;date.focus();};
    async function save(d){
      if(saving||!eligible())return;
      const title=action.value.trim(), opt=selected();
      if(!title||!d||d<todayISO()){status.textContent="Укажите действие и дату не раньше сегодняшней.";return;}
      const days=Math.round((Date.parse(d)-Date.parse(todayISO()))/86400000);
      const changed=opt!==options[0]||title!==opt.action||d!==opt.date;
      const tm=d===todayISO()?new Date().toTimeString().slice(0,5):"10:00";
      const fire=d===todayISO()?Math.floor(Date.now()/1000)+60:Math.floor(new Date(d+"T"+tm).getTime()/1000);
      const client=String(ctx.name||ctx.phone||"").trim();
      const label=client.slice(0,Math.min(96,296-title.length));
      lock(true);status.textContent="Сохраняю…";
      try{
        await MPBC.call("/reminders",{body:{title:[label,title].filter(Boolean).join(" · "),d,tm,fire_ts:fire,task_label:client.slice(0,120)}});
      }catch(e){
        lock(false);status.textContent="Не удалось сохранить. "+String(e.message||e);return;
      }
      let rev, note="";
      try{
        rev=await vote(changed?"changed":"accepted",opt,title,days);
        if(rev)note=changed?" · ИИ учёл правку":" · Выбор учтён";
      }catch{note=" · Оценка не записана";}
      finish(box,"Сохранено в «Моих задачах» · "+fmt(d)+" · "+title+note,rev);
    }
    box.querySelectorAll("[data-days]").forEach(b=>b.onclick=()=>save(day(+b.dataset.days)));
    el("[data-save]").onclick=()=>save(date.value);
    el("[data-recommended]").onclick=()=>save(selected().date);
    if(ctx.host?.isConnected)box.scrollIntoView({block:"nearest"});
  }

  async function inspect(ctx){
    const source=/^(mail|tg|max|avito):.+$/.exec(ctx.threadId||"")?.[1];
    if(!source||ctx.team||ctx.response?.ok===false||ctx.response?.file===false&&ctx.files?.length)return;
    const slot=ctx.host||ctx.threadId,token={};
    latest.set(slot,token);
    let box;
    try{
      if(document.readyState==="loading")await new Promise(r=>document.addEventListener("DOMContentLoaded",r,{once:true}));
      if(window.MPBC?.ready&&!MPBC.me)await MPBC.ready;
      if(latest.get(slot)!==token||!eligible()||ctx.host&&!ctx.host.isConnected)return;
      box=mount(ctx);
      const files=(ctx.files||[]).slice(0,24).map(f=>String(f.name||"").slice(0,200));
      const analysis=await MPBC.call("/steps/predict",{body:{source,thread:ctx.threadId,text:(ctx.text||"").slice(0,7600),
        files,lead:Number(ctx.lead?.row)||0,known:!!ctx.explicit,replay:ctx.replay||0}});
      if(latest.get(slot)===token&&eligible())suggest(ctx,box,analysis);
    }catch(e){
      if(box&&latest.get(slot)===token){
        notice(box,"Не удалось проверить следующий шаг. Повторите проверку без отправки.");
        button(box,"Повторить проверку",()=>inspect(ctx));
      }
    }finally{
      if(latest.get(slot)===token)latest.delete(slot);
    }
  }
  window.QuoteFollowup={chat,inspect};
})();
