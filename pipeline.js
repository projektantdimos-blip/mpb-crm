/* Шаги менеджера в карточке реестра. Данные и переходы проверяет мост. */
(function () {
  const stages = [
    ["quote", "Подготовить КП"], ["review", "Согласование КП"], ["edo", "ЭДО и бухгалтерия"],
    ["contract", "Отправка договора"], ["followup", "Согласование договора"],
    ["work", "Выполнение"], ["done", "Закрытие"]
  ];
  const esc = value => String(value ?? "").replace(/[&<>"']/g, ch =>
    ({"&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;"}[ch]));
  const button = (action, label, secondary) =>
    '<button type="button" class="'+(secondary?"ghost":"primary")+'" data-action="'+action+'">'+label+'</button>';
  const hint = window.managerFieldHint = (field, text, example) =>
    '<details class="manager-hint"><summary aria-label="Подсказка: '+esc(field)+'">Подсказка</summary><p>'+esc(text)+
    (example?' <em>Например: «'+esc(example)+'».</em>':'')+'</p></details>';
  function encodeFile(file) {
    return new Promise((resolve,reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result.split(",")[1]);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }
  window.mountManagerFlow = async function(host, lead, updated) {
    const url = "/pipeline/"+encodeURIComponent(lead.row);
    const call = (data) => window.MPBC.call(url, data ? {body:data} : {});
    let flow;
    function draw() {
      const stage = flow.stage, index = stages.findIndex(x=>x[0]===stage);
      let html = "", savedQuote;
      if(stage==="quote") html = '<p>Проверьте карточку заказчика, подготовьте КП в переписке и направьте клиенту.</p>'+hint('Подготовка КП','Сверьте с запросом услуги, объём и цену. Отметьте отправку после передачи файла заказчику.','Анна, когда удобно обсудить смету?')+button("issued","КП отправлено");
      if(stage==="review") html = '<p>Подтвердите, что заказчик принял услуги, сумму и условия предложения.</p>'+hint('Согласование КП','Зафиксируйте ответ заказчика и номер принятой версии. При правках сначала направьте обновлённое предложение.','Подтверждаете версию 2 на 245 000 ₽?')+button("approved","КП согласовано заказчиком");
      if(stage==="edo") {
        try {const model=JSON.parse(lead.issuedQuote);if(model?.num && model.rows?.length)savedQuote=model;} catch (_) {}
        const num=savedQuote?.num;
        html='<label class="field">ЭДО у заказчика<select name="edo"><option value="">Выберите</option>'+
          ["Да","Нет"].map(s=>'<option '+(flow.edo===s?"selected":"")+'>'+s+'</option>').join("")+'</select></label>'+hint('ЭДО у заказчика','Спросите, обменивается ли организация документами через ЭДО.','Анна, вы подписываете договоры через ЭДО?')+
          '<div data-operator><label class="field">Оператор ЭДО<input type="text" name="operator" placeholder="Например, Диадок" value="'+esc(flow.operator)+'"></label>'+hint('Оператор ЭДО','Запишите название оператора со слов заказчика.','Через какого оператора направить договор?')+'</div>'+
          '<p><b>'+esc(lead.customer)+'</b><br>'+esc([lead.contact,lead.phoneEmail].filter(Boolean).join(" · "))+'</p>'+
          '<label class="field">'+(num?'КП № '+esc(num)+' будет приложено в PDF. При необходимости выберите другой файл.':'Приложите согласованное КП')+
          '<input name="file" type="file" accept=".pdf,.doc,.docx"></label>'+hint('Согласованное КП','Сверьте файл с последней версией, принятой заказчиком. Для ручного КП выберите PDF или Word.')+
          '<p>В чат «Бухгалтерия МПБ» уйдут КП, контакты, объект и просьба подготовить договор.</p>'+
          button("save_edo","Сохранить ЭДО",true)+
          '<fieldset class="handoff-check"><legend>Проверка перед передачей</legend><div data-edo-state></div><div data-operator-state></div>'+
          '<label><input type="checkbox" name="quote_ok"> Версия КП согласована с заказчиком</label><small data-quote-name></small></fieldset>'+button("handoff","Передать в бухгалтерию");
      }
      if(stage==="contract") html='<p>КП передано в <a href="#/team?room=accounting">Бухгалтерию МПБ</a> · '+esc(flow.handed_on)+
        '<br>'+esc(flow.filename)+'</p><p>Направьте подготовленный договор заказчику в переписке, затем запланируйте контакт.</p>'+
        '<label class="field">Следующий шаг<input type="text" name="next_action" placeholder="Уточнить решение по договору"></label>'+
        '<label class="field">Дата следующего контакта<input name="contact_date" type="date"></label>'+hint('Дата контакта','Выберите день, когда договорились вернуться к обсуждению.')+button("contract_sent","Договор отправлен · сохранить контакт");
      if(stage==="followup") html='<p>Договор направлен · '+esc(flow.contract_sent_on)+'</p><p><b>'+esc(lead.nextAction)+'</b><br>'+esc(lead.nextActionDate)+'</p>'+
        '<label class="field">Вид работы<select name="work_type">'+(window.MPBS?.poolNames()||[]).map(n=>'<option>'+esc(n)+'</option>').join("")+
        '</select></label>'+hint('Вид работы','После согласования договора выберите цепочку под фактическую работу. Задача получит её первый этап.')+button("start","Договор согласован · создать задачу");
      if(stage==="work") html='<p><a href="#/task/'+Number(flow.task)+'">Открыть задачу по заказу</a> · <a href="#/supplies">Поставки оборудования</a></p>'+hint('Выполнение','Проверьте исполнителя и срок этапа. Для монтажа сверьте дату выхода бригады с последней поставкой.')+
        '<label><input name="payment" type="checkbox"> Сдача подтверждена, оплата проверена</label>'+hint('Закрыть заказ','Сверьте подписанный акт и поступление оплаты. Если остался долг, назначьте следующий контакт.')+'<p>'+button("close","Закрыть заказ")+'</p>';
      if(stage==="done") html='<p>Работы сданы, оплата проверена. <a href="#/task/'+Number(flow.task)+'">Завершённая задача</a></p>'+hint('Закрытие','Итог работ можно посмотреть в завершённой задаче, услуги и сумму — в выставленном КП.');
      host.innerHTML='<h2>Конвейер менеджера</h2><div class="flow-track" aria-label="Этапы">'+stages.map((s,i)=>
        '<span class="'+(i===index?'current':i<index?'done':'')+'" title="'+s[1]+'"></span>').join('')+'</div>'+
        '<small>Шаг '+(index+1)+' из '+stages.length+'</small><h3>'+esc(stages[index][1])+'</h3>'+html+'<p role="status"></p>';
      const q = key => host.querySelector('[name="'+key+'"]');
      function syncChecklist(){
        const edo=q("edo").value, operator=q("operator").value.trim();
        host.querySelector("[data-operator]").hidden=edo!=="Да";
        host.querySelector("[data-edo-state]").textContent=edo?"✓ ЭДО: "+edo:"○ Уточните наличие ЭДО";
        host.querySelector("[data-operator-state]").textContent=edo==="Нет"?"✓ Оператор не требуется":edo==="Да" && operator?"✓ Оператор: "+operator:"○ Оператор ЭДО";
        const file=q("file").files[0];
        const available=file?file.size>0 && file.size<=10*1024*1024 && /\.(pdf|docx?)$/i.test(file.name):!!savedQuote;
        host.querySelector("[data-quote-name]").textContent=file?(available?file.name:"Выберите PDF или Word до 10 МБ"):savedQuote?"КП № "+savedQuote.num+" · PDF из карточки":"Выберите файл КП";
        q("quote_ok").disabled=!available;
        host.querySelector('[data-action="handoff"]').disabled=!(edo && (edo==="Нет" || operator) && available && q("quote_ok").checked);
      }
      if(stage==="edo"){
        q("edo").onchange=syncChecklist;q("operator").oninput=syncChecklist;
        q("file").onchange=()=>{q("quote_ok").checked=false;syncChecklist();};
        q("quote_ok").onchange=syncChecklist;syncChecklist();
      }
      host.querySelectorAll("[data-action]").forEach(b=>b.onclick=async()=>{
        const controls=Array.from(host.querySelectorAll("button,input,select"));
        controls.forEach(c=>c.disabled=true);
        const status=host.querySelector("[role=status]");
        status.textContent="Сохраняю…";
        try {
          const action=b.dataset.action, data={action,expected:stage};
          if(stage==="edo") {
            data.edo=q("edo").value;data.operator=q("operator").value.trim();
            if(!data.edo || (data.edo==="Да" && !data.operator))throw Error("Укажите ЭДО и оператора, если ЭДО есть.");
          }
          if(action==="handoff") {
            let file=q("file").files[0];
            if(!file && lead.issuedQuote) {
              const model=JSON.parse(lead.issuedQuote);
              file=await window.__kpc.pdfModel(model);
              data.filename="КП № "+model.num+".pdf";data.quote_snapshot=lead.issuedQuote;
            }
            if(!file || file.size>10*1024*1024)throw Error("Выберите согласованное КП до 10 МБ.");
            data.filename=data.filename||file.name;data.attachment=await encodeFile(file);
          }
          if(action==="contract_sent"){data.next_action=q("next_action").value;data.contact_date=q("contact_date").value;}
          if(action==="start")data.work_type=q("work_type").value;
          if(action==="close")data.payment_checked=q("payment").checked;
          const result=await call(data);
          flow=result.flow;
          updated(result.lead);
          Object.assign(lead,result.lead);
          draw();
          host.querySelector("[role=status]").textContent=action==="save_edo"?"Данные ЭДО сохранены.":"Шаг сохранён.";
        } catch(e){status.textContent=String(e.message||e);controls.forEach(c=>c.disabled=false);if(stage==="edo")syncChecklist();}
      });
    }
    host.textContent="Загружаю конвейер…";
    try {flow=await call();draw();}catch(e){host.textContent="Конвейер недоступен: "+String(e.message||e);}
  };
})();
