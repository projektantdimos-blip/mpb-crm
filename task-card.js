// «Все задачи» — работа с выбранной строкой без перехода в отдельную форму.
window.MPBTaskCard = (() => {
  "use strict";
  const paths={
    copy:'<rect x="8" y="8" width="12" height="13" rx="2"/><path d="M5 16H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v1"/>',
    more:'<path stroke-width="3.3" d="M5 12h.01M12 12h.01M19 12h.01"/>',
    pen:'<path d="m15 5 4 4M4 20l5-1L21 7a2.8 2.8 0 0 0-4-4L5 15z"/>',
    box:'<path d="M3 7l9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5m-9 5v10 M7.5 4.5l9 5"/>'
  };
  const drafts=new Map();
  let user;
  let refreshPayment;
  document.addEventListener("DOMContentLoaded",()=>{
    window.MPBC?.on("data",()=>refreshPayment?.());
  });
  const rub=value=>Number(value).toLocaleString("ru-RU",{
    minimumFractionDigits:Number.isInteger(Number(value))?0:2,maximumFractionDigits:2
  })+"\u00a0₽";
  function duration(n){
    const ending=n%100>=11 && n%100<=14 ? "дней" : n%10===1?"день":n%10>=2 && n%10<=4?"дня":"дней";
    return n+" "+ending;
  }
  const days=(iso,base=todayISO())=>Math.round((Date.parse(iso)-Date.parse(base))/86400000);
  // Совместимость с общим текстовым полем CRM. Текст до первой новой записи остаётся целиком.
  function notes(text){
    if(!text)return [];
    return text.split(/\n\n(?=\[\d{2}\.\d{2}\.\d{4} \d{2}:\d{2} · [^\n]+\]\n)/).map(part=>{
      const match=part.match(/^\[(\d{2}\.\d{2}\.\d{4} \d{2}:\d{2} · [^\n]+)\]\n/);
      return match?{by:match[1],body:part.slice(match[0].length)}:{by:"",body:part};
    }).reverse();
  }
  function append(text,body){
    const now=new Date(),date=fmtDate(localISO(now))+" "+now.toTimeString().slice(0,5);
    const name=String(window.MPBC?.me?.name||"Сотрудник").replace(/[\r\n]/g," ");
    return (text?text+"\n\n":"")+"["+date+" · "+name+"]\n"+body.trim();
  }
  function mount(layout,api){
    const {person,work,shortDate,contractNumber,valid,customer}=api;
    const id=window.MPBC?.me?.id;
    if(user!==id){drafts.clear();user=id;}
    const panel=document.createElement("aside"), pop=document.createElement("dialog");
    panel.id="tc-panel";panel.className="tc-panel";panel.hidden=true;panel.tabIndex=-1;
    panel.setAttribute("aria-labelledby","tc-title");
    pop.className="tc-popup";pop.setAttribute("aria-labelledby","tc-heading");
    layout.append(panel,pop);
    const find=selector=>panel.querySelector(selector);
    const field=selector=>pop.querySelector(selector);
    const ico=name=>paths[name]?`<svg class="i" aria-hidden="true" viewBox="0 0 24 24">${paths[name]}</svg>`:api.ico(name);
    const iconButton=(name,action,label)=>`<button type="button" class="tc-icon" data-tc="${action}" title="${label}" aria-label="${label}">${ico(name)}</button>`;
    const date=iso=>valid(iso)?shortDate(iso,todayISO()):"Без срока";
    let t,draft,saving=false,toastTimer,summary,expires=0,target;
    function toast(message){
      const el=find(".tc-toast");
      if(!el)return;
      clearTimeout(toastTimer);
      el.textContent=message;
      el.hidden=false;
      toastTimer=setTimeout(()=>el.hidden=true,2900);
    }
    function dialog(title,content,kind=""){
      pop.className="tc-popup "+kind;
      pop.innerHTML=`<div class="tc-line tc-heading"><h2 id="tc-heading">${title}</h2>${iconButton("x","dismiss","Закрыть окно")}</div>
        <div class="tc-error" role="alert" hidden></div>${content}`;
      if(!pop.open)pop.showModal();
      pop.scrollTop=0;
    }
    const actions=(act,label,del=false)=>`<div class="tc-end">
      <button type="button" class="tc-outline" data-tc="dismiss">Отмена</button>
      <button type="button" class="tc-primary ${del?"tc-delete":""}" data-tc="${act}">${label}</button></div>`;
    function fail(message){
      const host=pop.open?pop:panel;
      const err=host.querySelector(".tc-error");
      err.hidden=false;err.textContent=message;
      err.scrollIntoView({block:"nearest"});
    }
    function contract(){
      const n=valid(t.dueDate)?days(t.dueDate):null;
      const color=t.closed||n===null?"":n<0?"late":n<=2?"soon":"safe";
      const label=t.closed?"Закрыто":n===null?"Срок не задан":n<0?"Просрочено на "+duration(-n):n===0?"Сдать сегодня":"До сдачи "+duration(n);
      const start=valid(t.startDate)?`с <b title="Начало работ">${fmtDate(t.startDate)}</b>`:"";
      const end=n!==null?`${start?"по":"до"} <b title="Срок договора">${fmtDate(t.dueDate)}</b>`:"";
      return `<div class="tc-line tc-contract"><span>Договор ${contractNumber(t)} <span class="tc-period">${start} ${end}</span></span>
        <strong class="tc-${color}">${label}</strong></div>`;
    }
    // Оплата обновляется отдельно от комментария и срока, сохраняя черновик.
    function amountButton(value,quoteAmount){
      return `<button type="button" class="tc-amount" data-tc="amount" title="Изменить сумму задачи по договору">
        ${quoteAmount?"Сумма КП":"Сумма задачи"} <b>${value||quoteAmount?rub(value||quoteAmount):"Указать"}</b>${ico("pen")}</button>`;
    }
    function paymentFlag(label,on,manual,editable=false){
      const state=on===null?"unknown":on?"yes":"no";
      const source=manual?"Вручную · "+manual.by+" · "+manualDate(manual.at):on?"Подтверждено по поступлениям из 1С":"Поступлений из 1С нет";
      const hint=editable?manual?source+". Нажмите, чтобы снять ручную отметку":"Нажмите, чтобы подтвердить полную оплату вручную":source;
      const attrs=`class="tc-flag" data-state="${state}" aria-label="${label} — ${esc(hint)}" title="${esc(hint)}"`;
      const content=`<i aria-hidden="true">${on?ico("check"):""}</i>${label}`;
      return editable?`<button type="button" data-tc="manual-payment" role="checkbox" aria-checked="${!!on}" ${attrs}>${content}</button>`
        :`<span role="img" ${attrs}>${content}</span>`;
    }
    const manualDate=at=>new Date(at*1000).toLocaleString("ru-RU",{day:"2-digit",month:"2-digit",year:"numeric",hour:"2-digit",minute:"2-digit"});
    let paymentVersion=0, paymentInfo, pendingPayment;
    function confirmPayment(){
      const info=paymentInfo;
      if(!info||info.row!==t.row)return;
      const mark=info.manualPaid;
      const amount=info.taskAmount||info.quoteAmount||"";
      const title=mark?"Снять ручную отметку об оплате?":"Точно хотите отметить задачу как полностью оплаченную?";
      const note=mark?(info.fullyPaidBy1C?"Полная оплата подтверждена в 1С. Обе галочки останутся.":"Отметки пересчитаются по поступлениям из 1С.")
        :"В карточке появится отметка «Вручную». Сумма поступлений из 1С не изменится.";
      const quote=info.leadRow?`<p>Статус КП № ${Number(info.leadRow)-1} ${mark?"будет пересчитан":"изменится на «Оплачено»"}.</p>`:"";
      pendingPayment={row:t.row,body:{paid:!mark,expectedAt:mark?.at??null,expectedAmount:amount}};
      dialog(title,`<div class="tc-proposal"><strong>№ ${t.row} · ${esc(customer(t))}</strong>
        ${t.address?`<p>${esc(t.address)}</p>`:""}<div>${amount?rub(amount):"Сумма не указана"}</div></div>
        ${mark?`<p>Отметил(а) ${esc(mark.by)} · ${manualDate(mark.at)}</p>`:""}<p>${note}</p>${quote}
        ${actions("confirm-payment",mark?"Снять отметку":"Да, оплачено")}`);
      field(".tc-end [data-tc=dismiss]").focus();
    }
    async function savePayment(){
      const pending=pendingPayment;
      if(!pending||pending.row!==t.row||!pop.open||saving)return;
      const row=pending.row;
      const current=()=>panel.isConnected&&!panel.hidden&&t.row===row&&window.MPBC?.me?.id===id;
      const buttons=[...pop.querySelectorAll("button")];
      saving=true;panel.inert=true;
      buttons.forEach(b=>b.disabled=true);
      try{
        const info=await MPBC.call("/onec/task/"+Number(row)+"/manual",{body:{...pending.body,confirmed:true}});
        if(!current())return;
        pop.close();
        renderPayment(find(".tc-payment"),info);
        toast(pending.body.paid?"Полная оплата отмечена вручную":info.fullyPaid?"Ручная отметка снята. Оплата подтверждена в 1С":"Ручная отметка снята");
      }catch(error){
        if(!current())return;
        pop.close();fail(String(error));payments();
      }finally{
        saving=false;panel.inert=false;
        buttons.forEach(b=>b.disabled=false);
        pendingPayment=null;
      }
    }
    function renderPayment(box,info){
      ++paymentVersion;
      paymentInfo={...info,row:t.row};
      if(!field("[data-meta=taskAmount]")){
        t.taskAmount=info.taskAmount;t.postpay=!!info.postpay;
      }
      const mark=info.manualPaid;
      const quote=info.leadRow?`<a href="#/kpreg/lead/${Number(info.leadRow)}" title="Открыть связанное КП">КП № ${Number(info.leadRow)-1}</a>`:"";
      const term=info.postpay?'<span class="tc-postpay" title="Оплата после сдачи работ">Постоплата</span>':"";
      const received=info.received!==undefined?`<span>${mark?"По 1С":"Поступило"} <b>${rub(info.received)}</b></span>`:"";
      const rest=Number(info.balance);
      const detail=mark?`<small class="tc-manual" title="${esc(mark.by)} · ${manualDate(mark.at)}">Вручную · ${esc(mark.by)}</small>`
        :!info.hasPayment||!rest?"":`<small class="tc-balance">${rest>0?"Остаток":"Переплата"} ${rub(Math.abs(rest))}</small>`;
      box.innerHTML=`<div>${amountButton(info.taskAmount,info.quoteAmount)}${quote}${term}${received}</div>
        <div class="tc-flags">${paymentFlag("Есть оплата",info.hasPayment,mark)}${paymentFlag("Оплачено полностью",info.fullyPaid,mark,!!mark||!info.fullyPaid)}${detail}</div>`;
    }
    async function payments(){
      const box=find(".tc-payment");
      if(!box||!box.isConnected)return;
      const version=++paymentVersion;
      const active=()=>box.isConnected&&version===paymentVersion&&window.MPBC?.me?.id===id;
      try{
        const info=await MPBC.call("/onec/task/"+Number(t.row));
        if(!active())return;
        renderPayment(box,info);
      }catch{
        if(active())box.innerHTML=`<div>${amountButton(t.taskAmount)}<button data-tc="retry-payment">Проверить ещё раз</button></div><small>Не удалось проверить оплаты из 1С</small>`;
      }
    }
    function warning(iso,limit=t.dueDate){
      if(!valid(iso))return "";
      if(valid(limit) && iso>limit)return "Срок этапа позже срока договора на "+duration(days(iso,limit))+".";
      if(iso<todayISO())return "Срок этапа прошёл "+duration(-days(iso))+" назад.";
      return "";
    }
    function timing(){
      const iso=draft.deadline, n=valid(iso)?days(iso):null;
      const status=n===null?"":n<0?"late":n<=2?"soon":"";
      const label=(n===0?"Сегодня, ":n===1?"Завтра, ":"")+date(iso);
      const opts=[[0,"Сегодня"],[1,"Завтра"],[3,"+3 дня"]].filter(([i])=>i!==n).slice(-2);
      return `<div class="tc-when"><span>Срок этапа</span>
        <label class="tc-pick tc-${status}">${ico("cal")}${label}${ico("down")}
        <input type="date" data-deadline value="${esc(iso)}" aria-label="Срок этапа"></label>
        <div class="tc-shortcuts">${opts.map(([i,l])=>`<button data-days="${i}" class="tc-outline" title="${fmtDate(addDays(todayISO(),i))}">${l}</button>`).join("")}</div></div>
        <div class="tc-warning" role="status">${warning(iso)}</div>`;
    }
    function focus(){
      const stages=stagesFor(t.workType), idx=stages.findIndex(x=>x.name===t.stage);
      const next=idx<0?null:stages[idx+1];
      const meter=stages.map((s,i)=>`<i class="${i<idx?"past":i===idx?"now":""}" title="${esc(s.name)}"></i>`).join("");
      const now=`<div class="tc-line tc-now"><h3>${esc(t.stage||"Этап не задан")}</h3>${person(t)}</div>`;
      if(t.closed)return `<section class="tc-section"><div class="tc-line"><strong>Задача закрыта</strong>
        <button class="tc-outline" data-tc="finish">Вернуть в работу</button></div>${now}</section>`;
      const change=next
        ? `<div><small>Далее · ${esc(next.who||"Не назначен")}</small><strong>${esc(next.name)}</strong></div>
            <button class="tc-primary" data-tc="advance">${next.who===t.responsible?"Следующий этап":"Передать этап"} ${ico("arrow")}</button>`
        : idx<0 ? '<span>Этап вне текущего набора</span><button class="tc-outline" data-tc="steps">Выбрать этап</button>'
        : '<span>Последний этап</span><button class="tc-outline" data-tc="finish">Закрыть задачу</button>';
      return `<section class="tc-section">
        <div class="tc-line tc-progress">${idx<0?"Текущий этап":"Этап "+(idx+1)+" из "+stages.length}
          <span class="tc-meter" aria-hidden="true">${meter}</span><button data-tc="steps">Все этапы ${ico("down")}</button></div>
        ${now}<div id="tc-timing">${timing()}</div>
        <div class="tc-handoff">${change}</div></section>`;
    }
    function note(){
      const all=notes(t.comment), last=all[0];
      return `<section class="tc-section tc-notes">
        <div class="tc-line"><h3>${last?"Последний комментарий":"Комментарий"}</h3>
          <button data-tc="history">${ico("history")} История · ${all.length}</button></div>
        ${last?`<div class="tc-text">${esc(last.body)}</div>${last.by?"<small>"+esc(last.by)+"</small>":""}`:""}
        <textarea id="tc-comment" rows="2" maxlength="49000" aria-label="Добавить комментарий" placeholder="Что сделано или чего ждём?">${esc(draft.text)}</textarea>
        <div class="tc-line tc-save"><small aria-live="polite"></small><button data-tc="cancel" hidden>Отменить</button>
          <button class="tc-primary" data-tc="save">${ico("check")} Сохранить</button></div></section>`;
    }
    function contact(){
      const phone=t.siteContactPhone;
      return `<div class="tc-line tc-contact">
        <button data-tc="meta" title="Изменить ФИО и телефон"><small>ФИО на объекте</small>${esc(t.siteContact||"Указать ФИО")}</button>
        ${phone?`<button class="tc-phone" data-tc="phone" title="Скопировать телефон">${ico("phone")} ${esc(phone)} ${ico("copy")}</button>`:iconButton("pen","meta","Изменить ФИО и телефон")}
        </div>`;
    }
    async function supplies(){
      const btn=find('[data-tc="supplies"]');
      if(!btn || !window.DealDesk || !await DealDesk.available() || !btn.isConnected)return;
      btn.hidden=false;
      const label=btn.querySelector("span");
      try{
        if(!summary || Date.now()>expires){
          summary=DealDesk.taskSummaries();
          expires=Date.now()+30000;
        }
        const item=(await summary).get(t.row);
        if(!btn.isConnected)return;
        label.className=item?.late?"tc-late":item?.waiting?"tc-soon":"";
        label.textContent=item?.late?"Просрочено · "+item.late:item?.waiting?"Ожидаем · "+item.waiting+(item.last?" · до "+date(item.last):""):item?.received?"Получено · "+item.received:"Нет записей";
      }catch{summary=null;label.textContent="Открыть";}
    }
    function state(){
      const changed=draft.deadline!==(t.deadline||"");
      const dirty=changed||!!draft.text.trim();
      if(dirty)drafts.set(t.row,draft);else drafts.delete(t.row);
      find('[data-tc="save"]').disabled=!dirty||saving;
      find('[data-tc="cancel"]').hidden=!dirty;
      find('.tc-save small').textContent=changed?"Срок не сохранён":dirty?"Черновик · Ctrl + Enter":"Ctrl + Enter";
    }
    function show(task,message=""){
      t=task;
      const stored=drafts.get(t.row);
      const stale=stored && stored.base!==(t.deadline||"") && stored.deadline!==stored.base;
      if(stored && (stored.deadline===stored.base||stale))stored.deadline=stored.base=t.deadline||"";
      draft=stored||{deadline:t.deadline||"",base:t.deadline||"",text:""};
      panel.hidden=false;
      panel.style.setProperty("--tt-type",wtColor(t.workType));
      panel.innerHTML=`<header class="tc-line tc-bar">
        <div class="tc-pager">${iconButton("prev","prev","Предыдущая задача")}<small aria-live="polite"></small>${iconButton("next","next","Следующая задача")}</div>
        <div>
        ${iconButton("bell","remind","Напомнить")}${iconButton("chat","chat","Обсуждение")}${iconButton("more","more","Действия с задачей")}${iconButton("x","close","Свернуть карточку")}</div></header>
        <div class="tc-body">
          <div class="tc-error" role="alert" hidden></div>
          <div class="tc-line tc-object"><div><h2 id="tc-title">${esc(customer(t))}</h2>${work(t)}</div>${iconButton("pen","meta","Изменить данные задачи")}</div>
          <button class="tc-address" data-tc="address" title="Скопировать адрес">${ico("pin")}<span>${esc(t.address||"Указать адрес")}</span>${ico(t.address?"copy":"pen")}</button>
          ${contract()}
          <section class="tc-payment" aria-label="Оплата задачи" aria-live="polite">
            <div>${amountButton(t.taskAmount)}</div><small>Проверяю поступления из 1С…</small>
          </section>
          ${focus()}${note()}${contact()}
          <button class="tc-supply" data-tc="supplies" hidden>${ico("box")} Поставки <span></span>${ico("next")}</button>
        </div><div class="tc-toast" role="status" hidden></div>`;
      state();
      refreshPayment=payments;
      payments();
      supplies();
      if(stale)fail("Срок этапа изменился. Показана дата из CRM. Проверьте её перед сохранением.");
      else if(message)toast(message);
      if(!layout.querySelector(".tt-root").offsetWidth)panel.focus({preventScroll:true});
    }
    function position(index,total){
      if(panel.hidden)return;
      find('.tc-bar small').textContent=index<0?"№ "+t.row:(index+1)+" из "+total;
      find('[data-tc="prev"]').disabled=index<1;
      find('[data-tc="next"]').disabled=index<0||index>=total-1;
    }
    function dateChanged(value){
      if(!valid(value) && value!=="")return;
      draft.deadline=value;
      draft.base=t.deadline||"";
      find("#tc-timing").innerHTML=timing();
      state();
    }

    function steps(){
      dialog("Все этапы",`<div class="tc-options">${stagesFor(t.workType).map((s,i)=>
        `<button data-index="${i}" aria-current="${s.name===t.stage?"step":"false"}"><b>${i+1}</b><span>${esc(s.name)}</span><small>${esc(s.who)}</small></button>`).join("")}</div>`);
    }
    function transfer(stage){
      if(!stage||stage.name===t.stage){pop.close();return;}
      target=stage;
      const n=Number(stage.days);
      const proposed=Number.isFinite(n)&&n>=0?addDays(todayISO(),n):"";
      const names={Алексей:"Алексею",Дмитрий:"Дмитрию",Игорь:"Игорю",Максим:"Максиму",Кристина:"Кристине"};
      const label=stage.who===t.responsible?"Сменить этап":Object.hasOwn(names,stage.who)?"Передать "+names[stage.who]:"Передать этап";
      dialog("Сменить этап",`<p>${esc(customer(t))} · ${esc(t.stage)}</p>
        <div class="tc-proposal"><small>Новый этап</small><h3>${esc(stage.name)}</h3>${person({responsible:stage.who})}</div>
        <label>Срок нового этапа<input type="date" id="tc-next" value="${proposed}"></label>
        <small>${proposed?"По настройкам этапа · "+duration(n)+". ":""}${valid(t.dueDate)?"Договор до "+fmtDate(t.dueDate)+".":"Срок договора не задан."}</small>
        <div class="tc-warning" role="status">${warning(proposed)}</div>
        <label>Результат или пояснение<textarea maxlength="49000" id="tc-result" rows="2" placeholder="Необязательно">${esc(draft.text)}</textarea></label>
        ${actions("commit",label)}`);
    }
    const metaKeys={customer:"Заказчик",contractNo:"Номер договора",taskAmount:"Сумма задачи, ₽",address:"Адрес объекта",startDate:"Начало работ",dueDate:"Срок договора",siteContact:"ФИО на объекте",siteContactPhone:"Телефон"};
    function meta(){
      const names=(window.MPBS?.poolNames()||[]).filter(n=>n!=="Стандартный");
      if(!names.includes(t.workType))names.unshift(t.workType);
      dialog("Данные задачи",`<div class="tc-grid">
        ${Object.entries(metaKeys).map(([k,l])=>{
          const amount=k==="taskAmount";
          const value=amount?String(t[k]||"").replace(".",","):t[k];
          return `<label>${l}<input data-meta="${k}" type="${k.endsWith("Date")?"date":k==="siteContactPhone"?"tel":"text"}"
            ${amount?'inputmode="decimal" placeholder="По договору, включая аванс"':""} value="${esc(value)}"></label>`;
        }).join("")}
        <label class="mpb-postpay"><input type="checkbox" id="tc-postpay" ${t.postpay?"checked":""}>Постоплата <small>после сдачи работ</small></label>
        <label>Вид работы<select id="tc-work">${names.map(n=>`<option value="${esc(n)}" ${n===t.workType?"selected":""}>${esc(n||"Не указан")}</option>`).join("")}</select></label>
        <label>Этап<select id="tc-stage"></select></label></div>
        <div class="tc-warning" role="status"></div>
        ${actions("save-meta","Сохранить данные")}`,"tc-wide");
      function choices(){
        const wt=field("#tc-work").value,sel=field("#tc-stage");
        const values=stagesFor(wt).map(s=>s.name);
        if(wt===t.workType&&!values.includes(t.stage))values.unshift(t.stage);
        sel.replaceChildren(...values.map(n=>new Option(n||"Не задан",n,false,n===t.stage)));
        sel.disabled=wt===t.workType;
      }
      field("#tc-work").onchange=choices;
      function check(){
        field(".tc-warning").textContent=warning(t.deadline,field('[data-meta="dueDate"]').value);
      }
      field('[data-meta="dueDate"]').oninput=check;
      choices();check();
    }
    function saveMeta(){
      const data={};
      for(const input of pop.querySelectorAll("[data-meta]")){
        const k=input.dataset.meta;
        const value=k==="taskAmount"?input.value.trim().replace(",","."):input.value.trim();
        if(value!==(t[k]||""))data[k]=value;
      }
      if(field("#tc-postpay").checked!==!!t.postpay)data.postpay=field("#tc-postpay").checked;
      if(field("#tc-work").value!==t.workType){
        data.workType=field("#tc-work").value;data.stage=field("#tc-stage").value;
      }
      const merged={...t,...data};
      if(merged.startDate && merged.dueDate && merged.startDate>merged.dueDate)return fail("Начало работ позже срока договора.");
      if(!Object.keys(data).length)return pop.close();
      save(data,"Данные обновлены");
    }
    function menu(){
      dialog("Действия с задачей",`<div class="tc-options">
        <button data-tc="meta">${ico("pen")} Изменить данные</button>
        <button data-tc="history">${ico("history")} История комментариев</button>
        <div class="task-request"></div>
        <button data-tc="finish">${ico("check")} ${t.closed?"Вернуть в работу":"Закрыть задачу"}</button>
        <button data-tc="delete" class="tc-late">${ico("trash")} Удалить задачу</button>
        </div>`);
      window.mountTaskRequest(field(".task-request"),t.workType||"",t);
    }
    // Одно сохранение на действие. Не отправляем снимок всех полей при смене срока.
    async function save(patch,message,body="",consume=false){
      if(saving)return;
      const row=t.row;
      saving=true;panel.inert=true;
      const controls=[...pop.querySelectorAll("button:enabled,input:enabled,textarea:enabled,select:enabled")];
      controls.forEach(b=>b.disabled=true);
      const main=field(".tc-primary");
      const originalLabel=main?.textContent;
      if(main)main.textContent="Сохраняю…";
      function unlock(){
        saving=false;panel.inert=false;
        controls.forEach(b=>b.disabled=false);
        if(main)main.textContent=originalLabel;
      }
      try{
        const before=await callServer("api_getTask",row);
        if(!layout.isConnected)return;
        if(!before)throw Error("Задача уже удалена. Обновите список.");
        const watched=new Set(patch?Object.keys(patch):Object.keys(t));
        if(!patch || "stage" in patch || "deadline" in patch || "closed" in patch)
          ["stage","closed","workType","deadline","dueDate"].forEach(k=>watched.add(k));
        if([...watched].some(k=>before[k]!==t[k])||
           (patch && consume && !("stage" in patch) && "deadline" in patch && draft.base!==(before.deadline||""))){
          throw Error("Данные задачи изменились. Обновите список и проверьте срок и этап перед сохранением.");
        }
        if(!patch){
          await callServer("api_deleteTask",row);
          drafts.delete(row);
          unlock();pop.close();api.changed(t,null,message);return;
        }
        if(body.trim()){
          patch.comment=append(before.comment,body);
          if(patch.comment.length>50000)throw Error("Комментарий не помещается в поле CRM. Сократите текст или используйте обсуждение.");
        }
        await callServer("api_saveTask",row,patch);
        if(consume)drafts.delete(row);
        const merged={...before,...patch};
        if("stage" in patch)merged.responsible=window.MPBS?.whoOf(merged.stage,merged.workType)||"";
        const fresh=await callServer("api_getTask",row).catch(()=>merged);
        unlock();
        if(!layout.isConnected)return;
        pop.close();
        const archived=fresh?.closed&&(fresh.stage==="Работа сдана"||fresh.stage===stagesFor(fresh.workType).at(-1)?.name);
        api.changed(t,archived?null:fresh,archived?"Задача закрыта и перенесена в архив":message);
      }catch(e){
        unlock();
        if(layout.isConnected)fail("Не сохранено. "+(e.message||String(e)));
      }
    }
    function saveNote(confirmed=false){
      const patch={};
      if(draft.deadline!==(t.deadline||"")){
        patch.deadline=draft.deadline;
        if(!confirmed && valid(t.dueDate) && patch.deadline>t.dueDate){
          dialog("Срок позже договора",`<p>Этап до ${fmtDate(patch.deadline)}, договор до ${fmtDate(t.dueDate)}. Проверьте дату.</p>${actions("confirm-date","Оставить дату")}`);return;
        }
      }
      if(!draft.text.trim() && !("deadline" in patch))return;
      save(patch,"Сохранено",draft.text,true);
    }
    async function copy(value){
      try{await navigator.clipboard.writeText(value);toast("Скопировано");}
      catch{
        dialog("Скопировать",`<textarea readonly>${esc(value)}</textarea><small>Скопируйте выделенный текст.</small>`);
        field("textarea").select();
      }
    }
    function handle(e){
      if(saving)return;
      const btn=e.target.closest("button");
      if(!btn)return;
      const d=btn.dataset;
      if(d.days!==undefined)return dateChanged(addDays(todayISO(),Number(d.days)));
      if(d.index!==undefined)return transfer(stagesFor(t.workType)[+d.index]);
      switch(d.tc){
        case "prev":return api.move(-1);
        case "next":return api.move(1);
        case "close":return api.close();
        case "dismiss":return pop.close();
        case "remind":return window.MPBX.remindTask(t.row,t.customer);
        case "chat":return window.MPBT.openTaskRoom(t.row,t.customer);
        case "address":return t.address?copy(t.address):meta();
        case "phone":return copy(t.siteContactPhone);
        case "amount":meta();field("[data-meta=taskAmount]").select();return;
        case "retry-payment":return payments();
        case "manual-payment":return confirmPayment();
        case "confirm-payment":return savePayment();
        case "steps":return steps();
        case "advance":{
          const stages=stagesFor(t.workType),i=stages.findIndex(x=>x.name===t.stage);
          if(i>=0 && stages[i+1])transfer(stages[i+1]);
          return;
        }
        case "commit":{
          const dt=field("#tc-next");
          if(!dt.value){dt.focus();return fail("Укажите срок нового этапа.");}
          return save({stage:target.name,deadline:dt.value},"Этап изменён",field("#tc-result").value,true);
        }
        case "more":return menu();
        case "meta":return meta();
        case "save-meta":return saveMeta();
        case "cancel":
          draft.deadline=draft.base=t.deadline||"";draft.text="";find("#tc-comment").value="";
          if(!t.closed)dateChanged(draft.deadline);
          return state();
        case "save":return saveNote();
        case "confirm-date":return saveNote(true);
        case "history":{
          const entries=notes(t.comment);
          return dialog("История комментариев",entries.length?entries.map(x=>
            `<div class="tc-entry"><small>${esc(x.by||"Исходный комментарий")}</small><div>${esc(x.body)}</div></div>`).join(""):"<p>Комментариев пока нет.</p>");
        }
        case "supplies":
          dialog("Поставки",'<section id="taskDeliveries">Загружаю поставки…</section>',"tc-wide tc-deliveries");
          return DealDesk.supplies(field("#taskDeliveries"),t);
        case "finish":{
          const closed=t.closed;
          const archive=!closed && (t.stage==="Работа сдана"||t.stage===stagesFor(t.workType).at(-1)?.name);
          return dialog(closed?"Вернуть задачу в работу?":"Закрыть задачу?",`<p>${esc(customer(t))} · ${esc(t.stage)}</p>
            ${archive?"<p>Задача перейдёт в архив.</p>":""}${draft.text.trim()?"<p>Комментарий сохранится вместе с задачей.</p>":""}
            ${actions("toggle",closed?"Вернуть в работу":"Закрыть задачу")}`);
        }
        case "toggle":return save({closed:!t.closed},t.closed?"Задача возвращена в работу":"Задача закрыта",draft.text,true);
        case "delete":return dialog("Удалить задачу?",`<p>${esc(customer(t))} · ${contractNumber(t)}</p><p>Это действие необратимо.</p>${actions("remove","Удалить задачу",true)}`);
        case "remove":return save(null,"Задача удалена");
      }
    }
    function keys(e){
      if(panel.hidden||pop.open||e.defaultPrevented||saving||e.altKey||e.metaKey||e.isComposing)return;
      if(e.target===find("#tc-comment")&&e.key==="Enter"&&e.ctrlKey){e.preventDefault();saveNote();return;}
      if(e.ctrlKey||e.target.closest("input,textarea,select,[contenteditable=true],dialog") || document.querySelector("dialog[open]"))return;
      if(!layout.contains(e.target) && e.target!==document.body)return;
      if(e.key==="Escape")api.close();
      else if(e.key==="ArrowLeft")api.move(-1);
      else if(e.key==="ArrowRight")api.move(1);
      else return;
      e.preventDefault();
    }
    panel.addEventListener("click",handle);
    panel.addEventListener("input",e=>{
      if(e.target.id==="tc-comment"){draft.text=e.target.value;state();}
    });
    panel.addEventListener("change",e=>{if(e.target.hasAttribute("data-deadline"))dateChanged(e.target.value);});
    pop.addEventListener("click",handle);
    pop.addEventListener("input",e=>{
      if(e.target.id==="tc-next")field(".tc-warning").textContent=warning(e.target.value);
      if(e.target.id==="tc-result"){draft.text=find("#tc-comment").value=e.target.value;state();}
    });
    pop.addEventListener("cancel",e=>{if(saving)e.preventDefault();});
    pop.addEventListener("close",()=>{
      if(pop.classList.contains("tc-deliveries")){summary=null;supplies();}
      if(!pop.open)pop.replaceChildren();
    });
    document.addEventListener("keydown",keys);
    function hide(){refreshPayment=null;clearTimeout(toastTimer);pop.close();panel.hidden=true;panel.replaceChildren();}
    return {show,hide,position,busy:()=>saving,destroy(){hide();document.removeEventListener("keydown",keys);}};
  }
  return {mount};
})();
