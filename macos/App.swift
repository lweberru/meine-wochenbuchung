import AppKit
import WebKit

private let shellOrigin = "https://hrportalsgesprod.launchpad.cfapps.eu20.hana.ondemand.com"
private let formOrigin = "https://hrportalsgesprod-sapdelim-hegclnt810cfrt.launchpad.cfapps.eu20.hana.ondemand.com"
private let portalURL = shellOrigin + "/site/hcm#TimeEntry-change?sap-ui-app-id-hint=heg_810_flp_28F61D700C36DED57E3010DE00DF1BA8"
private let appVersion = "0.2.0"

struct AppFailure: LocalizedError {
    let message: String
    var errorDescription: String? { message }
}
func fail(_ message: String) -> AppFailure { AppFailure(message: message) }
func json(_ value: Any) throws -> String {
    let data = try JSONSerialization.data(withJSONObject: value, options: [.fragmentsAllowed, .sortedKeys])
    return String(decoding: data, as: UTF8.self)
}
func appleQuote(_ string: String) -> String {
    return "\"" + string.replacingOccurrences(of: "\\", with: "\\\\").replacingOccurrences(of: "\"", with: "\\\"").replacingOccurrences(of: "\r", with: "\\r").replacingOccurrences(of: "\n", with: "\\n") + "\""
}

