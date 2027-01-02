// Памятка менеджеру и отдельный запрос заказчику в карточке задачи.
(function () {
  const fields = {
    address: ["Адрес объекта", "адрес объекта", "f_address"],
    person: ["ФИО контакта на объекте", "ФИО контактного лица на объекте", "f_siteContact"],
    phone: ["Телефон контакта", "телефон контактного лица на объекте", "f_siteContactPhone"],
    plans: ["Планировочные решения", "планировочные решения объекта"],
    size: ["Площадь и высота", "площадь и высоту каждого помещения"],
    video: ["Видео помещений", "короткое видео каждого помещения. Покажите, какие материалы и где хранятся. Можно пояснять голосом, например: «В этих коробках лежит ткань»"],
    project: ["Согласованный проект", "согласованный проект"],
    customerPhone: ["Телефон заказчика", "ваш контактный телефон"],
    access: ["Организация монтажа", "информацию о доступе на объект, размещении бригады и хранении оборудования"],
    system: ["Испытуемая система", "название системы, которую нужно испытать"],
    systems: ["Системы на ТО", "перечень систем для обслуживания"],
    customer: ["ФИО заказчика", "ваши ФИО"]
  };
  const survey = ["address","person","phone","plans"];
  const surveyNote = "Проверь планировки, полученные при оценке. Запиши адрес, ФИО и телефон для согласования даты обследования.";
  const guides = {
    "проектирование": [surveyNote, survey],
    "расчет пожарных рисков": [surveyNote, survey],
    "расчет категорий помещений": ["Запиши в комментарии к задаче количество помещений из договора. Уточни способ обследования.", survey],
    "монтаж": ["Проверь проект и кто закупает оборудование. Создай реестр поставок по задаче и закажи позиции МПБ.", ["address","customerPhone","person","phone","project","access"]],
    "испытания разного рода": ["Укажи испытуемую систему, адрес объекта, ФИО и телефон заказчика.", ["system","address","customer","customerPhone"]],
    "заключить договор на то": ["Запиши адрес, ФИО, телефон и обслуживаемые системы. После подписания договора внеси объект в реестр ТО.", ["address","customer","customerPhone","systems"]]
  };
  window.mountTaskRequest = function(host, type, task) {
    const key = type.toLowerCase().trim().replace(/ё/g,"е");
    if(host.dataset.type === key)return;
    host.dataset.type=key;
    host.replaceChildren();
    const guide=guides[key];
    if(!guide)return;
    host.innerHTML='<details><summary aria-label="Подсказка по виду работы"><b>?</b> Что собрать у заказчика</summary><div class="task-request-body"><strong>Менеджеру</strong><p data-note></p><p data-trip><strong>Выезд.</strong> Согласуй дату выезда с исполнителем, затем — с заказчиком.</p><div data-mode></div><strong>Что ещё запросить</strong><div data-options></div><p data-preview></p><button class="ghost" type="button">Скопировать запрос</button> <small role="status"></small></div></details>';
    const get=s=>host.querySelector(s), selected=new Map();
    get("[data-note]").textContent=guide[0];
    const category=key==="расчет категорий помещений";
    if(category)get("[data-mode]").innerHTML='<label>Способ обследования <select><option>С выездом</option><option>Удалённо</option></select></label>';
    function options(){
      const remote=category && get("select").selectedIndex===1;
      get("[data-trip]").hidden=remote;
      const keys=remote?[...survey,"size","video"]:guide[1];
      get("[data-options]").innerHTML=keys.map(k=>{
        const [label,,id]=fields[k];
        const checked=selected.has(k)?selected.get(k):id?!(task ? task[id.slice(2)] : document.getElementById(id)?.value)?.trim():["size","video","access"].includes(k);
        return '<label><input type="checkbox" value="'+k+'" '+(checked?'checked':'')+'> '+label+'</label>';
      }).join("");
      preview();
    }
    function preview(){
      const lines=Array.from(host.querySelectorAll("input:checked"),i=>fields[i.value][1]);
      get("[data-preview]").textContent=lines.length?"Добрый день! Пришлите, пожалуйста, "+lines.join(", ")+".":"Выберите сведения для запроса.";
      get("button").disabled=!lines.length;
      get("[role=status]").textContent="";
    }
    host.onchange=e=>{
      if(e.target.matches("select"))options();
      else {selected.set(e.target.value,e.target.checked);preview();}
    };
    get("button").onclick=async()=>{
      try {await navigator.clipboard.writeText(get("[data-preview]").textContent);get("[role=status]").textContent="Скопировано";}
      catch (_) {const range=document.createRange();range.selectNodeContents(get("[data-preview]"));const selection=window.getSelection();selection.removeAllRanges();selection.addRange(range);get("[role=status]").textContent="Текст выделен — скопируйте его вручную.";}
    };
    get("details").ontoggle=()=>{if(get("details")?.open)options();};
    options();
  };
})();
