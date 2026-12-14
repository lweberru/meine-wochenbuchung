#!/usr/bin/env python3
"""Build the desktop UI and Chrome adapter from the maintained extension logic."""
from pathlib import Path
HERE = Path(__file__).resolve().parent
PANEL = (HERE.parent / 'panel.js').read_text()
VERSION = '0.2.0'
def between(start, end):
    assert PANEL.count(start) == 1, start
    return PANEL[PANEL.index(start):PANEL.index(end, PANEL.index(start))]

def generate(destination):
    destination.mkdir(parents=True, exist_ok=True)
    ui = PANEL.replace("  if (!find('[role=\"tab\"]','Ausführliche Erfassung').length) return false;", '')
    start = ui.index('  async function inspect(date)')
    end = ui.index('  const eventTypes=', start)
    ui = ui[:start] + "  async function inspect(date){if(stop)throw Error('Gestoppt. Bereits gespeicherte Ereignisse bleiben erhalten.');return desktop.call('inspect',{date});}\n" + ui[end:]
    start = ui.index('  async function requireBackground()')
    end = ui.index('  async function run(fn)', start)
    ui = ui[:start] + "  async function requireBackground(){if(stop)throw Error('Gestoppt.');await desktop.call('ping');}\n  async function submit(event){if(stop)throw Error('Gestoppt. Bereits gespeicherte Ereignisse bleiben erhalten.');return desktop.call('submit',event);}\n" + ui[end:]
    ui = ui.replace("$('#stop').onclick=()=>{stop=true}", "$('#stop').onclick=()=>{stop=true;desktop.call('cancel').catch(()=>{});status('Stopp angefordert. Bereits bestätigte Buchungen bleiben erhalten.');}")
    ui = ui.replace(":host{all:initial;position:fixed;inset:20px 20px 20px auto;width:min(620px,95vw);", ":host{all:initial;display:block;width:100%;height:100vh;")
    ui = ui.replace('<button id="close" aria-label="Schließen">×</button>', '<button id="connect">Chrome verbinden</button>')
    ui = ui.replace('<a href="https://hrportalsgesprod.launchpad.cfapps.eu20.hana.ondemand.com/site/hcm#Shell-home" target="_top">Portal-Startseite öffnen</a>', '<a href="#" id="home">Portal-Startseite öffnen</a> · Mac-App '+VERSION)
    ui = ui.replace("  $('#close').onclick=()=>{if(!busy)host.remove()};", "  $('#connect').onclick=()=>run(async()=>{status('Chrome wird verbunden. Falls nötig im Portal anmelden …');await desktop.call('connect');status('Mit Google Chrome verbunden. Bitte Woche auswählen und Vorschau prüfen.');});$('#home').onclick=e=>{e.preventDefault();desktop.call('home').catch(e=>status(e.message));};")
    ui = ui.replace("  $('#close').onclick=async()=>{if(!busy){clearTimeout(saveTimer);await saveDraft();host.remove();}};", "  window.addEventListener('pagehide',()=>{clearTimeout(saveTimer);saveDraft();});")
    ui = ui.replace('async function run(fn){busy=true;', "async function run(fn){if(busy)return;busy=true;")
    ui = ui.replace('try{await fn()}catch(e){status(e.message);approved=null}', "try{await desktop.call('runState',{busy:true});await fn()}catch(e){status(e.message);approved=null}")
    ui = ui.replace('finally{busy=false;', "finally{try{await desktop.call('runState',{busy:false});}catch(_){}busy=false;")
    ui = ui.replace('      delete tr.dataset.varianceBase;', '      if(Object.keys(locks).length)delete tr.dataset.varianceBase;')
    ui = ui.replace('Die Erweiterung wurde aktualisiert', 'Die Anwendung wurde aktualisiert')
    # Expose only safe read-only UI state for integration tests; no booking test shortcut.
    ui = ui.replace('  return true;\n})();', "  window.weekbookUI={readDraft,ruleIssues,proposedTimes,assertPastEvent};\n  return true;\n})().catch(e=>{document.body.textContent='Start fehlgeschlagen: '+e.message;});")
    bridge = (HERE / 'bridge.js').read_text().replace('__VERSION__', VERSION)
    (destination / 'ui.js').write_text(bridge + '\n' + ui)
    (destination / 'index.html').write_text('''<!doctype html><html lang="de"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; img-src 'self' data:; connect-src 'none'"><title>Meine Wochenbuchung</title><style>html,body{margin:0;height:100%;background:#eef2f8}</style><body><script src="ui.js"></script></body></html>''')
    common = between('  const visible=e=>', '  if (!find(')
    rules = between('  function assertPastEvent(', '  function plan()')
    adapter = between('  const delay=', '  const eventTypes=').replace("  const german=date=>date.split('-').reverse().join('.');\n", '')
    helpers = between('  function field(', '  async function requireBackground()')
    submit = between('  async function submit(event)', '  async function run(fn)')
    submit = submit.replace('await requireBackground();assertPastEvent(event);', '''await requireBackground();assertPastEvent(event);
    const existing=await inspect(event.date),sameType=existing.filter(e=>e.type===event.type);
    if(sameType.length){if(sameType.length===1&&sameType[0].time===event.time)return {alreadyPresent:true};throw Error('Ereignis bereits vorhanden oder abweichend. Bitte Vorschau neu prüfen.');}
    ''')
    submit = submit.replace('if(actual.filter(e=>e.type===event.type&&e.time===event.time).length===1)return;', "if(actual.filter(e=>e.type===event.type&&e.time===event.time).length===1)return {verified:true};")
    rules = rules.replace("    const parts=", "    if(stop)throw Error('Gestoppt. Bereits gespeicherte Ereignisse bleiben erhalten.');\n    const parts=")
    shim = (HERE / 'agent-runtime.js').read_text().replace('__VERSION__', VERSION)
    agent = "(()=>{\n'use strict';\n" + shim.split('// ADAPTER')[0] + common + rules + adapter + helpers + "\nasync function requireBackground(){if(!window.sap?.ui?.getCore?.())throw Error('SAP nicht bereit. Bitte Chrome neu verbinden.');}\n" + submit + shim.split('// ADAPTER')[1] + '\n})()'
    (destination / 'portal-agent.js').write_text(agent)

if __name__ == '__main__':
    import sys
    generate(Path(sys.argv[1]) if len(sys.argv)>1 else HERE/'generated')
