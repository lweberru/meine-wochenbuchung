// Executed inside the app's real WKWebView with a fake portal transport.
// This file can never call the real Chrome transport after installation of the mock.
(async()=>{
  const checks=[];
  const assert=(condition,label)=>{if(!condition)throw Error(label);checks.push(label);};
  const root=document.querySelector('#wochenbuchung-host').shadowRoot;
  const $=selector=>root.querySelector(selector);
  const ui=window.weekbookUI;
  const original=desktop.call;
  let fixture={},saved={},submitted=[],cancelled=false;
  desktop.call=async(command,payload={})=>{
    if(command==='inspect'){if(cancelled)throw Error('Gestoppt.');return structuredClone(fixture[payload.date]||[]);}
    if(command==='submit'){
      if(cancelled)throw Error('Gestoppt.');
      const entries=fixture[payload.date]||=[];
      if(entries.some(e=>e.type===payload.type))throw Error('Duplicate test submit');
      entries.push({type:payload.type,time:payload.time});submitted.push(payload);return {verified:true};
    }
    if(command==='cancel'){cancelled=true;return {ok:true};}
    if(command==='runState'){if(payload.busy)cancelled=false;return {ok:true};}
    if(command==='storageSet'){Object.assign(saved,payload.value);return {ok:true};}
    if(command==='storageGet')return {[payload.key]:saved[payload.key]};
    if(['ping','connect','home'].includes(command))return {ok:true};
    throw Error('Unexpected mocked command: '+command);
  };
  function setWeek(){ $('#week').value='2026-11-30';$('#week').dispatchEvent(new Event('change',{bubbles:true})); }
  async function click(id){$(id).click();await new Promise(r=>setTimeout(r,10));for(let i=0;i<200&&$('#check').disabled;i++)await new Promise(r=>setTimeout(r,10));if($('#check').disabled)throw Error('UI stayed busy');}
  const minutes=t=>Number(t.slice(0,2))*60+Number(t.slice(3,5));
  const net=times=>minutes(times[3])-minutes(times[0])-minutes(times[2])+minutes(times[1]);
  assert(!$('#exceptions').checked,'Exceptions default off');
  assert($('#book').disabled,'Booking requires preview');
  for(const hours of [6,8.5,9.5]){
    const values=['08:00','12:00','12:45',hours===6?'14:45':hours===8.5?'17:15':'18:15'];
    for(let mask=0;mask<16;mask++){
      const locks={};for(let i=0;i<4;i++)if(mask&(1<<i))locks[i]=values[i]+':00';
      const n=ui.proposedTimes(values,hours,0,locks);
      assert(n[3]-n[0]-n[2]+n[1]===hours*60,`Partial mask ${mask}, ${hours}h`);
      for(const i of Object.keys(locks))if(n[i]!==minutes(locks[i]))throw Error('Locked time changed');
    }
  }
  assert(ui.ruleIssues([{date:'2026-11-30',times:['08:00','12:00','12:30','18:00']}]).some(e=>e.includes('Mindestpause')),'45 minute pause for over 9 hours');
  assert(ui.ruleIssues([{date:'2026-11-30',times:['08:00','12:00','12:45','18:15']}]).length===0,'9.5 hours with 45 minute pause valid');
  assert(ui.ruleIssues([{date:'2026-11-30',times:['08:00','14:01','14:46','18:15']}]).some(e=>e.includes('6 Stunden')),'Six hour uninterrupted limit');
  assert(ui.ruleIssues([{date:'2026-11-30',times:['08:00','12:00','12:45','19:00']}]).some(e=>e.includes('10 Stunden')),'Ten hour daily limit');
  assert(ui.ruleIssues([{date:'2026-11-30',times:['08:00','12:00','12:45','20:00']},{date:'2026-12-01',times:['06:00','10:00','10:45','14:00']}]).some(e=>e.includes('11 Stunden')),'Eleven hour rest limit');
  let blocked=false;try{ui.assertPastEvent({date:'2026-12-14',type:'Gehen',time:'17:00:00'},new Date('2026-12-14T15:00:00Z'));}catch(_){blocked=true;}
  assert(blocked,'Future event blocked in Europe/Berlin');
  ui.assertPastEvent({date:'2026-12-14',type:'Gehen',time:'17:00:00'},new Date('2026-12-14T16:00:00Z'));assert(true,'Current event accepted in Europe/Berlin');
  setWeek();$('#variance').value='5';$('#hoursWeek').value='9.5';$('#hoursFriday').value='6';
  for(let i=0;i<15;i++){
    await click('#vary');const draft=ui.readDraft();
    assert(draft.days.every((d,i)=>net(d.times)===(i===4?360:570)),`Stable daily hours, variation ${i}`);
    assert(draft.days.every(d=>Math.abs(minutes(d.times[0])-480)<=5),`Variance does not accumulate ${i}`);
  }
  fixture={'2026-11-30':[{type:'Kommen',time:'07:56:00'}]};
  await click('#vary');
  assert(ui.readDraft().days[0].times[0]==='07:56','Stored arrival adopted');
  assert($('#days tr input[type=time]').readOnly,'Stored arrival locked');
  assert(net(ui.readDraft().days[0].times)===570,'Partial day retains requested hours');
  await click('#check');
  assert($('#status').textContent.includes('19 fehlende'),'Preview lists exactly 19 missing events');
  assert(!$('#book').disabled,'Successful preview enables booking');
  await click('#book');
  assert(submitted.length===19,'Only missing 19 events sent to mock');
  assert($('#status').textContent==='Alle Zeiten gespeichert und im Portal geprüft.','Final week verification succeeds');
  assert(Object.values(fixture).every(events=>events.length===4),'Every mocked day has exactly 4 events');
  await click('#check');
  assert($('#status').textContent==='Alle Zeiten sind bereits vorhanden.','Repeat preview recognizes complete week');
  assert($('#book').disabled,'No booking for complete week');
  fixture={'2026-11-30':[{type:'Kommen',time:'07:56:00'},{type:'Kommen',time:'07:57:00'}]};
  await click('#check');assert($('#status').textContent.includes('Mehrere Kommen'),'Duplicate existing event blocks');assert($('#book').disabled,'Duplicate cannot be booked');
  setWeek();fixture={};$('#variance').value='5';$('#hoursWeek').value='11';await click('#vary');assert($('#status').textContent.includes('nicht übernommen'),'Illegal proposals rejected');
  // Stop while an asynchronous read is in flight. No following day may be read.
  let reads=0,release;
  desktop.call=async(command,payload={})=>{
    if(command==='inspect'){reads++;return new Promise(resolve=>release=()=>resolve([]));}
    if(command==='cancel'){if(release)release();return {ok:true};}
    if(command==='runState')return {ok:true};
    if(command==='storageSet')return {ok:true};
    throw Error('Unexpected command during stop test: '+command);
  };
  $('#check').click();await new Promise(r=>setTimeout(r,10));$('#stop').click();await new Promise(r=>setTimeout(r,30));
  assert(reads===1,'Stop prevents next portal read');assert($('#book').disabled,'Stop invalidates booking approval');
  window.__UITestResult='PASS '+checks.length+' checks\n'+checks.join('\n');
})().catch(error=>{window.__UITestResult='FAIL '+error.stack;});
undefined;
