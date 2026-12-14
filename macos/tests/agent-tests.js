// Run with Node.js: node agent-tests.js /path/to/generated/portal-agent.js
// The real adapter is evaluated against an in-memory SAP/DOM simulation.
const runAgentTests=async(vm,source)=>{
  const checks=[];
  const assert=(condition,label)=>{if(!condition)throw Error(label);checks.push(label);};
  for(const scenario of ['success','alreadyPresent','conflict','mismatch','cancel','future','unverified']){
    let rows=[],saved=0,confirm=null,options=false;
    if(scenario==='alreadyPresent')rows=[{type:'Kommen',time:'08:00:00'}];
    if(scenario==='conflict')rows=[{type:'Kommen',time:'08:01:00'}];
    const inputs={type:{id:'type-inner',value:'',focus(){}},date:{id:'date-inner',value:''},time:{id:'time-inner',value:''}};
    const element=(label,click=()=>{})=>({textContent:label,innerText:label,click,getClientRects:()=>[{}],querySelector:()=>null,dispatchEvent:()=>true,getAttribute:()=>null});
    const tabs=['Ausführliche Erfassung','Zeitereignisliste'].map(name=>{const e=element(name);e.getAttribute=key=>key==='aria-selected'?'true':null;return e;});
    const ok=element('OK',()=>{saved++;if(scenario!=='unverified')rows.push({type:inputs.type.value,time:inputs.time.value});confirm=null;});
    const cancel=element('Abbrechen',()=>confirm=null);
    const save=element('Sichern',()=>{
      const date=scenario==='mismatch'?'01.12.2026':inputs.date.value;
      confirm=element(`Senden bestätigen Ereignistyp ${inputs.type.value} Datum ${date} Uhrzeit ${inputs.time.value}`);
      const dialog=confirm;dialog.getClientRects=()=>confirm===dialog?[{}]:[];confirm.querySelectorAll=()=>[ok,cancel];
    });
    const arrow=element('',()=>options=true),option=element('Kommen',()=>{inputs.type.value='Kommen';options=false;});
    const labels=['Ereignistyp','Datum','Uhrzeit'].map((name,i)=>Object.assign(element(name),{htmlFor:[inputs.type.id,inputs.date.id,inputs.time.id][i]}));
    let dateValue;
    const controls={date:{setDateValue:d=>{dateValue=d;inputs.date.value=[d.getDate(),d.getMonth()+1,d.getFullYear()].map((n,i)=>i===2?n:String(n).padStart(2,'0')).join('.');},fireChange:()=>{},getDateValue:()=>dateValue},time:{setValue:v=>inputs.time.value=v,fireChange:()=>{},getValue:()=>inputs.time.value}};
    const document={
      querySelectorAll:selector=>{
        if(selector==='label')return labels;
        if(selector==='[role=tab]')return tabs;
        if(selector==='[role=option]')return options?[option]:[];
        if(selector==='button')return [save];
        if(selector==='[role=dialog],[role=alertdialog]')return confirm?[confirm]:[];
        return [];
      },
      getElementById:id=>id==='type-arrow'?arrow:Object.values(inputs).find(e=>e.id===id)
    };
    const context={window:{sap:{ui:{getCore:()=>({byId:id=>controls[id],applyChanges:()=>{}})}}},document,getComputedStyle:()=>({visibility:'visible'}),MouseEvent:class{},Event:class{},FocusEvent:class{},HTMLInputElement:class{},Intl,Date,Map,Promise,setTimeout:fn=>setImmediate(fn),console};
    // Only calendar reads are replaced. Submit, confirmation verification, SAP field
    // setters, duplicate guard, job state and future/stop guards remain the real code.
    let fixtureSource=source;
    const start=fixtureSource.indexOf('  async function inspect(date)'),end=fixtureSource.indexOf('  function field(',start);
    fixtureSource=fixtureSource.slice(0,start)+'  async function inspect(date){return __rows();}\n'+fixtureSource.slice(end);
    context.__rows=()=>structuredClone(rows);
    vm.runInNewContext(fixtureSource,context);
    const agent=context.window.__weekbookAgent;
    const payload={date:scenario==='future'?'2099-11-30':'2026-11-30',type:'Kommen',time:'08:00:00'};
    agent.start('test','submit',payload);
    if(scenario==='cancel')agent.cancel();
    for(let i=0;i<1000&&agent.read('test').state==='running';i++)await new Promise(r=>setImmediate(r));
    const result=agent.read('test');
    if(scenario==='success'){assert(result.state==='done','Submit verifies stored event: '+JSON.stringify(result));assert(saved===1,'Exactly one confirmation');}
    if(scenario==='alreadyPresent'){assert(result.state==='done'&&result.result.alreadyPresent,'Existing event is a no-op');assert(saved===0,'No duplicate confirmation');}
    if(scenario==='conflict'){assert(result.state==='error','Conflicting event rejected');assert(saved===0,'Conflict never confirmed');}
    if(scenario==='mismatch'){assert(result.state==='error'&&result.error.includes('weicht ab'),'Mismatching confirmation rejected');assert(saved===0,'Mismatching dialog cancelled');}
    if(scenario==='cancel'){assert(result.state==='error'&&result.error.includes('Gestoppt'),'Cancellation propagated');assert(saved===0,'Cancelled event never confirmed');}
    if(scenario==='future'){assert(result.state==='error'&&result.error.includes('Zukunftsbuchung'),'Future event rejected by portal agent');assert(saved===0,'Future event never confirmed');}
    if(scenario==='unverified'){assert(result.state==='error'&&result.error.includes('Speicherung nicht bestätigt'),'Uncertain save fails closed');assert(saved===1,'Uncertain save never resubmitted');}
  }
  return checks;
};
if(typeof module!=='undefined'){
  module.exports=runAgentTests;
  if(require.main===module)runAgentTests(require('node:vm'),require('node:fs').readFileSync(process.argv[2],'utf8')).then(checks=>console.log('PASS '+checks.length+' agent checks'),error=>{console.error(error);process.exitCode=1;});
}
