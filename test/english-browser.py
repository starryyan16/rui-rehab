"""Exercise the English file only. No existing browser profiles, accounts, or server."""
import re
import sys
from datetime import datetime
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/"review/english"
OUT.mkdir(parents=True,exist_ok=True)
FILES=ROOT/"delivery/english"
def check(browser, width, media=False):
    ctx=browser.new_context(viewport={"width":width,"height":860},locale="en-GB",timezone_id="Asia/Shanghai",reduced_motion="reduce")
    page=ctx.new_page()
    errors=[]
    page.set_default_timeout(4200)
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.on("request",lambda r:errors.append("Network request") if r.url.startswith(("http:", "https:")) else None)
    page.clock.set_fixed_time(datetime.fromisoformat("2026-12-15T12:15:00+08:00"))
    loc=page.locator
    def click(key):
        loc('[data-action="'+key+'"]:visible').first.click()
    def check_page(section):
        assert not errors,errors
        assert not re.search(r"[\u4e00-\u9fff]",loc("body").inner_text())
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1')
        main=loc("#main")
        assert main.evaluate("el=>el.scrollWidth<=el.clientWidth+2"),(width,section,main.evaluate('el=>[el.scrollWidth,el.clientWidth]'))
        page.screenshot(path=OUT/(section+"-"+str(width)+".png"))
    def data():
        return page.evaluate("clinicData()")
    def submit(prefix="visits"):
        loc('#'+prefix+'-form button[type=submit]').click()
        expect(loc('#'+prefix+'-dialog')).not_to_be_visible()
    def nav(section):
        click("clinic:"+section)
        expect(loc(".ops-nav [aria-current]")).to_have_attribute("data-action","clinic:"+section)
    try:
        filename="rui-workbench-media.html" if media else "rui-workbench.html"
        page.goto((FILES/filename).as_uri())
        expect(loc('.ops-links button')).to_have_count(5)
        check_page('home')
        if width==1366:
            for w in [320,365,390,500,640,691,700,750,768,820,940,971,1024,1140,1200,1240,1280,1366]:
                page.set_viewport_size({"width":w,"height":860})
                assert page.evaluate('''()=>document.body.scrollWidth<=innerWidth+1 &&
                    document.querySelector('.toolbar').getBoundingClientRect().right<=innerWidth+1 &&
                    document.querySelector('.tool.account').getBoundingClientRect().right<=innerWidth+1'''),w
            print("PASS toolbar at 18 widths")
        nav("library")
        check_page('education')
        click("education-filter:Videos")
        expect(loc(".edu-card")).to_have_count(4)
        if media:
            for action in loc(".edu-card [data-action^='education-open:']").evaluate_all("els=>els.map(el=>el.dataset.action)"):
                click(action)
                page.wait_for_function("()=>document.querySelector('#edu-player')?.readyState>=1")
                assert loc("#edu-player").evaluate("el=>el.duration>0")
                click("dismiss")
            print("PASS four offline video files open and close")
            return
        click("education-filter:Articles")
        click("education-open:visit")
        expect(loc("#dialog")).to_contain_text("front desk")
        click("dismiss")
        click("education-filter:Experts")
        click("education-toggle:lin")
        page.reload()
        expect(loc('[data-action="education-toggle:lin"]')).to_have_text("Show")
        nav("directory")
        click("directory-filter:1")
        expect(loc('[data-action^="directory-view:"]')).to_have_count(4)
        expect(loc('[data-action="directory-new"]')).to_have_count(0)
        click("directory-filter:all")
        click("directory-new")
        name="Demo Client Q"
        loc('[name=reg-name]').fill(name)
        loc('[name=reg-source]').select_option("RedNote")
        loc('[name=reg-height]').fill("160")
        loc('[name=reg-weight]').fill("60")
        expect(loc('[name=reg-bmi]')).to_have_text("23.4")
        loc('[name=proId]').select_option("1")
        loc('[name=fictional]').check()
        submit("directory")
        client=next(c for c in data()['clients'] if c['display']==name)
        uid=str(client['id'])
        click("directory-assign:"+uid)
        loc('[name=proId]').select_option("2")
        submit("directory")
        assert data()["clients"][-1]["proId"]==2
        check_page('directory')
        nav("resources")
        loc('[name=rooms]').fill("2")
        click("visits-add-peak")
        loc('[name=peakRooms]').fill("1")
        loc('#visits-resources [type=submit]').click()
        assert data()["resources"]["peaks"][0]["rooms"]==1
        check_page('resources')
        nav("visits")
        click("visits-book")
        loc('#visits-form [name=uid]').select_option(uid)
        loc('[name=project][value="Electrical Stimulation"]').check()
        times=loc('#visits-form [name=time]:visible')
        times.nth(0).select_option("10:30")
        times.nth(1).select_option("11:00")
        page.screenshot(path=OUT/("multibook-"+str(width)+".png"))
        submit()
        wanted=data()["visits"][-2:]
        assert [v["time"] for v in wanted]==["10:30","11:00"]
        click("visits-confirm:"+str(wanted[0]["id"]))
        submit()
        click("visits-cancel:"+str(wanted[1]["id"]))
        submit()
        click("visits-walkin")
        loc('#visits-form [name=uid]').select_option(uid)
        loc('#visits-form [name=project]').select_option("Manual Therapy")
        submit()
        assert [v["status"] for v in data()["visits"][-3:]]==["Confirmed","Cancelled","Arrived"]
        check_page("bookings")
        nav("reports")
        expect(loc(".rm-board")).to_contain_text("RedNote")
        loc('[data-m-filter=source]').select_option("RedNote")
        expect(loc(".rm-kpi strong").first).to_have_text("1")
        loc('[data-m-filter=source]').select_option("")
        check_page("flow")
        loc('[data-m-tab=personal]').click()
        click("reports-edit")
        loc('[name="count-Other services"]').fill('3')
        loc('#rm-editor [type=submit]').click()
        expect(loc('#rm-editor')).not_to_be_visible()
        loc('[data-m-tab=monthly]').click()
        check_page("workload")
        loc('[data-m-tab=clinic]').click()
        click("reports-edit")
        loc('[name=count-fresh]').fill("5")
        loc('[name=count-treated]').fill("3")
        loc('#rm-editor [type=submit]').click()
        expect(loc('.rm-board table').first).to_contain_text("60.0%")
        with page.expect_download() as download:
            loc('[data-m-csv]').click()
        text=download.value.path().read_text(encoding='utf-8-sig')
        assert "60.0%" in text and "NaN" not in text
        check_page("outpatient")
        page.evaluate("go('0:Clients')")
        expect(loc("#main")).to_contain_text(name)
        page.evaluate("go('0:Appointments')")
        expect(loc("#main")).to_contain_text(name)
        click("module-create")
        expect(loc("#visits-form")).to_be_visible()
        click("visits-close")
        page.reload()
        assert data()['visits'][-1]['source']=="RedNote"
        assert data()['resources']['rooms']==2
        assert page.evaluate("Object.keys(localStorage)") == ["rui-english-demo-v1"]
        assert not errors,errors
        print("PASS", width, "registration, assignment, capacity, booking, check-in, reports, CSV, library, persistence")
    except Exception:
        print("Page errors",errors)
        page.screenshot(path=OUT/"failure.png")
        raise
    finally:
        ctx.close()

with sync_playwright() as pw:
    browser=pw.chromium.launch(channel="chrome",headless=True,args=["--mute-audio"])
    for width in [1366,390,320]:
        check(browser,width)
    if "--with-media" in sys.argv:
        check(browser,390,True)
    browser.close()
