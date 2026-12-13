"""Capture the original rui interface for a narrated-by-text walkthrough.
Uses a fresh local browser session with fictional accounts. No active browser profiles.
"""
import datetime, json
from playwright.sync_api import sync_playwright,expect
from flows import BASE, OUT, click, save, field, snapshot, subject, visit, approve, choose

PATH=OUT/"tour"
def grab(page,name,still=True):
    if still:
        page.locator("#toast").wait_for(state="hidden",timeout=4200)
        page.wait_for_timeout(160)
        # A pointer move drops hover tint. Blur prevents keyboard focus rings in photographs.
        page.mouse.move(0,0)
        page.evaluate("document.activeElement?.blur()")
    assert page.locator("#page").evaluate("p=>p.scrollWidth<=p.clientWidth+1")
    page.screenshot(path=PATH/(name+".png"))
def mobile(p):p.set_viewport_size({"width":390,"height":844})
def wide(p):p.set_viewport_size({"width":1020,"height":790})
def run():
    assert BASE.startswith("http://127.0.0.1:")
    PATH.mkdir(parents=True,exist_ok=True)
    problems=[]
    with sync_playwright() as pw:
        browser=pw.chromium.launch(channel="chrome",headless=True,args=["--mute-audio"])
        ctx=browser.new_context(viewport={"width":390,"height":844},device_scale_factor=2,locale="zh-CN",timezone_id="Asia/Shanghai",reduced_motion="reduce")
        p=ctx.new_page()
        p.set_default_timeout(6400)
        p.clock.set_fixed_time(datetime.datetime.fromisoformat("2026-12-13T15:45:00+08:00"))
        p.on("pageerror",lambda error:problems.append(str(error)))
        p.on("console",lambda m:problems.append(m.text[:120]) if m.type=="error" else None)
        ctx.on("request",lambda r:problems.append("Unexpected request") if not r.url.startswith(("http://127.0.0.1:","data:","blob:")) else None)
        p.goto(BASE,wait_until="networkidle")
        grab(p,"office")
        click(p,"mode:user");grab(p,"client")
        click(p,"new-book");click(p,"pick-time:10:30");field(p,"contact").check()
        grab(p,"intent")
        save(p);id=snapshot(p)["bookings"][-1]["id"]
        click(p,"cross-admin:"+id);click(p,"confirm:"+id)
        field(p,"therapist").select_option("吴雨桐")
        save(p)
        assert visit(p,id)["status"]=="已确认"
        grab(p,"confirmed")
        click(p,"close");click(p,"booking-layout:schedule");click(p,"schedule-day:1")
        expect(p.locator('.slot-visit[data-act="booking:'+id+'"]')).to_be_visible()
        grab(p,"schedule-phone");wide(p);grab(p,"schedule-wide");mobile(p)
        click(p,"nav:home");click(p,"booking:AP-1008");click(p,"arrive:AP-1008")
        click(p,"checkout-visit:AP-1008")
        store=p.frame_locator("#module-frame")
        store.locator('[data-action="cashier-add"]').click()
        expect(store.locator('[name="品项名称"]')).to_have_value("骨盆矫正")
        store.locator('[name="price"]').fill("98.00")
        store.locator('#dialog button[type="submit"]').click()
        expect(store.locator(".cashier-totals")).to_contain_text("98.00")
        grab(p,"billing-draft")
        store.locator('[data-action="cashier-checkout"]').click()
        store.locator('#dialog button[type="submit"]').click()
        store.locator('[data-action="module-order:AP-1008"]').click()
        expect(store.locator(".arrival-checkout")).to_contain_text("关联订单")
        expect(store.locator(".arrival-receipt")).to_contain_text("98.00")
        grab(p,"billing-order")
        choose(p,"u-b")
        click(p,"safety");click(p,"intake");save(p)
        grab(p,"health")
        save(p);save(p);save(p)
        click(p,"cross-review:u-b");click(p,"switch-pro:u-b")
        field(p,"decision").select_option("continue");field(p,"signed").check()
        grab(p,"approval");save(p)
        choose(p,"u-a")
        click(p,"ai");grab(p,"preferences");save(p)
        grab(p,"plan");save(p);p.wait_for_timeout(3100)
        # Frame-aligned snapshots of the real player, using the original timeline.
        p.emulate_media(reduced_motion="no-preference")
        click(p,"course:breath");click(p,"play:breath")
        p.wait_for_function("document.getElementById('audio')?.currentTime>.12")
        p.wait_for_timeout(380)
        p.mouse.move(0,0)
        p.evaluate("document.activeElement?.blur()")
        stats=[]
        for n in range(84):
            sec=19.16+n/12
            state=p.evaluate("""async seconds=>{
              const a=document.querySelector('#audio');
              await new Promise(ok=>{a.addEventListener('seeked',ok,{once:true});a.currentTime=seconds});
              await new Promise(ok=>requestAnimationFrame(ok));
              return {phase:document.querySelector('#phase').textContent,sec:a.currentTime};
            }""",sec)
            stats.append(state)
            assert abs(state["sec"]-sec)<.12
            p.wait_for_function("document.querySelector('#state-text').textContent.includes('正在跟练')")
            grab(p,"breath-%03d"%n,False)
        assert {s["phase"] for s in stats}=={"吸气","呼气"}
        (PATH/"capture.json").write_text(json.dumps(stats,ensure_ascii=False))
        print("PASS synchronized player at 84 positions")
        p.emulate_media(reduced_motion="reduce")
        p.locator("#audio").evaluate("a=>a.currentTime=a.duration-.32")
        p.get_by_text("本次训练完成",exact=True).wait_for()
        grab(p,"feedback")
        click(p,"feedback:breath|刚好")
        click(p,"course:slow5");click(p,"play:slow5")
        p.wait_for_function("document.getElementById('audio')?.currentTime>.1")
        p.locator("#audio").evaluate("a=>a.currentTime=a.duration-.32")
        p.get_by_text("本次训练完成",exact=True).wait_for()
        click(p,"feedback:slow5|轻松")
        click(p,"nav:mine");click(p,"nav:records");p.wait_for_timeout(3100)
        grab(p,"record")
        click(p,"nav:today");click(p,"discomfort");save(p);click(p,"close")
        assert not p.locator('[data-act="course:breath"]').count()
        grab(p,"paused")
        click(p,"safety");click(p,"cross-review:u-a")
        if p.locator('[data-act="switch-pro:u-a"]').count():click(p,"switch-pro:u-a")
        assert subject(p)=="不适复核"
        grab(p,"review")
        approve(p)
        click(p,"mode:user");click(p,"nav:library");click(p,"story:assessment-video")
        p.wait_for_function("document.querySelector('#clip').readyState>=1")
        p.locator("#clip").evaluate("async v=>{await v.play();v.currentTime=1.6;}")
        p.wait_for_timeout(220)
        p.locator("#clip").evaluate("v=>v.pause()")
        grab(p,"orientation")
        click(p,"close");choose(p,"u-d");click(p,"nav:visits")
        p.locator(".activity").scroll_into_view_if_needed()
        grab(p,"reward")
        choose(p,"admin")
        click(p,"more");click(p,"nav:apps")
        grab(p,"apps-phone");wide(p);grab(p,"apps-wide")
        click(p,"nav:home");grab(p,"home-wide")
        assert not problems,problems
        print("PASS captured rui screens. All interactions used local data.")
        ctx.close();browser.close()
if __name__=="__main__":run()
