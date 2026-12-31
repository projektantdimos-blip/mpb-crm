// Навигация общей оболочки. Одно и то же меню на компьютере и в мобильной шторке.
(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const side = document.querySelector(".sb-side"), nav = $("topnav"), bar = $("bottomnav"), drawer = $("sbDrawer");
  const phone = matchMedia("(max-width:900px)");
  const groups = [
    ["Работа", "briefcase", [
      ["tasks","Все задачи","list","#/"], ["my","Мои задачи","tasks"],
      ["cal","Календарь","cal"], ["dash","Сводка","chart"], ["supplies","Поставки оборудования","layers"], ["to","ТО МПБ","wrench"]
    ]],
    ["Клиенты и продажи", "users", [
      ["clients","Клиенты","client"], ["kpreg","Реестр КП","file","#/kpreg/"], ["kpc","Конструктор КП","calc"],
      ["calculations","Расчёт стоимости","calc"], ["contracts","Договоры","doc"], ["pay","Реестр оплат","wallet"]
    ]],
    ["Общение", "both", [["chat","Переписка","chat"], ["team","Команда","team"]]],
    ["Система", "slides", [
      ["auto","Автоматизация","zap"], ["stages","Этапы и сроки","layers"], ["log","Журнал изменений","history"], ["me","Личный кабинет","user"]
    ]]
  ];
  const paths = {
    star:'<path d="m12 2 3.08 6.46 7.18.96-5.22 5.03 1.3 7.05-6.34-3.43-6.34 3.43 1.3-7.05-5.22-5.03 7.18-.96z"/>',
    pen:'<path d="M14 5.5l4.5 4.5M4 20l5.5-1 11-11a1.8 1.8 0 0 0 0-2.5l-2-2a1.8 1.8 0 0 0-2.5 0l-11 11z"/>',
    client:'<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M2 8h3m-3 8h3m4.5 0a3.3 3.3 0 0 1 6.3 0"/><circle cx="12.6" cy="9.5" r="2"/>',
    both:'<path d="M15.5 12q-1 3.5-6 3.5Q8 15.5 7 15l-4.5 1.5 1.1-4Q2 11 2 9a7 6.5 0 0 1 13.6-2"/><path d="M22 14a6 5.8 0 0 0-12 0 6 5.8 0 0 0 8 5.5l4 1.2-1-3.2a5.8 5.8 0 0 0 1-3.5Z"/>',
    slides:'<path d="M3 6h3m5 0h10M3 18h3m5 0h10M3 12h10m5 0h3"/><circle cx="8.5" cy="6" r="2.1"/><circle cx="8.5" cy="18" r="2.1"/><circle cx="15.5" cy="12" r="2.1"/>',
    next:'<path d="m9 6 6 6-6 6"/>', up:'<path d="m6 15 6-6 6 6"/>', down:'<path d="m6 9 6 6 6-6"/>',
    doc:'<path d="M13 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9zM13 2v7h7M8 13h8m-8 4h6"/>',
    close:'<path d="m6 6 12 12M6 18 18 6"/>'
  };
  const ico = k => paths[k] ? '<svg aria-hidden="true" class="i sb-'+k+'" viewBox="0 0 24 24">'+paths[k]+'</svg>' : icon(k);
  let C, active, selected, links, defaults, uid, expanded = new Set();
  function menu() {
    const role = C?.me?.role, engineer = isEngineer();
    const available = groups.map(([name, ic, items]) => [name, ic, items.filter(([id]) =>
      engineer ? ["to","team","my","me"].includes(id) : id !== "pay" || role === "admin"
    )]).filter(g => g[2].length);
    links = new Map(available.flatMap(g => g[2].map(item => [item[0],item])));
    defaults = engineer ? ["my","to","team"] : ["my","chat","team","kpreg","clients"];
    const prefs = C?.me && C.prefs?.favorites;
    selected = [...new Set(Array.isArray(prefs) ? prefs : defaults)].filter(id => links.has(id));
    return available;
  }
  function item(id, label) {
    const [, name, ic, url = "#/"+id] = links.get(id);
    return '<button data-goto="'+url+'" data-section="'+id+'"'+(active===id?' class="active" aria-current="page"':'')+'>'+ico(ic)+'<span>'+(label||name)+'</span></button>';
  }
  function refreshCounts() {
    window.__chatBadge?.();
    window.MPBX?.badge?.();
    window.MPBAI?.badge?.();
    C?.afterNav();
  }
  function render(cur) {
    active = cur;
    if (uid !== C?.me?.id) {uid = C?.me?.id; expanded.clear(); if($("sbList"))$("sbList").scrollTop=0;}
    const available = menu(), eng = isEngineer(), admin = C?.me?.role === "admin";
    document.body.classList.toggle("shell", cur === "team" || (!eng && cur === "chat"));
    document.body.classList.toggle("sb-leader", admin);
    const oldScroll = $("sbList")?.scrollTop || 0;
    nav.innerHTML =
      '<div class="sb-brand"><button data-home="'+(eng?'#/to':'#/')+'" title="МПБ"><img src="bear.png" alt="">МПБ</button>'+
      '<button data-notif="1" title="Уведомления" aria-label="Уведомления">'+ico("bell")+'</button>'+
      '<button data-hide-menu aria-label="Закрыть меню">'+ico("close")+'</button></div>'+
      '<label class="sb-find">'+ico("search")+'<input type="search" aria-label="Найти раздел" id="sbFind" placeholder="Найти раздел"><kbd>/</kbd></label>'+
      '<button class="sb-create" data-fast-task>'+ico("plus")+'Поставить задачу</button>'+
      '<div id="sbList"><div id="sbFavorites"><button id="sbEdit" title="Настроить избранное" aria-label="Настроить избранное">'+ico("star")+'Избранное'+ico("pen")+'</button>'+
      (selected.map(id=>item(id)).join("") || '<button data-edit-empty>Выбрать разделы</button>')+
      '</div><div class="sb-caption">Все разделы</div>'+
      available.map(([name,ic,items]) => {
        const isCurrent = !selected.includes(cur) && items.some(it => it[0]===cur);
        return '<details data-group="'+ic+'"'+(expanded.has(ic)?' open':'')+(isCurrent?' class="sb-current"':'')+'><summary>'+ico(ic)+name+ico("next")+'</summary>'+
          items.map(([id])=>item(id)).join("")+
          (ic==="slides"?'<button data-setup>'+ico("slides")+'Настройки подключения</button>':'')+'</details>';
      }).join("")+'<div id="sbNone" hidden>Раздел не найден</div></div>';
    $("sbList").scrollTop = oldScroll;
    const task = '<button data-fast-task aria-label="Поставить задачу" title="Поставить задачу">'+ico("plus")+'Задача</button>';
    bar.innerHTML = (eng ? item("to")+item("my")+item("team")+item("me","Кабинет") :
      item("tasks","Задачи")+item("team")+(admin?task:item("my","Мои задачи"))+item("chat"))+
      '<button data-more aria-controls="sbDrawer">'+ico("menu")+'Ещё</button>';
    const sub = $("subnavM");
    sub.innerHTML = !eng && ["kpc","contracts"].includes(cur) ?
      ["kpreg","clients","kpc","contracts"].map(id=>item(id)).join("") : "";
    sub.querySelectorAll("button").forEach(el=>el.classList.add("tab"));
    refreshCounts();
    if (!selected.includes(cur) && !phone.matches) {
      const row = nav.querySelector("details[open] .active");
      if (row && row.offsetTop + row.offsetHeight > $("sbList").scrollTop + $("sbList").clientHeight)
        $("sbList").scrollTop = row.offsetTop + row.offsetHeight - $("sbList").clientHeight;
    }
  }
  const norm = s => s.toLowerCase().replace(/ё/g,"е").trim();
  function search(){
    const q = norm($("sbFind").value);
    $("sbFavorites").hidden = !!q;
    let count = 0;
    for (const group of nav.querySelectorAll("details")) {
      let found = false;
      const all = norm(group.querySelector("summary").textContent).includes(q);
      for (const b of group.querySelectorAll("button")) {
        b.hidden = !all && !norm(b.textContent).includes(q);
        if (!b.hidden) {found=true; count++;}
      }
      group.hidden = !found;
      group.open = q ? found : expanded.has(group.dataset.group);
    }
    $("sbNone").hidden = count!==0;
    $("sbList").scrollTop = 0;
  }
  function open() {
    if (!phone.matches || drawer.open) return;
    drawer.append(side);
    drawer.showModal();
    nav.querySelector("[data-hide-menu]").focus({preventScroll:true});
  }
  function close() {
    if (drawer.open) drawer.close();
    if (side.parentElement===drawer) document.querySelector(".app").prepend(side);
  }
  // Нативный диалог удерживает фокус, в том числе при открытии из мобильного меню.
  function modal(title,body,kind) {
    const d = document.createElement("dialog");
    d.className = "sb-modal "+kind;
    d.setAttribute("aria-label", title);
    d.innerHTML = '<div class="sb-modal-top"><h2>'+title+'</h2><button aria-label="Закрыть" data-close>'+ico("close")+'</button></div>'+body;
    document.body.append(d);
    d.querySelector("[data-close]").onclick = () => d.close();
    d.addEventListener("cancel", e=>{if(d.hasAttribute("aria-busy")) e.preventDefault();});
    d.onclose = () => d.remove();
    d.showModal();
    return d;
  }
  function edit() {
    if (!C.loggedIn()) {C.requireLogin().then(edit,()=>{});return;}
    const me = C.me.id;
    let draft = selected.slice();
    const d = modal("Избранное",'<div class="sb-rows"></div><div class="sb-error" role="alert"></div>'+
      '<div class="sb-modal-foot"><button data-reset>По умолчанию</button><button class="sb-primary" data-save>Сохранить</button></div>',"sb-edit");
    const rows = d.querySelector(".sb-rows");
    function draw(key,act) {
      rows.innerHTML = '<div class="sb-caption">В меню · '+draft.length+'</div>'+
        (draft.map((id,i)=>{
          const name=links.get(id)[1];
          return '<div class="sb-choice" data-id="'+id+'"><button data-op="remove" aria-label="Убрать '+name+'">'+ico("star")+name+'</button>'+
            ['up','down'].map((op,j)=>'<button data-op="'+op+'" aria-label="'+name+(j?' ниже':' выше')+'"'+
              (i===(j?draft.length-1:0)?' disabled':'')+'>'+ico(op)+'</button>').join("")+'</div>';
        }).join("")||'<p>Добавьте разделы из списка ниже.</p>')+
        (draft.length<links.size?'<div class="sb-caption">Добавить в избранное</div>':'')+
        [...links.values()].filter(([id])=>!draft.includes(id)).map(([id,name])=>
          '<div class="sb-choice" data-id="'+id+'"><button data-op="add" aria-label="Добавить '+name+'">'+ico("star")+name+'</button></div>'
        ).join("");
      if(key){
        const row=rows.querySelector('[data-id="'+key+'"]');
        (row.querySelector('[data-op="'+act+'"]:enabled')||row.querySelector('button')).focus({preventScroll:true});
        if (act==="up"||act==="down") row.scrollIntoView({block:"nearest"});
      }
    }
    draw();
    rows.onclick=e=>{
      const btn=e.target.closest("[data-op]");
      if(!btn) return;
      const key=btn.parentNode.dataset.id, op=btn.dataset.op, i=draft.indexOf(key);
      if(op==="add")draft.push(key);
      else if(op==="remove")draft.splice(i,1);
      else {const j=i+(op==="up"?-1:1);[draft[i],draft[j]]=[draft[j],draft[i]];}
      draw(key,op);
    };
    d.querySelector("[data-reset]").onclick=()=>{draft=defaults.slice();draw();rows.scrollTop=0;};
    d.querySelector("[data-save]").onclick=async()=>{
      if(me!==C.me?.id || d.hasAttribute("aria-busy")) return;
      d.setAttribute("aria-busy","true");
      d.querySelectorAll("button:enabled").forEach(b=>{b.dataset.locked=1;b.disabled=true;});
      try{
        const saved=await C.call("/me/prefs",{body:{favorites:draft}});
        if(me!==C.me?.id)return;
        if(JSON.stringify(saved.favorites)!==JSON.stringify(draft)) throw Error("Обновите страницу и повторите сохранение");
        C.prefs=saved;
        d.close();
        render(active);
        $("sbList").scrollTop=0;
        $("sbEdit").focus({preventScroll:true});
      }catch(err){
        d.querySelector(".sb-error").textContent="Не удалось сохранить. "+String(err);
        d.removeAttribute("aria-busy");
        d.querySelectorAll("[data-locked]").forEach(b=>{b.disabled=false;});
      }
    };
  }
  function init(crm) {
    C=crm;
    const switchUser=()=>{
      document.querySelectorAll(".sb-modal[open]").forEach(d=>d.close());
      close();render(sectionForHash(location.hash));
    };
    C.on("login",switchUser); C.on("logout",switchUser);
    render(sectionForHash(location.hash));
    drawer.onclose=()=>{if(!drawer.open)close();};
    drawer.onclick=e=>{if(e.target===drawer)close();};
    phone.addEventListener("change",()=>{if(!phone.matches)close();});
    window.addEventListener("hashchange",close);
    side.addEventListener("input",e=>{if(e.target.id==="sbFind")search();});
    side.addEventListener("keydown",e=>{
      if(e.target.id!=="sbFind")return;
      if(e.key==="Escape" && e.target.value){e.preventDefault();e.target.value="";search();}
      if(e.key==="Enter" && e.target.value.trim())nav.querySelector("details:not([hidden]) button:not([hidden])")?.click();
    });
    document.addEventListener("keydown",e=>{
      if(e.key!=="/"||e.metaKey||e.ctrlKey||e.altKey||phone.matches||document.querySelector("dialog[open],.x-mveil.on")||
        e.target.closest("input,textarea,select,[contenteditable]")) return;
      e.preventDefault();$("sbFind").focus();$("sbFind").select();
    });
    function handle(e) {
      const summary=e.target.closest("summary");
      if(summary && !$("sbFind").value){
        const g=summary.parentElement;
        if(g.open) expanded.delete(g.dataset.group);else expanded.add(g.dataset.group);
      }
      const b=e.target.closest("button"); if(!b)return;
      if(b.dataset.goto||b.dataset.home){
        close();
        if($("sbFind").value){$("sbFind").value="";search();}
        location.hash=b.dataset.goto||b.dataset.home;
      }
      else if(b.hasAttribute("data-more")) open();
      else if(b.id==="sbEdit"||b.hasAttribute("data-edit-empty"))edit();
      else if(b.hasAttribute("data-setup")){close();window.openApiSettings();}
      else if(b.hasAttribute("data-hide-menu")||b.id==="meChip")close();
    }
    [side,bar,$("subnavM")].forEach(el=>el.addEventListener("click",handle));
  }
  window.MPBNav={render,init,open,close,modal,ico};
})();
