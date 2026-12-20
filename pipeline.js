/* Шаги менеджера в карточке реестра. Данные и переходы проверяет мост. */
(function () {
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
  window.mountManagerFlow = async function(host, lead, updated, flowRequest) {
    const url = "/pipeline/"+encodeURIComponent(lead.row);
    const call = (data) => window.MPBC.call(url, data ? {body:data} : {});
    let flow;
    function draw() {
      const stage = flow.stage;
      const prepare = stage==="edo" || (stage==="review" && lead.status==="Согласование условий");
      let html = "", savedQuote;
      if(stage==="quote")html='<p>После отправки КП вручную отметьте отправку в карточке. Для КП, отправленного через CRM, отметка появится автоматически.</p>'+button("issued","КП отправлено");
      if(stage==="review"&&!prepare)html='<p>Когда клиент согласует условия, выберите «Подготовить договор» и сохраните карточку.</p>';
      if(prepare) {
        try {const model=JSON.parse(lead.issuedQuote);if(model?.num && model.rows?.length)savedQuote=model;} catch (_) {}
        const num=savedQuote?.num;
        html='<label class="field">ЭДО у заказчика<select name="edo"><option value="">Выберите</option>'+
          ["Да","Нет"].map(s=>'<option '+(flow.edo===s?"selected":"")+'>'+s+'</option>').join("")+'</select></label>'+hint('ЭДО у заказчика','Спросите, обменивается ли организация документами через ЭДО.','Анна, вы подписываете договоры через ЭДО?')+
          '<div data-operator><label class="field">Оператор ЭДО<input type="text" name="operator" placeholder="Например, Диадок" value="'+esc(flow.operator)+'"></label>'+hint('Оператор ЭДО','Запишите название оператора со слов заказчика.','Через какого оператора направить договор?')+'</div>'+
          '<p><b>'+esc(lead.customer)+'</b><br>'+esc([lead.contact,lead.phoneEmail].filter(Boolean).join(" · "))+'</p>'+
          '<label class="field">'+(num?'КП № '+esc(num)+' будет приложено в PDF. При необходимости выберите другой файл.':'Приложите согласованное КП')+
          '<input name="file" type="file" accept=".pdf,.doc,.docx"></label>'+hint('Согласованное КП','Сверьте файл с последней версией, принятой заказчиком. Для ручного КП выберите PDF или Word.')+
          '<p>В чат «Бухгалтерия МПБ» уйдут КП, контакты, объект и просьба подготовить договор.</p>'+

          '<fieldset class="handoff-check"><legend>Проверка перед передачей</legend><div data-edo-state></div><div data-operator-state></div>'+
          '<label><input type="checkbox" name="quote_ok"> Проверил файл для бухгалтерии</label><small data-quote-name></small></fieldset>'+button("handoff","Передать в бухгалтерию");
      }
      if(stage==="contract"||stage==="followup"){
        html='<p>КП передано в <a href="#/team?room=accounting">Бухгалтерию МПБ</a> · '+esc(flow.handed_on)+'<br>'+esc(flow.filename)+'</p>';
        html+=stage==="contract"?'<p>Проверьте договор и отправьте его заказчику в переписке. Укажите следующий контакт и срок в карточке.</p>'+button("contract_sent","Договор отправлен · сохранить контакт"):'<p>Договор отправлен '+esc(flow.contract_sent_on)+'. После согласования нажмите «Продано · создать задачу».</p>';
      }
      if(stage==="work"||stage==="done")html='<p>Дальнейшая работа ведётся в задаче.</p>';
      if(stage==="work" && !flow.sold_on)html+='<details><summary>Завершить ранее оформленный заказ</summary><label><input name="payment" type="checkbox"> Работа сдана, оплата проверена</label>'+button("close","Закрыть заказ")+'</details>';
      host.innerHTML='<h2>Подготовка договора</h2><p><a href="#/contracts">Открыть договоры →</a></p>'+html+'<p role="status"></p>';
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
      if(prepare){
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
          const action=b.dataset.action, data={action,expected:flow.stage};
          if(prepare) {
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
          if(action==="contract_sent"){
            const panel=host.closest("#kp-work-detail");
            data.next_action=panel.querySelector("#k_nextAction").value.trim();
            data.contact_date=panel.querySelector("#k_nextActionDate").value;
            if(!data.next_action||data.next_action==="Подготовить договор"||!data.contact_date)throw Error("Укажите следующий контакт и срок в карточке.");
          }
          if(action==="handoff" && flow.stage==="review"){
            const approved=await call({action:"approved",expected:"review"});
            Object.assign(flow,approved.flow);data.expected=flow.stage;
          }
          if(action==="close")data.payment_checked=q("payment").checked;
          const result=await call(data);
          Object.assign(flow,result.flow);
          updated(result.lead);
          Object.assign(lead,result.lead);
          draw();
          host.querySelector("[role=status]").textContent=action==="handoff"?"Передано в бухгалтерию.":"Сохранено.";
        } catch(e){status.textContent=String(e.message||e);controls.forEach(c=>c.disabled=false);if(prepare)syncChecklist();}
      });
    }
    host.textContent="Загружаю данные договора…";
    try {flow=await (flowRequest||call());draw();}catch(e){host.textContent="Данные договора недоступны: "+String(e.message||e);}
  };
})();
