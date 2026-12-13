"""Local accessibility audit. Install a test-only copy of axe-core in review/qa first."""
import json,sys,os
from urllib.parse import quote,urljoin
from flows import OUT,BASE,click,save,field
from contrast_probe import probe
from playwright.sync_api import sync_playwright,expect
AXE=OUT/"qa"/"node_modules"/"axe-core"/"axe.min.js"
assert AXE.is_file(),"Install axe-core in review/qa as documented"
def scan(frame,name,report):
    if not frame.evaluate("!!window.axe"):
        frame.add_script_tag(path=str(AXE))
    result=frame.evaluate("""async()=>{
      const result=await axe.run(document,{runOnly:{type:"tag",values:["wcag2a","wcag2aa","wcag21a","wcag21aa","wcag22aa"]},iframes:false,resultTypes:["violations","incomplete"]});
      return {version:axe.version,passes:result.passes.length,incomplete:result.incomplete.map(r=>({id:r.id,nodes:r.nodes.slice(0,15).map(n=>[n.target.join(" "),n.failureSummary?.slice(0,245)])})),
        violations:result.violations.map(v=>({id:v.id,impact:v.impact,help:v.help,total:v.nodes.length,examples:v.nodes.slice(0,6).map(n=>[n.target.join(' > '),n.failureSummary.slice(0,290)])}))};
    }""")
    result['backgrounds']=probe(frame,result['incomplete'])
    report[name]=result
    if result["violations"]:print(name,", ".join(v["id"]+"("+str(v["total"])+")" for v in result["violations"]))
def route(p,where):
    p.goto(BASE+"#"+where,wait_until="domcontentloaded")
    expect(p.locator("#page")).to_have_attribute("data-page",where.split("/")[1])
def run():
    report={};errors=[]
    try:
        with sync_playwright() as pw:
            browser=pw.chromium.launch(channel="chrome",headless=True,args=["--mute-audio"])
            ctx=browser.new_context(viewport={"width":1366,"height":860},locale="zh-CN",timezone_id="Asia/Shanghai",reduced_motion="reduce")
            ctx.set_default_timeout(10000)
            p=ctx.new_page()
            p.on("pageerror",lambda error:errors.append(str(error)))
            for width in [1366,390]:
                p.set_viewport_size({"width":width,"height":844})
                for mode,views in [("admin","home appointments schedule users reviews library campaign apps log"),("user","today plan visits library records mine")]:
                    for view in views.split():
                        route(p,mode+"/"+view)
                        scan(p,str(width)+" "+mode+" "+view,report)
                route(p,"user/today")
                for action in ["safety","ai","discomfort","tech","course:breath","account","new-book"]:
                    click(p,action)
                    scan(p,str(width)+" "+action,report)
                    click(p,"close")
                click(p,"ai");save(p)
                scan(p,str(width)+" preview",report)
                click(p,"close")
                click(p,"course:breath");click(p,"play:breath")
                p.wait_for_function("document.getElementById('audio').currentTime>.1")
                click(p,"toggle-play")
                scan(p,str(width)+" playing",report)
                click(p,"close")
                click(p,"safety");click(p,"intake")
                for n in range(1,5):
                    scan(p,str(width)+" intake"+str(n),report)
                    if n<4:save(p)
                click(p,"close")
                route(p,"admin/reviews")
                click(p,"review:u-c")
                click(p,"switch-pro:u-c")
                scan(p,str(width)+" approval",report)
                click(p,"close");click(p,"account");click(p,"identity:admin")
                code="AP-1001" if width>400 else "AP-1002"
                route(p,"admin/module/"+quote("0:收银开单",safe="")+"/"+code)
                f=p.frame_locator("#module-frame")
                expect(f.locator(".arrival-checkout")).to_contain_text(code)
                def check_frame(label):
                    scan(p.locator("#module-frame").element_handle().content_frame(),str(width)+" "+label,report)
                check_frame("到店开单")
                f.locator('[data-action="cashier-add"]').click()
                check_frame("添加品项")
                f.locator("input[name=price]").fill("12.56")
                f.locator("#dialog button[type=submit]").click()
                check_frame("到店草稿")
                f.locator('[data-action="cashier-checkout"]').click()
                check_frame("结算确认")
                f.locator("#dialog button[type=submit]").click()
                expect(f.locator(".arrival-receipt")).to_contain_text("12.56")
                check_frame("结算明细")
                f.locator('[data-action="module-visit:'+code+'"]').click()
                expect(p.locator("#sheet")).to_contain_text("12.56")
                scan(p,str(width)+" 已开单预约",report)
                click(p,"order-visit:"+code)
                expect(f.locator(".arrival-checkout")).to_contain_text(code)
                check_frame("已关联订单")
                f.locator('[data-action^="module-transition:"]').click()
                check_frame("审核前确认")
                f.locator('#dialog button[type=submit]').click()
                expect(f.locator(".arrival-checkout")).to_contain_text("已审核")
                check_frame("已审核订单")
            midlist=["0:收银开单","0:商品入库","0:员工排班","0:客户列表","0:系统设置","1:员工管理","0:经营数据","1:企业信息","1:权限角色"]
            if "--all" in sys.argv:
                midlist=p.evaluate("""window.RUI_MENUS.flatMap((groups,side)=>groups.flatMap(g=>(g.children.length?g.children:[g]).map(m=>side+":"+m.name)))""")
            p.set_viewport_size({"width":1366,"height":850})
            for mid in midlist:
                if mid in ["1:工作台","0:项目预约"]:continue
                route(p,"admin/module/"+quote(mid,safe=''))
                fr=p.frame_locator("#module-frame")
                expect(fr.locator(".module-page")).to_have_attribute("data-reference-page",mid)
                iframe=p.locator("#module-frame").element_handle().content_frame()
                scan(iframe,mid,report)
                if "--all" in sys.argv:
                    tabs=fr.locator(".module-tabs [role=tab]")
                    labels=tabs.all_text_contents()
                    for i,label in enumerate(labels[1:],1):
                        tabs.nth(i).click()
                        scan(iframe,mid+" "+label,report)
            p.goto(urljoin(BASE,"pair.html"),wait_until="load")
            scan(p,"pair",report)
            browser.close()
    finally:
        (OUT/"accessibility.json").write_text(json.dumps(report,ensure_ascii=False,indent=2))
    violations=sum(bool(r["violations"]) for r in report.values())
    print("axe",next(iter(report.values()))["version"],len(report),"screens and dialogs,",violations,"with violations")
    assert not errors,errors
    assert violations==0
    sampled=[(name,bg) for name,row in report.items() for bg in row['backgrounds']]
    failures=[item for item in sampled if not item[1]['pass']]
    print(len(sampled),"text backgrounds,",sum(item[1]['samples'] for item in sampled),"sample points,",len(failures),"below threshold")
    assert sampled and not failures,failures[:5]
if __name__=="__main__":run()
