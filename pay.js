/* МПБ CRM v2 — «Оплаты»: поступления на расчётный счёт из 1С (мост читает 1С:Fresh, см. bridge/app/onec.py).
   Мост сам разносит оплату: ТО МПБ («Оплачен» по месяцам), задача (строка в комментарии), реестр КП («Оплачено»).
   Здесь — список, «Проверить сейчас» и ручной разбор того, что мост отнести не смог. Только для руководителя. */
(function () {
  "use strict";
  var C = window.MPBC, T = window.MPBT;
  if (!C || !T || !T.util) return;
  var U = T.util, E = U.E, ic = U.ic;
  function $(id) { return document.getElementById(id); }
  var S = { data: null, busy: false, month: "", weekEnd: 0 };
  var ST = { ok: ["Разнесено", "ok"], manual: ["Разнесено вручную", "ok"], unmatched: ["Не разобрано", "bad"], other: ["Прочие", "muted"], ignored: ["Не по работам", "muted"] };
  var MON = ["янв", "фев", "мар", "апр", "май", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"];

  function money(v) {
    const n = Number(v || 0);
    return n.toLocaleString("ru-RU", {minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2}) + " ₽";
  }
  function rd(iso) { var p = String(iso || "").split("-"); return p.length === 3 ? p[2] + "." + p[1] + "." + p[0] : iso; }
  function ago(ts) { if (!ts) return "ещё не было"; var m = Math.round((Date.now() / 1000 - ts) / 60); return m < 1 ? "только что" : m < 60 ? m + " мин назад" : m < 1440 ? Math.round(m / 60) + " ч назад" : new Date(ts * 1000).toLocaleString("ru-RU"); }

  const HOUR = 3600000, DAY = 24 * HOUR;
  const monthLabel = new Intl.DateTimeFormat("ru-RU", {year:"numeric", month:"long", timeZone:"UTC"});
  let weekTimer;

  function weekStart(now) {
    // Понедельник 07:00 МСК = 04:00 UTC независимо от часового пояса устройства.
    const monday = new Date(now);
    monday.setUTCHours(4, 0, 0, 0);
    monday.setUTCDate(monday.getUTCDate() - (monday.getUTCDay() + 6) % 7);
    return monday.getTime() - (monday > now ? 7 * DAY : 0);
  }

  function paymentTime(r) {
    if (r.doc_time) return Date.parse(r.date + "T" + r.doc_time + "+03:00");
    // Старый мост хранил только день. При позднем импорте сохраняем день документа.
    const day = Date.parse(r.date + "T00:00:00+03:00"), imported = r.ts * 1000;
    return imported >= day && imported < day + DAY ? imported : day + 7 * HOUR;
  }
  function load() { return C.call("/onec").then(function (d) { S.data = d; paint(); }).catch(function (e) { $("payBody").innerHTML = '<div class="x-panel"><div class="x-empty">' + E(e) + "</div></div>"; }); }

  function render() {
    clearTimeout(weekTimer);
    var el = $("pay-app"), sub = "Поступления из 1С";
    if (!U.gate(el, "Реестр оплат", sub, render)) return;
    if (!C.me || C.me.role !== "admin") { el.innerHTML = U.head("Реестр оплат", sub) + '<div class="wrap"><div class="x-panel"><div class="x-empty">Оплаты видит руководитель</div></div></div>'; return; }
    S.month = "";
    S.data = null;
    el.innerHTML = U.head("Реестр оплат", sub, '<button class="x-btn accent" id="payRun">' + ic("zap") + "Проверить сейчас</button>") + '<div class="wrap" id="payBody"><div class="x-panel"><div class="x-empty">Загрузка…</div></div></div>';
    $("payRun").onclick = function () {
      if (S.busy) return; S.busy = true; this.disabled = true;
      C.call("/onec/run", { body: {} }).then(function (d) { S.data = d; var r = d.result || {}; U.toast(r.new ? "Новых оплат: " + r.new + (r.unmatched ? ", не разобрано: " + r.unmatched : "") : "Новых оплат нет"); paint(); })
        .catch(function (e) { U.toast(String(e)); }).then(function () { S.busy = false; var b = $("payRun"); if (b) b.disabled = false; });
    };
    $("payBody").onclick = function (e) {
      const b = e.target.closest("[data-fix]");
      if (b) fix(S.data.items.find(r => r.ref === b.dataset.fix), b.closest("tr"));
    };
    load();
  }

  function paint() {
    var d = S.data, body = $("payBody"); if (!d || !body) return;
    S.tasks = new Map(d.tasks.map(t => [t.row, t]));
    S.rows = d.items.map(r => ({...r, at: paymentTime(r)}))
      .sort((a, b) => (b.at || 0) - (a.at || 0) || b.ts - a.ts);
    const pending = S.rows.filter(r => r.status === "unmatched" || r.status === "other");
    body.innerHTML = '<p class="pay-sync">' + (!d.configured ? 'Связь с 1С не настроена' : 'Последняя проверка: ' + ago(d.last_run)) + (d.error ? ' · ' + E(d.error) : '') + '</p>'
      + '<section class="x-panel pad" id="payPending">' + list("Неразобранные", pending, "Неразобранных оплат нет") + '</section>'
      + '<section class="x-panel pad" id="payWeek"></section>'
      + '<section class="x-panel pad" id="payAll"></section>';
    paintWeek();
    paintAll();
  }

  function paintWeek() {
    clearTimeout(weekTimer);
    const now = Date.now(), start = weekStart(now);
    S.weekEnd = start + 7 * DAY;
    const week = S.rows.filter(r => r.at >= start && r.at < S.weekEnd);
    const from = new Date(start).toISOString().slice(0, 10);
    const to = new Date(S.weekEnd).toISOString().slice(0, 10);
    const missingTime = S.rows.some(r => !r.doc_time && (r.date === from || r.date === to));
    const period = '<p class="x-sub">Пн, ' + rd(from) + ' 07:00 — пн, ' + rd(to) + ' 07:00 МСК'
      + (missingTime ? '<br>Для оплат без времени в 1С учитываем время загрузки в тот же день. При более поздней загрузке учитываем только дату документа.' : '') + '</p>';
    $("payWeek").innerHTML = list("Оплаты за неделю", week, "На этой неделе оплат пока нет", period, false);
    weekTimer = setTimeout(checkWeek, Math.max(0, S.weekEnd - Date.now()));
  }

  function checkWeek() {
    if (!document.hidden && U.cur() === "pay" && C.me && C.me.role === "admin" && $("payWeek")) paintWeek();
  }
  document.addEventListener("visibilitychange", function () {
    if (Date.now() >= S.weekEnd) checkWeek();
  });

  function paintAll() {
    const months = new Set(S.rows.map(r => r.date.slice(0, 7)).filter(m => /^\d{4}-(0[1-9]|1[0-2])$/.test(m)));
    if (!months.has(S.month)) S.month = "";
    const filter = '<select id="payMonth" aria-label="Период для списка всех оплат"><option value="">За всё время</option>'
      + Array.from(months, m => '<option value="' + m + '">' + monthLabel.format(new Date(m + "-01T00:00:00Z")) + '</option>').join("") + '</select>';
    const rows = S.month ? S.rows.filter(r => r.date.startsWith(S.month)) : S.rows;
    $("payAll").innerHTML = list("Все оплаты", rows, "Оплат пока нет", filter);
    $("payMonth").value = S.month;
    $("payMonth").onchange = e => { S.month = e.target.value; paintAll(); };
  }

  function list(title, rows, empty, sub = "", editable = true) {
    const sum = rows.reduce((total, r) => total + Math.round(r.amount * 100), 0) / 100;
    return '<div class="pay-heading"><h3>' + title + ' <span>' + rows.length + '</span></h3><b>' + money(sum) + '</b></div>' + sub
      + (rows.length ? '<table class="pay-t"><thead><tr><th>Дата</th><th>Плательщик</th><th class="r">Сумма</th><th>Назначение</th><th>Результат</th>' + (editable ? '<th></th>' : '') + '</tr></thead><tbody>'
        + rows.map(r => row(r, editable)).join("") + '</tbody></table>' : '<div class="pay-empty">' + empty + '</div>');
  }

  function row(r, editable) {
    var st = ST[r.status] || [r.status, "muted"], open = r.status === "unmatched" || r.status === "other" || r.status === "ignored";
    const t = S.tasks.get(r.task_row);
    const task = t ? '<a href="#/task/' + t.row + '">№ ' + t.row + ' · ' + E(t.title || t.workType || "Задача") + '</a>' : "";
    return '<tr class="' + (r.status === "unmatched" ? "bad" : "") + '"><td class="pay-date">' + E(rd(r.date)) + (r.doc_time ? '<small>' + E(r.doc_time.slice(0, 5)) + '</small>' : '') + (r.number ? "<small>п/п " + E(r.number) + "</small>" : "") + "</td>"
      + "<td><b>" + E(r.payer || "—") + "</b>" + (r.inn ? "<small>ИНН " + E(r.inn) + "</small>" : "") + "</td>"
      + '<td class="r"><b>' + money(r.amount) + "</b></td><td class=\"pay-p\">" + E(r.purpose || "") + "</td>"
      + '<td><span class="pay-st ' + st[1] + '">' + E(st[0]) + "</span>" + (r.target ? "<b>" + E(r.target) + "</b>" : "") + task + (r.note ? "<small>" + E(r.note) + "</small>" : "") + "</td>"
      + (editable ? "<td>" + (open ? '<button class="x-btn ghost" data-fix="' + E(r.ref) + '">Разнести</button>' : "") + "</td>" : "") + "</tr>";
  }

  function searchText(value) {
    return value.toLowerCase().replace(/ё/g, "е").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  }

  function taskPicker(tasks, onSelect) {
    const input = $("fxTaskSearch"), list = $("fxTaskList"), detail = $("fxTaskDetail");
    const choices = tasks.map(t => {
      const title = t.title || t.customer || t.name || t.workType || "Задача";
      const info = [t.title && (t.customer || t.name), t.customer && t.contractNo, t.workType !== title && t.workType];
      return {
        row: t.row, label: "№ " + t.row + " · " + title, detail: info.filter(Boolean).join(" · "),
        text: searchText([t.row, t.title, t.name, t.customer, t.contractNo, t.workType].join(" "))
      };
    });
    let matches, active, selected;

    function close() {
      list.hidden = true;
      input.setAttribute("aria-expanded", "false");
      input.removeAttribute("aria-activedescendant");
    }
    function highlight(index) {
      if (active >= 0) list.children[active].setAttribute("aria-selected", "false");
      active = index;
      const option = list.children[active];
      if (!option) return;
      option.setAttribute("aria-selected", "true");
      input.setAttribute("aria-activedescendant", option.id);
      option.scrollIntoView({block:"nearest"});
    }
    function show() {
      const words = selected ? [] : searchText(input.value).split(" ");
      matches = choices.filter(t => words.every(word => t.text.includes(word)));
      list.innerHTML = matches.map((t, i) =>
        '<div role="option" aria-selected="false" id="fxOpt' + i + '" data-index="' + i + '">' +
        '<b>' + E(t.label) + '</b><small>' + E(t.detail) + '</small></div>'
      ).join("") || '<div class="pay-empty">' + (choices.length ? "Задачи не найдены" : "Нет задач") + '</div>';
      list.hidden = false;
      list.scrollTop = 0;
      input.setAttribute("aria-expanded", "true");
      input.removeAttribute("aria-activedescendant");
      active = -1;
      if (selected) {
        input.select();
        highlight(matches.indexOf(selected));
      }
    }
    function choose(index) {
      selected = matches[index];
      input.value = selected.label;
      detail.textContent = selected.detail;
      close();
      onSelect(selected.row);
    }
    input.onfocus = show;
    input.onclick = () => {
      if (list.hidden) show();
      else if (selected) input.select();
    };
    input.oninput = () => {
      selected = null;
      detail.textContent = "";
      onSelect(null);
      show();
    };
    input.onblur = e => {
      // Не сдвигаем кнопки под указателем между нажатием и отпусканием мыши.
      if (e.relatedTarget !== $("fxCancel") && e.relatedTarget !== $("fxGo")) close();
    };
    list.onmousedown = e => e.preventDefault(); // Оставляем фокус в поиске до выбора строки.
    list.onclick = e => {
      const option = e.target.closest("[data-index]");
      if (option) choose(+option.dataset.index);
    };
    input.onkeydown = e => {
      if (e.isComposing) return;
      if (e.key === "Escape") { e.preventDefault(); close(); return; }
      if (e.key === "Enter" && !list.hidden) {
        e.preventDefault();
        if (active >= 0 || matches.length === 1) choose(Math.max(active, 0));
      }
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      e.preventDefault();
      if (list.hidden) show();
      if (!matches.length) return;
      const last = matches.length - 1;
      if (e.key === "ArrowDown") highlight(Math.min(active + 1, last));
      else highlight(active < 0 ? last : Math.max(active - 1, 0));
    };
  }

  function fix(r, line) {
    var d = S.data;
    var objs = d.to_objects.map(function (o) { return '<option value="' + o.id + '">' + E(o.name) + (o.cost ? " · " + money(o.cost) : "") + "</option>"; }).join("");
    if($("payInline"))$("payInline").remove();
    const tr=document.createElement("tr");tr.id="payInline";
    const v=document.createElement("td");v.colSpan=6;tr.append(v);line.after(tr);
    v.innerHTML='<h3>Разнести оплату</h3><p class="x-sub">' + E(r.payer || "Плательщик") + " · " + money(r.amount) + " · " + rd(r.date) + "</p>"
      + '<div class="x-seg" id="fxK"><button data-k="task" class="on">Выбрать задачу</button><button data-k="new_task">Создать задачу из оплаты</button><button data-k="to">ТО МПБ</button><button data-k="ignore">Не по работам</button></div>'
      + '<div id="fxTo" hidden><div class="x-field"><label>Объект ТО</label><select id="fxObj">' + (objs || "<option value=\"\">Нет объектов ТО</option>") + '</select></div><label class="x-sub">Месяцы оплаты (' + String(r.date).slice(0, 4) + ")</label><div class=\"pay-months\">"
      + MON.map(function (m, i) { return '<label><input type="checkbox" value="' + (i + 1) + '">' + m + "</label>"; }).join("") + "</div></div>"
      + '<div id="fxTask"><div class="x-field"><label for="fxTaskSearch">Выберите задачу</label>'
      + '<input id="fxTaskSearch" type="search" role="combobox" autocomplete="off" aria-autocomplete="list" aria-expanded="false" aria-controls="fxTaskList" placeholder="Название, заказчик или № договора">'
      + '<div id="fxTaskList" role="listbox" aria-label="Задачи" hidden></div><small id="fxTaskDetail"></small></div>'
      + '<p class="x-sub">В комментарий задачи допишется строка об оплате, заявка заказчика в реестре КП получит статус «Оплачено».</p></div>'
      + '<div id="fxNew" hidden class="x-field"><label>Заказчик<input id="fxCustomer" value="'+E(r.payer)+'"></label><label>Наименование работы<input id="fxTitle" value="'+E(r.purpose)+'"></label><label>Вид работы<select id="fxWork">'+d.work_types.map(w=>'<option>'+E(w)+'</option>').join('')+'</select></label><label>Номер договора<input id="fxContract" value="'+E(r.contract || ((r.purpose||'').match(/договор[ау]?\s*(?:№|N)?\s*([А-ЯA-Z0-9][А-ЯA-Z0-9/–-]*\d[А-ЯA-Z0-9/–-]*|\d+)/i)||[])[1] || '')+'"></label><label>Договор PDF · при наличии<input id="fxPdf" type="file" accept=".pdf,application/pdf"></label></div>'
      + '<div id="fxIgn" hidden><p class="x-sub">Платёж останется в общем списке с пометкой «Не по работам» и исчезнет из неразобранных.</p></div>'
      + '<div class="x-err" id="fxErr"></div><div class="x-row"><button class="x-btn ghost" id="fxCancel">Отмена</button><button class="x-btn primary" id="fxGo">Разнести оплату</button></div>';
    $("fxCancel").onclick=()=>tr.remove();
    let kind = "task", taskRow = null, saving = false;
    const go = $("fxGo"), err = $("fxErr");
    function updateButton() {
      go.disabled = saving || (kind === "task" && !taskRow);
    }
    taskPicker(d.tasks, row => {
      taskRow = row;
      err.textContent = "";
      updateButton();
    });
    updateButton();
    v.querySelectorAll("#fxK button").forEach(function (b) {
      b.onclick = function () {
        kind = b.dataset.k;
        $("fxNew").hidden = kind !== "new_task";
        $("fxTo").hidden = kind !== "to";
        $("fxTask").hidden = kind !== "task";
        $("fxIgn").hidden = kind !== "ignore";
        go.textContent = kind === "new_task" ? "Создать задачу и разнести оплату" : "Разнести оплату";
        v.querySelectorAll("#fxK button").forEach(x => x.classList.toggle("on", x === b));
        err.textContent = "";
        updateButton();
        if (kind === "task") $("fxTaskSearch").focus();
      };
    });
    go.onclick = async function () {
      if (go.disabled) return;
      saving = true; updateButton(); err.textContent = "";
      try {
      var body = { ref: r.ref, kind: kind };
      if (kind === "to") { body.obj = +$("fxObj").value || 0; body.months = [].map.call(v.querySelectorAll(".pay-months input:checked"), function (x) { return +x.value; }); }
      if (kind === "task") body.task = taskRow;
      if(kind==="new_task"){
        Object.assign(body,{customer:$("fxCustomer").value.trim(),title:$("fxTitle").value.trim(),work_type:$("fxWork").value,contract_no:$("fxContract").value.trim()});
        if(!body.title || !body.customer || !body.work_type)throw Error("Укажите заказчика, работу и цепочку");
        const file=$("fxPdf").files[0];
        if(file){
          if(file.size>10*1024*1024)throw Error("Договор должен быть до 10 МБ");
          body.filename=file.name;
          body.pdf=await new Promise((ok,bad)=>{const reader=new FileReader();reader.onload=()=>ok(reader.result.split(",")[1]);reader.onerror=bad;reader.readAsDataURL(file);});
        }
      }
      S.data=await C.call("/onec/assign",{body:body});paint();U.toast(kind==="new_task"?"Задача создана, оплата разнесена":"Оплата разнесена");
      }catch(e){err.textContent=String(e.message||e);saving=false;updateButton();}
    };
  }

  // Обновляем очередь, пока открыт реестр. Введённые в строку данные сохраняются до подтверждения.
  setInterval(async function(){
    if(document.hidden || !C.me || C.me.role!=="admin" || !U.cur || U.cur()!=="pay" || S.busy || $("payInline"))return;
    const previous=S.data;
    try{
      const data=await C.call("/onec");
      if(S.data===previous && !S.busy && !$("payInline") && U.cur()==="pay" && JSON.stringify(data)!==JSON.stringify(previous)){
        S.data=data;paint();
      }
    }catch(_){}
  },60000);
  window.MPBPay = { render: render };
  C.on("login", function () { if (U.cur && U.cur() === "pay") render(); });
})();
