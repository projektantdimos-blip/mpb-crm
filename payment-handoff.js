/* Из «Оплат 1С» в задачу. Изменения отправляются только по подтверждению. */
window.MPBQuoteTransfer=(()=>{
  "use strict";
  let expanded=false;
  const money=n=>Number(n).toLocaleString("ru-RU",{minimumFractionDigits:Number.isInteger(Number(n))?0:2,maximumFractionDigits:2})+"\u00a0₽";
  function mount(el,data,{E,done}){
    const waiting=data.waiting_quotes||[];
    const tasks=new Map(data.tasks.map(t=>[t.row,t]));
    const all=new Map([...data.leads,...waiting].map(q=>[q.row,q]));
    function card(q){
      const imported=!(Number(q.received)>0);
      const state=imported?"По статусу КП · без платежей в базе":q.amount?q.status:"Уточнить сумму";
      return `<article class="pq-item">
        <div><a href="#/kpreg/lead/${q.row}">КП № ${q.row-1} · ${E(q.customer)}</a>
          <small>${E(q.object||q.essence||"Объект не указан")}</small></div>
        <div><b>${imported?(q.amount?"КП "+money(q.amount):E(q.status)):"Поступило "+money(q.received)}</b>
          <small>${E(state)}</small></div>
        <div class="pq-actions">${q.candidates.length?`<button type="button" class="x-btn ghost" data-link-quote="${q.row}">Связать с задачей</button>`:""}
        <button type="button" class="x-btn primary" data-new-quote="${q.row}">Создать задачу</button></div>
      </article>`;
    }
    el.innerHTML=`<details class="pq-count" ${expanded&&waiting.length?"open":""} data-count="${waiting.length}">
      <summary><span>КП с оплатой без привязанной задачи</span><b>${waiting.length}</b><span class="pq-toggle" aria-hidden="true"></span></summary>
      <div class="pq-list">${waiting.length?waiting.map(card).join(""):'<p>Все КП с оплатой связаны с задачами.</p>'}</div>
    </details>`;
    el.querySelector("details").ontoggle=e=>{expanded=e.target.open};
    el.onclick=e=>{
      const b=e.target.closest("[data-new-quote],[data-link-quote]");
      if(b)open(Number(b.dataset.newQuote||b.dataset.linkQuote),null,!!b.dataset.linkQuote);
    };

    function open(row,payment=null,linkMode=false){
      const q=all.get(row);
      if(!q||document.getElementById("pq-transfer"))return;
      const candidates=q.candidates.map(n=>tasks.get(n)).filter(Boolean);
      const contracts=[...new Set([...q.contracts,...(payment?.contracts||[])])];
      const received=(Math.round(Number(q.received)*100)+Math.round(Number(payment?.amount||0)*100))/100;
      const dialog=document.createElement("dialog");
      dialog.id="pq-transfer";
      dialog.setAttribute("aria-labelledby","pq-title");
      const work=data.work_types;
      const amount=q.amount>0?String(q.amount).replace(".",","):"";
      const choice=t=>[t.workType,t.address,t.contractNo&&"Договор "+t.contractNo,
        t.taskAmount&&money(t.taskAmount),t.archived?"Архив":t.closed?"Закрыта":t.stage].filter(Boolean).join(" · ");
      dialog.innerHTML=`<form>
        <header><div><small>КП № ${row-1}${q.postpay?" · Постоплата":""}</small>
          <h2 id="pq-title">${E(q.customer)}</h2></div>
          <button type="button" class="pq-close" aria-label="Закрыть" data-cancel>×</button></header>
        <div class="pq-main">
          <div class="pq-info">${q.essence?`<strong>${E(q.essence)}</strong>`:""}
            <span>${E(q.object||"Адрес не указан")}</span>
            <span>${E([q.contact,q.phoneEmail].filter(Boolean).join(" · ")||"Контакт не указан")}</span>
          </div>
          ${payment?`<div class="pq-receipt">${E(payment.payer)} · ${money(payment.amount)}<small>${E([payment.contract,payment.purpose].filter(Boolean).join(" · "))}</small></div>`:""}
          <div class="pq-summary"><div><small>Сумма КП</small><b>${q.amount?money(q.amount):"Не указана"}</b></div>
            <div><small>${payment?"С учётом платежа":received?"Поступило":"Статус КП"}</small><b>${received?money(received):E(q.status)}</b></div>
            <div class="pq-rest" aria-live="polite"></div></div>
          ${!received?'<p class="pq-warn">В копии есть только статус КП. В задаче учитываются только разнесённые платежи.</p>':""}
          ${candidates.length?`<div class="pq-mode"><button type="button" data-mode="new">Новая задача</button>
             <button type="button" data-mode="existing">Существующие · ${candidates.length}</button></div>
             <p class="pq-warn" id="pq-check">У заказчика уже есть задачи. Проверьте их, чтобы избежать дубля.</p>
             <fieldset id="pq-existing"><label>Выберите задачу<select required name="existing"><option value="">Выберите номер и объект</option>
             ${candidates.map(t=>`<option value="${t.row}">№ ${t.row} · ${E(choice(t))}</option>`).join("")}</select></label>
             <div id="pq-selected"></div></fieldset>`:""}
          <fieldset id="pq-create">
            <label>Вид работы<select name="work" required>${work.length===1?"":'<option value="">Выберите вид работы</option>'}
            ${work.map(w=>`<option value="${E(w)}">${E(w)}</option>`).join("")}</select></label>
            <label>Срок выполнения<input type="date" name="due" min="${data.today}"></label>
            <label>Сумма задачи, ₽<input inputmode="decimal" name="price" value="${E(amount)}" placeholder="По договору"></label>
            <label>Номер договора<input name="contract" value="${contracts.length===1?E(contracts[0]):""}" placeholder="Если известен"></label>
            ${contracts.length>1?'<p class="pq-warn">В платежах разные номера договоров. Укажите нужный номер.</p>':""}
          </fieldset>
          <div class="pq-footnote"></div><div role="alert"></div>
        </div>
        <footer><button type="button" class="x-btn ghost" data-cancel>Отмена</button>
          <button class="x-btn primary" type="submit"></button></footer>
      </form>`;
      const $=s=>dialog.querySelector(s), form=$("form"), fields=form.elements;
      let busy=false, linking=false;
      const confirm=$("[type=submit]");
      function balance(){
        const t=linking?tasks.get(Number(fields.existing.value)):null;
        const price=linking?Number(t?.taskAmount||q.amount):Number(fields.price.value.replace(/[\s₽]/g,"").replace(",","."));
        const left=(Math.round(price*100)-Math.round(received*100))/100;
        $(".pq-rest").innerHTML=received&&price>0&&Number.isFinite(left)?`<small>${left<0?"Переплата":"Остаток"}</small><b>${money(Math.abs(left))}</b>`:"";
        if($("#pq-selected"))$("#pq-selected").textContent=t?choice(t):"";
      }
      function mode(existing){
        linking=!!existing&&!!candidates.length;
        const create=$("#pq-create"), link=$("#pq-existing");
        create.disabled=create.hidden=linking;
        if(link){
          link.disabled=link.hidden=!linking;
          $("#pq-check").hidden=linking;
          dialog.querySelectorAll("[data-mode]").forEach(b=>b.setAttribute("aria-pressed",String((b.dataset.mode==="existing")===linking)));
        }
        confirm.textContent=linking?(payment?"Разнести и связать":"Связать с задачей"):(payment?"Разнести и создать задачу":"Создать задачу");
        $(".pq-footnote").textContent=linking?"Платежи КП будут связаны с выбранной задачей. Её этап и сроки сохранятся.":"КП уйдёт в архив. Все разнесённые поступления перейдут в задачу.";
        balance();
      }
      dialog.querySelectorAll("[data-mode]").forEach(b=>b.onclick=()=>mode(b.dataset.mode==="existing"));
      fields.price.oninput=balance;
      if(fields.existing)fields.existing.onchange=balance;
      mode(linkMode);
      dialog.querySelectorAll("[data-cancel]").forEach(b=>b.onclick=()=>{if(!busy)dialog.close()});
      dialog.oncancel=e=>{if(busy)e.preventDefault()};
      dialog.onclose=()=>dialog.remove();
      form.onsubmit=async e=>{
        e.preventDefault();
        if(busy)return;
        const body={lead:row,version:q.version,ref:payment?.ref||""};
        if(linking)body.task=Number(fields.existing.value);
        else Object.assign(body,{work_type:fields.work.value,due_date:fields.due.value,contract_no:fields.contract.value.trim(),task_amount:fields.price.value.trim()});
        busy=true;
        const buttons=[...form.querySelectorAll("button:enabled,input:enabled,select:enabled")];
        buttons.forEach(b=>b.disabled=true);
        const label=confirm.textContent;confirm.textContent="Сохраняю…";$("[role=alert]").textContent="";
        try{
          const result=await MPBC.call("/onec/transfer",{body});
          dialog.close();
          done(result,linking);
        }catch(error){
          busy=false;buttons.forEach(b=>b.disabled=false);confirm.textContent=label;
          $("[role=alert]").textContent=String(error.message||error);
        }
      };
      document.getElementById("pay-app").appendChild(dialog);
      dialog.showModal();
      (linking?fields.existing:fields.work).focus({preventScroll:true});
    }
    return open;
  }
  return {mount};
})();
