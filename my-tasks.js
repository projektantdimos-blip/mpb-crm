/* Личная очередь и контроль поручений для CRM-TEST. */
(() => {
  "use strict";
  const C=window.MPBC;
  const e=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const paths={
    clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    urgent:'<circle cx="12" cy="12" r="9"/><path d="M12 7v6m0 4h.01"/>',
    cal:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4m8-4v4M8 15h3"/>',
    week:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4m8-4v4M7 14h1m4 0h1m4 0h.1M7 17h1m4 0h1"/>',
    check:'<path d="m5 12 4 4L19 6"/>',
    arrow:'<path d="M4 12h16m-6-6 6 6-6 6"/>',
    search:'<circle cx="10.5" cy="10.5" r="6.8"/><path d="M16 16l5 5"/>',
    more:'<path d="M5 12h.1M12 12h.1M19 12h.1" stroke-width="4"/>',
    refresh:'<path d="M3 12a9 9 0 0 1 15-6l2 2m0-5v5h-5m6 4a9 9 0 0 1-15 6l-2-2m0 5v-5h5"/>',
    chat:'<path d="M20 14a4 4 0 0 1-4 4H9l-5 3V7a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4zM8 9h8m-8 4h5"/>',
    send:'<path d="M21 3 3 10l8 3 3 8zM11 13 21 3"/>',
    plus:'<path d="M5 12h14M12 5v14"/>',
    close:'<path d="m6 6 12 12m0-12L6 18"/>',
    file:'<path d="M14 3H5v18h14V8zM14 3v5h5M9 12h6m-6 4h4"/>',
    wallet:'<rect x="3" y="6" width="18" height="14" rx="3"/><path d="M3 9V7a3 3 0 0 1 2.5-3l11-2v4M21 11h-5a2 2 0 0 0 0 4h5"/>',
    case:'<rect x="3" y="7" width="18" height="14" rx="3"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 12q9 4 18 0M12 13v3"/>',
    down:'<path d="m6 9 6 6 6-6"/>',
    noDate:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4m8-4v4m-6 8h4"/>',
    people:'<circle cx="9" cy="8" r="3"/><path d="M2 20v-1a6 6 0 0 1 12 0v1M16 5a3 3 0 0 1 0 6m1 3a5 5 0 0 1 5 5"/>',
    alert:'<path d="M10 4 2 18q-1 2 2 2h16q3 0 2-2L14 4q-2-3-4 0zM12 10v3m0 3h.01"/>'
  };
  const ico=k=>'<svg width="18" height="18" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+paths[k]+'</svg>';
  const labels={order:"От коллег",step:"Следующий шаг",quote:"КП и заявки",project:"Проекты",personal:"Личные"};
  const statuses={sent:"Не прочитано",read:"Прочитано",work:"В работе",done:"На проверке",accepted:"Завершено",cancelled:"Отменено"};
  const active=x=>["sent","read","work"].includes(x.status);
  const fmtTime=ts=>new Date(ts*1000).toLocaleString("ru-RU",{day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit",timeZone:"Europe/Moscow"});
  const nice=d=>new Date(d+"T12:00Z").toLocaleDateString("ru-RU",{day:"numeric",month:"short",timeZone:"UTC"}).replace(/\.$/,"");
  const shift=(d,n)=>new Date(Date.parse(d)+86400000*n).toISOString().slice(0,10);
  const opt=(value,text,v)=>'<option value="'+e(value)+'"'+(String(value)===String(v)?" selected":"")+'>'+e(text)+'</option>';
  const cards=x=>x.cards||{leads:x.lead?[x.lead]:[],project:x.task||0};
  function cardActions(x){
    if(x.kind==="payment")return '<a class="mt-pay-link" href="#/pay">'+ico("arrow")+'Открыть реестр</a>';
    const {leads,project}=cards(x);
    const quotes=leads.map(n=>'<a class="mt-quote-link" href="#/kpreg/lead/'+Number(n)+'">'+ico("file")+
      'Открыть КП'+(leads.length>1?' · заявка №'+(n-1):'')+'</a>').join("");
    return quotes+(project?'<a class="mt-project-link" href="#/task/'+Number(project)+'">'+ico("arrow")+'Открыть проект</a>':"");
  }
  const link=x=>x.kind==="payment"?"#/pay":x.lead&&cards(x).leads.includes(x.lead)?"#/kpreg/lead/"+x.lead:x.task&&cards(x).project?"#/task/"+cards(x).project:chat(x);
  const chat=x=>x.thread?"#/chat?t="+encodeURIComponent(x.thread):x.room?"#/team?room="+encodeURIComponent(x.room):"";
  const kind=x=>x.kind==="quote"&&x.step?"step":x.kind;
  const keyName=s=>String(s||"").toLowerCase().replaceAll("ё","е").trim();
  let host,uid,view="in",state,control=[],tick=0,request=0,modal=null,saving=false,toastTimer,formDraft=null;
  let filters={},currentRows=[],lastRender="",busy=false;
  const shown=()=>!!host?.isConnected && C.me?.id===uid && sectionForHash(location.hash)==="my" && !C.isEngineer();
  const q=sel=>host.querySelector(sel);
  const supervise=()=>view==="out"||view==="control";
  const rows=()=>supervise()?control:view==="history"?state.history:state.items;
  const sections=[["payment","Оплаты","wallet"],["work","Действующие работы","case"],
    ["other","Другие задачи","people"],["quote","КП и заявки","file"],["waiting","Жду ответа","clock"]];
  const collapsed=new Set();
  function reset(){collapsed.clear();filters={date:"",attention:"",src:"",person:"",author:"",text:"",status:"",waiting:false};}
  function toast(msg){
    if(!shown())return;
    const t=q(".mt-toast"); t.textContent=msg;t.hidden=false;
    clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.hidden=true,3400);
  }
  function changeView(next){
    if(view!==next){view=next;control=[];}
    reset();lastRender="";
    history.replaceState(null,"","#/my"+(next==="in"?"":"?tab="+next));
    q(".mt-main").innerHTML='<div class="mt-empty">Загружаю задачи…</div>';
    load(true);
  }
  function open(el,draft){
    if(!C.me)return;
    const tab=new URLSearchParams(location.hash.split("?")[1]||"").get("tab");
    const start=["out","history"].includes(tab)||tab==="control"&&C.me.role==="admin"?tab:"in";
    if(host===el.querySelector(".mt-root") && uid===C.me.id && view===start && !draft){
      load(true);return;
    }
    modal?.close();
    uid=C.me.id;reset();view=start;state=null;control=[];lastRender="";
    el.innerHTML='<section class="mt-root" aria-label="Личные задачи"><header class="mt-head"><p class="mt-date"></p><div class="mt-tabs" aria-label="Разделы задач"></div>'+
      '<div class="mt-actions"><button data-run="refresh" aria-label="Обновить список" title="Обновить список">'+ico("refresh")+'</button>'+
      '<button data-run="new" title="Новое напоминание" aria-label="Напоминание">'+ico("plus")+'<span>Напоминание</span></button><button class="mt-primary" data-fast-task title="Поручить задачу" aria-label="Поручить">'+ico("send")+'<span>Поручить</span></button></div></header>'+
      '<div class="mt-error" role="alert" hidden></div>'+
      '<div class="mt-main"><div class="mt-empty">Загружаю задачи…</div></div><div class="mt-toast" role="status" hidden></div></section>';
    host=el.firstChild;
    host.onclick=clicked;
    host.onchange=ev=>{
      if(!ev.target.dataset.filter)return;
      filters[ev.target.dataset.filter]=ev.target.value;collapsed.clear();renderRows();
    };
    host.oninput=ev=>{
      if(ev.target.type==="search"){filters.text=ev.target.value;collapsed.clear();renderRows();}
    };
    formDraft=draft;
    load(true);
  }
  function tabs(){
    const specs=[["in","Мне",state.items.length],["out","Я поручил"]];
    if(C.me.role==="admin")specs.push(["control","Все поручения"]);
    specs.push(["history","Выполнено"]);
    q(".mt-tabs").innerHTML=specs.map(([k,t,n])=>'<button data-tab="'+k+'" aria-pressed="'+(view===k)+'">'+t+
      (n!==undefined?'<b>'+n+'</b>':"")+'</button>').join("");
    q(".mt-date").textContent=C.me.name+" · "+new Date(state.today+"T12:00Z").toLocaleDateString("ru-RU",{weekday:"long",day:"numeric",month:"long",timeZone:"UTC"})+" · МСК";
  }
  async function load(force=false){
    if(!shown()||saving||modal?.open||(!force&&busy))return;
    const id=++request;
    busy=true;
    try{
      const [inbox,check]=await Promise.all([C.call("/my-tasks"),supervise()?C.call("/my-tasks/control"+(view==="control"?"?all_staff=true":"")):null]);
      if(!shown()||id!==request||inbox.actor!==uid||modal?.open||saving)return;
      q(".mt-error").hidden=true;
      if(state&&state.today!==inbox.today)collapsed.clear();
      state=inbox;
      if(!state.items.some(x=>x.kind==="payment")){
        if(filters.src==="payment")filters.src="";
        if(filters.attention==="Неразобранные оплаты")filters.attention="";
      }
      control=check?.items||[];
      if(filters.waiting&&!rows().some(x=>x.waiting))filters.waiting=false;
      const now=new Date(Date.now()+10800000).toISOString().slice(11,16);
      for(const x of control)x.late=active(x)&&!!x.d&&(x.d<inbox.today || x.d===inbox.today&&!!x.tm&&x.tm<now);
      control.sort((a,b)=>rank(a)-rank(b)||(a.d||"z").localeCompare(b.d||"z")||b.created-a.created);
      const signature=JSON.stringify([view,state,control]);
      if(signature!==lastRender||force){
        const focused=q(".mt-main").contains(document.activeElement)?document.activeElement:null;
        const cursor=focused?.type==="search"?focused.selectionStart:null;
        lastRender=signature;tabs();render();window.MPBX?.badge?.();
        if(cursor!=null){const search=q("input[type=search]");search.focus({preventScroll:true});search.setSelectionRange(cursor,cursor);}
      }
      const focus=new URLSearchParams(location.hash.split("?")[1]).get("focus");
      if(focus && view==="in"){
        history.replaceState(null,"","#/my");
        const selected=state.items.find(x=>x.key===focus);
        if(selected?.kind==="payment"){location.hash=link(selected);return;}
        if(selected)dialog("info",selected);
        else toast("Эта задача уже закрыта или перенесена.");
      }
      const order=new URLSearchParams(location.hash.split("?")[1]).get("order");
      if(order&&supervise()){
        history.replaceState(null,"","#/my?tab="+view);
        const selected=control.find(x=>x.key==="o:"+order);
        if(selected)dialog("info",selected);
      }
      if(formDraft){const draft=formDraft;formDraft=null;dialog("new",{task:draft.task,title:draft.text});}
    }catch(error){
      if(id===request&&shown()){
        q(".mt-error").textContent="Не удалось обновить задачи. "+String(error);
        q(".mt-error").hidden=false;
        if(!state)q(".mt-main").innerHTML='<button data-run="refresh">Повторить загрузку</button>';
      }
    }finally{if(id===request)busy=false;}
  }
  function rank(x){return x.status==="done"?0:x.late?1:active(x)?2:3;}
  // В личном плане учитываем день контакта, в контроле оставляем исходный срок.
  const planDate=x=>view==="in"&&x.followUp?x.followUp:x.d;
  const planLate=x=>view==="in"&&x.followUp?x.followUp<state.today:!!x.late;
  const dayLabel=d=>d===state.today?"Сегодня":d===shift(state.today,1)?"Завтра":nice(d);
  function matchDate(x,k){
    const t=state.today,d=planDate(x);
    if(k==="late")return planLate(x);
    if(supervise())return k==="review"?x.status==="done":k==="active"?active(x):k==="closed"?x.status==="accepted":true;
    if(k==="plan")return planLate(x)||d===t;
    if(k==="undated")return !d;
    return k==="today"?d===t&&!planLate(x):k==="tomorrow"?d===shift(t,1):true;
  }
  function plural(n,one,few,many){
    return n+" "+(n%100>=11&&n%100<=14?many:n%10===1?one:n%10>=2&&n%10<=4?few:many);
  }
  function plan(){
    const done=state.doneToday||0,left=state.items.filter(x=>matchDate(x,"plan")).length;
    const percent=done+left?Math.round(done*100/(done+left)):0;
    return '<button class="mt-day" data-period="plan" aria-pressed="'+(filters.date==="plan")+'" title="За сегодня по Москве. В остатке просроченные задачи и задачи со сроком сегодня">'+
      '<span>План на сегодня</span><span class="mt-stats">Выполнено <b>'+done+'</b> · Осталось <strong>'+left+'</strong></span>'+
      '<progress aria-label="Прогресс за день" value="'+done+'" max="'+Math.max(1,done+left)+'">'+percent+'%</progress></button>';
  }
  function metrics(){
    const specs=supervise()?[["late","Просрочено","urgent"],["review","На проверке","clock"],["active","Открыто","people"],["closed","Завершено","check"]]:
      [["late","Просрочено","urgent"],["today","Сегодня","clock"],["tomorrow","Завтра","cal"],["undated","Без срока","noDate"]];
    return '<div class="mt-counts'+(view==="in"?' mt-periods':'')+'">'+(view==="in"?plan():"")+specs.map(([k,t,i])=>
      '<button data-period="'+k+'" aria-pressed="'+(filters.date===k)+'"><span>'+ico(i)+t+'</span><strong>'+rows().filter(x=>matchDate(x,k)).length+'</strong></button>').join("")+'</div>';
  }
  function reasons(x,k){
    const a=x.alerts||[];
    return k==="any"?a.length:a.some(t=>t.startsWith(k));
  }
  function attentionFilter(){
    const options=[["any","Требуют внимания"],["Напомнить о себе","Напомнить о себе"],["Неразобранные оплаты","Неразобранные оплаты"],["КП без ответа","КП без ответа от 5 дней"],
      ["Нет контакта","Без контакта от 5 дней"],["Обещали позвонить","Обещали позвонить"],["КП без следующего шага","КП без следующего шага"]];
    const entries=[];
    for(const [key,title] of options){
      const count=key==="Неразобранные оплаты"?state.items.find(x=>x.kind==="payment")?.pending:state.items.filter(x=>reasons(x,key)).length;
      if(count)entries.push([key,title+" · "+count]);
    }
    if(!entries.some(([key])=>key===filters.attention))filters.attention="";
    return entries.length?select("attention","Все причины",entries):"";
  }
  function waitingFilter(){
    const n=rows().filter(x=>x.waiting).length;
    return n&&view!=="history"?'<button data-run="waiting" aria-pressed="'+!!filters.waiting+'">'+ico("clock")+'Жду ответа · '+n+'</button>':"";
  }
  function select(key,label,options){
    return '<select aria-label="'+label+'" data-filter="'+key+'">'+opt("",label,filters[key])+options.map(([k,t])=>opt(k,t,filters[key])).join("")+'</select>';
  }
  function render(){
    const names=(k)=>[...new Set(control.map(x=>x[k]))].sort((a,b)=>a.localeCompare(b,"ru")).map(v=>[v,v]);
    const sources=view==="in"?[["work","Действующие работы"],["quote","КП и заявки"],
      ["other","Другие задачи"],["order","От коллег"],["step","Следующий шаг"],["personal","Личные"]]:Object.entries(labels);
    if(view==="in"&&state.items.some(x=>x.kind==="payment"))sources.unshift(["payment","Реестр оплат"]);
    q(".mt-main").innerHTML=(view!=="history"?metrics():"")+
      '<div class="mt-list'+(view==="in"?' mt-inbox':'')+'"><div class="mt-filters"><label class="mt-search">'+ico("search")+
      '<input type="search" aria-label="Поиск задач" placeholder="Поиск по задаче, клиенту, КП" value="'+e(filters.text)+'"></label>'+
      waitingFilter()+(view==="in"?attentionFilter():"")+
      (supervise()?select("person","Все исполнители",names("assignee"))+(view==="control"?select("author","Все авторы",names("source")):"")+
        select("status","Все статусы",Object.entries(statuses)):select("src","Все источники",sources))+
      '<button data-run="reset" class="mt-text" hidden>Сбросить</button></div><div class="mt-rows"></div></div>';
    renderRows();
  }
  function dueText(x){
    if(view==="history")return e(fmtTime(x.closedAt));
    if(view==="in"&&x.followUp){
      const deadline=x.d?"Срок · "+nice(x.d)+(x.tm?" "+x.tm:""):"Без срока";
      return dayLabel(x.followUp)+'<small class="mt-original-due'+(x.late?' mt-missed':'')+'" title="'+e(deadline)+'">'+e(deadline)+'</small>';
    }
    if(!x.d)return "Без срока";
    return dayLabel(x.d)+
      (x.tm?'<small>'+e(x.tm)+'</small>':"");
  }
  function source(x){
    if(supervise())return '<b class="mt-label mt-'+x.status+'">'+statuses[x.status]+'</b><small>'+e(x.source)+'</small>';
    const k=kind(x);
    const label=x.kind==="order"?x.source:x.kind==="quote"?(x.step?"Следующий шаг":x.source):x.source;
    return '<b class="mt-label mt-'+k+'">'+e(label)+'</b>'+
      (x.kind==="order"&&x.sender?'<small>Поручение</small>':x.kind==="quote"&&x.step?'<small>'+e(x.source)+'</small>':"");
  }
  function row(x,i){
    const payment=x.kind==="payment";
    const show=x.alerts?.find(s=>s!=="Просрочено"&&s!=="Без срока");
    const ctrl=supervise();
    const meta=ctrl?x.assignee:x.customer||"—";
    const waiting=!!x.waiting&&view!=="history";
    const contact=x.followUp&&view!=="history"?(x.followUpDue?"Напомнить о себе":"Напомнить")+" · "+nice(x.followUp)+(x.waitNote?" · "+x.waitNote:""):"";
    const hint=contact||(waiting?x.waitNote||"Жду ответа":payment?x.pending?"Осталось разобрать · "+x.pending:"Оплаты разобраны":ctrl?x.note||x.customer:show||x.details||x.notes?.[0]?.note||x.note);
    return '<article data-index="'+i+'" class="mt-row'+(planLate(x)&&view!=="history"?" mt-late":"")+'">'+
      '<div class="mt-due">'+dueText(x)+'</div><div class="mt-work"><button class="mt-title" data-run="open">'+e(x.title)+'</button>'+
      (hint?'<small class="'+(contact&&x.followUpDue?"mt-contact-due":show?"mt-reason":"")+'" title="'+e(hint)+'">'+e(hint)+'</small>':"")+'</div>'+
      '<div class="mt-customer">'+e(meta)+(x.notes?.length?'<small>'+ico("chat")+x.notes.length+'</small>':"")+'</div>'+
      '<div class="mt-from">'+source(x)+(waiting&&ctrl?'<small>Жду ответа</small>':waiting?'<button data-run="resume" class="mt-wait-tag" title="Вернуть в работу">Жду ответа</button>':"")+'</div><div class="mt-direct">'+cardActions(x)+'</div>'+(payment?"":'<div class="mt-tools">'+
      (view==="in"?'<button data-run="done" class="mt-ok" title="Выполнить" aria-label="Выполнить">'+ico("check")+'</button>':
        ctrl&&x.status==="done"?'<button data-run="accept" class="mt-ok" title="Принять" aria-label="Принять">'+ico("check")+'</button>':"")+
      '<button data-run="info" title="Действия и подробности" aria-label="Действия и подробности">'+ico("more")+'</button></div>')+'</article>';
  }
  function sectionOf(x,projects){
    if(x.kind==="payment")return "payment";
    // У КП и проекта могут быть общие ссылки. Само действие по КП остаётся в реестре КП.
    if(x.kind==="quote"||x.lead)return "quote";
    if(projects.has(cards(x).project))return "work";
    if(x.kind==="step"&&cards(x).leads.length)return "quote";
    return "other";
  }
  function groupedRows(groups){
    return sections.map(([key,title,icon])=>{
      const indices=groups.get(key);
      if(!indices.length)return "";
      const open=!collapsed.has(key), late=indices.filter(i=>planLate(currentRows[i])).length;
      const n=key==="payment"?currentRows[indices[0]].pending:indices.length;
      return '<section class="mt-group mt-group-'+key+'" aria-labelledby="mt-head-'+key+'">'+
        '<h2><button id="mt-head-'+key+'" data-mt-group="'+key+'" aria-expanded="'+open+'" aria-controls="mt-items-'+key+'">'+
        ico(icon)+'<span>'+title+'</span><b>'+e(key==="payment"?plural(n,"платёж","платежа","платежей"):n)+'</b>'+
        (late?'<small>Просрочено · '+late+'</small>':"")+ico("down")+'</button></h2>'+
        '<div id="mt-items-'+key+'"'+(open?'':' hidden')+'>'+indices.map(i=>row(currentRows[i],i)).join("")+'</div></section>';
    }).join("");
  }
  function renderRows(){
    const f=filters,term=keyName(f.text);
    const projects=new Set(state.projects.map(p=>p.row));
    const groups=new Map(sections.map(([key])=>[key,[]]));
    currentRows=rows().filter(x=>{
      const section=view==="in"?sectionOf(x,projects):"";
      return (!f.waiting||x.waiting)&&(!f.date||matchDate(x,f.date))&&(!f.attention||reasons(x,f.attention))&&
        (!f.src||section===f.src||x.kind===f.src||(f.src==="step"&&x.step))&&(!f.person||x.assignee===f.person)&&(!f.author||x.source===f.author)&&
        (!f.status||x.status===f.status)&&(!term||keyName([x.title,x.waitNote,x.customer,x.details,x.assignee,x.source,x.note,...(x.notes||[]).map(n=>n.note)].join(" ")).includes(term));
    });
    if(view==="in"){
      // Сначала просроченные, затем ближайшие сроки. Записи без срока идут последними.
      currentRows.sort((a,b)=>Number(planLate(b))-Number(planLate(a))||(planDate(a)||"z").localeCompare(planDate(b)||"z")||(a.tm||"z").localeCompare(b.tm||"z"));
      currentRows.forEach((x,i)=>groups.get(x.waiting?"waiting":sectionOf(x,projects)).push(i));
    }
    const filtered=Object.values(f).some(Boolean);
    q('[data-run="reset"]').hidden=!filtered;
    const headings=[view==="history"?"Выполнено":"Срок","Задачи · "+currentRows.length,supervise()?"Исполнитель":"Заказчик",supervise()?"Статус и автор":"Источник","Карточка",""];
    q(".mt-rows").innerHTML='<div class="mt-columns">'+headings.map(t=>'<span>'+t+'</span>').join("")+'</div>'+
      ((view==="in"?groupedRows(groups):currentRows.map(row).join(""))||'<div class="mt-empty">'+(filtered?"Нет задач по выбранным условиям":view==="history"?"Выполненных задач пока нет":supervise()?"Поручений пока нет":"Нет открытых задач")+'</div>');
  }
  function clicked(ev){
    if(ev.target.closest(".mt-quote-link"))window.invalidateKpRegistry?.();
    const btn=ev.target.closest("button");if(!btn||btn.hasAttribute("data-fast-task"))return;
    const {tab,period,run}=btn.dataset;
    if(btn.dataset.mtGroup){
      const group=btn.dataset.mtGroup, hide=btn.getAttribute("aria-expanded")==="true";
      if(hide)collapsed.add(group);else collapsed.delete(group);
      btn.setAttribute("aria-expanded",String(!hide));
      q("#mt-items-"+group).hidden=hide;
      return;
    }
    if(tab)return changeView(tab);
    if(run==="refresh")return load(true);
    if(!state)return;
    if(run==="new")return dialog("new");
    if(run==="reset"){reset();return render();}
    if(run==="waiting"){
      const on=filters.waiting;
      reset();filters.waiting=!on;return render();
    }
    if(period){
      const on=filters.date===period;
      reset();if(!on)filters.date=period;return render();
    }
    const x=currentRows[+btn.closest("article")?.dataset.index];if(!x)return;
    if(run==="open"&&link(x)){if(x.lead)window.invalidateKpRegistry?.();location.hash=link(x);return;}
    dialog(run==="open"?"info":run,x);
  }

  const names={wait:"Жду ответа",resume:"Вернуть в работу",new:"Новое напоминание",edit:"Изменить напоминание",info:"Карточка задачи",comment:"Оставить комментарий",
    done:"Выполнить",move:"Перенести срок",next:"Следующий шаг",delete:"Удалить напоминание",accept:"Принять работу",return:"Вернуть на доработку",ping:"Напомнить исполнителю",cancel:"Отменить поручение"};
  function dialog(op,x={}){
    if(saving||!state)return;
    const el=modal?.open?modal:document.createElement("dialog");
    modal=el;
    el.className="mt-modal";
    const isNew=op==="new"||op==="edit",order=x.key?.startsWith("o:"),personal=x.kind==="personal";
    const full=isNew||op==="next"||op==="move",timeAllowed=isNew||x.kind!=="quote"&&(op==="next"||x.kind!=="project");
    const isQuote=x.kind==="quote";
    const d=op==="next"?shift(state.today,1):x.d>=state.today?x.d:state.today;
    const label=k=>k==="wait"&&x.waiting?(x.followUp?"Изменить дату напоминания":"Указать дату напоминания"):
      k==="resume"&&x.followUpDue?"Снять напоминание":names[k];
    const buttons=ops=>ops.map(k=>'<button type="button" data-do="'+k+'" class="'+(["done","accept"].includes(k)?"mt-primary":k==="cancel"||k==="delete"?"mt-danger":"")+'">'+label(k)+'</button>').join("");
    const related=cardActions(x)+
      (chat(x)?'<a href="'+e(chat(x))+'">'+ico("chat")+'Открыть переписку</a>':"");
    const notes=(x.notes||[]).map(n=>'<p class="mt-noteline">'+e(n.note)+'<small>'+fmtTime(n.ts)+'</small></p>').join("");
    const canControl=supervise()&&order;
    let ops=[];
    if(view==="in")ops=["done","wait",...(x.waiting||x.followUpDue?["resume"]:[]),"move","comment","next",...(x.editable?["edit","delete"]:[])];
    if(canControl&&active(x))ops=["ping","cancel"];
    if(canControl&&x.status==="done")ops=["accept","return"];
    const follow=(x.waiting||x.followUpDue)&&view!=="history"?[x.waiting?"Жду ответа":"",x.followUp?"Напомнить о себе "+nice(x.followUp):"",x.waitNote].filter(Boolean).join(" · "):"";
    const details=[x.customer,x.source,x.assignee,x.details,follow].filter(Boolean).map(e).join(" · ");
    const context=(!isNew?'<section class="mt-summary"><b>'+e(x.title)+'</b><p>'+details+'</p><p>'+
      (x.d?"Срок · "+nice(x.d)+" "+e(x.tm):"Без срока")+(x.status?" · "+statuses[x.status]:"")+'</p></section>':"");
    let hint="";
    if(op==="done"){
      if(x.review)hint="Автор получит результат для подтверждения.";
      if(x.kind==="project")hint="Завершится ваше действие по проекту. Этап и состояние договора сохранятся.";
      if(isQuote)hint="Текущий шаг и его срок будут сняты в КП. Заявка останется открытой.";
      if(x.rep)hint="Следующее напоминание появится по расписанию.";
    }
    if(op==="wait")hint="В выбранный день задача вернётся в «План на сегодня». Исходный срок сохранится."+(keyName(C.me?.name)==="кристина"?" Напоминание появится в колокольчике. Уведомление на телефон придёт с 09:00 МСК с учётом тихих часов.":"")+(x.kind==="order"?" Пометку увидят автор поручения и руководители.":"");
    if(op==="resume")hint="Напоминание о контакте будет снято. Задача останется открытой с прежним сроком.";
    if(op==="move"&&x.kind==="project")hint=x.stage?"Изменится срок текущего этапа проекта.":"Переносится ваш контрольный срок. Дата по договору сохранится.";
    if(op==="move"&&x.sender)hint="Автор поручения получит уведомление о переносе.";
    if(op==="next")hint=isQuote?"Новый шаг заменит текущий в карточке КП.":"Новое действие появится отдельной строкой. Текущая задача останется открытой.";
    if(op==="move"&&isQuote)hint="Новая дата появится в реестре КП.";
    if(op==="comment")hint=order&&x.sender?"Комментарий увидят автор поручения и руководители в разделе контроля.":"Комментарий останется в вашей карточке задачи.";
    const info=op==="info",withNote=["done","comment","return"].includes(op);
    el.innerHTML='<form><header><h2>'+label(op)+'</h2><button type="button" data-exit aria-label="Закрыть">'+ico("close")+'</button></header>'+
      context+(hint?'<p class="mt-hint">'+hint+'</p>':"")+
      (info?'<div class="mt-links">'+related+'</div>'+
        (x.created?'<p>Поставлено '+fmtTime(x.created)+(x.read?" · Прочитано "+fmtTime(x.read):"")+'</p>':"")+
        (x.closedAt?'<p>Выполнено '+fmtTime(x.closedAt)+'</p>':"")+(x.note?'<p class="mt-noteline">'+e(x.note)+'</p>':"")+
        (x.alerts?.length&&view==="in"?'<p>'+e(x.alerts.join(" · "))+'</p>':"")+notes+'<div class="mt-options">'+buttons(ops)+'</div>':"")+
      (isNew||op==="next"?'<label>Что сделать<textarea name="title" rows="2" maxlength="'+(isNew?300:260)+'" required placeholder="Например, уточнить решение по КП">'+e(op==="next"?"":x.raw||x.title)+'</textarea></label>':"")+
      (full?'<div class="mt-fieldset"><label>Дата<input type="date" name="d" value="'+d+'" min="'+state.today+'" required></label>'+
        (timeAllowed?'<label>Время, МСК<input type="time" name="tm" value="'+e(op==="next"?"10:00":x.tm??"")+'"></label>':"")+'</div>':"")+
      (isNew?'<div class="mt-fieldset"><label>Напомнить<select name="before">'+[[0,"В срок"],[10,"За 10 минут"],[30,"За 30 минут"],[60,"За час"],[120,"За 2 часа"],[1440,"За сутки"]].map(([n,t])=>opt(n,t,x.before||0)).join("")+
        '</select></label><label>Повтор<select name="rep">'+[["","Не повторять"],["day","Каждый день"],["week","Каждую неделю"],["month","Каждый месяц"]].map(([n,t])=>opt(n,t,x.rep||"")).join("")+'</select></label></div>'+
        '<label>Проект<select name="task">'+opt(0,"Без привязки",0)+state.projects.map(t=>opt(t.row,t.title,x.task)).join("")+'</select></label>':"")+
      (op==="wait"?'<label>Когда напомнить о себе (МСК)<input type="date" name="d" min="'+state.today+'" required value="'+(x.waiting&&x.followUp?e(x.followUp):"")+'"></label>'+
        '<label>От кого ждёте ответа (необязательно)<textarea name="note" rows="2" maxlength="500" placeholder="Например, планы этажей от заказчика">'+e(x.waitNote)+'</textarea></label>':"")+
      (withNote?'<label>'+(op==="done"?"Результат, если нужно":op==="return"?"Что доработать":"Комментарий")+'<textarea name="note" rows="3" maxlength="500" '+(op==="done"?"":"required")+'></textarea></label>':"")+
      '<div role="alert" class="mt-error" hidden></div>'+
      (info?"":'<footer><button type="button" data-exit>Назад</button><button type="submit" class="mt-primary">'+(full||op==="comment"||op==="wait"?"Сохранить":label(op))+'</button></footer>')+'</form>';
    if(!el.isConnected)document.body.append(el);
    el.onclose=()=>{el.remove();if(modal===el)modal=null;};
    el.oncancel=ev=>{if(saving)ev.preventDefault();};
    el.onclick=ev=>{
      if(saving)return;
      if(ev.target.closest(".mt-quote-link"))window.invalidateKpRegistry?.();
      if(ev.target.closest("[data-exit],a")||ev.target===el){el.close();return;}
      const btn=ev.target.closest("[data-do]");
      if(btn)dialog(btn.dataset.do,x);
    };
    el.querySelector("form").onsubmit=async ev=>{
      ev.preventDefault();if(saving||info||!shown())return;
      const b=Object.fromEntries(new FormData(ev.target));
      const error=el.querySelector('[role="alert"]');
      const lock=on=>{saving=on;el.querySelectorAll("button,input,textarea,select").forEach(i=>i.disabled=on);};
      const current=uid;
      lock(true);error.hidden=true;
      try{
        let text="Изменения сохранены";
        if(isNew){
          if(!b.title.trim())throw "Укажите задачу.";
          const fire=Date.parse(b.d+"T"+(b.tm||"09:00")+":00+03:00")/1000-Number(b.before)*60;
          const task=state.projects.find(t=>t.row===Number(b.task));
          await C.call(op==="edit"?"/reminders/"+x.key.slice(2)+"/edit":"/reminders",{body:{
            title:b.title,d:b.d,tm:b.tm,before:Number(b.before),rep:b.rep,task_row:Number(b.task),
            task_label:task?.title.slice(0,120)||"",fire_ts:Math.max(fire,Date.now()/1000+5)}});
          text="Напоминание сохранено";
        }else if(op==="delete"){
          await C.call("/reminders/"+x.key.slice(2)+"/delete",{body:{}});text="Напоминание удалено";
        }else if(canControl){
          await C.call("/orders/"+x.key.slice(2)+"/"+op,{body:{note:b.note||""}});
          text=({accept:"Работа принята",return:"Отправлено на доработку",cancel:"Поручение отменено",ping:"Напоминание отправлено"})[op];
        }else{
          await C.call("/my-tasks/action",{body:{op,key:x.key,rev:x.rev,...b}});
          text=({wait:b.d===state.today?"Задача в плане на сегодня":"Напомнить о себе · "+(b.d?nice(b.d):""),resume:"Напоминание о контакте снято",comment:"Комментарий сохранён",next:"Следующий шаг назначен",move:"Срок перенесён",done:x.review?"Передано на проверку":"Задача выполнена"})[op];
          if(x.lead)window.invalidateKpRegistry?.();
        }
        lock(false);el.close();if(modal===el)modal=null;
        if(current!==uid||!shown())return;
        if(op==="wait"||op==="resume"){collapsed.clear();if(op==="resume"||b.d===state.today)filters.waiting=false;}
        if(op==="new"&&view!=="in")changeView("in");
        else {if(op==="new")reset();await load(true);}
        window.MPBX?.refreshMine?.();toast(text);
      }catch(err){
        lock(false);error.textContent=String(err);error.hidden=false;
      }
    };
    // Вложенные действия используют ту же карточку без разблокировки страницы.
    if(el.open){
      el.scrollTop=0;
      (el.querySelector("textarea,input")||el.querySelector("[data-exit]"))?.focus({preventScroll:true});
      return;
    }
    const root=document.documentElement;
    const startY=scrollY, startHash=location.hash;
    root.style.setProperty("--mt-gutter",Math.max(0,innerWidth-root.clientWidth)+"px");
    el.addEventListener("close",()=>{
      if(document.querySelector(".mt-modal[open]"))return;
      root.style.removeProperty("--mt-gutter");
      if(location.hash===startHash && shown() && scrollY!==startY)
        window.scrollTo({top:startY,behavior:"instant"});
    },{once:true});
    el.showModal();
  }
  C.on("logout",()=>{request++;uid=null;state=null;control=[];modal?.close();host?.remove();host=null;});
  C.on("sync",()=>{if(shown()&&Date.now()-tick>8000){tick=Date.now();load();}});
  document.addEventListener("visibilitychange",()=>{if(!document.hidden)load();});
  window.addEventListener("hashchange",()=>{if(!shown()&&modal?.open&&!saving)modal.close();});
  window.MPBMyTasks={open,refresh:()=>load(true),assigned:()=>{if(shown())changeView("out");},
    count:fallback=>state&&C.me?.id===uid&&shown()?state.items.filter(x=>x.followUp?x.followUp<=state.today:x.late||x.d===state.today||x.sender).length:fallback};
})();
