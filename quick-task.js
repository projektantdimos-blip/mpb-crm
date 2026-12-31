// Быстрое поручение использует штатный реестр, напоминания и контроль выполнения.
(() => {
  "use strict";
  const C = window.MPBC, nav = window.MPBNav;
  // Поручения CRM хранят дату и время по Москве.
  const day = offset => new Date(Date.now()+10800000+offset*86400000).toISOString().slice(0,10);
  const localClock = () => new Date(Date.now()+10800000).toISOString().slice(11,16);
  function open() {
    if (!C.loggedIn()) { C.requireLogin().then(open,()=>{}); return; }
    if (document.querySelector(".sb-task[open]")) return;
    nav.close();
    const me = C.me.id, key = "mpb_recent_assignees_"+me;
    const project = C.isEngineer()?null:location.hash.match(/^#\/task\/(\d+)/);
    const projectName = project && document.getElementById("f_customer")?.value;
    const d = nav.modal("Поставить задачу",
      '<form><div class="sb-fields">'+
      '<label class="sb-label" for="sbWhat">Что сделать</label>'+
      '<textarea id="sbWhat" rows="2" maxlength="300" required autofocus placeholder="Напишите или надиктуйте задачу" autocapitalize="sentences"></textarea>'+
      '<label class="sb-label" for="sbPerson">Исполнитель</label>'+
      '<div class="sb-people"></div><select id="sbPerson" required aria-label="Выбрать сотрудника"><option value="">Загрузка…</option></select>'+
      '<div class="sb-label">Срок <span id="sbWhen">Без срока</span></div>'+
      '<div class="sb-dates"><button type="button" data-day="0">Сегодня</button><button type="button" data-day="1">Завтра</button>'+
      '<button type="button" data-day="custom">'+nav.ico("cal")+'Дата</button></div>'+
      '<div class="sb-schedule" hidden><label>Дата<input type="date" id="sbDate" min="'+day(0)+'" max="'+day(398)+'"></label>'+
      '<label>Время, мск<input type="time" id="sbTime"></label></div>'+
      (projectName?'<label class="sb-link"><input type="checkbox" id="sbAttach" checked><span></span></label>':'')+
      '<div class="sb-alt">'+(!C.isEngineer()?'<button type="button" data-project>Задача по объекту</button>':'')+
      '<button type="button" data-ai>Поручить через ИИ</button></div></div>'+
      '<div class="sb-error" role="alert"></div><div class="sb-modal-foot"><button type="submit" class="sb-primary">Поставить задачу</button></div></form>',
      "sb-task");
    const q=s=>d.querySelector(s), form=q("form"), text=q("#sbWhat"), person=q("#sbPerson"), people=q(".sb-people"),
      date=q("#sbDate"), tm=q("#sbTime"), schedule=q(".sb-schedule"), error=q(".sb-error"), send=q("[type=submit]");
    if(projectName) q(".sb-link span").textContent="Связать с задачей «"+projectName+"»";
    const recent = () => {try{const ids=JSON.parse(localStorage.getItem(key));if(Array.isArray(ids))return ids;}catch{}return [];};
    let staff=[], choice="";
    function choose(id) {
      person.value=String(id);
      people.querySelectorAll("button").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.uid===person.value)));
      error.textContent="";
    }
    function fill(list) {
      if(!d.open || me!==C.me?.id)return;
      staff=list;
      const ids=[...new Set([...recent(),...staff.filter(p=>p.id!==me).map(p=>p.id),me])];
      const ordered=ids.map(id=>staff.find(p=>p.id===id)).filter(Boolean);
      person.replaceChildren(new Option("Выбрать сотрудника",""));
      people.replaceChildren();
      for (const [i,p] of ordered.entries()) {
        const name = p.id===me?"Себе":p.name;
        person.add(new Option(name,String(p.id)));
        if(i<3){
          const b=document.createElement("button");
          b.type="button";b.dataset.uid=p.id;b.textContent=name;b.title=name;
          b.onclick=()=>choose(p.id);people.append(b);
        }
      }
      choose("");
    }
    function loadPeople(){
      C.call("/people").then(fill).catch(()=>{
        if(!d.open)return;
        error.textContent="Не удалось загрузить сотрудников.";
        const retry=document.createElement("button");retry.textContent="Повторить";retry.type="button";
        retry.onclick=()=>{error.textContent="";retry.remove();loadPeople();};people.append(retry);
      });
    }
    if (window.MPBT?.people?.length) fill(MPBT.people); else loadPeople();
    person.onchange=()=>choose(person.value);
    function showDate() {
      schedule.hidden=!choice;
      q("#sbWhen").textContent=!choice?"Без срока":(date.value?date.value.split("-").reverse().join("."):"Выберите дату");
      q(".sb-dates").querySelectorAll("button").forEach(b=>b.setAttribute("aria-pressed",String(choice===b.dataset.day)));
      error.textContent="";
    }
    q(".sb-dates").onclick=e=>{
      const btn=e.target.closest("[data-day]");if(!btn)return;
      choice=btn.dataset.day===choice?"":btn.dataset.day;
      date.value=!choice?"":choice==="custom"?(date.value||""):day(+choice);
      if(!choice)tm.value="";
      showDate();
      if(choice==="custom"){
        date.focus();
        try { date.showPicker?.(); } catch {}
      }
    };
    date.onchange=()=>{choice=date.value===day(0)?"0":date.value===day(1)?"1":"custom";showDate();};
    showDate();
    q("[data-ai]").onclick=()=>{d.close();window.MPBAI.open(text.value);};
    if(q("[data-project]")) q("[data-project]").onclick=()=>{
      if(text.value.trim()&&!confirm("Открыть полную карточку задачи по объекту? Текст поручения не сохранится."))return;
      d.close();location.hash="#/new";
    };
    form.onsubmit=async e=>{
      e.preventDefault();
      if(d.hasAttribute("aria-busy")||me!==C.me?.id)return;
      const target=staff.find(p=>p.id===Number(person.value)), what=text.value.trim();
      if(!what){error.textContent="Укажите, что сделать.";text.focus();return;}
      if(!target){error.textContent="Выберите исполнителя.";person.focus();return;}
      if(choice && (!date.value || date.value<day(0) || (date.value===day(0)&&tm.value&&tm.value<=localClock()))){
        error.textContent="Выберите дату и время в будущем или уберите срок.";return;
      }
      const attach=q("#sbAttach")?.checked;
      const body={to_id:target.id,what,due:date.value,tm:date.value?tm.value:"",wait:target.id!==me,remind:"before2h",src:"quick_task",
        task_row:attach?Number(project[1]):0, task_label:attach?projectName.slice(0,160):""};
      d.setAttribute("aria-busy","true");send.textContent="Сохраняю…";
      d.querySelectorAll("button,input,textarea,select").forEach(b=>b.disabled=true);
      try {
        await C.call("/orders",{body});
      } catch(err) {
        d.removeAttribute("aria-busy");d.querySelectorAll("button,input,textarea,select").forEach(b=>b.disabled=false);
        send.textContent="Поставить задачу";error.textContent="Не удалось подтвердить создание. "+String(err);return;
      }
      if(C.me?.id!==me)return;
      try{localStorage.setItem(key,JSON.stringify([target.id,...recent().filter(id=>id!==target.id)].slice(0,3)));}catch{}
      d.close();
      window.MPBT.util.toast(target.id===me?"Задача поставлена себе":"Поручение создано · "+target.name);
      C.fast?.();
      if(sectionForHash(location.hash)==="ai")window.MPBAI.render();
      if(target.id===me)window.MPBX.refreshMine(true);
    };
    // В браузере телефона клавиатура может уменьшить только видимую часть страницы.
    // На стенде эта часть измеряется у родителя, поскольку CRM открыта во фрейме.
    const host=window.frameElement?window.parent:window, vv=host.visualViewport;
    if(vv && matchMedia("(max-width:900px)").matches) {
      const resize=()=>{
        const frameY=window.frameElement?.getBoundingClientRect().top || 0;
        const bottom=Math.max(0,innerHeight+frameY-vv.offsetTop-vv.height);
        d.style.bottom=Math.round(bottom)+"px";
        d.style.maxHeight=Math.max(130, Math.round(Math.min(innerHeight-bottom,vv.height))-8)+"px";
      };
      vv.addEventListener("resize",resize);
      vv.addEventListener("scroll",resize);
      d.addEventListener("close",()=>{vv.removeEventListener("resize",resize);vv.removeEventListener("scroll",resize);},{once:true});
      resize();
    }
    text.focus({preventScroll:true});
  }
  document.addEventListener("click",e=>{if(e.target.closest("[data-fast-task]")){e.preventDefault();open();}});
  window.MPBQuickTask={button:()=>C.me && C.me.role!=="admin"?"":
    '<button type="button" class="sb-chat-task" data-fast-task aria-label="Поставить задачу" title="Поставить задачу">'+nav.ico("plus")+'</button>'};
})();
