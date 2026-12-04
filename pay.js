/* МПБ CRM v2 — «Оплаты»: поступления на расчётный счёт из 1С (мост читает 1С:Fresh, см. bridge/app/onec.py).
   Мост сам разносит оплату: ТО МПБ («Оплачен» по месяцам), задача (строка в комментарии), реестр КП («Оплачено»).
   Здесь — список, «Проверить сейчас» и ручной разбор того, что мост отнести не смог. Только для руководителя. */
(function () {
  "use strict";
  var C = window.MPBC, T = window.MPBT;
  if (!C || !T || !T.util) return;
  var U = T.util, E = U.E, ic = U.ic;
  function $(id) { return document.getElementById(id); }
  var S = { data: null, busy: false, month: null };
  var ST = { ok: ["Разнесено", "ok"], manual: ["Разнесено вручную", "ok"], unmatched: ["Не разобрано", "bad"], other: ["Прочие", "muted"], ignored: ["Не по работам", "muted"] };
  var MON = ["янв", "фев", "мар", "апр", "май", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"];

  function money(v) { return Number(v || 0).toLocaleString("ru-RU", {maximumFractionDigits:2}) + " ₽"; }
  function rd(iso) { var p = String(iso || "").split("-"); return p.length === 3 ? p[2] + "." + p[1] + "." + p[0] : iso; }
  function ago(ts) { if (!ts) return "ещё не было"; var m = Math.round((Date.now() / 1000 - ts) / 60); return m < 1 ? "только что" : m < 60 ? m + " мин назад" : m < 1440 ? Math.round(m / 60) + " ч назад" : new Date(ts * 1000).toLocaleString("ru-RU"); }

  function currentMonth() {
    return new Intl.DateTimeFormat("sv-SE", {year:"numeric", month:"2-digit", timeZone:"Europe/Moscow"}).format(new Date());
  }
  function shiftMonth(month, delta) {
    const date=new Date(month+"-01T00:00:00Z");
    date.setUTCMonth(date.getUTCMonth()+delta);
    return date.toISOString().slice(0,7);
  }
  function chooseMonth(value) {
    if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(value) || value<"0001-01" || value>currentMonth()){
      $("payMonth").value=S.month;return;
    }
    S.month=value;paint();
  }
  function load() { return C.call("/onec").then(function (d) { S.data = d; paint(); }).catch(function (e) { $("payBody").innerHTML = '<div class="x-panel"><div class="x-empty">' + E(e) + "</div></div>"; }); }

  function render() {
    var el = $("pay-app"), sub = "Оплаченные задачи и поступления из 1С";
    if (!U.gate(el, "Реестр оплат", sub, render)) return;
    if (!C.me || C.me.role !== "admin") { el.innerHTML = U.head("Реестр оплат", sub) + '<div class="wrap"><div class="x-panel"><div class="x-empty">Оплаты видит руководитель</div></div></div>'; return; }
    S.month=currentMonth();
    el.innerHTML = U.head("Реестр оплат", sub, '<button class="x-btn accent" id="payRun">' + ic("zap") + "Проверить сейчас</button>") + '<div class="wrap" id="payBody"><div class="x-panel"><div class="x-empty">Загрузка…</div></div></div>';
    $("payRun").onclick = function () {
      if (S.busy) return; S.busy = true; this.disabled = true;
      C.call("/onec/run", { body: {} }).then(function (d) { S.data = d; var r = d.result || {}; U.toast(r.new ? "Новых оплат: " + r.new + (r.unmatched ? ", не разобрано: " + r.unmatched : "") : "Новых оплат нет"); paint(); })
        .catch(function (e) { U.toast(String(e)); }).then(function () { S.busy = false; var b = $("payRun"); if (b) b.disabled = false; });
    };
    load();
  }

  function paint() {
    var d = S.data, body = $("payBody"); if (!d || !body) return;
    const byTask=new Map(d.tasks.map(t=>[t.row,t])), groups=new Map(), pending=[], others=[];
    for(const r of d.items){
      if(String(r.date||"").slice(0,7)!==S.month)continue;
      if(r.status==="unmatched" || r.status==="other"){pending.push(r);continue;}
      if(r.task_row || (r.target||"").startsWith("Задача:")){
        const key=r.task_row || r.ref;
        if(!groups.has(key))groups.set(key,{task:byTask.get(r.task_row), payments:[], sum:0});
        const g=groups.get(key);g.payments.push(r);g.sum+=r.amount;
      }else others.push(r);
    }
    const paid=Array.from(groups.values()).map(g=>{
      const t=g.task, r=g.payments[0];
      const title=t?'<a href="#/task/'+t.row+'">№ '+t.row+' · '+E(t.title||t.workType||"Задача")+'</a>':E(r.target||"Архивная задача");
      return '<tr><td>'+rd(r.date)+'</td><td><b>'+E(t?t.customer:r.payer)+'</b><small>'+E(t?t.contractNo:r.contract)+'</small></td><td>'+title+'</td><td class="r"><b>'+money(g.sum)+'</b><details><summary>Платежи · '+g.payments.length+'</summary>'+g.payments.map(x=>'<small>'+rd(x.date)+' · п/п '+E(x.number)+' · '+money(x.amount)+'</small>').join('')+'</details></td></tr>';
    }).join('');
    const table=rows=>'<table class="pay-t"><thead><tr><th>Дата</th><th>Плательщик</th><th>Сумма</th><th>Назначение</th><th>Результат</th><th></th></tr></thead><tbody>'+rows.map(row).join('')+'</tbody></table>';
    const current=currentMonth();
    const label=new Intl.DateTimeFormat("ru-RU",{year:"numeric",month:"long",timeZone:"UTC"}).format(new Date(S.month+"-01T00:00:00Z"));
    const paidSum=Array.from(groups.values()).reduce((sum,g)=>sum+g.sum,0);
    const pendingSum=pending.reduce((sum,r)=>sum+r.amount,0);
    body.innerHTML='<div class="x-panel pad pay-period"><div><small>Период по дате поступления</small><b>'+E(label)+'</b></div>'+
      '<div><button class="x-btn ghost" id="payPrev" aria-label="Предыдущий месяц" '+(S.month==="0001-01"?'disabled':'')+'>←</button> '+
      '<input id="payMonth" type="month" aria-label="Месяц и год" min="0001-01" max="'+current+'" value="'+S.month+'"> '+
      '<button class="x-btn ghost" id="payNext" aria-label="Следующий месяц" '+(S.month===current?'disabled':'')+'>→</button> '+
      '<button class="x-btn ghost" id="payNow" '+(S.month===current?'disabled':'')+'>Текущий месяц</button></div></div><p class="x-sub">'+(!d.configured?'Связь с 1С не настроена':'Последняя проверка: '+ago(d.last_run))+(d.error?' · '+E(d.error):'')+'</p>'+
      '<section class="x-panel pad"><h3>Оплаченные задачи · '+groups.size+' · '+money(paidSum)+'</h3><table class="pay-t"><thead><tr><th>Дата оплаты</th><th>Заказчик / договор</th><th>Задача</th><th class="r">Получено</th></tr></thead><tbody>'+ (paid||'<tr><td colspan="4">За этот месяц оплат по задачам нет</td></tr>')+'</tbody></table></section>'+
      '<section class="x-panel pad"><h3>Неразобранные оплаты из 1С · '+pending.length+' · '+money(pendingSum)+'</h3>'+(pending.length?table(pending):'<p>За этот месяц неразобранных поступлений нет</p>')+'</section>'+
      (others.length?'<details class="x-panel pad"><summary>Другие разобранные поступления · '+others.length+'</summary>'+table(others)+'</details>':'');
    $("payPrev").onclick=()=>chooseMonth(shiftMonth(S.month,-1));
    $("payNext").onclick=()=>chooseMonth(shiftMonth(S.month,1));
    $("payNow").onclick=()=>chooseMonth(currentMonth());
    $("payMonth").onchange=e=>chooseMonth(e.target.value);
    body.querySelectorAll("[data-fix]").forEach(b=>b.onclick=()=>fix(d.items.find(r=>r.ref===b.dataset.fix),b.closest("tr")));
  }

  function row(r) {
    var st = ST[r.status] || [r.status, "muted"], open = r.status === "unmatched" || r.status === "other" || r.status === "ignored";
    return '<tr class="' + (r.status === "unmatched" ? "bad" : "") + '"><td>' + rd(r.date) + (r.number ? "<small>п/п " + E(r.number) + "</small>" : "") + "</td>"
      + "<td><b>" + E(r.payer || "—") + "</b>" + (r.inn ? "<small>ИНН " + E(r.inn) + "</small>" : "") + "</td>"
      + '<td class="r"><b>' + money(r.amount) + "</b></td><td class=\"pay-p\">" + E(r.purpose || "") + "</td>"
      + '<td><span class="pay-st ' + st[1] + '">' + st[0] + "</span>" + (r.target ? "<b>" + E(r.target) + "</b>" : "") + (r.note ? "<small>" + E(r.note) + "</small>" : "") + "</td>"
      + "<td>" + (open ? '<button class="x-btn ghost" data-fix="' + E(r.ref) + '">Разнести</button>' : "") + "</td></tr>";
  }

  function fix(r, line) {
    var d = S.data;
    var objs = d.to_objects.map(function (o) { return '<option value="' + o.id + '">' + E(o.name) + (o.cost ? " · " + money(o.cost) : "") + "</option>"; }).join("");
    var tasks = d.tasks.map(function (t) { return '<option value="' + t.row + '">' + E('№ '+t.row+' · '+t.name+' · '+t.workType) + "</option>"; }).join("");
    if($("payInline"))$("payInline").remove();
    const tr=document.createElement("tr");tr.id="payInline";
    const v=document.createElement("td");v.colSpan=6;tr.append(v);line.after(tr);
    v.innerHTML='<h3>Разнести оплату</h3><p class="x-sub">' + E(r.payer || "Плательщик") + " · " + money(r.amount) + " · " + rd(r.date) + "</p>"
      + '<div class="x-seg" id="fxK"><button data-k="task" class="on">Выбрать задачу</button><button data-k="new_task">Создать задачу из оплаты</button><button data-k="to">ТО МПБ</button><button data-k="ignore">Не по работам</button></div>'
      + '<div id="fxTo" hidden><div class="x-field"><label>Объект ТО</label><select id="fxObj">' + (objs || "<option value=\"\">Нет объектов ТО</option>") + '</select></div><label class="x-sub">Месяцы оплаты (' + String(r.date).slice(0, 4) + ")</label><div class=\"pay-months\">"
      + MON.map(function (m, i) { return '<label><input type="checkbox" value="' + (i + 1) + '">' + m + "</label>"; }).join("") + "</div></div>"
      +  '<div id="fxTask"><div class="x-field"><label>Задача</label><select id="fxRow"><option value="">Выберите задачу</option>' + (tasks || "<option value=\"\">Нет задач</option>") + "</select></div><p class=\"x-sub\">В комментарий задачи допишется строка об оплате, заявка заказчика в реестре КП получит статус «Оплачено».</p></div>"
      + '<div id="fxNew" hidden class="x-field"><label>Заказчик<input id="fxCustomer" value="'+E(r.payer)+'"></label><label>Наименование работы<input id="fxTitle" value="'+E(r.purpose)+'"></label><label>Вид работы<select id="fxWork">'+d.work_types.map(w=>'<option>'+E(w)+'</option>').join('')+'</select></label><label>Номер договора<input id="fxContract" value="'+E(r.contract || ((r.purpose||'').match(/договор[ау]?\s*(?:№|N)?\s*([А-ЯA-Z0-9][А-ЯA-Z0-9/–-]*\d[А-ЯA-Z0-9/–-]*|\d+)/i)||[])[1] || '')+'"></label><label>Договор PDF · при наличии<input id="fxPdf" type="file" accept=".pdf,application/pdf"></label></div>'
      + '<div id="fxIgn" hidden><p class="x-sub">Платёж останется в списке «Прочие» и больше не будет «Не разобрано».</p></div>'
      + '<div class="x-err" id="fxErr"></div><div class="x-row"><button class="x-btn ghost" id="fxCancel">Отмена</button><button class="x-btn primary" id="fxGo">Разнести оплату</button></div>';
    $("fxCancel").onclick=()=>tr.remove();
    var kind = "task";
    v.querySelectorAll("#fxK button").forEach(function (b) {
      b.onclick = function () { kind = b.dataset.k; $("fxNew").hidden=kind!=="new_task";$("fxGo").textContent=kind==="new_task"?"Создать задачу и разнести оплату":"Разнести оплату"; v.querySelectorAll("#fxK button").forEach(function (x) { x.classList.toggle("on", x === b); }); $("fxTo").hidden = kind !== "to"; $("fxTask").hidden = kind !== "task"; $("fxIgn").hidden = kind !== "ignore"; };
    });
    $("fxGo").onclick = async function () {
      const go=this,err=$("fxErr");go.disabled=true;err.textContent="";
      try {
      var body = { ref: r.ref, kind: kind };
      if (kind === "to") { body.obj = +$("fxObj").value || 0; body.months = [].map.call(v.querySelectorAll(".pay-months input:checked"), function (x) { return +x.value; }); }
      if (kind === "task") body.task = +$("fxRow").value || 0;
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
      }catch(e){err.textContent=String(e.message||e);go.disabled=false;}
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
