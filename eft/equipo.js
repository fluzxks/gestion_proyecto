(() => {
  "use strict";
  const source = JSON.parse(document.getElementById("base").textContent);
  const roles = source.roles;
  const roleIds = roles.map(r => r.id);
  const roleNames = { PM:"Jefatura de proyecto", DE:"Ingeniería de datos", DS:"Ciencia de datos", BI:"Negocio y visualización", QA:"Calidad e integración" };
  const tasks = Object.fromEntries(source.plan.map(t => [t.id, t]));
  const capacity = Object.fromEntries(source.capacidad.map(r => [r.rol, r]));
  const key = "caso03-eft-equipo-v1";
  const $ = id => document.getElementById(id);
  const escape = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));
  const pesos = value => "$" + value.toLocaleString("es-CL", { maximumFractionDigits:0 });
  const dec = value => value.toLocaleString("es-CL", { maximumFractionDigits:1 });
  const initial = () => ({
    version:1,
    availability:Object.fromEntries(roles.map(r => [r.id, Array(6).fill(40)])),
    rates:Object.fromEntries(roles.map(r => [r.id, Number(r.tarifa)])),
    events:[],
  });
  function read(value) {
    if (value?.version !== 1 || !value.availability || !value.rates || !Array.isArray(value.events)) {
      throw Error("El archivo no corresponde al registro de equipo del Caso 03.");
    }
    const clean = initial();
    for (const role of roleIds) {
      const hours = value.availability[role];
      const rate = value.rates[role];
      if (!Array.isArray(hours) || hours.length !== 6 || hours.some(h => !Number.isFinite(h) || h < 0 || h > 40) ||
          !Number.isSafeInteger(rate) || rate < 0 || rate > 1000000) {
        throw Error("Disponibilidad o tarifa fuera del rango permitido.");
      }
      clean.availability[role] = hours;
      clean.rates[role] = rate;
    }
    const ids = new Set();
    clean.events = value.events.map(item => {
      if (!item || typeof item.id !== "string" || ids.has(item.id) ||
          !tasks[item.task] || !roleIds.includes(item.owner) ||
          !["Bloqueo","Decisión","Traspaso"].includes(item.type) ||
          !["Abierto","En revisión","Resuelto"].includes(item.status) ||
          !Number.isInteger(item.day) || item.day < 1 || item.day > 30 ||
          !Number.isFinite(item.hours) || item.hours < 0 || item.hours > 480 ||
          typeof item.note !== "string" || !item.note.trim() || item.note.length > 800 ||
          typeof item.action !== "string" || !item.action.trim() || item.action.length > 800 ||
          typeof item.result !== "string" || item.result.length > 800 ||
          !Number.isFinite(Date.parse(item.created)) || !Number.isFinite(Date.parse(item.updated)) ||
          typeof item.example !== "boolean" || (item.status === "Resuelto" && !item.result.trim())) {
        throw Error("Hay una acción con campos incompletos o inválidos.");
      }
      ids.add(item.id);
      return Object.fromEntries(["id","task","owner","type","status","day","hours","note","action","result","created","updated","example"].map(k => [k,item[k]]));
    });
    return clean;
  }
  let state = initial();
  let loadingNotice = "";
  try {
    const saved = localStorage.getItem(key);
    if (saved) state = read(JSON.parse(saved));
  } catch {
    loadingNotice = "No se pudo recuperar el registro guardado. Los campos muestran la disponibilidad inicial de ejemplo.";
  }
  const sections = document.createElement("div");
  sections.innerHTML = `
    <section id="team-planning">
      <div class="team-head"><div><p class="team-eyebrow">Planificación de personas</p><h2>¿El equipo alcanza a terminar?</h2>
      <p class="sub">Contrasta las horas asignadas con la disponibilidad de cada rol. La capacidad inicial de 40 h por semana es un supuesto editable.</p></div><span class="team-tag">Escenario de capacidad</span></div>
      <div class="toolbar"><label for="team-week">Semana</label><select id="team-week">${[1,2,3,4,5,6].map(s => `<option value="${s}" ${s===3?"selected":""}>S${s} · D${s*5-4} a D${s*5}</option>`).join("")}</select>
      <button type="button" id="team-demo">Probar menos capacidad en S3</button>
      <button type="button" id="team-restore">Restablecer disponibilidad a 40 h</button></div>
      <div id="team-numbers" class="summary" aria-live="polite"></div>
      <div class="table"><table id="team-inputs"></table></div>
      <p class="sub">El costo de cobertura estima contratar las horas faltantes a la tarifa indicada, antes de contingencia e impuestos. La disponibilidad semanal debe verificarse también en el calendario diario.</p>
      <div class="team-layout"><div><h3>Seis semanas de carga</h3><div class="team-legend"><span>Capacidad disponible</span><span>Ocupación desde 90%</span><span>Horas por cubrir</span></div>
      <div class="table"><table id="team-heatmap" class="team-heatmap"></table></div></div>
      <aside class="team-note"><h3>Decisión del jefe de proyecto</h3><div id="team-advice" aria-live="polite"></div></aside></div>
      <p id="team-feedback" class="team-result" aria-live="polite"></p>
    </section>
    <section id="team-responsibility">
      <p class="team-eyebrow">Responsabilidad y traspaso</p><h2>Quién ejecuta, quién aprueba</h2>
      <p class="sub">Matriz RACI propuesta a partir de los roles y horas del plan. Cada paquete tiene una autoridad de aprobación.</p>
      <div class="toolbar"><label for="team-task">Paquete</label><select id="team-task">${source.plan.map(t => `<option value="${t.id}">${escape(t.id+" · "+t.tarea)}</option>`).join("")}</select></div>
      <div id="team-owners" class="team-answers"></div>
      <div class="table"><table id="team-raci"></table></div>
      <div class="team-layout"><div><h3>Condición para aceptar la entrega</h3><p id="team-acceptance"></p><p class="sub" id="team-chain"></p></div>
      <aside class="team-note"><h3>Cómo se registra</h3><p>El responsable reúne el respaldo. La autoridad revisa el criterio y deja una aceptación identificable. Si el criterio falla, se registra un bloqueo o una corrección antes de reconocer el hito.</p></aside></div>
    </section>
    <section id="team-coordination">
      <p class="team-eyebrow">Coordinación del equipo</p><h2>De un bloqueo a un acuerdo</h2>
      <p class="sub">Registra qué impide avanzar, quién debe resolverlo y cuándo se vuelve a revisar. Los días se cuentan desde H0.</p>
      <form id="team-form" class="team-fields">
        <label>Tipo<select id="team-type"><option>Bloqueo</option><option>Decisión</option><option>Traspaso</option></select></label>
        <label>Paquete<select id="team-event-task">${source.plan.map(t => `<option value="${t.id}">${escape(t.id+" · "+t.tarea)}</option>`).join("")}</select></label>
        <label>Responsable del acuerdo<select id="team-owner">${roles.map(r => `<option value="${r.id}">${escape(roleNames[r.id])}</option>`).join("")}</select></label>
        <label>Día de próxima revisión<input id="team-day" type="number" min="1" max="30" step="1" required value="15"></label>
        <label class="team-wide">Qué necesita resolver el equipo<textarea id="team-note" maxlength="800" required placeholder="Describe el bloqueo o la decisión con el contexto necesario."></textarea></label>
        <label class="team-wide">Acción acordada y respaldo esperado<textarea id="team-action" maxlength="800" required placeholder="Indica la acción y qué evidencia permitirá cerrarla."></textarea></label>
        <label>Horas en riesgo (estimación)<input id="team-hours" type="number" min="0" max="480" step="0.5" required value="0"></label>
        <div class="toolbar"><button type="submit">Registrar acuerdo</button><button type="button" id="team-example">Cargar ejemplo en el formulario</button></div>
      </form>
      <p id="team-form-feedback" class="team-result" aria-live="polite"></p>
      <div class="toolbar"><label for="team-filter">Mostrar</label><select id="team-filter"><option value="all">Todos los acuerdos</option><option value="active">Pendientes</option><option value="Resuelto">Resueltos</option></select><span id="team-counts" class="sub" aria-live="polite"></span></div>
      <div id="team-events" class="team-events"></div>
      <div class="toolbar"><button type="button" id="team-export">Exportar equipo JSON</button><label for="team-import">Recuperar registro de equipo</label><input id="team-import" type="file" accept=".json,application/json"></div>
      <p id="team-storage" class="sub" aria-live="polite">Los escenarios y acuerdos se guardan en este navegador. El JSON permite compartirlos. La aprobación comercial de H0 sigue pendiente.</p>
    </section>
  `;
  $("personas").before(sections);
  const navigation = document.querySelector('nav[aria-label="Secciones"]');
  for (const [target,label] of [["team-planning","Capacidad del equipo"],["team-responsibility","Responsables"],["team-coordination","Acuerdos"]]) {
    const a = document.createElement("a");
    a.href = "#"+target;
    a.textContent = label;
    navigation.append(a);
  }
  function save() {
    try {
      localStorage.setItem(key,JSON.stringify(state));
      $("team-storage").textContent = "Guardado en este navegador. Exporta el JSON para compartir el escenario y los acuerdos con el equipo.";
    } catch {
      $("team-storage").textContent = "El navegador no permite guardar. Exporta el JSON antes de cerrar la página.";
    }
  }
  function planHours(role,week) { return Number(capacity[role]["S"+week]); }
  function metrics(role,week) {
    const planned=planHours(role,week), available=state.availability[role][week-1];
    const gap=Math.max(0,planned-available), free=Math.max(0,available-planned);
    return {planned,available,gap,free,load:available ? planned/available : null,cost:gap*state.rates[role]};
  }
  function tableHead(values) {
    return "<thead><tr>"+values.map(v=>`<th scope="col">${escape(v)}</th>`).join("")+"</tr></thead>";
  }
  function renderPlanning(rebuildInputs=true) {
    const week=Number($("team-week").value);
    const all=roles.map(r=>({role:r.id,...metrics(r.id,week)}));
    const totals=all.reduce((a,r)=>({planned:a.planned+r.planned,gap:a.gap+r.gap,cost:a.cost+r.cost}),{planned:0,gap:0,cost:0});
    $("team-numbers").innerHTML = [["Trabajo asignado",dec(totals.planned)+" h"],["Horas sin cobertura",dec(totals.gap)+" h"],["Cobertura adicional estimada",pesos(totals.cost)]].map(([k,v])=>`<div><dt>${k}</dt><dd>${v}</dd></div>`).join("");
    if (rebuildInputs) {
      $("team-inputs").innerHTML=tableHead(["Rol","Asignado","Disponible (h)","Tarifa cobertura / h","Ocupación","Por cubrir"])+
        "<tbody>"+all.map(r=>`<tr><th scope="row"><span class="team-role">${r.role}</span> ${escape(roleNames[r.role])}</th>
        <td class="num">${dec(r.planned)} h</td><td><input type="number" min="0" max="40" step="0.5" value="${r.available}" aria-label="Disponibilidad ${r.role}" data-team-role="${r.role}" data-team-field="hours"></td>
        <td><input type="number" min="0" max="1000000" step="1" value="${state.rates[r.role]}" aria-label="Tarifa de cobertura ${r.role}" data-team-role="${r.role}" data-team-field="rate"></td>
        <td data-load="${r.role}"></td><td class="num" data-gap="${r.role}"></td></tr>`).join("")+"</tbody>";
    }
    for (const r of all) {
      document.querySelector(`[data-load="${r.role}"]`).innerHTML=(r.load===null ? "Sin disponibilidad" : dec(100*r.load)+"%")+
        `<div class="team-meter ${r.gap?"alert":""}" aria-hidden="true"><i style="width:${r.load===null?(r.planned?100:0):Math.min(100,100*r.load)}%"></i></div>`;
      document.querySelector(`[data-gap="${r.role}"]`).textContent=r.gap ? dec(r.gap)+" h" : "Cubierto";
    }
    $("team-heatmap").innerHTML=tableHead(["Rol","S1","S2","S3","S4","S5","S6"])+"<tbody>"+roles.map(role=>
      `<tr><th scope="row">${escape(roleNames[role.id])}</th>`+[1,2,3,4,5,6].map(w=>{
        const m=metrics(role.id,w);
        const risk=m.gap?"alert":m.load>=0.9?"tight":"normal";
        return `<td><button type="button" data-team-week="${w}" data-risk="${risk}" aria-pressed="${w===week}" aria-label="${escape(roleNames[role.id])}, S${w}, ${m.planned} asignadas, ${m.available} disponibles"><b>${m.planned} / ${m.available} h</b><small>${m.gap?dec(m.gap)+" h sin cubrir":m.load===null?"Sin carga":dec(m.load*100)+"% ocupado"}</small></button></td>`;
      }).join("")+"</tr>").join("")+"</tbody>";
    const gaps=all.filter(r=>r.gap>0);
    $("team-advice").innerHTML=gaps.length ? gaps.map(r=>{
      const assignments=source.asignacion.filter(a=>a.rol===r.role && Number(a.semana)===week);
      const ids=[...new Set(assignments.map(a=>a.edt))];
      return `<p><b>${escape(roleNames[r.role])} requiere ${dec(r.gap)} h.</b> Revisar ${ids.map(id=>escape(id+" "+tasks[id].tarea)).join(", ")}.</p><p>Confirmar relevo con competencia equivalente o reprogramar y revisar el efecto en las tareas dependientes. La holgura de otro rol requiere validar sus competencias antes de reasignar.</p>`;
    }).join("") : "<p>La carga semanal cabe en la disponibilidad indicada. Antes de comprometer la fecha, revisa la distribución diaria y las dependencias en el Gantt.</p>";
  }
  function renderResponsibility() {
    const task=tasks[$("team-task").value];
    const assigned=roles.filter(role=>source.asignacion.some(a=>a.edt===task.id&&a.rol===role.id));
    const authority=["1.1","1.2","6.1"].includes(task.id) ? "Patrocinador" : "PM";
    $("team-owners").innerHTML=[
      ["Coordina la entrega",roleNames[task.responsable]],
      ["Aprueba",roleNames[authority]||authority],
      ["Ventana planificada",`D${task.inicio_dia} a D${task.fin_dia} · ${task.horas_persona} h-persona`]
    ].map(([k,v])=>`<div><dt>${escape(k)}</dt><dd>${escape(v)}</dd></div>`).join("");
    const matrix=[...roles.map(r=>({id:r.id,name:roleNames[r.id]})),{id:"Patrocinador",name:"Patrocinador"},{id:"Marketing",name:"Marketing"},{id:"TI",name:"TI y dueño de datos"}];
    const consultation=["1.1","4.2","5.1","5.2","6.1"].includes(task.id) ? ["Marketing"] : [];
    if(["1.1","2.1","2.2","6.1"].includes(task.id))consultation.push("TI");
    $("team-raci").innerHTML=tableHead(["Participante","Responsabilidad","Dedicación al paquete"])+
      "<tbody>"+matrix.map(r=>{
        const hours=source.asignacion.filter(a=>a.edt===task.id&&a.rol===r.id).reduce((n,a)=>n+Number(a.horas),0);
        const marks=[];
        if(r.id===authority)marks.push("A · aprueba");
        if(assigned.some(a=>a.id===r.id))marks.push("R · ejecuta");
        if(!marks.length)marks.push(consultation.includes(r.id)?"C · consulta":"I · informado");
        return `<tr><th scope="row">${escape(r.name)}</th><td>${marks.join(" / ")}</td><td>${hours?hours+" h":"Participación por acordar"}</td></tr>`;
      }).join("")+"</tbody>";
    $("team-acceptance").textContent=task.aceptacion+". "+task.justificacion;
    const prior=task.dependencias.split(",").filter(Boolean).map(id=>id+" "+tasks[id].tarea);
    const next=source.plan.filter(t=>t.dependencias.split(",").includes(task.id)).map(t=>t.id+" "+t.tarea);
    $("team-chain").textContent=(prior.length?"Recibe de "+prior.join(", ")+". ":"Puede iniciar desde H0 aprobada. ")+
      (next.length?"Habilita "+next.join(", ")+".":"Su aceptación se revisa en el control y cierre del proyecto.");
  }
  let example=false;
  function renderEvents() {
    const filter=$("team-filter").value;
    const all=state.events;
    const active=all.filter(x=>x.status!=="Resuelto").length;
    $("team-counts").textContent=active+" pendiente(s) · "+(all.length-active)+" resuelto(s)";
    const show=all.filter(x=>filter==="all" || (filter==="active"?x.status!=="Resuelto":x.status===filter));
    $("team-events").innerHTML=show.length ? show.map(item=>`
      <article class="team-event">
        <header><h3>${escape(item.type)} · ${escape(item.task)}</h3><span class="team-flag">${item.example?"Ejemplo":"Registro del usuario"}</span></header>
        <p class="sub">${escape(roleNames[item.owner])} · revisión D${item.day} · ${dec(item.hours)} h en riesgo estimadas</p>
        <p>${escape(item.note)}</p><p><b>Acción acordada</b><br>${escape(item.action)}</p>
        <label for="state-${escape(item.id)}">Estado</label><select id="state-${escape(item.id)}" data-event-state="${escape(item.id)}">${["Abierto","En revisión","Resuelto"].map(s=>`<option ${s===item.status?"selected":""}>${s}</option>`).join("")}</select>
        <label for="result-${escape(item.id)}">Resultado y referencia para cerrar</label><textarea id="result-${escape(item.id)}" data-event-result="${escape(item.id)}" maxlength="800">${escape(item.result)}</textarea>
        <small>Actualizado ${escape(new Date(item.updated).toLocaleString("es-CL"))}. Las horas en riesgo orientan la revisión y pueden coincidir entre acuerdos.</small>
      </article>`).join("") : "<p class='sub'>No hay acuerdos en esta vista. Registra uno o carga un ejemplo para ensayar.</p>";
  }
  $("team-week").onchange=()=>renderPlanning();
  $("team-inputs").addEventListener("input",event=>{
    const {teamRole:role,teamField:field}=event.target.dataset;
    if(!role)return;
    if(!event.target.checkValidity() || event.target.value===""){
      $("team-feedback").textContent="Completa una disponibilidad entre 0 y 40 h o una tarifa entera entre $0 y $1.000.000.";
      return;
    }
    if(field==="hours")state.availability[role][Number($("team-week").value)-1]=Number(event.target.value);
    else state.rates[role]=Number(event.target.value);
    $("team-feedback").textContent="Escenario actualizado. El plan aprobado y los registros de valor ganado conservan sus cifras.";
    save();renderPlanning(false);
  });
  $("team-heatmap").onclick=event=>{
    const button=event.target.closest("[data-team-week]");
    if(button){$("team-week").value=button.dataset.teamWeek;renderPlanning();}
  };
  $("team-demo").onclick=()=>{
    state.availability.DS[2]=30;
    $("team-week").value="3";save();renderPlanning();
    $("team-feedback").textContent="Ejemplo: Ciencia de Datos dispone de 30 h frente a 40 h asignadas en S3. Se requieren 10 h de cobertura.";
  };
  $("team-restore").onclick=()=>{
    state.availability=initial().availability;
    state.rates=initial().rates;
    save();renderPlanning();
    $("team-feedback").textContent="Disponibilidad inicial de 40 h por semana y tarifas del plan restablecidas. Los acuerdos se conservan.";
  };
  $("team-task").onchange=renderResponsibility;
  $("team-event-task").onchange=()=>$("team-owner").value=tasks[$("team-event-task").value].responsable;
  $("team-example").onclick=()=>{
    $("team-type").value="Bloqueo";$("team-event-task").value="3.2";$("team-owner").value="PM";$("team-day").value="12";$("team-hours").value="10";
    $("team-note").value="Ejemplo: la disponibilidad de Ciencia de Datos en S3 baja a 30 h frente a 40 h asignadas.";
    $("team-action").value="El PM confirma un relevo competente para cubrir las 10 h o presenta una reprogramación que revise el inicio de integración y UAT.";
    example=true;
    $("team-form-feedback").textContent="Ejemplo preparado. Al registrarlo quedará identificado como ejemplo.";
  };
  $("team-form").onsubmit=event=>{
    event.preventDefault();
    const note=$("team-note").value.trim(), action=$("team-action").value.trim();
    if(!note||!action){$("team-form-feedback").textContent="Describe el problema y la acción acordada.";return;}
    const now=new Date().toISOString();
    state.events.push({id:crypto.randomUUID(),type:$("team-type").value,task:$("team-event-task").value,owner:$("team-owner").value,
      day:Number($("team-day").value),hours:Number($("team-hours").value),note,action,status:"Abierto",result:"",created:now,updated:now,example});
    save();renderEvents();$("team-form").reset();example=false;
    $("team-form-feedback").textContent="Acuerdo registrado. El resultado con respaldo permite cerrarlo.";
  };
  $("team-events").addEventListener("change",event=>{
    const id=event.target.dataset.eventState||event.target.dataset.eventResult;
    const item=state.events.find(x=>x.id===id);
    if(!item)return;
    if(event.target.dataset.eventState){
      if(event.target.value==="Resuelto"&&!item.result.trim()){
        event.target.value=item.status;
        $("team-form-feedback").textContent="Para resolver el acuerdo, primero registra el resultado y su referencia.";
        return;
      }
      item.status=event.target.value;
    } else {
      if(item.status==="Resuelto"&&!event.target.value.trim()){
        event.target.value=item.result;
        $("team-form-feedback").textContent="Un acuerdo resuelto requiere conservar el resultado. Reábrelo para modificarlo.";
        return;
      }
      item.result=event.target.value;
    }
    item.updated=new Date().toISOString();save();renderEvents();
  });
  $("team-filter").onchange=renderEvents;
  $("team-export").onclick=()=>{
    const url=URL.createObjectURL(new Blob([JSON.stringify(state,null,2)],{type:"application/json"}));
    const a=document.createElement("a");a.href=url;a.download="Equipo_EFT_Caso03.json";a.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  };
  $("team-import").onchange=async event=>{
    try {
      const file=event.target.files[0];
      if(!file)return;
      if(file.size>1000000)throw Error("El registro supera 1 MB.");
      const imported=read(JSON.parse(await file.text()));
      const merged=new Map(state.events.map(x=>[x.id,x]));
      for(const item of imported.events){
        const local=merged.get(item.id);
        if(!local || Date.parse(item.updated)>Date.parse(local.updated))merged.set(item.id,item);
      }
      state={...imported,events:[...merged.values()]};
      save();renderPlanning();renderEvents();
      $("team-form-feedback").textContent="Disponibilidad recuperada y acuerdos combinados por identificador. Ante duplicados, se conservó la revisión más reciente.";
    } catch(error) {
      $("team-form-feedback").textContent="No se cargó el registro. "+error.message;
    }
    event.target.value="";
  };
  renderPlanning();renderResponsibility();renderEvents();
  if(loadingNotice)$("team-feedback").textContent=loadingNotice;
})();
