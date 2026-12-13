"""Render the whole Chinese store inventory, all tabs and regular pages at desktop / phone sizes."""
from pathlib import Path
from urllib.parse import quote
import os,sys,json
from playwright.sync_api import sync_playwright,expect
from flows import BASE,OUT,click,snap,save,snapshot,person,start_book
def check_layout(scope,title,issues):
    errors=scope.evaluate("""el=>{
      const problems=[];
      if(el.scrollWidth>el.clientWidth+2)problems.push(['page',el.scrollWidth,el.clientWidth]);
      for(const child of el.querySelectorAll('button,.panel,.month-grid,.intro,.query,label:not(.module-field),.module-pager,.module-settings,.module-detail,.module-data,.module-filters,.module-tabs,.module-report,.mobile-brand')){
        if(!child.offsetWidth || child.closest('.wrap,.filters,.module-tabs,[hidden]'))continue;
        if(child.scrollWidth>child.clientWidth+2)problems.push([child.tagName,child.className,child.innerText.slice(0,24),child.scrollWidth,child.clientWidth]);
      }
      return problems.slice(0,10);
    }""")
    if errors:issues.append([title,errors])
def inventory(ctx,p,issues):
    p.goto(BASE,wait_until="load")
    items=p.evaluate("""window.RUI_MENUS.flatMap((grouped,idx)=>grouped.flatMap(g=>(g.children.length?g.children:[g]).map(it=>idx+':'+it.name)))""")
    assert len(items)==56 and len(set(items))==56
    results={}
    for size in [1366,375]:
        p.set_viewport_size({"width":size,"height":840})
        p.goto(BASE+"#admin/apps",wait_until="load")
        assert p.locator(".app-links [data-act^='module:']").count()==len(items)
        total=[]
        for mid in items:
            dest=BASE+"#admin/module/"+quote(mid,safe='')
            p.goto(dest,wait_until="domcontentloaded")
            title=str(size)+" "+mid
            if mid in ["0:项目预约","1:工作台"]:
                target="home" if mid.startswith("1:") else "appointments"
                expect(p.locator("#page")).to_have_attribute("data-page",target)
            else:
                fr=p.frame_locator("#module-frame")
                expect(fr.locator(".module-page")).to_have_attribute("data-reference-page",mid)
                # Include any subview, including the first tab.
                page=fr.locator("#main")
                tabs=fr.locator(".module-tabs [role=tab]")
                labels=tabs.all_text_contents()
                if labels:
                    for i,name in enumerate(labels):
                        tabs.nth(i).click()
                        expect(tabs.nth(i)).to_have_attribute("aria-selected","true")
                        assert fr.locator("#module-view").inner_text().strip(),title
                        total.append((mid,name));check_layout(page,title+" "+name,issues)
                else:
                    assert page.inner_text().strip(),title
                    check_layout(page,title,issues)
                if mid in ["0:数据总览","0:收银开单","0:商品入库","1:权限角色","1:企业信息"]:
                    snap(p,"store-"+str(size)+"-"+mid[2:])
            check_layout(p.locator("#page"),title,issues)
        results[size]={"pages":len(items),"tabs":len(total)}
        print("Store",size,len(items),"pages",len(total),"tabs","issues",len(issues))
    (OUT/"store-check.json").write_text(json.dumps(results,indent=2))
def views(ctx,p,issues):
    for size in [320,375,390,430,540,600,740,768,820,920,1024,1080,1180,1280,1440,1760]:
        p.set_viewport_size({"width":size,"height":844})
        for mode,views in [("admin","home appointments schedule users reviews library campaign apps log"),("user","today plan visits library records mine")]:
            for view in views.split():
                p.goto(BASE+"#"+mode+"/"+view,wait_until="domcontentloaded")
                expect(p.locator("#page")).to_have_attribute("data-page",view)
                title=str(size)+" "+mode+" "+view
                for section in ["#toolbar","#page","#dock"]:
                    check_layout(p.locator(section),title+" "+section,issues)
                if size in [390,1280] and view in ["users","appointments","schedule","reviews","records","visits","library","campaign","mine","log"]:
                    snap(p,("large-" if p.locator(".large-type").count() else "")+mode+str(size)+"-"+view)
        print("views",size,"issues",len(issues))