final class ChromeBridge {
    private var tabID: String?
    private let cancelLock = NSLock()
    private var cancelled = false
    private let agent: String
    init(resources: URL) throws {
        agent = try String(contentsOf: resources.appendingPathComponent("portal-agent.js"), encoding: .utf8)
    }
    func requestCancel() { cancelLock.lock(); cancelled = true; cancelLock.unlock() }
    private func isCancelled() -> Bool { cancelLock.lock(); defer { cancelLock.unlock() }; return cancelled }
    func resetCancel() { cancelLock.lock(); cancelled = false; cancelLock.unlock() }
    private func checkCancel() throws { if isCancelled() { throw fail("Gestoppt. Bereits gespeicherte Ereignisse bleiben erhalten.") } }
    private func apple(_ body: String) throws -> String {
        var error: NSDictionary?
        let source = "with timeout of 20 seconds\ntell application id \"com.google.Chrome\"\n" + body + "\nend tell\nend timeout"
        guard let script = NSAppleScript(source: source) else { throw fail("AppleScript konnte nicht vorbereitet werden.") }
        let result = script.executeAndReturnError(&error)
        if let error = error {
            let code = error[NSAppleScript.errorNumber] as? Int ?? 0
            if code == -1743 { throw fail("Chrome-Steuerung nicht erlaubt. Unter Systemeinstellungen → Datenschutz & Sicherheit → Automation dieser App den Zugriff auf Google Chrome erlauben und erneut verbinden.") }
            // Avoid displaying URLs, authentication parameters or arbitrary portal contents.
            if code == -1728 { throw fail("Chrome-Tab nicht mehr erreichbar. Bitte Chrome verbinden und die Vorschau erneut prüfen.") }
            throw fail("Chrome-Verbindung fehlgeschlagen (Apple Events \(code)). Bitte Google Chrome öffnen, „JavaScript von Apple Events erlauben“ aktivieren und erneut verbinden.")
        }
        return result.stringValue ?? ""
    }
    private func evaluate(_ expression: String, tab: String) throws -> String {
        guard tab.allSatisfy({ $0.isNumber }), !tab.isEmpty else { throw fail("Ungültiger Chrome-Tab.") }
        return try apple("repeat with w in windows\nrepeat with t in tabs of w\nif (id of t as text) is \(appleQuote(tab)) then\nreturn execute t javascript \(appleQuote(expression))\nend if\nend repeat\nend repeat\nerror number -1728")
    }
    private func find(_ prefix: String) throws -> String? {
        let value = try apple("repeat with w in windows\nrepeat with t in tabs of w\nif (URL of t) starts with \(appleQuote(prefix)) then return (id of t as text)\nend repeat\nend repeat\nreturn \"\"")
        return value.isEmpty ? nil : value
    }
    private func newTab(_ url: String) throws -> String {
        return try apple("if (count of windows) is 0 then make new window\nset t to make new tab at end of tabs of front window with properties {URL:\(appleQuote(url))}\nactivate\nreturn (id of t as text)")
    }
    func home() throws -> Any {
        _ = try newTab(shellOrigin + "/site/hcm#Shell-home")
        return ["ok": true]
    }
    // Apple Events execute in an isolated JS world. A short-lived script crosses into
    // the page's normal JS context. It never changes CSP or browser protections.
    private func mainWorld(_ expression: String, tab: String) throws -> Any {
        let attribute = "data-weekbook-" + UUID().uuidString.lowercased()
        let source = "try{document.documentElement.setAttribute(\(try json(attribute)),JSON.stringify({result:(\(expression))}));}catch(e){document.documentElement.setAttribute(\(try json(attribute)),JSON.stringify({error:e.message}));}"
        let wrapper = "(()=>{if(location.origin!==\(try json(formOrigin)))return JSON.stringify({error:'Zeitformular nicht geöffnet. Bitte Chrome neu verbinden.'});const s=document.createElement('script');const nonce=document.querySelector('script[nonce]')?.nonce;if(nonce)s.nonce=nonce;s.textContent=\(try json(source));document.head.appendChild(s);const value=document.documentElement.getAttribute(\(try json(attribute)));s.remove();document.documentElement.removeAttribute(\(try json(attribute)));return value||JSON.stringify({error:'Seitenkontext nicht erreichbar. Die Portal-Sicherheitsrichtlinie erlaubt diesen Zugriff nicht.'});})()"
        let raw = try evaluate(wrapper, tab: tab)
        guard let data = raw.data(using: .utf8), let object = try JSONSerialization.jsonObject(with: data) as? [String: Any] else { throw fail("Keine eindeutige Antwort vom Zeitportal. Bitte neu verbinden und Vorschau prüfen.") }
        if let message = object["error"] as? String { throw fail(message) }
        return object["result"] ?? NSNull()
    }
    private func install(tab: String) throws {
        let value = try mainWorld(agent, tab: tab)
        guard let result = value as? [String: Any], result["ok"] as? Bool == true else { throw fail("Portaladapter konnte nicht geladen werden.") }
    }
    private func ready(_ tab: String) throws -> Bool {
        let raw = try evaluate("JSON.stringify({ready:document.readyState==='complete'&&Array.from(document.querySelectorAll('[role=tab]')).some(e=>e.textContent.trim()==='Ausführliche Erfassung'),origin:location.origin})", tab: tab)
        guard let data = raw.data(using: .utf8), let result = try JSONSerialization.jsonObject(with: data) as? [String: Any] else { return false }
        return result["ready"] as? Bool == true && result["origin"] as? String == formOrigin
    }
    func connect() throws -> Any {
        try checkCancel()
        if let existing = try find(formOrigin + "/sap/bc/ui2/flp/ui5appruntime.html"), (try? ready(existing)) == true {
            try install(tab: existing); tabID = existing; return ["ok":true, "version":appVersion]
        }
        let shell: String
        if let existing = try find(shellOrigin + "/site/hcm") {
            shell = existing
            // Explicit connect may navigate a portal home tab; other Chrome tabs stay untouched.
            let route = try evaluate("location.hash.startsWith('#TimeEntry-change')?'yes':'no'", tab: shell)
            if route != "yes" { _ = try apple("repeat with w in windows\nrepeat with t in tabs of w\nif (id of t as text) is \(appleQuote(shell)) then set URL of t to \(appleQuote(portalURL))\nend repeat\nend repeat") }
        } else { shell = try newTab(portalURL) }
        let deadline = Date().addingTimeInterval(180)
        var created: String?
        while Date() < deadline {
            try checkCancel()
            if let candidate = created {
                if (try? ready(candidate)) == true { try install(tab:candidate);tabID=candidate;return ["ok":true,"version":appVersion] }
            } else {
                // The authenticated iframe URL remains only in memory and is never logged or stored.
                let expression = "(()=>{if(location.origin!==\(try json(shellOrigin)))return '';const f=Array.from(document.querySelectorAll('iframe')).find(e=>{try{const u=new URL(e.src);return u.origin===\(try json(formOrigin))&&u.pathname==='/sap/bc/ui2/flp/ui5appruntime.html'&&u.searchParams.get('sap-ui-app-id')==='customer.TimeCorrection2Extension'}catch(_){return false}});return f?.src||''})()"
                if let url = try? evaluate(expression, tab:shell), !url.isEmpty { created = try newTab(url) }
            }
            Thread.sleep(forTimeInterval:0.5)
        }
        throw fail("Zeitportal nicht bereit. Bitte im geöffneten Google-Chrome-Tab anmelden und danach erneut Chrome verbinden.")
    }
    func command(_ name: String, payload: [String:Any]) throws -> Any {
        try checkCancel()
        if tabID == nil { _ = try connect() }
        guard let tab = tabID else { throw fail("Bitte zuerst Chrome verbinden.") }
        // Never reconnect or repeat a submitted command automatically: it may have saved.
        guard (try? ready(tab)) == true else { tabID=nil;throw fail("Chrome wurde neu geladen oder die Sitzung ist abgelaufen. Bitte Chrome verbinden und Vorschau erneut prüfen.") }
        try install(tab:tab)
        let id = UUID().uuidString
        _ = try mainWorld("window.__weekbookAgent.start(\(try json(id)),\(try json(name)),\(try json(payload)))", tab:tab)
        let deadline=Date().addingTimeInterval(180)
        var cancelSent=false
        while Date() < deadline {
            if isCancelled() && !cancelSent { _ = try mainWorld("window.__weekbookAgent.cancel()", tab:tab);cancelSent=true }
            guard let state = try mainWorld("window.__weekbookAgent.read(\(try json(id)))", tab:tab) as? [String:Any] else { throw fail("Portalantwort unklar. Bitte Vorschau neu prüfen.") }
            if state["state"] as? String == "done" { return state["result"] ?? NSNull() }
            if state["state"] as? String == "error" { throw fail(state["error"] as? String ?? "Portalauftrag fehlgeschlagen. Bitte Vorschau erneut prüfen.") }
            Thread.sleep(forTimeInterval:0.25)
        }
        _ = try? mainWorld("window.__weekbookAgent.cancel()", tab:tab)
        throw fail("Portalauftrag dauert zu lange und wurde gestoppt. Es kann bereits gespeichert worden sein. Ausschließlich Vorschau erneut prüfen.")
    }
}

