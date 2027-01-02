/* CRM: воронка, входящие счета, задачи. Данные общие для сотрудников. */
window.DealDesk = (() => {
  const esc = s => String(s ?? "").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
  const money = n => Number(n||0).toLocaleString("ru-RU")+" ₽";
  const day = () => new Date().toLocaleDateString("sv-SE");
  const date = d => d ? d.split("-").reverse().join(".") : "Без даты";
  const call = (path,body) => MPBC.call(path,body?{body}:{});
  let check;
  function available(){
    if(!check)check=call("/deliveries/available").then(r=>r.enabled===true).catch(()=>{
      setTimeout(()=>{check=null},60000);
      return false;
    });
    return check;
  }
  const list = () => call("/deliveries");
  const error = (host,e) => {host.textContent="Не удалось загрузить данные. "+String(e.message||e)};
  const button = (a,v,t,cls="ghost") => '<button type="button" class="'+cls+'" data-'+a+'="'+esc(v)+'">'+esc(t)+'</button>';
  const late = x => x.due && x.due<day() && x.state==="waiting";
  const badge = (t,red=false) => '<span class="badge '+(red?'c-bad':'c-blue')+'">'+esc(t)+'</span>';
  function bind(host,attr,fn){
    host.querySelectorAll('[data-'+attr+']').forEach(b=>b.onclick=async()=>{
      b.disabled=true;
      try{await fn(b.getAttribute("data-"+attr),b)}
      catch(e){alert(e.message||String(e))}
      finally{b.disabled=false}
    })
  }
  async function save(x,patch){
    const body={revision:x.revision,state:x.state,task:x.task,goods:x.goods,site:x.site,due:x.due,paid:x.paid,eta:x.eta,...patch};
    return call("/deliveries/"+x.fid,body);
  }
  function editor(x,refresh){
    const dlg=document.createElement("dialog");dlg.className="dd-dialog";document.body.append(dlg);
    dlg.onclose=()=>dlg.remove();
    dlg.innerHTML='<h2>Поставка оборудования</h2><p>Загружаю открытые задачи…</p>';dlg.showModal();
    Promise.resolve(MPBC.dataCall("api_listTasks",[])).then(tasks=>{
      let open=tasks.filter(t=>!t.closed||t.row===x.task);
      const label=t=>[t.customer,t.address,t.contractNo,t.workType].filter(Boolean).join(" · ");
      dlg.innerHTML='<form class="dd-form"><h2>Поставка оборудования</h2><b>'+esc(x.supplier)+'</b><small>'+esc(x.filename)+'</small>'+
        '<label>Поиск задачи<input type="search" name="query" placeholder="Заказчик, адрес или № договора"></label>'+
        '<label>Объект из задачи<select name="task"></select></label><div class="dd-info"></div>'+
        '<label>Объект<input name="site" required maxlength="1000"></label>'+
        '<label>Что приедет<textarea name="goods" required rows="2" maxlength="2000">'+esc(x.goods||"")+'</textarea></label>'+
        '<div class="row2"><label>Плановая дата<input name="due" type="date" value="'+esc(x.due)+'"></label><label>Уточнение<input name="eta" maxlength="300" placeholder="После 14:00" value="'+esc(x.eta)+'"></label></div>'+
        '<label><input type="checkbox" name="paid" '+(x.paid?'checked':'')+'> Оплата подтверждена</label><div role="status"></div><div class="dd-row">'+button("cancel",1,"Отмена")+'<button class="primary">Сохранить</button></div></form>';
      let form=dlg.querySelector("form"),f=form.elements;
      function pick(){
        let t=open.find(t=>t.row===+f.task.value);
        f.site.readOnly=!!t;f.site.value=t?label(t):x.site||"";
        form.querySelector(".dd-info").textContent=t?[t.stage,t.responsible].filter(Boolean).join(" · "):"Без привязки — укажите объект вручную";
      }
      function options(value){
        let q=f.query.value.trim().toLowerCase();
        f.task.innerHTML='<option value="">Ввести вручную</option>'+open.filter(t=>label(t).toLowerCase().includes(q)).map(t=>'<option value="'+t.row+'">'+esc(label(t))+'</option>').join("");
        f.task.value=value||"";pick()
      }
      options(x.orphan?null:x.task);f.query.oninput=()=>options("");f.task.onchange=pick;
      bind(dlg,"cancel",()=>dlg.close());
      form.onsubmit=async e=>{
        e.preventDefault();let b=form.querySelector(".primary");b.disabled=true;
        try{await save(x,{state:"waiting",goods:f.goods.value.trim(),site:f.site.value.trim(),task:+f.task.value||null,due:f.due.value||null,eta:f.eta.value.trim(),paid:f.paid.checked});dlg.close();await refresh()}
        catch(err){form.querySelector('[role=status]').textContent=String(err.message||err);b.disabled=false}
      };
    }).catch(e=>error(dlg,e))
  }
  function invoiceRow(x,task){
    let inBox=x.state==="inbox",received=x.state==="received",skip=x.state==="ignored";
    let controls=skip?button('restore',x.fid,'Вернуть'):inBox?
      button('edit',x.fid,'Внести в ожидание','primary')+button('ignore',x.fid,'Не оплачивать'):
      received?button('undo',x.fid,'Вернуть в ожидание'):button('edit',x.fid,'Изменить')+button('accept',x.fid,'Получено','primary');
    return '<article class="dd-line"><div class="dd-row"><b>'+esc(x.goods||x.supplier)+'</b>'+
      (x.goods?badge(received?"Получено":date(x.due)+" "+(x.eta||""),late(x))+badge(x.paid?"Оплата отмечена":"Без отметки оплаты"):"")+'</div>'+
      (x.goods?'<p>'+esc(x.supplier)+'</p>':'')+'<div class="dd-row">'+
      (x.missing?'Вложение недоступно':button('file',x.fid,x.filename,'dd-link')+'<a href="#/chat?t='+encodeURIComponent(x.thread)+'&invoice='+x.fid+'">К письму</a>')+
      (!task&&x.task&&!x.orphan?'<a href="#/task/'+x.task+'">Задача № '+x.task+'</a>':'')+'</div><div class="dd-row">'+controls+'</div></article>'
  }
  function actions(host,rows,refresh){
    const item=id=>rows.find(x=>x.fid===+id);
    bind(host,"file",id=>window.openSupplyFile(+id,item(id).filename));
    bind(host,"edit",id=>editor(item(id),refresh));
    for(let [key,state] of Object.entries({accept:"received",undo:"waiting",restore:"inbox",ignore:"ignored"})){
      bind(host,key,async id=>{await save(item(id),{state});await refresh()})
    }
  }
  async function supplies(host,task=null,thread=null){
    const token=host.requestId=(host.requestId||0)+1;
    const reload=()=>supplies(host,task,thread);
    try{
      let rows=await list();if(host.requestId!==token||!host.isConnected)return;
      if(task)rows=rows.filter(x=>x.task===task.row&&!x.orphan);
      if(thread)rows=rows.filter(x=>x.thread===thread.id);
      let waiting=rows.filter(x=>x.state==="waiting");
      const groups={waiting,late:waiting.filter(late),received:rows.filter(x=>x.state==="received"),inbox:rows.filter(x=>x.state==="inbox"),ignored:rows.filter(x=>x.state==="ignored")};
      let mode=host.mode||(thread&&!waiting.length?(groups.inbox.length||!groups.received.length?"inbox":"received"):"waiting");
      let title=task?"Оборудование по задаче":thread?"Поставки":"Поставки оборудования";
      host.innerHTML='<div class="dd-row"><h2>'+title+'</h2>'+button('reload',1,'Обновить')+'</div><div class="dd-row dd-tabs"></div><div class="dd-info"></div><div class="dd-content"></div>';
      let box=host.querySelector(".dd-content");
      const names={waiting:"Ожидаем",late:"Просрочено",received:"Получено",inbox:"Входящие счета",ignored:"Не требуют оплаты"};
      function render(){
        host.querySelector(".dd-tabs").innerHTML=Object.keys(groups).filter(k=>!task||!['ignored','inbox'].includes(k)).map(k=>button("mode",k,names[k]+" · "+groups[k].length,"tab "+(mode===k?"active":""))).join("");
        bind(host,'mode',k=>{mode=host.mode=k;host.query="";render()});
        let last=waiting.map(x=>x.due).sort().at(-1);
        host.querySelector(".dd-info").textContent=task&&waiting.length?(waiting.every(x=>x.due)?"Последняя поставка по плану · "+date(last):"Не все сроки подтверждены"):"";
        let a=groups[mode].filter(x=>[x.site,x.filename,x.goods,x.supplier].join(" ").toLowerCase().includes((host.query||"").toLowerCase()));
        let by=new Map();
        for(let x of a){let k=x.task||x.site||x.thread;if(!by.has(k))by.set(k,[]);by.get(k).push(x)}
        box.innerHTML=Array.from(by.values()).map(g=>'<div class="dd-block">'+(!task&&!thread?'<h3>'+esc(g[0].site||g[0].supplier)+'</h3>':'')+g.map(x=>invoiceRow(x,task)).join("")+'</div>').join("")||'<p class="dd-info">Нет записей в этой группе</p>';
        actions(box,rows,reload)
      }
      if(!task){let q=document.createElement('input');q.type='search';q.placeholder='Объект, поставщик или номер счёта';q.className='dd-search';q.value=host.query||"";q.oninput=()=>{host.query=q.value;render()};box.before(q)}
      bind(host,"reload",reload);render()
    }catch(e){if(token===host.requestId)error(host,e)}
  }
  async function fromChat(fid,thread){
    const rows=await list();let x=rows.find(x=>x.fid===fid);
    if(!x)x={fid,supplier:thread.title||thread.peer,revision:0,state:'inbox'};
    if(x.state==="received")return alert("Поставка уже получена");
    if(x.state==="ignored"&&!confirm("Вернуть счёт в работу?"))return;
    editor(x,()=>{let h=document.getElementById("threadDeliveries");if(h&&h.dataset.id===thread.id){h.mode="waiting";if(h.parentElement.open)return supplies(h,null,thread);h.parentElement.open=true}})
  }
  async function taskSummaries(){
    const result=new Map();
    for(const x of await list()){
      if(!x.task || x.orphan || !["waiting","received"].includes(x.state))continue;
      const summary=result.get(x.task)||{waiting:0,late:0,received:0,last:""};
      summary[x.state]++;
      if(late(x))summary.late++;
      if(x.state==="waiting" && x.due>summary.last)summary.last=x.due;
      result.set(x.task,summary);
    }
    return result;
  }
  return {supplies,fromChat,available,taskSummaries}
})();
