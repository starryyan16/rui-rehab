// macOS-only smoke test. A hidden WebKit view, ephemeral store and a fixed loopback URL.
// Compile with swiftc -parse-as-library test/webkit.swift -o review/test-webkit
import AppKit
import WebKit
import Foundation

struct CheckError: Error, CustomStringConvertible {
    let description: String
    init(_ text: String) { self.description = text }
}

@MainActor final class Preview: NSObject, WKNavigationDelegate {
    let view: WKWebView
    let viewport: NSWindow
    private var navError: String?
    private let base = "http://127.0.0.1:8768/rui/"
    private let bundled=URL(fileURLWithPath:"delivery/rui-demo.html").standardizedFileURL

    init(width: Int, height: Int) {
        let config = WKWebViewConfiguration()
        config.websiteDataStore = WKWebsiteDataStore.nonPersistent()
        config.mediaTypesRequiringUserActionForPlayback = []
        let errors = """
          window.errors=[];
          window.addEventListener("error",e=>window.errors.push(e.message||"Error"));
          window.addEventListener("unhandledrejection",e=>window.errors.push(String(e.reason)));
          """
        config.userContentController.addUserScript(WKUserScript(source:errors, injectionTime:.atDocumentStart, forMainFrameOnly:false))
        view = WKWebView(frame:CGRect(x:0,y:0,width:width,height:height),configuration:config)
        viewport=NSWindow(contentRect:view.frame,styleMask:.borderless,backing:.buffered,defer:false)
        super.init()
        viewport.isReleasedWhenClosed=false
        viewport.alphaValue=0
        viewport.ignoresMouseEvents=true
        viewport.contentView=view
        viewport.orderBack(nil)
        view.navigationDelegate = self
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        navError = error.localizedDescription
    }
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        navError = error.localizedDescription
    }
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping @MainActor (WKNavigationActionPolicy)->Void) {
        let url = action.request.url?.absoluteString ?? ""
        decisionHandler(url.hasPrefix(base) || url.hasPrefix("about:") || url.split(separator:"#").first.map(String.init)==bundled.absoluteString ? .allow : .cancel)
    }
    func check(_ expr: String, context: String = "window") async throws {
        let script = "(()=>{ const w=\(context),d=w?.document; if(!d)return false; const el=q=>d.querySelector(q); return !!(\(expr)) })()"
        for _ in 0..<80 {
            if let problem=navError { throw CheckError(problem) }
            if let ok=try await view.evaluateJavaScript(script) as? Bool,ok{return}
            try await Task.sleep(nanoseconds:80_000_000)
        }
        let report = (try? await view.evaluateJavaScript("JSON.stringify([\((context)).location.href, \((context)).errors,\((context)).document.body?.innerText?.slice(-160), document.hidden, document.querySelector('#clip')?.duration,document.querySelector('#clip')?.networkState,document.querySelector('#clip')?.error?.message, window.clipError])") as? String) ?? ""
        throw CheckError("Unmet condition \(expr). \(report)")
    }
    func action(_ script: String, context: String = "window") async throws {
        let js = """
        (()=>{const w=\(context),d=w.document,el=q=>d.querySelector(q);
          const trigger=cmd=>{const b=el((el('#sheet[open]')?'#sheet ':'')+'[data-act="'+cmd+'"]');
            if(!b)throw new Error('Missing '+cmd);b.click()};
          const save=()=>el('#dialog-form button[type=submit]').click();
          \(script)
        })()
        """
        _ = try await view.evaluateJavaScript(js)
    }
    func checkBilling(in shell:String) async throws {
        let staff = shell + ".frames['rui-demo-admin']"
        let user = shell + ".frames['rui-demo-user']"
        let checkout = staff + ".document.getElementById('module-frame')?.contentWindow"
        try await action("el('#scenario').value='billing';el('#scenario').dispatchEvent(new Event('change'))",context:shell)
        try await check("!!el('[data-act=\"arrive:AP-1008\"]')", context:staff)
        try await action("trigger('arrive:AP-1008')",context:staff)
        try await check("el('#sheet .chip')?.textContent==='已到店'",context:user)
        try await check("!el('[data-act^=\"checkout-visit:\"]')",context:user)
        try await action("trigger('checkout-visit:AP-1008')",context:staff)
        try await check("el('.arrival-checkout')?.textContent.includes('林小禾')",context:checkout)
        try await action("el('[data-action=\"cashier-add\"]').click()",context:checkout)
        try await check("el('[name=品项名称]')?.value==='骨盆矫正'&&el('[name=price]').value===''",context:checkout)
        try await action("el('[name=price]').value='35.27';el('#dialog button[type=submit]').click()",context:checkout)
        try await check("!el('#dialog[open]')&&el('.cashier-totals')?.textContent.includes('35.27')",context:checkout)
        try await action("el('[data-action=\"cashier-checkout\"]').click();el('#dialog button[type=submit]').click()",context:checkout)
        try await check("el('.arrival-receipt')?.textContent.includes('35.27')",context:checkout)
        try await action("el('[data-action=\"module-order:AP-1008\"]').click()",context:checkout)
        try await check("!!el('[data-action^=\"module-transition:\"]')",context:checkout)
        try await action("el('[data-action^=\"module-transition:\"]').click();el('#dialog button[type=submit]').click()",context:checkout)
        try await check("el('.arrival-checkout')?.textContent.includes('已审核')",context:checkout)
        try await check("el('#hint').textContent.includes('已审核')",context:shell)
        try await check("!el('#sheet').textContent.includes('35.27')",context:user)
        print("PASS WebKit attendance, linked checkout, receipt and simulated approval")
    }
    func open(_ file: String) async throws {
        navError=nil
        view.load(URLRequest(url: URL(string:base+file)!))
        try await check("w.location.href.includes('\(file)')&&d.readyState==='complete'")
    }
    func take(_ name:String) async throws {
        try await Task.sleep(nanoseconds:400_000_000)
        let picture=try await view.takeSnapshot(configuration:nil)
        guard let bytes=picture.tiffRepresentation,
              let png=NSBitmapImageRep(data:bytes)?.representation(using:.png,properties:[:]) else {
            throw CheckError("Missing WebKit snapshot")
        }
        try png.write(to:URL(fileURLWithPath:"review/webkit-"+name+".png"))
    }
    func run() async throws {
        try await open("index.html")
        try await check("el('#page')?.dataset.page==='home'&&d.querySelectorAll('.stats strong').length===4")
        try await check("w.innerWidth===390&&d.documentElement.scrollWidth<=390&&el('#page').scrollWidth<=390")
        try await take("home")
        try await action("trigger('mode:user')")
        try await check("el('#page').dataset.page==='today'&&!!el('[data-act=\"course:breath\"]')")
        try await take("patient")
        try await action("trigger('nav:library')")
        for item in ["assessment-video","postpartum-leakage-intimacy","postpartum-back-pain","postpartum-anal-discomfort"] {
            try await action("trigger('story:\(item)');const video=el('#clip');video.muted=true;video.preload='auto';video.load();video.play().catch(x=>w.clipError=x.toString())")
            try await check("el('#clip')?.readyState>=2&&el('#clip').duration>18&&el('#clip').currentTime>.1")
            try await action("el('#clip').currentTime=4")
            try await check("el('#clip')?.currentTime>4.1&&!el('#clip').seeking")
            try await action("el('#clip').pause();trigger('close')")
        }
        for audio in ["breath-guided-3","slow5-standard"] {
            try await action("const a=new Audio();a.muted=true;a.src='./media/\(audio).mp3';w.checkAudio=a;d.body.append(a);a.play().catch(x=>w.clipError=x.toString())")
            try await check("w.checkAudio?.currentTime>.05&&w.checkAudio?.duration>900")
            try await action("w.checkAudio.currentTime=100")
            try await check("w.checkAudio.currentTime>100.1&&!w.checkAudio.seeking")
            try await action("const a=w.checkAudio;a.pause();a.removeAttribute('src');a.load();a.remove()")
        }
        try await action("trigger('nav:today');trigger('tech');save();trigger('close')")
        try await check("!!el('[data-act=\"course:breath\"]')")
        try await action("trigger('discomfort');save();trigger('close')")
        try await check("!el('[data-act=\"course:breath\"]')&&el('#page').textContent.includes('暂停')")
        try await action("trigger('safety');trigger('cross-review:u-a');trigger('switch-pro:u-a')")
        try await check("!!el('#sheet input[name=signed]')")
        try await action("el('[name=signed]').click();el('[name=memo]').value='示例文字';el('[name=memo]').dispatchEvent(new Event('input'))")
        try await check("!el('input[name=signed]').checked")
        try await action("el('[name=decision]').value='continue';el('[name=signed]').click();save();trigger('mode:user')")
        try await action("trigger('safety')")
        try await check("!!el('.signoffs')&&!el('#sheet').textContent.includes('示例文字')")
        try await action("trigger('close')")
        try await check("el('#page').dataset.page==='today'&&!!el('[data-act=\"course:breath\"]')")
        try await check("w.errors.length===0")
        print("PASS WebKit 390 px home, patient, playback and seek in 4 videos and 2 recordings, technical feedback, pause and simulated professional review")
        viewport.setContentSize(NSSize(width:1440,height:940))
        try await open("pair.html")
        let admin = "window.frames['rui-demo-admin']", patient = "window.frames['rui-demo-user']"
        try await check("el('#page')?.dataset.page==='home'",context:admin)
        try await check("el('#page')?.dataset.page==='today'",context:patient)
        try await take("pair")
        try await action("el('#scenario').value='booking';el('#scenario').dispatchEvent(new Event('change'))")
        try await check("el('#sheet-title')?.textContent==='预约到店'",context:patient)
        try await action("trigger('pick-time:16:30');el('[name=contact]').click();save()",context:patient)
        try await check("!!el('[data-act=\"booking:AP-1021\"]')",context:admin)
        try await action("trigger('booking:AP-1021');trigger('confirm:AP-1021');save()",context:admin)
        try await check("el('#sheet .chip')?.textContent==='已确认'",context:patient)
        try await checkBilling(in:"window")
        for frame in [admin,patient,"window"] {try await check("w.errors.length===0",context:frame)}
        print("PASS WebKit 1440 px dual panes, submit, confirm and synchronized UI")
        if FileManager.default.fileExists(atPath:bundled.path) {
            view.loadFileURL(bundled,allowingReadAccessTo:bundled)
            try await check("w.location.protocol==='file:'&&d.readyState==='complete'&&el('#offline-pair')?.contentWindow?.document.getElementById('scenario')")
            let shell="window.document.getElementById('offline-pair').contentWindow"
            let client=shell+".frames['rui-demo-user']"
            try await check("el('#page')?.dataset.page==='today'&&w.errors.length===0",context:client)
            try await checkBilling(in:shell)
            try await action("el('#scenario').value='content';el('#scenario').dispatchEvent(new Event('change'))",context:shell)
            try await check("el('#page')?.dataset.page==='library'",context:client)
            try await action("trigger('story:assessment-video');const v=el('#clip');v.muted=true;v.play().catch(err=>w.clipError=err.toString())",context:client)
            try await check("el('#clip').src.startsWith('blob:')&&el('#clip').currentTime>.08",context:client)
            try await action("el('#clip').pause();trigger('close')",context:client)
            try await action("el('#exit').click()",context:shell)
            try await check("!el('#offline-pair')&&w.errors.length===0&&el('#page')?.dataset.page==='home'")
            print("PASS WebKit portable file, nested user pane, embedded video and return to standard layout")
        }
        view.stopLoading()
        viewport.close()
    }
}

@main struct Main {
    @MainActor static func main(){
        DispatchQueue.global().asyncAfter(deadline:.now()+60){print("WebKit timeout");exit(EXIT_FAILURE)}
        let app=NSApplication.shared
        app.setActivationPolicy(.prohibited)
        Task { @MainActor in
            do {
                try await Preview(width:390,height:844).run()
                exit(EXIT_SUCCESS)
            } catch {
                print("WebKit check failed:",error)
                exit(EXIT_FAILURE)
            }
        }
        app.run()
    }
}