def large_type(ctx,p,issues):
    p.goto(BASE,wait_until="load")
    click(p,"about");click(p,"display")
    p.locator('input[name=font][value=large]').check()
    p.locator('input[name=contrast]').check()
    p.locator('input[name=reduce]').check()
    save(p)
    p.reload(wait_until="load")
    assert p.locator("html.large-type.high-contrast.fewer-effects").count()==1
    views(ctx,p,issues)
    p.set_viewport_size({"width":320,"height":640})
    p.goto(BASE+"#user/today")
    snap(p,"large-today")
    for code in ["safety","new-book","ai","course:breath","discomfort","account","about"]:
        click(p,code)
        check_layout(p.locator(".sheet-inside"),"large "+code,issues)
        if code=="new-book":snap(p,"large-book")
        click(p,"close")
def store_flow(ctx,p,issues):
    p.goto(BASE+"#user/today",wait_until="load")
    id=start_book(p)
    click(p,"cross-admin:"+id);click(p,"close");click(p,"nav:apps")
    click(p,"module:0:业务跟踪")
    f=p.frame_locator("#module-frame")
    f.locator('[data-action="module-visit:'+id+'"]').click()
    expect(p.locator("#sheet")).to_contain_text(id)
    click(p,"close");click(p,"nav:apps")
    click(p,"module:0:客户列表")
    f.locator('[data-action="module-person:u-a"]').click()
    expect(p.locator("#sheet")).to_contain_text("林小禾")
    click(p,"close");click(p,"nav:apps")
    click(p,"module:0:收银开单")
    def action(value):
        f.locator('[data-action="'+value+'"]').first.click()
    def submit():
        f.locator('#dialog button[type="submit"]').click()
    action("cashier-customer")
    f.locator('input[name="customer"][value="linked-u-a"]').check();submit()
    action("cashier-add")
    f.locator('#dialog input[name="品项名称"]').fill("演示品项")
    f.locator('#dialog input[name="price"]').fill("25.68")
    f.locator('#dialog input[name="quantity"]').fill("2");submit()
    assert "51.36" in f.locator("#main").inner_text()
    action("cashier-checkout");submit()
    click(p,"nav:apps");click(p,"module:0:订单管理")
    expect(f.locator("#main")).to_contain_text("演示品项")
    with p.expect_download() as downloading:action("module-export")
    lines=downloading.value.path().read_text(encoding="utf-8-sig")
    assert "演示品项" in lines and "51.36" in lines and "林小禾" in lines
    click(p,"nav:apps");click(p,"module:0:线上预约二维码")
    action("module-booking-preview")
    expect(p.locator("#sheet-title")).to_have_text("预约到店")
    click(p,"close")
    assert p.locator("#page").get_attribute("data-page")=="visits"
    print("Store integrated bookings, client links, cashier, order and CSV PASS")
def run():
    errors=[];issues=[]
    with sync_playwright() as pw:
        browser=pw.chromium.launch(channel="chrome",headless=True,args=["--mute-audio"])
        for flow in [inventory,views,store_flow,large_type]:
            if len(sys.argv)>1 and flow.__name__ not in sys.argv[1:]:continue
            ctx=browser.new_context(viewport={"width":1366,"height":860},locale="zh-CN",timezone_id="Asia/Shanghai",reduced_motion="reduce")
            ctx.set_default_timeout(6000)
            p=ctx.new_page()
            p.on("pageerror",lambda error:errors.append(str(error)))
            p.on("console",lambda msg:errors.append(msg.text[:160]) if msg.type=="error" else None)
            try:
                flow(ctx,p,issues)
            except Exception:
                snap(p,"error-"+flow.__name__);raise
            finally:
                (OUT/"layout-issues.json").write_text(json.dumps(issues,ensure_ascii=False,indent=1))
                ctx.close()
        browser.close()
    print("JS errors",errors[:3],"layout issues",len(issues),issues[:3])
    assert not errors and not issues
if __name__=="__main__":run()