final class AppDelegate: NSObject, NSApplicationDelegate, WKScriptMessageHandler, WKNavigationDelegate, NSWindowDelegate {
    var window: NSWindow!
    var web: WKWebView!
    var chrome: ChromeBridge!
    let worker = DispatchQueue(label:"de.lweberru.wochenbuchung.chrome")
    var activeOperations = 0
    var uiRunning = false
    var closing = false
    private var store: [String:Any] = [:]
    private var storeURL: URL!
    private let allowedKeys: Set<String> = ["template", "weekDraftV1"]
    func applicationDidFinishLaunching(_ notification: Notification) {
        do {
            guard let resources=Bundle.main.resourceURL else { throw fail("Anwendungsdateien fehlen.") }
            chrome=try ChromeBridge(resources:resources)
            let folder=try FileManager.default.url(for:.applicationSupportDirectory,in:.userDomainMask,appropriateFor:nil,create:true).appendingPathComponent("Meine Wochenbuchung",isDirectory:true)
            try FileManager.default.createDirectory(at:folder,withIntermediateDirectories:true,attributes:[.posixPermissions:0o700])
            storeURL=folder.appendingPathComponent("settings.json")
            if let data=try? Data(contentsOf:storeURL), let saved=try? JSONSerialization.jsonObject(with:data) as? [String:Any] { store=saved.filter{allowedKeys.contains($0.key)} }
            let config=WKWebViewConfiguration()
            config.websiteDataStore = .nonPersistent()
            config.userContentController.add(self,name:"desktop")
            web=WKWebView(frame:.zero,configuration:config);web.navigationDelegate=self
            window=NSWindow(contentRect:NSRect(x:0,y:0,width:780,height:920),styleMask:[.titled,.closable,.miniaturizable,.resizable],backing:.buffered,defer:false)
            window.title="Meine Wochenbuchung";window.minSize=NSSize(width:730,height:650);window.contentView=web;window.delegate=self
            window.center();window.makeKeyAndOrderFront(nil)
            web.loadFileURL(resources.appendingPathComponent("index.html"),allowingReadAccessTo:resources)
            makeMenu();NSApp.activate(ignoringOtherApps:true)
            if let index=CommandLine.arguments.firstIndex(of:"--ui-tests"),CommandLine.arguments.count>index+1 {
                let tests=try String(contentsOfFile:CommandLine.arguments[index+1],encoding:.utf8)
                pollUI(tests:tests,attempt:0)
            }
        } catch { showError(error.localizedDescription);NSApp.terminate(nil) }
    }
    private func pollUI(tests:String,attempt:Int) {
        guard attempt<200 else { fputs("UI test timeout\n",stderr);exit(1) }
        web.evaluateJavaScript("!!window.weekbookUI") { [self] value,error in
            if value as? Bool == true {
                web.evaluateJavaScript(tests) { _,error in
                    if let error=error { fputs(error.localizedDescription+"\n",stderr);exit(1) }
                    self.pollTestResult(attempt:0)
                }
            } else { DispatchQueue.main.asyncAfter(deadline:.now()+0.1){self.pollUI(tests:tests,attempt:attempt+1)} }
        }
    }
    private func pollTestResult(attempt:Int) {
        guard attempt<600 else { fputs("UI test result timeout\n",stderr);exit(1) }
        web.evaluateJavaScript("window.__UITestResult || null") { [self] value,error in
            if let result=value as? String { print(result);exit(result.hasPrefix("PASS") ? 0 : 1) }
            DispatchQueue.main.asyncAfter(deadline:.now()+0.1){self.pollTestResult(attempt:attempt+1)}
        }
    }
    private func makeMenu() {
        let menu=NSMenu(),appItem=NSMenuItem(),appMenu=NSMenu()
        appMenu.addItem(withTitle:"Über Meine Wochenbuchung",action:#selector(about),keyEquivalent:"")
        appMenu.addItem(.separator());appMenu.addItem(withTitle:"Meine Wochenbuchung beenden",action:#selector(NSApplication.terminate(_:)),keyEquivalent:"q")
        appItem.submenu=appMenu;menu.addItem(appItem)
        let edit=NSMenuItem(),editMenu=NSMenu(title:"Bearbeiten")
        for (title,action,key) in [("Rückgängig","undo:","z"),("Ausschneiden","cut:","x"),("Kopieren","copy:","c"),("Einfügen","paste:","v"),("Alles auswählen","selectAll:","a")] { editMenu.addItem(withTitle:title,action:Selector(action),keyEquivalent:key) }
        edit.submenu=editMenu;menu.addItem(edit);NSApp.mainMenu=menu
    }
    @objc func about() { showError("Meine Wochenbuchung \(appVersion)\nEigenständige Mac-App für Google Chrome.\nQuellcode: github.com/lweberru/meine-wochenbuchung\nKeine Chrome-Erweiterung erforderlich.") }
    private func showError(_ message:String) { let alert=NSAlert();alert.messageText="Meine Wochenbuchung";alert.informativeText=message;alert.runModal() }
    private func saveStore() throws {
        let data=try JSONSerialization.data(withJSONObject:store,options:[.sortedKeys,.prettyPrinted])
        guard data.count < 100_000 else { throw fail("Einstellungen zu groß.") }
        try data.write(to:storeURL,options:.atomic)
        try FileManager.default.setAttributes([.posixPermissions:0o600],ofItemAtPath:storeURL.path)
    }
    private func reply(_ id:String,result:Any?=nil,error:String?=nil) {
        let response:[String:Any]=error.map{["error":$0]} ?? ["result":result ?? NSNull()]
        guard let args=try? json([id,response]) else { return }
        web.evaluateJavaScript("window.desktopReply(...\(args))",completionHandler:nil)
    }
    func userContentController(_ userContentController:WKUserContentController,didReceive message:WKScriptMessage) {
        guard message.frameInfo.isMainFrame,message.frameInfo.request.url?.standardizedFileURL == Bundle.main.resourceURL?.appendingPathComponent("index.html").standardizedFileURL,
              let body=message.body as? [String:Any],let id=body["id"] as? String,let name=body["command"] as? String,let payload=body["payload"] as? [String:Any] else { return }
        do {
            if name=="storageGet" { guard let key=payload["key"] as? String,allowedKeys.contains(key) else { throw fail("Ungültiger Einstellungsschlüssel.") };reply(id,result:store[key].map{[key:$0]} ?? [:]);return }
            if name=="storageSet" { guard let values=payload["value"] as? [String:Any],Set(values.keys).isSubset(of:allowedKeys) else { throw fail("Ungültige Einstellungen.") };for (key,value) in values { store[key]=value };try saveStore();reply(id,result:["ok":true]);return }
            if name=="runState" { uiRunning=payload["busy"] as? Bool == true;reply(id,result:["ok":true]);return }
            if name=="cancel" { chrome.requestCancel();reply(id,result:["ok":true]);return }
            guard ["connect","home","inspect","submit","ping"].contains(name) else { throw fail("Unbekannter App-Auftrag.") }
            guard activeOperations==0 else { throw fail("Ein Portalauftrag läuft bereits.") }
            chrome.resetCancel();activeOperations+=1
            worker.async { [self] in
                let outcome:Result<Any,Error>=Result {
                    if name=="connect" { return try chrome.connect() }
                    if name=="home" { return try chrome.home() }
                    return try chrome.command(name,payload:payload)
                }
                DispatchQueue.main.async { [self] in
                    activeOperations-=1
                    switch outcome { case .success(let value):reply(id,result:value);case .failure(let error):reply(id,error:error.localizedDescription) }
                }
            }
        } catch { reply(id,error:error.localizedDescription) }
    }
    func webView(_ webView:WKWebView,decidePolicyFor navigationAction:WKNavigationAction,decisionHandler:@escaping(WKNavigationActionPolicy)->Void) {
        decisionHandler(navigationAction.request.url?.standardizedFileURL == Bundle.main.resourceURL?.appendingPathComponent("index.html").standardizedFileURL ? .allow : .cancel)
    }
    private func flushDraft(_ completion:@escaping()->Void) {
        web.evaluateJavaScript("window.weekbookUI?.readDraft() || null") { [self] value,_ in
            if let draft=value as? [String:Any] { store["weekDraftV1"]=draft;try? saveStore() }
            completion()
        }
    }
    func windowShouldClose(_ sender:NSWindow)->Bool {
        if closing { return true }
        guard canClose() else { return false }
        flushDraft { self.closing=true;sender.close() }
        return false
    }
    private func canClose()->Bool {
        if activeOperations>0 || uiRunning { showError("Ein Portalauftrag läuft noch. Bitte zuerst „Stoppen“ drücken und auf die Rückmeldung warten.");return false }
        return true
    }
    func applicationShouldTerminate(_ sender:NSApplication)->NSApplication.TerminateReply {
        if closing { return .terminateNow }
        guard canClose() else { return .terminateCancel }
        flushDraft { self.closing=true;sender.reply(toApplicationShouldTerminate:true) }
        return .terminateLater
    }
    func applicationShouldTerminateAfterLastWindowClosed(_ sender:NSApplication)->Bool { true }
}

if CommandLine.arguments.contains("--self-test") {
    // Runs only calculations and serialization; no Chrome access or bookings.
    let value="Anführungszeichen \" und Backslash \\ sowie\nZeilenumbruch"
    guard (try? json(["value":value])) != nil, appleQuote(value).hasPrefix("\"") else { exit(1) }
    print("Native serialization: OK")
} else if CommandLine.arguments.contains("--read-only-probe") || CommandLine.arguments.contains("--read-only-week") {
    do {
        let bridge=try ChromeBridge(resources:Bundle.main.resourceURL!)
        _ = try bridge.connect()
        let result=try bridge.command("ping",payload:[:])
        print(try json(result))
        if let index=CommandLine.arguments.firstIndex(of:"--read-only-week"),CommandLine.arguments.count>index+1 {
            let formatter=DateFormatter();formatter.dateFormat="yyyy-MM-dd";formatter.locale=Locale(identifier:"en_US_POSIX");formatter.timeZone=TimeZone(identifier:"Europe/Berlin");formatter.isLenient=false
            guard let start=formatter.date(from:CommandLine.arguments[index+1]) else { throw fail("Ungültiges Prüfdatum.") }
            var calendar=Calendar(identifier:.gregorian);calendar.timeZone=formatter.timeZone
            for offset in 0..<5 {
                let date=formatter.string(from:calendar.date(byAdding:.day,value:offset,to:start)!)
                let entries=try bridge.command("inspect",payload:["date":date]) as? [[String:Any]] ?? []
                let types=entries.compactMap{$0["type"] as? String}
                print(try json(["date":date,"events":entries.count,"uniqueTypes":Set(types).count]))
            }
        }
    } catch { fputs(error.localizedDescription+"\n",stderr);exit(1) }
} else {
    let app=NSApplication.shared
    app.setActivationPolicy(.regular)
    let delegate=AppDelegate();app.delegate=delegate;app.run()
}
