/* МПБ. Состояние из /notifications/bell, отметку «прочитано» открытие не меняет. */
(() => {
  "use strict";
  const C=window.MPBC;
  C.actionBell=true;
  const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const paths={
    close:"M6 6l12 12M6 18 18 6", refresh:"M20 5v6h-6m6 0a8 8 0 1 0-2 7",
    time:"M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l3 2",
    late:"M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v6m0 4h.01",
    pay:"M4 5h16q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V7q0-2 2-2zM2 10h20M6 15h4",
    quote:"M5 3h10l4 4v14H5zM14 3v5h5M9 12h6m-6 4h4",
    lead:"M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 20a8 6 0 0 1 11-5m4-1v6m-3-3h6",
    task:"M5 4h14v17H5zM9 4V2h6v2M8 13l3 3 5-6", review:"M4 12l5 5L20 6",
    return:"M9 4 3 10l6 6M3 10h10q7 0 7 9", mention:"M3 4h18v13H9l-6 4zM7 9h10m-10 4h6",
    down:"M6 9l6 6 6-6", arrow:"M5 12h14m-5-5 5 5-5 5",
    sun:"M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 1v2m0 18v2M1 12h2m18 0h2M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2"
  };
  const icon=n=>'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+(paths[n]||paths.time)+'"/></svg>';
  const date=t=>new Date(t*1000).toLocaleString("ru-RU",{timeZone:"Europe/Moscow",day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"});
  function href(value){
    const s=String(value||"").replace(/^\.\/index\.html/,"");
    return s.startsWith("#/")?esc(s):"";
  }
  const go=(url,text,cls="")=>href(url)?'<a class="'+cls+'" href="'+href(url)+'">'+text+'</a>':text;
  const button=(act,text,cls="")=>'<button type="button" class="'+cls+'" data-b="'+act+'">'+text+'</button>';
  const tool=(act,text,glyph)=>'<button type="button" class="bl-tool" data-b="'+act+'" aria-label="'+text+'" title="'+text+'">'+icon(glyph)+'</button>';
  let root,data,tab="active",seq=0,pending=false,loading=false;
  const shown=()=>root?.classList.contains("on");
  function close(){
    seq++;root?.classList.remove("on");root?.replaceChildren();
    data=null;pending=loading=false;
    document.querySelector("[data-notif]")?.setAttribute("aria-expanded","false");
  }
  function digest(d){
    if(!d)return "";
    const day=new Date(d.day+"T12:00:00Z").toLocaleDateString("ru-RU",{day:"numeric",month:"long"});
    return '<aside class="bl-digest"><div>'+icon("sun")+'Утренняя сводка <small>'+day+' · '+esc(d.at)+' МСК</small></div>'+
      '<section>'+[["Просрочено",d.late],["На проверке",d.review],["Оплаты",d.paid],["Заявки",d.leads]].map(([k,v])=>'<span><b>'+v+'</b>'+k+'</span>').join("")+
      '</section><small>Оплаты и заявки за сутки до 09:00</small></aside>';
  }
  function finishButton(a){
    if(!a)return "";
    const label=a.mode==="close"?"Закрыть":a.mode==="check"?"Контроль выполнен":"Выполнено";
    return button("complete",icon("review")+label,"bl-finish");
  }
  let expanded=new Set(),notice="",noticeTimer;
  function card(x,i){
    const later=x.until>0, group=!!x.parts?.length;
    const label={pay:"Разобрать оплаты",lead:"Открыть заявку",urgent:"Открыть чат",mention:"Открыть чат",quote:"Открыть КП",review:"Подробнее",late:"Открыть задачу"}[x.kind]||"Открыть задачу";
    const title=esc(x.title)+(x.count?'<em>'+x.count+'</em>':"");
    const detail=go(x.url,esc(x.body),"bl-desc");
    const glyph={urgent:"late",reminder:"time"}[x.kind]||x.kind;
    const tools=later?button("now","Вернуть сейчас","bl-link"):tool("delay","Напомнить позже","time");
    const opened=expanded.has(x.key);
    const items=group?'<div class="bl-parts"'+(opened?"":" hidden")+'>'+x.parts.map((p,j)=>'<div class="bl-line" data-part="'+j+'">'+go(p.url,'<span>'+esc(p.title)+'<small>'+esc(p.detail)+'</small></span>'+icon("arrow"))+finishButton(p.finish)+'</div>').join("")+'</div>':"";
    const controls=x.oid&&!later?button("accept","Подтвердить","bl-primary")+button("return","Вернуть","bl-secondary")+go(x.url,"Подробнее","bl-link"):
      (x.mid&&!later?button("ack","Прочитал","bl-primary"):"")+(x.failed&&!later?button("registered","Внесено вручную","bl-secondary"):"")+(group?button("expand",opened?"Свернуть список":"Показать список "+icon("down"),"bl-link"):go(x.url,label+" "+icon("arrow"),"bl-link"));
    return '<article class="bl-card bl-'+x.kind+'" data-index="'+i+'"><span class="bl-symbol">'+icon(glyph)+'</span>'+
      '<div class="bl-info"><div class="bl-top"><strong>'+title+'</strong>'+tools+'</div>'+
      (group?'<div class="bl-desc">'+esc(x.body)+'</div>':detail)+(x.note?'<blockquote>'+esc(x.note)+'</blockquote>':"")+
      (later?'<small>До '+date(x.until)+' МСК</small>':"")+'<div class="bl-actions">'+finishButton(x.finish)+controls+'</div>'+items+
      '<div class="bl-delay" hidden><b>Напомнить позже · МСК</b><div class="bl-actions">'+button("hour","Через час","bl-secondary")+
      (data.evening?button("evening","В 18:00","bl-secondary"):"")+button("tomorrow","Завтра в 9:00","bl-secondary")+'</div></div>'+
      (x.oid?'<form hidden><textarea maxlength="500" required placeholder="Что нужно доработать?" aria-label="Что нужно доработать?"></textarea><div class="bl-actions"><button class="bl-primary">Вернуть на доработку</button>'+button("cancel","Отмена","bl-secondary")+'</div></form>':"")+'</div></article>';
  }
// Сервер возвращает только метаданные доставки. Содержимого пушей и адресов устройств здесь нет.
  const kinds={contact:"Напомнить о себе",digest:"Утренняя сводка",task:"Задача",reminder:"Напоминание",team:"Команда",
    urgent:"Срочное",mention:"Упоминание",client:"Входящее сообщение",deadline:"Скоро срок",overdue:"Просрочка",
    lead:"Заявка или КП",site:"Сайт",pay:"Оплата",toreq:"Заявка на ТО",mail:"Письмо",test:"Проверка"};
  let filterUid=0;
  function logEntry(x,names){
    const status=x.clicked?"clicked":x.shown?"shown":x.status;
    const label={queued:"В очереди",quiet:"До конца тишины",sending:"Отправляется",retry:"Повтор",
      accepted:"Принято сервисом",failed:"Ошибка",removed:"Подписка снята",disabled:"Отменено",
      no_device:"Нет подписки",expired:"Истёк срок",shown:"Показано",clicked:"Открыто"}[status]||"В обработке";
    const line=[x.provider,x.device?"№ "+x.device.toUpperCase():"",x.code?"HTTP "+x.code:""].filter(Boolean).join(" · ");
    const times=["Создано "+date(x.created)];
    if(x.held)times.push("Отложено на тихие часы");
    if(x.sent_at)times.push("Отправка "+date(x.sent_at));
    if(x.shown)times.push("Показ "+date(x.shown));
    if(x.clicked)times.push("Открытие "+date(x.clicked));
    if(x.status==="retry"||x.status==="quiet")times.push("Ожидается "+date(x.run_at));
    if(x.attempts>1)times.push("Попыток "+x.attempts);
    const color=["clicked","shown"].includes(status)?"yes":status==="accepted"?"ok":
      ["failed","expired","removed","no_device"].includes(status)?"err":"wait";
    return '<article class="pl-row"><div><strong>'+esc(kinds[x.kind]||"Уведомление")+'</strong><span class="pl-state pl-'+color+'">'+label+'</span></div>'+
      '<div class="pl-device">'+esc([names[x.uid]||"Общая подписка",line].filter(Boolean).join(" · "))+'</div>'+
      '<small>'+esc(times.join(" · "))+'</small>'+(x.reason?'<small>'+esc(x.reason)+'</small>':"")+'</article>';
  }
  async function pushLog(before=0){
    tab="push";
    const id=++seq;
    loading=true;
    if(!before){
      root.innerHTML='<header>'+button("back",icon("arrow"),"bl-tool pl-back")+
        '<div><strong>Журнал push</strong><small>Время по Москве</small></div>'+tool("refresh","Обновить","refresh")+tool("close","Закрыть","close")+'</header>'+
        '<div class="bl-error" role="alert" hidden></div><div class="pl-controls"></div><div class="bl-scroll"><div class="bl-empty">Загрузка…</div></div>';
      root.querySelector(".pl-back").setAttribute("aria-label","Назад к уведомлениям");
    }
    const scroll=root.querySelector(".bl-scroll");
    try{
      const res=await C.call("/notifications/push-log?uid="+filterUid+"&before="+before);
      if(!shown()||seq!==id||tab!=="push")return;
      if(res.actor!==C.me?.id){close();return;}
      const names=Object.fromEntries(res.people.map(p=>[p.id,p.name]));
      if(!before){
        const controls=root.querySelector(".pl-controls");
        if(res.manager){
          controls.innerHTML='<select aria-label="Сотрудник"><option value="0">Все сотрудники</option>'+
            res.people.map(p=>'<option value="'+p.id+'">'+esc(p.name)+'</option>').join("")+'</select>'+
            '<label><input type="checkbox" '+(C.prefs?.events?.digest?.push!==false?"checked":"")+'> Моя сводка в 09:00</label>';
          const select=controls.querySelector("select"), cb=controls.querySelector("input");
          select.value=String(filterUid);
          select.onchange=()=>{filterUid=Number(select.value);pushLog();};
          cb.onchange=async()=>{
            const actor=C.me?.id;
            cb.disabled=true;
            try{
              const prefs=await C.call("/me/prefs",{body:{events:{digest:{push:cb.checked}}}});
              if(C.me?.id===actor)C.prefs=prefs;
            }catch(err){cb.checked=!cb.checked;if(seq===id&&shown())error(err);}
            finally{cb.disabled=false;}
          };
        }else controls.hidden=true;
        scroll.innerHTML='<p class="pl-note">За '+res.days+' дней. «Принято сервисом» означает, что Apple или другой сервис принял push. «Показано» появляется после подтверждения устройства.</p>';
      }
      root.querySelector(".bl-error").hidden=true;
      scroll.querySelector(".pl-more")?.remove();
      scroll.insertAdjacentHTML("beforeend",res.items.map(x=>logEntry(x,names)).join("")||
        (before?"":'<div class="bl-empty">Пока нет отправок</div>'));
      if(res.more){
        scroll.insertAdjacentHTML("beforeend",button("more","Показать ещё","pl-more bl-link"));
        scroll.querySelector(".pl-more").dataset.before=res.items[res.items.length-1].id;
      }
    }catch(err){
      if(shown()&&seq===id){
        if(!before)scroll.replaceChildren();
        error(err);
      }
    }finally{if(seq===id)loading=false;}
  }

  function paint(){
    const pos=root.querySelector(".bl-scroll")?.scrollTop||0;
    const paused=data.items.filter(x=>x.until).length;
    const list=later=>data.items.map((x,i)=>!!x.until===later?card(x,i):"").join("");
    const history=()=>data.history.map(n=>'<div class="bl-event">'+go(n.url,'<b>'+esc(n.title)+'</b><span>'+esc(n.body)+'</span>')+'<small>'+date(n.ts)+'</small></div>').join("");
    const tabs=[["active","Требуют внимания",data.unread],["later","Позже",paused],["history","История",0]];
    const empty=t=>'<div class="bl-empty">'+icon("review")+'<span>'+t+'</span></div>';
    root.innerHTML='<header><div><strong>Уведомления</strong><small>'+esc(C.me.name)+'</small></div>'+
      button("push","Журнал push","pl-open")+tool("refresh","Обновить","refresh")+tool("close","Закрыть","close")+'</header><div class="bl-tabs">'+
      tabs.map(([k,t,n])=>'<button data-b="'+k+'" aria-pressed="'+(k===tab)+'">'+t+(n?'<em>'+n+'</em>':"")+'</button>').join("")+
      '</div><div class="bl-error" role="alert" hidden></div><div class="bl-success" role="status" hidden></div><div class="bl-scroll">'+
      (tab==="active"?(list(false)||empty("Всё разобрано"))+digest(data.digest):
        tab==="later"?list(true)||empty("Отложенных напоминаний нет"):history()||empty("История пока пуста"))+'</div>';
    root.querySelector(".bl-scroll").scrollTop=pos;
    if(notice){
      const el=root.querySelector(".bl-success");el.textContent=notice;el.hidden=false;
      clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>{el.hidden=true;notice="";},2900);
    }
  }
  function error(err){
    const el=root.querySelector(".bl-error");
    if(el){el.hidden=false;el.textContent=String(err);}
    else root.innerHTML='<div class="bl-empty">'+esc(err)+button("refresh","Обновить","bl-link")+button("close","Закрыть","bl-link")+'</div>';
  }
  async function load(){
    const id=++seq;loading=true;
    try{
      const res=await C.call("/notifications/bell");
      if(id!==seq||!shown())return;
      if(res.actor!==C.me?.id){close();return;}
      data=res;paint();
      if(C.sync?.notif_unread!==res.unread)C.refresh();
    }catch(err){if(shown()&&id===seq)error(err);}
    finally{if(seq===id)loading=false;}
  }
  async function change(x,act,note){
    if(pending||loading)return;
    const id=seq;
    pending=true;root.setAttribute("aria-busy","true");
    const order=["accept","return"].includes(act);
    try{
      if(act==="complete"){
        const res=await C.call("/notifications/bell/complete",{body:{key:x.key,rev:x.rev}});
        notice=res.message;
        window.MPBX?.refreshMine?.();
      }else if(order)await C.call("/orders/"+x.oid+"/"+act,{body:{note:note||"",expected_done:x.done}});
      else if(act==="ack")await C.call("/team/messages/"+x.mid+"/ack",{body:{}});
      else if(act==="registered")await C.call("/notifications/bell/registered/"+x.failed,{body:{}});
      else await C.call("/notifications/bell/delay",{body:{key:x.key,rev:x.rev,when:act}});
      if(order)window.MPBX?.refreshMine?.();
      if(x.mid&&act!=="now")document.querySelector('[data-urgent-id="'+x.mid+'"]')?.remove();
      C.refresh();
      if(seq===id&&shown())await load();
    }catch(err){if(id===seq&&shown())error(err);}
    finally{pending=false;root.removeAttribute("aria-busy");}
  }
  function click(ev){
    if(ev.target.closest("a")){
      const a=ev.target.closest("a");
      ev.preventDefault();const url=a.getAttribute("href");close();
      if(location.hash===url)window.__route?.();else location.hash=url;
      focusTask(url);
      return;
    }
    const b=ev.target.closest("button[data-b]");
    if(!b)return;
    const act=b.dataset.b;
    if(act==="close"){close();return;}
    if(pending)return;
    if(act==="push"){filterUid=0;pushLog();return;}
    if(act==="back"){++seq;loading=false;tab="active";paint();load();return;}
    if(act==="more"){if(!loading)pushLog(Number(b.dataset.before));return;}
    if(act==="refresh"){if(tab==="push")pushLog();else {load();C.refresh();} return;}
    if(["active","later","history"].includes(act)){
      tab=act;paint();root.querySelector(".bl-scroll").scrollTop=0;return;
    }
    const row=b.closest("article"),x=data.items[row.dataset.index];
    if(act==="complete"){
      const part=b.closest("[data-part]");
      const task=part?x.parts[Number(part.dataset.part)]:x;
      if(!task.finish)return;
      if(task.finish.mode==="close"&&!confirm("Закрыть поручение как автор? Оно исчезнет у исполнителя. В истории будет указано, что его закрыли вы."))return;
      return change(task.finish,act);
    }
    if(act==="expand"){
      const parts=row.querySelector(".bl-parts");
      parts.hidden=!parts.hidden; if(parts.hidden)expanded.delete(x.key);else expanded.add(x.key);b.innerHTML=parts.hidden?"Показать список "+icon("down"):"Свернуть список";
    }else if(act==="delay"){
      const box=row.querySelector(".bl-delay");box.hidden=!box.hidden;
      if(!box.hidden)box.scrollIntoView({block:"nearest"});
    }else if(act==="return"||act==="cancel"){
      const form=row.querySelector("form");form.hidden=act==="cancel";
      if(!form.hidden)form.querySelector("textarea").focus();
    }else change(x,act);
  }
  C.toggleNotifs=async()=>{
    if(shown()){close();return;}
    try{await C.requireLogin();}catch{return;}
    if(!root){
      root=document.createElement("section");root.id="xPop";root.className="x-pop bl-panel";
      root.setAttribute("aria-label","Уведомления");root.setAttribute("role","dialog");
      root.addEventListener("click",click);
      root.addEventListener("submit",ev=>{
        ev.preventDefault();
        const note=ev.target.querySelector("textarea").value.trim();
        if(!note){error("Укажите, что доработать.");return;}
        change(data.items[ev.target.closest("article").dataset.index],"return",note);
      });
      document.body.appendChild(root);
    }
    tab="active";expanded.clear();notice="";root.classList.add("on");
    root.innerHTML='<div class="bl-empty">Загружаю уведомления…</div>';
    document.querySelector("[data-notif]")?.setAttribute("aria-expanded","true");
    await load();
  };
  document.addEventListener("pointerdown",e=>{if(shown()&&!root.contains(e.target)&&!e.target.closest("[data-notif]"))close();});
  document.addEventListener("keydown",e=>{if(shown()&&e.key==="Escape"){close();document.querySelector("[data-notif]")?.focus();}});
  C.on("logout",close);
  C.on("sync",s=>{
    if(tab!=="push"&&shown()&&data&&!pending&&!loading&&s.bell_v!==data.version&&!root.querySelector("form:not([hidden])"))load();
  });
  // В рабочей версии переходы ведут в существующие списки, каждый со своим идентификатором.
  function focusTask(url){
    const params=new URLSearchParams(url.split("?")[1]||"");
    const mine=/^([or]):([0-9]+)$/.exec(params.get("focus")||"");
    let selector="";
    if(mine)selector="#myBody .x-todo[data-"+(mine[1]==="o"?"order":"id")+'="'+mine[2]+'"]';
    if(!selector)return;
    const start=Date.now();
    const timer=setInterval(()=>{
      if(location.hash!==url||Date.now()-start>7000){clearInterval(timer);return;}
      const field=document.querySelector(selector);
      if(!field||!field.getClientRects().length)return;
      clearInterval(timer);
      const item=field.closest(".x-todo")||field;
      item.scrollIntoView({block:"center"});
      item.animate([{outline:"3px solid #4893eb"},{outline:"3px solid transparent"}],{duration:2800});
    },150);
  }
// Просмотр поручения из колокольчика и сохранённых ссылок.
  let activeDetail=null;
  async function showAssigned(){
    const match=/^#\/my\?assigned=([1-9]\d{0,14})$/.exec(location.hash);
    if(activeDetail){activeDetail.close();activeDetail=null;}
    if(!match||!C.me)return;
    const url=location.hash, user=C.me.id;
    const d=document.createElement("dialog");
    d.className="bl-detail";d.setAttribute("aria-label","Поручение");
    d.innerHTML='<header><b>Поручение</b><button type="button" aria-label="Закрыть">'+icon("close")+'</button></header><section>Загрузка…</section>';
    d.querySelector("button").onclick=()=>d.close();
    d.onclose=()=>{
      if(activeDetail===d){
        activeDetail=null;
        if(location.hash===url)history.replaceState(null,"","#/my");
      }
      d.remove();
    };
    document.body.appendChild(d);activeDetail=d;d.showModal();
    try{
      const o=await C.call("/notifications/bell/order/"+match[1]);
      if(activeDetail!==d||C.me?.id!==user)return;
      const status={sent:"Назначено",read:"Прочитано",work:"В работе",done:"На проверке",accepted:"Закрыто",cancelled:"Отменено"};
      const fields=[["Автор",o.from_name],["Исполнитель",o.to_name],["Срок",o.due?[o.due.split("-").reverse().join("."),o.tm].join(" "):"Без срока"],["Статус",status[o.status]||o.status]];
      d.querySelector("section").innerHTML='<strong>'+esc(o.what)+'</strong><dl>'+fields.map(([k,v])=>'<dt>'+k+'</dt><dd>'+esc(v)+'</dd>').join("")+'</dl>'+[o.details,o.note].filter(Boolean).map(t=>'<p>'+esc(t)+'</p>').join("");
    }catch(err){d.querySelector("section").textContent=String(err);}
  }
  async function openBellLink(){
    if(!C.me||!/^#\/my\?(digest=\d{4}-\d\d-\d\d|pushlog=1)$/.test(location.hash))return;
    const journal=location.hash.includes("pushlog");
    history.replaceState(null,"","#/my");
    if(shown())close();
    await C.toggleNotifs();
    if(!shown()||!data)return;
    if(journal){filterUid=0;pushLog();return;}
    const summary=root.querySelector(".bl-digest");
    if(summary)root.querySelector(".bl-scroll").scrollTop=summary.offsetTop;
  }
  window.addEventListener("hashchange",openBellLink);
  C.on("login",openBellLink);
  if(C.me)openBellLink();
  window.addEventListener("hashchange",showAssigned);
  C.on("login",showAssigned);
  C.on("logout",()=>activeDetail?.close());

})();
