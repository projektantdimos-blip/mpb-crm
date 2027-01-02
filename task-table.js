// Таблица и карточка используют одну выборку. Прямые ссылки открывают ту же боковую панель.
(() => {
  "use strict";
  const statuses = [
    ["open", "В работе", "Все незакрытые задачи"],
    ["overdue", "Просрочено", "Прошёл срок текущего этапа"],
    ["soon", "До 2 дней", "Срок этапа сегодня, завтра или послезавтра"],
    ["closed", "Закрыто", "Закрытые задачи в текущем реестре"]
  ];
  const paths = {
    table:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M3 15h18M10 9v11"/>',
    refresh:'<path d="M20 5v5h-5M4 19v-5h5M4 9a8.3 8.3 0 0 1 15.6 0M20 15a8.3 8.3 0 0 1-15.6 0"/>',
    up:'<path d="M12 20V4m-6 6 6-6 6 6"/>', down:'<path d="m6 9 6 6 6-6"/>',
    next:'<path d="m9 6 6 6-6 6"/>', prev:'<path d="m15 6-6 6 6 6"/>',
    x:'<path d="m6 6 12 12M18 6 6 18"/>',
    pin:'<path d="M19.5 10c0 5-7.5 12-7.5 12s-7.5-7-7.5-12a7.5 7.5 0 1 1 15 0Z"/><circle cx="12" cy="10" r="2.4"/>'
  };
  const ico = name => paths[name] ? `<svg class="i" aria-hidden="true" viewBox="0 0 24 24">${paths[name]}</svg>` : icon(name);
  const initial = () => ({status:"open", owner:null, query:"", sort:"deadline", dir:1, grouped:false, scroll:0});
  let state = initial(), user, cleanup;
  const months = "янв фев мар апр мая июн июл авг сен окт ноя дек".split(" ");
  const collator = new Intl.Collator("ru", {numeric:true, sensitivity:"base"});
  const norm = s => String(s || "").trim().toLowerCase().replace(/ё/g,"е");
  const ownerName = t => t.responsible || "";
  const ownerColors = new Map([
    ["алексей", "#2176de"], ["дмитрий", "#11916c"], ["максим", "#ef8a24"],
    ["игорь", "#8756cd"], ["кристина", "#cc398c"]
  ]);
  function ownerColor(t) {
    const name=norm(ownerName(t));
    if (!name) return "#7e8da4";
    if (ownerColors.has(name)) return ownerColors.get(name);
    // У остальных сотрудников цвет постоянный, даже при смене фильтра и сортировки.
    let hue=0;
    for (const ch of name) hue=(hue*31+ch.codePointAt(0))%300;
    return `hsl(${hue+25} 58% 44%)`;
  }
  const customer = t => t.customer || "Без названия";
  const valid = iso => /^\d{4}-\d\d-\d\d$/.test(iso) && Number.isFinite(Date.parse(iso));
  const color = t => wtColor(t.workType);
  const editLink = t => "#/task/" + Number(t.row);
  function contractNumber(t) {
    const text=String(t.contractNo || "").trim();
    return text ? esc(/^(?:№|договор)/i.test(text) ? text : "№ "+text) : "Без номера";
  }
  function shortDate(iso, today) {
    if (!valid(iso)) return "Без срока";
    const [y,m,d] = iso.split("-");
    return +d + " " + months[+m - 1] + (y === today.slice(0,4) ? "" : " " + y);
  }
  function timing(t, today) {
    if (t.closed) return {kind:"closed", date:"Закрыто", label:""};
    if (!valid(t.deadline)) return {kind:"missing", date:"Без срока", label:""};
    const days = (Date.parse(t.deadline) - Date.parse(today)) / 86400000;
    const label = days < 0 ? `Просрочка ${-days} дн.` : days === 0 ? "Сегодня" : days === 1 ? "Завтра" : `Через ${days} дн.`;
    return {kind:deadlineStatus(t.deadline) || "later", date:shortDate(t.deadline,today), label};
  }
  function compare(a,b) {
    const key = state.sort, x = a[key], y = b[key];
    // Неуказанные сроки остаются в конце и при обратной сортировке.
    if (!x || !y) return Number(!x) - Number(!y);
    return state.dir * collator.compare(x,y);
  }
  function person(t) {
    const name = ownerName(t);
    if (!name) return '<span class="tt-person tt-quiet">Не назначен</span>';
    const c = ownerColor(t);
    return `<span class="tt-person" title="${esc(name)}"><i style="--tt-person:${c}" aria-hidden="true">${esc(name.charAt(0))}</i><span>${esc(name)}</span></span>`;
  }
  function work(t) {
    return `<span class="tt-kind"><i></i><span>${esc(t.workType || "Не указан")}</span></span>`;
  }
  function progress(t) {
    const stages = stagesFor(t.workType), n = stages.length;
    const current = stages.findIndex(x => x.name === t.stage);
    const caption = `<span class="tt-stage-line"><span>${esc(t.stage || "Этап не задан")}</span>`;
    if (current < 0) return caption + "</span>";
    const segments = stages.map((_,i) => i <= current ? '<i class="tt-done"></i>' : '<i></i>').join("");
    return `${caption}<small>${current+1}/${n}</small></span><span class="tt-progress" aria-hidden="true">${segments}</span>`;
  }
  function overdueContract(t,today) {
    return !t.closed && valid(t.dueDate) && t.dueDate < today;
  }
  function row(t,today,previous) {
    const {kind,date,label} = timing(t,today);
    const mark = {overdue:"alert",soon:"clock",closed:"check"}[kind];
    const late = overdueContract(t,today);
    const num = contractNumber(t);
    const edit = esc("Открыть задачу · "+customer(t));
    const repeat=previous && ownerName(previous)===ownerName(t);
    return `<div class="tt-entry${repeat?" tt-repeat":""}${ownerName(t)?"":" tt-unassigned"}" style="--tt-person:${ownerColor(t)};--tt-type:${color(t)}">
      <button class="tt-row tt-grid" data-preview="${Number(t.row)}" aria-controls="tc-panel" aria-expanded="false">
        <span class="tt-time tt-${kind}" title="Срок этапа · ${esc(fmtDate(t.deadline))}">
          <strong>${mark ? ico(mark) : ""}${date}</strong>${label ? `<small>${label}</small>` : ""}
        </span>
        <span class="tt-client" title="${esc([customer(t),t.address].filter(Boolean).join(" · "))}">
          <strong>${esc(customer(t))}</strong><small>${esc(t.address || "Адрес не указан")}</small>
        </span>
        <span class="tt-work" title="${esc(t.workType)} · ${num}">${work(t)}<small>${num}</small></span>
        <span class="tt-stage" title="${esc(t.stage)}">${progress(t)}</span>
        ${person(t)}
        <span class="tt-contract ${late ? "tt-overdue" : ""}" title="${late ? "Срок договора прошёл" : "Срок договора"} · ${esc(fmtDate(t.dueDate))}"><span>Договор${valid(t.dueDate) ? " до" : ""} </span>${shortDate(t.dueDate,today)}</span>
      </button>
      <a class="tt-edit" href="${editLink(t)}" title="${edit}" aria-label="${edit}">${ico("next")}</a>
    </div>`;
  }
  function heading(key,text) {
    const active = state.sort === key;
    const sort = active ? (state.dir > 0 ? "по возрастанию" : "по убыванию") : "";
    return `<button data-sort="${key}" aria-label="${text}${active ? ', '+sort : ''}" aria-pressed="${active}">
      ${text}${active ? ico("up") : ""}</button>`;
  }
  function controls() {
    return `<div class="tt-tools">
      <div class="tt-status" role="group" aria-label="Статус и срок этапа">
        ${statuses.map(([k,label,hint]) => `<button data-status="${k}" title="${hint}. Повторное нажатие снимает фильтр">${label}<b></b></button>`).join("")}
      </div>
      <label class="tt-search">${ico("search")}<input type="search" autocomplete="off" placeholder="Заказчик, адрес, договор" aria-label="Поиск по заказчику, адресу или номеру договора"></label>
      <div class="tt-switch">
        <button class="tt-icon" data-group="0" aria-label="Таблица" title="Таблица">${ico("table")}</button>
        <button class="tt-icon" data-group="1" aria-label="По исполнителям" title="По исполнителям">${ico("users")}</button>
      </div>
      <button class="tt-icon" data-refresh title="Обновить" aria-label="Обновить задачи">${ico("refresh")}</button>
      <a class="tt-primary" href="#/new" aria-label="Задача по объекту" title="Задача по объекту">${ico("plus")}<span>Задача по объекту</span></a>
    </div>
    <div class="tt-head tt-grid"></div>
    <div class="tt-list"></div>`;
  }
  function mount(host,tasks,selected,saved) {
    const id = window.MPBC?.me?.id;
    if (user !== id) { user=id; state=initial(); }
    const root = document.createElement("section");
    root.className = "tt-root";
    root.setAttribute("aria-label","Все задачи");
    root.innerHTML = controls();
    const layout = document.createElement("div");
    layout.className="tt-layout";
    layout.append(root);
    host.replaceChildren(layout);
    const find = sel => root.querySelector(sel);
    const list = find(".tt-list"), top = find(".tt-head"), search = find("input");
    search.value = state.query;
    const people = [...new Set([...ALL_PEOPLE.filter(Boolean),...tasks.map(ownerName)])];
    if (!people.includes(state.owner)) state.owner=null;
    let visible=[], current=null;
    const card=MPBTaskCard.mount(layout,{ico,person,work,shortDate,contractNumber,valid,customer,
      close,move,changed});
    function highlight(reveal=false){
      const index=visible.indexOf(current);
      for(const row of list.querySelectorAll("[data-preview]")){
        const active=Number(row.dataset.preview)===current?.row;
        row.setAttribute("aria-expanded",active);
        if(active && reveal) row.scrollIntoView({block:"nearest"});
      }
      card.position(index,visible.length);
    }
    function draw(scroll=0) {
      const today = todayISO(), q=norm(state.query);
      const counts={open:0, closed:0, overdue:0, soon:0};
      const owners=new Map(people.map(p=>[p,0]));
      let total=0;
      visible=tasks.filter(t=>{
        if (q && !norm([t.customer,t.address,t.contractNo].join(" ")).includes(q)) return false;
        const p=ownerName(t), mine=state.owner===null || state.owner===p;
        const status=t.closed ? "closed" : "open";
        const when=!t.closed && valid(t.deadline) && deadlineStatus(t.deadline);
        if (mine) {
          counts[status]++;
          if (when) counts[when]++;
        }
        if (state.status && state.status!==status && state.status!==when) return false;
        owners.set(p,owners.get(p)+1);
        total++;
        return mine;
      }).sort(compare);
      root.querySelectorAll("[data-status]").forEach(b=>{
        b.setAttribute("aria-pressed",b.dataset.status===state.status);
        b.querySelector("b").textContent=counts[b.dataset.status];
      });
      root.querySelectorAll("[data-group]").forEach(b=>b.setAttribute("aria-pressed",!!Number(b.dataset.group)===state.grouped));
      const opts=[null,...people].map((p,i)=>{
        const title=p===null ? "Все исполнители" : p || "Не назначен";
        const count=p===null ? total : owners.get(p);
        return `<option value="${i}" ${state.owner===p ? "selected" : ""}>${esc(title)} · ${count}</option>`;
      }).join("");
      const title=state.owner===null ? "Исполнитель" : state.owner || "Не назначен";
      top.classList.toggle("tt-reverse",state.dir<0);
      const owner=`<label class="tt-owner ${state.owner===null ? "" : "tt-chosen"}" title="${esc(title)}">
           <span>${esc(title)}</span>${ico("down")}<select aria-label="Исполнитель">${opts}</select>
         </label>`;
      top.classList.toggle("tt-group-head",state.grouped);
      top.innerHTML=state.grouped ? owner+heading("deadline","Срок этапа")+heading("dueDate","Срок договора") :
        heading("deadline","Срок этапа")+heading("customer","Заказчик и объект")+
        heading("workType","Работы / договор")+heading("stage","Этап")+owner+heading("dueDate","Срок договора");
      list.classList.toggle("tt-groups",state.grouped);
      const renderRow=(t,i,rows)=>row(t,today,rows[i-1]);
      if (!visible.length) {
        const empty=tasks.length ? "По этим условиям задач нет" : "Пока нет задач";
        list.innerHTML=`<div class="tt-empty" role="status">${empty}${tasks.length ? '<button data-reset>Показать все задачи</button>' : ''}</div>`;
      } else if (state.grouped) {
        const groups=people.map(p=>visible.filter(t=>ownerName(t)===p)).filter(g=>g.length);
        visible=groups.flat();
        list.innerHTML=groups.map(group=>`<section class="tt-group">
          <h3>${person(group[0])}<small>${group.length}</small></h3>
          ${group.map(renderRow).join("")}</section>`).join("");
      } else list.innerHTML=visible.map(renderRow).join("");
      list.scrollTop=scroll;
      if(current)highlight();
    }
    function move(delta) {
      const index=visible.indexOf(current);
      if(index>=0 && visible[index+delta]) preview(visible[index+delta]);
    }
    function preview(t,message=""){
      if(!t || card.busy())return;
      current=t;
      const link=editLink(t);
      if(location.hash!==link){
        const method=location.hash.startsWith("#/task/")?"replaceState":"pushState";
        history[method](null,"",link);
      }
      search.placeholder="Поиск";
      layout.classList.add("tt-open");
      card.show(t,message);
      highlight(true);
    }
    function close(){
      if(card.busy())return;
      const row=find('[data-preview][aria-expanded="true"]');
      current=null;
      search.placeholder="Заказчик, адрес, договор";
      card.hide();
      layout.classList.remove("tt-open");
      history.replaceState(null,"","#/all-tasks");
      highlight();
      row?.focus({preventScroll:true});
      row?.scrollIntoView({block:"nearest"});
    }
    function changed(old,fresh,message){
      if(!root.isConnected)return;
      const index=tasks.indexOf(old);
      if(index>=0){
        if(fresh)tasks[index]=fresh;
        else tasks.splice(index,1);
      }else if(fresh && !fresh.closed)tasks.push(fresh);
      if(fresh && !people.includes(ownerName(fresh)))people.push(ownerName(fresh));
      const leave=!fresh || fresh.closed!==old.closed;
      if(leave)close();
      draw(list.scrollTop);
      if(!leave)preview(fresh,message);
      else {
        const notice=document.createElement("div");
        notice.className="tc-toast";notice.role="status";notice.textContent=message;
        layout.append(notice);setTimeout(()=>notice.remove(),3000);
      }
    }
    search.addEventListener("input",()=>{state.query=search.value;draw();});
    top.addEventListener("change",e=>{
      const i=Number(e.target.value);
      state.owner=i ? people[i-1] : null;
      draw();
      find("select").focus({preventScroll:true});
    });
    root.addEventListener("click",e=>{
      const button=e.target.closest("button,.tt-edit");
      if (!button) return;
      if(button.matches(".tt-edit")){
        if(e.ctrlKey||e.shiftKey||e.metaKey||e.altKey)return;
        e.preventDefault();
        return preview(visible.find(t=>editLink(t)===button.hash));
      }
      const d=button.dataset;
      if (d.preview) return preview(visible.find(t=>t.row===Number(d.preview)));
      if(card.busy())return;
      if (d.refresh!==undefined) return tasksRouter();
      if (d.group!==undefined) state.grouped=!!Number(d.group);
      else if (d.status) state.status=state.status===d.status ? "" : d.status;
      else if (d.sort) {
        state.dir=state.sort===d.sort ? -state.dir : 1;
        state.sort=d.sort;
      } else if (d.reset!==undefined) {
        state=initial();
        state.status="";
        search.value="";
      } else return;
      draw();
      if (d.sort) find(`[data-sort="${d.sort}"]`).focus({preventScroll:true});
    });
    cleanup=()=>{
      state.scroll=list.scrollTop;
      card.destroy();
      layout.remove();
    };
    draw(state.scroll);
    if(selected){
      if(tasks.includes(selected) && !visible.includes(selected)){
        state={...initial(),status:selected.closed?"closed":"open"};
        search.value="";
        draw();
      }
      preview(selected,saved?"Задача создана":"");
    }
  }

  window.MPBTaskTable={mount,leave(){cleanup?.();cleanup=null;}};
})();
