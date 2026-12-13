"""End-to-end tests against the build. Uses only disposable profiles and fictional data.
RUI_TEST_URL can be a file URL or a loopback static site (with trailing slash).
"""
import sys,os,traceback
from pathlib import Path
from urllib.parse import urljoin
from playwright.sync_api import sync_playwright, expect
ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT / "review"
BASE=os.environ.get("RUI_TEST_URL","http://127.0.0.1:8768/rui/")
if "--file" in sys.argv:
    sys.argv.remove("--file")
    BASE=(ROOT/"site"/"index.html").as_uri()
if "--offline" in sys.argv:
    sys.argv.remove("--offline")
    BASE=(ROOT/"delivery"/"rui-demo.html").as_uri()
assert BASE.startswith(("http://127.0.0.1:", "file:///"))
OUT.mkdir(exist_ok=True)
def snapshot(page):
    return page.evaluate('JSON.parse(localStorage.getItem("rui-pair-demo-v1"))')
def person(page,uid="u-a"):
    return next(p for p in snapshot(page)["users"] if p["id"]==uid)
def visit(page,id):
    return next(b for b in snapshot(page)["bookings"] if b["id"]==id)
def subject(page):
    return page.locator("#sheet-title").inner_text()
def click(page,cmd):
    prefix="#sheet " if page.locator("#sheet[open]").count() else ""
    page.locator(prefix+'[data-act="'+cmd+'"]:visible').first.click()
def save(page):
    page.locator("#dialog-form button[type=submit]").click()
def field(page,name):
    return page.locator('#dialog-form [name="'+name+'"]')
def snap(page,label):
    page.screenshot(path=OUT/("flow-"+label+".png"),animations="disabled")
def date_text(p):
    return p.locator('input[name="date"]').input_value()
def start_book(p,t="16:00",method="new-book"):
    click(p,method)
    click(p,"pick-time:"+t)
    field(p,"contact").check()
    save(p)
    assert subject(p)=="预约详情",p.locator("#sheet").inner_text()
    return snapshot(p)["bookings"][-1]["id"]
def approve(p):
    if p.locator('#sheet [data-act^="switch-pro:"]').count():
        p.locator('#sheet [data-act^="switch-pro:"]').click()
    field(p,"decision").select_option("continue")
    field(p,"signed").check()
    save(p)
def choose(p,uid):
    click(p,"account");click(p,"identity:"+uid)
def booking_flow(ctx,p):
    assert p.locator(".stats strong").all_text_contents()==["12","5","4","2"]
    click(p,"book-filter:today")
    assert p.locator(".appt-row").count()==12
    p.locator("#booking-query").fill("林小禾")
    assert p.locator(".appt-row").count()==1
    click(p,"book-clear")
    click(p,"mode:user")
    click(p,"nav:visits")
    id=start_book(p,method="project:2")
    assert visit(p,id)["project"]=="磁刺激"
    assert visit(p,id)["status"]=="待确认"
    assert visit(p,id)["confirmed"] is None
    click(p,"cross-admin:"+id)
    assert subject(p)=="预约详情"
    click(p,"confirm:"+id)
    click(p,"pick-time:16:30");save(p)
    assert visit(p,id)["status"]=="已确认"
    orig=visit(p,id)["confirmed"]
    assert orig.endswith("16:30")
    click(p,"cross-user:"+id)
    click(p,"reschedule:"+id)
    click(p,"pick-time:15:30")
    save(p)
    assert visit(p,id)["confirmed"]==orig and visit(p,id)["status"]=="改期待确认"
    snap(p,"reschedule")
    click(p,"cross-admin:"+id)
    click(p,"confirm:"+id);save(p)
    assert visit(p,id)["confirmed"].endswith("15:30")
    click(p,"cross-user:"+id);click(p,"close")
    click(p,"notifications")
    assert id in p.locator("#sheet").inner_text()
    click(p,"mark-read");click(p,"close")
    assert p.locator(".notification .unread").count()==0
    click(p,"booking:"+id)
    click(p,"cancel:"+id)
    click(p,"booking:"+id)
    assert visit(p,id)["status"]=="已确认"
    click(p,"cancel:"+id);save(p)
    p.reload(wait_until="load")
    assert visit(p,id)["status"]=="已取消"
    assert p.locator("#page").get_attribute("data-page")=="visits"
    click(p,"mode:admin");click(p,"book-filter:arrived")
    assert p.locator(".appt-row").count()==5
    click(p,"nav:home")
    click(p,"new-book")
    field(p,"uid").select_option("u-a")
    click(p,"pick-time:09:00")
    save(p)
    assert "已占用" in p.locator("#form-error").inner_text()
    field(p,"therapist").select_option("吴雨桐");save(p)
    id=snapshot(p)["bookings"][-1]["id"]
    click(p,"arrive:"+id);click(p,"close")
    assert p.locator(".stats strong").all_text_contents()[:2]==["13","6"]
    p.keyboard.press("Control+k")
    p.locator("#global-query").fill(id)
    click(p,"booking:"+id)
    assert "已到店" in p.locator("#sheet").inner_text()
    assert p.locator('#sheet [data-act^="cancel:"]').count()==0
def calendar_flow(ctx,p):
    click(p,"nav:appointments");click(p,"booking-layout:schedule")
    assert p.locator("#page").get_attribute("data-page")=="schedule"
    grid=p.locator(".schedule-grid")
    assert grid.locator("thead th").count()==4
    assert grid.locator("tbody tr").count()==14
    assert grid.locator(".slot-visit").count()==12
    expect(grid.locator('[data-act="booking:AP-1010"]')).to_contain_text("原时段")
    click(p,"schedule-day:1")
    expect(grid.locator('[data-act="booking:AP-1010"]')).to_contain_text("新意向")
    assert grid.locator(".slot-visit").count()==3
    nextdate=p.locator("#schedule-date").input_value()
    click(p,"slot-book:2|16:00")
    assert field(p,"date").input_value()==nextdate
    assert field(p,"time").input_value()=="16:00"
    assert field(p,"therapist").input_value()=="许静怡"
    field(p,"time").fill("16:13")
    save(p);id=snapshot(p)["bookings"][-1]["id"]
    click(p,"close")
    assert grid.locator("tbody tr").count()==15
    expect(grid.locator('[data-act="booking:'+id+'"]')).to_contain_text("林小禾")
    click(p,"booking-layout:appointments")
    assert p.locator("#booking-date").input_value()==nextdate
    click(p,"booking:"+id);click(p,"cancel:"+id);save(p)
    click(p,"booking-layout:schedule")
    assert grid.locator("tbody tr").count()==14
    click(p,"schedule-day:today");click(p,"schedule-day:-1")
    assert not grid.locator(".free-slot").count()
    click(p,"schedule-day:today")
    p.set_viewport_size({"width":375,"height":810})
    click(p,"booking:AP-1008")
    assert "林小禾" in p.locator("#sheet").inner_text()
    click(p,"close")
    assert p.locator('#dock [data-act="nav:appointments"]').get_attribute("aria-current")=="page"
def self_booking_time(ctx,p):
    import datetime
    p.locator(".stats").wait_for()
    day=snapshot(p)["seedDate"]
    tomorrow=(datetime.date.fromisoformat(day)+datetime.timedelta(days=1)).isoformat()
    def set_time(clock):
        p.clock.set_fixed_time(datetime.datetime.fromisoformat(day+"T"+clock+":20+08:00"))
    set_time("14:20")
    click(p,"mode:user");click(p,"new-book")
    assert date_text(p)==tomorrow
    field(p,"date").fill(day)
    morning=p.locator('#sheet [data-act="pick-time:09:00"]')
    later=p.locator('#sheet [data-act="pick-time:15:00"]')
    expect(morning).to_be_disabled()
    expect(later).to_be_enabled()
    field(p,"time").fill("14:19")
    expect(p.locator("#availability")).to_contain_text("时段已过")
    field(p,"contact").check();save(p)
    expect(p.locator("#form-error")).to_contain_text("时段已过")
    click(p,"pick-time:15:00")
    set_time("15:01")
    save(p)
    expect(later).to_be_disabled()
    expect(p.locator("#form-error")).to_contain_text("时段已过")
    assert len(snapshot(p)["bookings"])==20
    set_time("17:01")
    field(p,"time").fill("")
    expect(p.locator("#availability")).to_contain_text("常用时段已过")
    field(p,"date").fill(tomorrow)
    expect(morning).to_be_enabled()
    click(p,"pick-time:09:00");save(p)
    assert snapshot(p)["bookings"][-1]["intent"]==tomorrow+" 09:00"
    assert subject(p)=="预约详情"
def followup_flow(ctx,p):
    import datetime
    p.locator(".stats").wait_for()
    p.clock.set_fixed_time(datetime.datetime.fromisoformat(snapshot(p)["seedDate"]+"T08:15:00+08:00"))
    click(p,"new-book");click(p,"pick-time:09:00")
    assert "已有预约" in p.locator("#availability").inner_text()
    expect(p.locator('#sheet [data-act="pick-time:09:00"]')).to_have_class("busy")
    click(p,"choose-therapist:吴雨桐")
    assert field(p,"therapist").input_value()=="吴雨桐"
    assert not p.locator("#availability").is_visible()
    save(p);id=snapshot(p)["bookings"][-1]["id"]
    click(p,"cross-user:"+id);click(p,"reschedule:"+id)
    click(p,"pick-time:14:30")
    assert "你已有预约" in p.locator("#availability").inner_text()
    click(p,"pick-time:11:30");save(p)
    click(p,"cross-admin:"+id);click(p,"confirm:"+id);save(p)
    p.locator("#sheet summary").click()
    assert p.locator("#sheet .activity-log li").count()==3
    trail=p.locator("#sheet .activity-log").inner_text()
    assert "09:00" in trail and "11:30" in trail and "吴雨桐" in trail
    snap(p,"timeline")
    click(p,"cross-user:"+id);click(p,"cancel:"+id);save(p)
    click(p,"mode:admin");click(p,"notifications")
    msg=p.locator('#sheet [data-act^="message:admin-cancel"]')
    expect(msg).to_contain_text(id)
    msg.click()
    assert "已取消" in p.locator("#sheet").inner_text()
    click(p,"close");click(p,"notifications")
    assert not p.locator('#sheet [data-act^="message:admin-cancel"] .unread').count()
    click(p,"close");click(p,"mode:user")
    click(p,"tech");save(p);click(p,"close")
    for reason in ["训练中感到不适","训练结束后感到不适"]:
        click(p,"discomfort")
        p.locator(f'#sheet input[value="{reason}"]').check()
        save(p);click(p,"close")
    click(p,"nav:mine");click(p,"reports")
    assert p.locator("#sheet .reports li").count()==3
    assert "R-1" not in p.locator("#sheet").inner_text()
    click(p,"close");click(p,"mode:admin");click(p,"nav:users");click(p,"user:u-a")
    assert not p.locator("#sheet .drawer").count()
    click(p,"review:u-a");click(p,"switch-pro:u-a")
    for id in ["R-3","R-4"]:expect(p.locator("#sheet")).to_contain_text(id)
    p.locator("#sheet summary").click()
    assert p.locator("#sheet .response-list>div").count()==5
    approve(p)
    click(p,"nav:users");click(p,"user:u-a");p.locator("#sheet summary").first.click()
    expect(p.locator("#sheet")).to_contain_text("有效日 / 应练日")
    click(p,"close");click(p,"mode:user");click(p,"notifications")
    p.locator('#sheet [data-act^="message:user-u-a-"]').first.click()
    assert subject(p)=="反馈记录"
    assert p.locator("#sheet .reports li").filter(has_text="已复核").count()==2
    assert p.locator("#sheet .reports li").filter(has_text="待处理").count()==1
    snap(p,"reports")
    click(p,"close");click(p,"nav:mine");click(p,"consent");click(p,"withdraw");save(p)
    click(p,"mode:admin");click(p,"nav:users");click(p,"user:u-a")
    assert "有效训练日" not in p.locator("#sheet").inner_text()
    assert not p.locator("#sheet .drawer").count()
def safety_flow(ctx,p):
    click(p,"mode:user");click(p,"tech");save(p)
    assert subject(p)=="已提交" and not person(p)["pause"]
    techid=snapshot(p)["reports"][0]["id"]
    click(p,"close")
    click(p,"course:breath");click(p,"play:breath")
    p.wait_for_function("()=>document.querySelector('#audio')?.currentTime>.25")
    click(p,"discomfort")
    assert not p.locator("#audio").count()
    save(p);assert subject(p)=="训练已暂停" and person(p)["pause"]
    click(p,"close")
    assert not p.locator('[data-act^="course:"]').count()
    click(p,"ai")
    assert not p.locator("button[type=submit]").count()
    click(p,"close")
    click(p,"safety");click(p,"cross-review:u-a")
    assert not p.locator('[name="signed"]').count()
    assert "训练中感到不适" not in p.locator("#sheet").inner_text()
    click(p,"switch-pro:u-a")
    assert "训练中感到不适" in p.locator("#sheet").inner_text()
    field(p,"signed").check()
    save(p)
    assert person(p)["pause"]
    click(p,"review:u-a")
    snap(p,"review")
    approve(p)
    assert not person(p)["pause"]
    choose(p,"desk")
    assert p.locator('[data-act="nav:reviews"]').count()==0
    assert "身体不适" not in p.locator("#page").inner_text()
    click(p,"review-filter:tech")
    click(p,"tech-view:"+techid);save(p)
    assert snapshot(p)["reports"][-2]["status"]=="已处理"
    click(p,"nav:users");click(p,"user:u-a")
    assert "居家训练" not in p.locator("#sheet").inner_text()
    click(p,"close");choose(p,"u-b")
    assert not p.locator('[data-act^="course:"]').count()
    click(p,"safety");click(p,"cross-review:u-b");approve(p)
    assert person(p,"u-b")["approved"]
    click(p,"mode:user");assert p.locator('[data-act="course:breath"]').count()>0
    click(p,"nav:mine");click(p,"consent");click(p,"withdraw");save(p)
    assert not person(p,"u-b")["consent"] and not person(p,"u-b")["approved"]
    click(p,"nav:today");assert not p.locator('[data-act^="course:"]').count()
def signoff_flow(ctx,p):
    click(p,"nav:reviews");click(p,"review:u-c");click(p,"switch-pro:u-c")
    private="虚构的仅专业界面备注 <em>演示</em>"
    field(p,"signed").check()
    field(p,"memo").fill(private)
    expect(field(p,"signed")).not_to_be_checked()
    expect(p.locator("#form-error")).to_contain_text("重新确认")
    field(p,"signed").check();save(p)
    assert person(p,"u-c")["pause"]
    click(p,"review:u-c")
    p.locator(".signoffs summary").click()
    expect(p.locator(".signoffs")).to_contain_text("继续暂缓")
    expect(p.locator(".signoff-note")).to_have_text(private)
    assert not p.locator(".signoff-note em").count()
    approve(p)
    assert not person(p,"u-c")["pause"]
    assert private not in str(snapshot(p)["audit"])
    p.reload(wait_until="load")
    click(p,"nav:users");click(p,"user:u-c")
    p.locator(".signoffs summary").click()
    expect(p.locator(".signoffs li")).to_have_count(2)
    expect(p.locator(".signoffs li").first).to_contain_text("已完成复核")
    expect(p.locator(".signoff-note")).to_have_text(private)
    snap(p,"professional-signoff")
    click(p,"close")
    for role in ["admin","desk"]:
        choose(p,role);click(p,"nav:users");click(p,"user:u-c")
        assert not p.locator(".signoffs").count()
        assert private not in p.locator("#sheet").text_content()
        click(p,"close")
    choose(p,"u-c");click(p,"safety")
    p.locator(".signoffs summary").click()
    expect(p.locator(".signoffs li")).to_have_count(2)
    assert private not in p.locator("#sheet").text_content()
    assert not p.locator(".signoff-note").count()
    click(p,"close");click(p,"nav:mine");click(p,"consent");click(p,"withdraw");save(p)
    assert not person(p,"u-c")["consent"]
    if p.locator("#sheet[open]").count():click(p,"close")
    choose(p,"pro");click(p,"nav:users");click(p,"user:u-c")
    assert not p.locator(".signoffs").count()
    assert private not in p.locator("#sheet").text_content()

def intake_flow(ctx,p):
    click(p,"nav:users");click(p,"add-user")
    # Treat a name containing markup as plain text everywhere.
    nickname='代号 <rui> & 测试'
    field(p,"name").fill(nickname)
    save(p);uid=snapshot(p)["users"][-1]["id"]
    assert nickname in p.locator("#sheet").inner_text()
    assert not p.locator("rui").count()
    click(p,"as-patient:"+uid)
    assert not p.locator('[data-act^="course:"]').count()
    click(p,"safety");click(p,"intake")
    field(p,"period").select_option("6–12 个月");save(p)
    field(p,"consent").check();save(p)
    for i in range(5):
        p.locator('input[name="q%d"][value="%s"]'%(i,"y" if i==2 else "n")).check()
    save(p)
    assert "待核实" in p.locator("#sheet").inner_text()
    click(p,"intake-back:3")
    assert p.locator("input[name=q2]:checked").input_value()=="y"
    save(p);save(p)
    assert person(p,uid)["requested"] and not person(p,uid)["approved"]
    click(p,"cross-review:"+uid);click(p,"switch-pro:"+uid)
    assert not p.locator("#sheet input[name=signed]").count()
    click(p,"close");click(p,"mode:user")
    click(p,"safety");click(p,"intake");save(p);save(p)
    p.locator("input[name=q2][value=n]").check();save(p);save(p)
    click(p,"cross-review:"+uid)
    approve(p)
    assert person(p,uid)["approved"] and not person(p,uid)["pause"]
    p.reload()
    click(p,"mode:user");assert nickname in p.locator(".dateline").inner_text()
def plan_flow(ctx,p):
    click(p,"mode:user")
    start=person(p)
    click(p,"ai")
    for el in field(p,"slot").all():el.uncheck()
    save(p)
    assert "请选择" in p.locator("#form-error").inner_text()
    p.locator("input[value=am]").check()
    field(p,"minutes").select_option("15");save(p)
    assert not p.locator("#sheet button[type=submit]").count()
    click(p,"ai-again:am|15")
    p.locator("input[value=pm]").check()
    field(p,"minutes").select_option("30");save(p);save(p)
    assert len(person(p)["plans"][-1]["blocks"])==2
    click(p,"ai")
    field(p,"minutes").select_option("45");save(p);save(p)
    click(p,"nav:plan")
    assert p.locator(".plan-day").count()==7
    assert "休息日" in p.locator(".week-plan").inner_text()
    assert person(p)["daily"]==start["daily"]
    assert "v1.2" in p.locator("#page").inner_text()
    click(p,"weekly-review")
    assert "应练日完成" in p.locator("#sheet").inner_text()
    snap(p,"review-week")
    click(p,"close")
    click(p,"plan-item:2")
    assert "每次可用时间" in p.locator("#sheet").inner_text()
    click(p,"close")
    click(p,"nav:records")
    assert p.locator(".month-grid button.now").count()==1
    click(p,"month:-1");click(p,"month:1")
    p.locator(".month-grid button.now").click()
    assert "训练详情" in subject(p)
def audio_flow(ctx,p):
    click(p,"mode:user")
    initial=len(person(p)["effective"])
    click(p,"course:breath");click(p,"play:breath")
    p.wait_for_function("()=>document.querySelector('#audio')?.currentTime>.2")
    click(p,"audio-mute")
    assert p.locator("#audio").evaluate("a=>a.muted && !a.paused")
    expect(p.locator('[data-act="audio-mute"]')).to_have_attribute("aria-pressed","true")
    expect(p.locator("#state-text")).to_contain_text("已静音")
    click(p,"audio-mute");click(p,"toggle-play")
    assert p.locator("#audio").evaluate("a=>!a.muted&&a.paused")
    click(p,"seek:15");click(p,"seek:15");click(p,"seek:-15")
    assert 15<=p.locator("#audio").evaluate("el=>el.currentTime")<18
    p.locator("#scrub").evaluate("el=>{el.value=181;el.dispatchEvent(new Event('input'))}")
    p.wait_for_function("()=>document.querySelector('#elapsed').textContent==='03:01'")
    click(p,"close")
    assert 180<=person(p)["history"][-1]["at"]<182
    click(p,"course:breath");assert "03:01" in p.locator("#sheet").inner_text()
    click(p,"play:breath")
    p.wait_for_function("()=>document.getElementById('audio').currentTime>181")
    for idx,key in enumerate(["breath","slow5"]):
        if idx:
            click(p,"course:"+key);click(p,"play:"+key)
            p.wait_for_function("()=>document.querySelector('#audio')?.currentTime>.1")
        p.locator("#audio").evaluate("el=>{el.currentTime=el.duration-.4}")
        p.get_by_text("本次训练完成",exact=True).wait_for()
        click(p,"feedback:"+key+"|刚好")
        assert len(person(p)["effective"])==initial+idx
    assert p.locator(".patient-hero h2").inner_text()=="今日训练已完成"
    click(p,"nav:records")
    assert len(person(p)["feedback"])==2
def recover_audio(ctx,p):
    p.add_init_script("""window.addEventListener("pagehide",e=>{
        if(sessionStorage.getItem("simulateDropOnce")){
            sessionStorage.removeItem("simulateDropOnce")
            e.stopImmediatePropagation()
        }
    },true)""")
    p.reload(wait_until="load")
    click(p,"mode:user")
    before=person(p)
    click(p,"course:breath");click(p,"play:breath")
    p.wait_for_function("()=>document.querySelector('#audio')?.currentTime>.1")
    p.locator("#audio").evaluate("a=>{a.currentTime=133;a.pause()}")
    p.wait_for_function("()=>JSON.parse(sessionStorage.getItem('rui-playback-position-v1'))?.at>=133")
    assert person(p)["effective"]==before["effective"] and person(p)["history"]==before["history"]
    # Emulate a tab discard without the usual orderly pagehide cleanup.
    p.evaluate("sessionStorage.setItem('simulateDropOnce','yes')")
    p.reload(wait_until="load")
    expect(p.locator(".patient-hero")).to_contain_text("继续跟练")
    assert person(p)["history"]==before["history"]
    click(p,"course:breath")
    expect(p.locator("#sheet")).to_contain_text("02:13")
    click(p,"close");click(p,"course:slow5")
    assert not p.locator('[data-act="restart:slow5"]').count()
    click(p,"close");choose(p,"u-d");click(p,"course:breath")
    assert not p.locator('[data-act="restart:breath"]').count()
    click(p,"close");choose(p,"u-a");click(p,"course:breath");click(p,"play:breath")
    p.wait_for_function("()=>document.querySelector('#audio')?.currentTime>133.05")
    click(p,"close")
    assert len(person(p)["history"])==len(before["history"])+1
    assert not person(p)["history"][-1]["complete"]
    assert p.evaluate("sessionStorage.getItem('rui-playback-position-v1')") is None
    click(p,"about");click(p,"reset");save(p)
    click(p,"mode:user")
    expect(p.locator(".patient-hero")).to_contain_text("开始跟练")
def player_failures(ctx,p):
    # Simulate a missing recording, then let the user retry on the same sheet.
    if BASE.startswith("file:///"):return
    p.route("**/media/breath-guided-3.mp3",lambda r:r.fulfill(status=200,content_type="audio/mpeg",body=b""))
    click(p,"mode:user")
    before=len(person(p)["history"])
    click(p,"course:breath");click(p,"play:breath")
    expect(p.locator("#state-text")).to_contain_text("重试")
    assert not person(p)["pause"]
    assert len(person(p)["history"])==before
    p.unroute("**/media/breath-guided-3.mp3")
    click(p,"toggle-play")
    p.wait_for_function("()=>document.querySelector('#audio')?.currentTime>.1")
    click(p,"toggle-play")
    for time,phase in ((21,"吸气"),(28,"呼气"),(0,"准备")):
        p.locator("#scrub").evaluate("(el,t)=>{el.value=t;el.dispatchEvent(new Event('input'))}",time)
        expect(p.locator("#phase")).to_have_text(phase)
    assert not person(p)["pause"]
    click(p,"close")
    assert len(person(p)["history"])==before
    p.route("**/media/assessment.mp4",lambda r:r.fulfill(status=200,content_type="video/mp4",body=b""))
    click(p,"nav:library");click(p,"story:assessment-video")
    expect(p.locator("#video-error")).to_contain_text("重试")
    p.unroute("**/media/assessment.mp4")
    click(p,"clip-retry")
    p.wait_for_function("()=>document.querySelector('#clip').duration>18")
    assert not p.locator("#video-error").is_visible()
def midnight(ctx,p):
    import datetime
    start=datetime.datetime.fromisoformat("2026-12-13T23:59:50+08:00")
    p.clock.set_fixed_time(start)
    p.reload(wait_until="load")
    click(p,"about");click(p,"reset");save(p)
    click(p,"mode:user")
    expected=len(person(p)["history"])
    click(p,"course:breath");click(p,"play:breath")
    p.wait_for_function("()=>document.querySelector('#audio')?.currentTime>.1")
    p.clock.set_fixed_time(start+datetime.timedelta(seconds=20))
    p.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
    expect(p.locator("#audio")).to_have_count(0)
    assert len(person(p)["history"])==expected
    assert "12月14日" in p.locator(".dateline").inner_text()
def library_flow(ctx,p):
    click(p,"nav:library");click(p,"library-type:视频")
    cards=p.locator('.story[data-act^="story:"]')
    ids=[x.get_attribute("data-act").split(":")[1] for x in cards.all()]
    assert len(ids)==4
    click(p,"publish:"+ids[0]);save(p)
    click(p,"mode:user");click(p,"nav:library")
    assert not p.locator('[data-act="story:'+ids[0]+'"]').count()
    click(p,"mode:admin");click(p,"nav:library")
    click(p,"publish:"+ids[0]);save(p)
    click(p,"mode:user");click(p,"nav:library")
    for i,item in enumerate(ids):
        click(p,"story:"+item)
        v=p.locator("#clip")
        p.wait_for_function("()=>document.querySelector('#clip').readyState>=1")
        dur=v.evaluate("v=>v.duration")
        assert dur>4
        print("播放",item,round(dur,2),"秒")
        v.evaluate("async v=>{await v.play();v.currentTime=4;}")
        p.wait_for_function("()=>document.querySelector('#clip').currentTime>4.12")
        v.evaluate("v=>v.pause()")
        v.screenshot(path=OUT/("clip-"+str(i)+".png"))
        if item=="assessment-video":
            assert abs(dur-19)<.1
            assert v.evaluate("v=>v.videoWidth")>=1200
            for moment in [1,5,10,15]:
                v.evaluate("async(v,t)=>{v.controls=false;await new Promise(ok=>{v.addEventListener('seeked',ok,{once:true});v.currentTime=t})}",moment)
                p.wait_for_timeout(110)
                v.screenshot(path=OUT/("arrival-"+str(moment)+".png"))
        click(p,"close")
        assert person(p)["viewed"][item]>=4
    click(p,"library-type:继续观看")
    assert p.locator("#stories .content-item").count()==4
    p.locator("#library-query").fill("腰背")
    assert p.locator("#stories .content-item").count()==1
    p.locator("#library-query").fill("没有匹配的主题")
    expect(p.locator("#stories")).to_contain_text("未找到相关科普")
    p.locator("#library-query").fill("")
    click(p,"story:assessment-video")
    p.wait_for_function("()=>document.querySelector('#clip').currentTime>=14")
    click(p,"clip-replay")
    p.wait_for_function("()=>document.querySelector('#clip').currentTime<1&&document.querySelector('#clip').currentTime>.05")
    p.locator("#clip").evaluate("v=>{v.currentTime=v.duration-.24}")
    expect(p.locator("#clip-state")).to_contain_text("已看完")
    click(p,"close")
    assert p.locator("#stories .content-item").count()==3
    click(p,"library-type:全部")
    expect(p.locator('[data-act="story:assessment-video"]')).to_contain_text("已看完")
    click(p,"story:"+ids[0]);p.wait_for_function("()=>document.querySelector('#clip').currentTime>=4")
    click(p,"from-story:"+ids[0])
    click(p,"pick-time:14:30");field(p,"contact").check();save(p)
    assert snapshot(p)["bookings"][-1]["source"]=="科普预约"
    expect(p.locator("#sheet")).to_contain_text("来源内容")
    click(p,"close");click(p,"nav:library");click(p,"library-type:图文")
    assert p.locator(".story").count()==2
    click(p,"story:home-article");assert p.locator(".reading").is_visible()
def campaign_flow(ctx,p):
    click(p,"nav:campaign");click(p,"campaign-edit")
    field(p,"threshold").fill("6");field(p,"validDays").fill("3");save(p)
    click(p,"mode:user");click(p,"nav:visits")
    click(p,"checkin");assert len(person(p)["checkins"])==6
    click(p,"hold");expiry=person(p)["claim"]["expires"]
    click(p,"mode:admin");click(p,"nav:campaign");click(p,"campaign-edit")
    field(p,"project").fill("不同的测试活动");field(p,"validDays").fill("99");save(p)
    click(p,"mode:user");click(p,"nav:visits")
    id=start_book(p,"15:00","redeem")
    assert visit(p,id)["project"]=="到店康复评估体验" and visit(p,id)["expiry"]==expiry
    click(p,"cancel:"+id);save(p)
    assert person(p)["claim"]["booking"] is None and person(p)["claim"]["expires"]==expiry
    click(p,"about");click(p,"reset");save(p)
    assert snapshot(p)["revision"]==0 and not person(p)["claim"]
    click(p,"about");click(p,"walkthrough");click(p,"walk:campaign")
    click(p,"hold")
    assert person(p,"u-d")["claim"] is not None and not person(p)["claim"]
    # A one-day entitlement must never default to tomorrow, beyond its expiry.
    click(p,"about");click(p,"reset");save(p)
    click(p,"nav:campaign");click(p,"campaign-edit")
    field(p,"validDays").fill("1");save(p)
    click(p,"about");click(p,"walkthrough");click(p,"walk:campaign")
    click(p,"hold");click(p,"redeem")
    last=person(p,"u-d")["claim"]["expires"]
    assert date_text(p)==last==snapshot(p)["seedDate"]
    assert field(p,"date").get_attribute("min")==field(p,"date").get_attribute("max")==last
def two_tabs(ctx,p):
    second=ctx.new_page()
    second.on("pageerror",lambda err:errors.append(str(err)))
    second.goto(BASE+"#user/today",wait_until="domcontentloaded")
    id=start_book(second)
    p.wait_for_function('()=>JSON.parse(localStorage.getItem("rui-pair-demo-v1")).bookings.length===21')
    expect(p.locator(".stats strong").nth(2)).to_have_text("5")
    click(p,"book-filter:pending");click(p,"booking:"+id);click(p,"confirm:"+id);save(p)
    expect(second.locator("#sheet")).to_be_visible()
    expect(second.locator("#sheet .chip").last).to_have_text("已确认")
    assert visit(second,id)["status"]=="已确认"
    click(second,"close")
    click(second,"nav:today");click(second,"course:breath");click(second,"play:breath")
    second.wait_for_function("()=>document.querySelector('#audio')?.currentTime>.2")
    click(p,"close")
    click(p,"nav:library");click(p,"publish:assessment-article");save(p)
    second.wait_for_timeout(120)
    assert second.locator("#audio").evaluate("a=>!a.paused")
    click(p,"mode:user")
    click(p,"discomfort");save(p)
    expect(second.locator("#audio")).to_have_count(0)
    assert person(second)["pause"]
    expect(second.locator('[data-act="course:breath"]')).to_have_count(0)
    second.close()
def concurrent_forms(ctx,p):
    patient=ctx.new_page()
    patient.on("pageerror",lambda error:errors.append(str(error)))
    patient.goto(BASE+"#user/today",wait_until="load")
    click(patient,"new-book");click(patient,"pick-time:13:30")
    field(patient,"contact").check()
    wanted=field(patient,"date").input_value()
    click(p,"notifications");click(p,"mark-read");click(p,"close")
    expect(field(patient,"contact")).to_be_checked()
    click(p,"new-book");field(p,"date").fill(wanted);click(p,"pick-time:13:30");save(p)
    expect(patient.locator("#availability")).to_contain_text("你已有预约")
    expect(field(patient,"contact")).to_be_checked()
    expect(field(patient,"time")).to_have_value("13:30")
    click(patient,"pick-time:16:00");save(patient)
    id=snapshot(patient)["bookings"][-1]["id"]
    click(p,"close");click(p,"book-filter:pending");click(p,"booking:"+id);click(p,"confirm:"+id)
    click(patient,"cancel:"+id);save(patient)
    expect(p.locator("#sheet-title")).to_have_text("预约详情")
    expect(p.locator("#sheet .chip").first).to_have_text("已取消")
    assert not p.locator("#sheet [type=submit]").count()
    click(p,"close")
    click(patient,"nav:today");click(patient,"discomfort");save(patient);click(patient,"close")
    click(p,"nav:reviews");click(p,"review:u-a");click(p,"switch-pro:u-a")
    field(p,"signed").check()
    field(p,"decision").select_option("continue")
    expect(field(p,"signed")).not_to_be_checked()
    field(p,"signed").check()
    click(patient,"tech");save(patient);click(patient,"close")
    expect(field(p,"signed")).to_be_checked()
    click(patient,"discomfort");save(patient);click(patient,"close")
    expect(p.locator("#sheet")).not_to_be_visible()
    assert person(p)["pause"]
    click(p,"review:u-a")
    expect(field(p,"signed")).not_to_be_checked()
    assert "R-4" in p.locator("#sheet").inner_text()
    approve(p)
    expect(patient.locator('[data-act="course:breath"]').first).to_be_visible()
    click(p,"nav:library")
    assert not p.locator('[data-act^="publish:"]').count()
    choose(p,"admin");click(p,"nav:library")
    click(patient,"nav:library");click(patient,"story:assessment-video")
    click(p,"publish:assessment-video");save(p)
    expect(patient.locator("#sheet")).not_to_be_visible()
    assert not patient.locator('[data-act="story:assessment-video"]').count()
    patient.close()
def mobile_flow(ctx,p):
    p.set_viewport_size({"width":375,"height":812})
    click(p,"mode:user")
    id=start_book(p)
    click(p,"cross-admin:"+id);click(p,"confirm:"+id);save(p)
    click(p,"cross-user:"+id);click(p,"close")
    assert p.locator("#dock").is_visible()
    click(p,"nav:mine");click(p,"nav:records")
    click(p,"nav:today");click(p,"course:breath");click(p,"play:breath")
    p.wait_for_function("()=>document.querySelector('#audio')?.currentTime>.15")
    click(p,"tech");save(p)
    assert not person(p)["pause"]
    click(p,"close");click(p,"mode:admin")
    click(p,"more");click(p,"nav:apps")
    p.locator("#app-query").fill("库存")
    click(p,"module:0:库存管理")
    frame=p.frame_locator("#module-frame")
    expect(frame.locator("#main .module-page")).to_be_visible()
    snap(p,"mobile-stock")
def resilience(ctx,p):
    click(p,"book-filter:pending")
    p.evaluate('''()=>{
      window.__save=Storage.prototype.setItem;
      Storage.prototype.setItem=function(){throw new DOMException("Full", "QuotaExceededError")};
    }''')
    b=snapshot(p)["bookings"][6]
    click(p,"booking:"+b["id"]);click(p,"confirm:"+b["id"]);save(p)
    assert "未能保存" in p.locator("#form-error").inner_text()
    assert visit(p,b["id"])["status"]=="待确认"
    p.evaluate('()=>{ Storage.prototype.setItem=window.__save; }')
    save(p);assert visit(p,b["id"])["status"]=="已确认"
    p.evaluate('localStorage.setItem("rui-pair-demo-v1","{broken")')
    p.reload(wait_until="load")
    assert p.locator("#storage-warning").is_visible()
    click(p,"about");click(p,"reset");save(p)
    assert snapshot(p)["revision"]==0
def memory_only(ctx,p):
    p.add_init_script("""Object.defineProperty(window, "localStorage", {get(){throw new DOMException("Blocked","SecurityError")}})""")
    p.reload(wait_until="load")
    expect(p.locator("#storage-warning")).to_contain_text("刷新后改动会丢失")
    click(p,"mode:user");click(p,"new-book")
    click(p,"pick-time:14:00");field(p,"contact").check();save(p)
    assert "待确认" in p.locator("#sheet").inner_text()
    click(p,"close");click(p,"mode:admin")
    assert p.locator(".stats strong").nth(2).inner_text()=="5"
    p.reload(wait_until="load")
    assert p.locator(".stats strong").nth(2).inner_text()=="4"
def check_billing(ctx,p,outer,staff,client):
    expect(staff.locator("#sheet-title")).to_have_text("预约详情")
    expect(client.locator("#sheet-title")).to_have_text("预约详情")
    expect(client.locator("#sheet")).to_contain_text("AP-1008")
    click(staff,"arrive:AP-1008")
    expect(client.locator("#sheet .chip")).to_have_text("已到店")
    expect(outer.locator("#hint")).to_contain_text("已到店")
    assert not client.locator('[data-act^="checkout-visit:"]').count()
    click(staff,"checkout-visit:AP-1008")
    f=staff.frame_locator("#module-frame")
    expect(f.locator(".arrival-checkout")).to_contain_text("AP-1008")
    expect(outer.locator("#hint")).to_contain_text("演示单价")
    f.locator('[data-action="cashier-add"]').click()
    expect(f.locator('input[name="品项名称"]')).to_have_value("骨盆矫正")
    f.locator('input[name="price"]').fill("31.28")
    f.locator("#dialog button[type=submit]").click()
    f.locator('[data-action="cashier-checkout"]').click()
    f.locator("#dialog button[type=submit]").click()
    expect(outer.locator("#hint")).to_contain_text("演示订单")
    expect(f.locator(".arrival-checkout")).to_contain_text("31.28")
    snap(p,"paired-billing")
    f.locator('[data-action="module-order:AP-1008"]').click()
    f.locator('[data-action^="module-transition:"]').click()
    expect(f.locator("#dialog")).to_contain_text("31.28")
    f.locator("#dialog button[type=submit]").click()
    expect(outer.locator("#hint")).to_contain_text("订单已审核")
    f.locator('[data-action="module-visit:AP-1008"]').click()
    expect(staff.locator("#sheet")).to_contain_text("已审核")
    expect(client.locator("#sheet")).not_to_contain_text("31.28")
    assert not client.locator('[data-act^="order-visit"]').count()
    outer.locator("#scenario").select_option("home")
    outer.locator("#scenario").select_option("billing")
    expect(outer.locator("#hint")).to_contain_text("订单已审核")
    expect(staff.locator('[data-act="order-visit:AP-1008"]')).to_be_visible()
    assert not staff.locator('[data-act="checkout-visit:AP-1008"]').count()
def billing_pair(ctx,p):
    if BASE.endswith("rui-demo.html"):
        p.goto(BASE,wait_until="load")
        outer=p.frame_locator("#offline-pair")
        outer.locator("#scenario").select_option("billing")
    else:
        p.goto(urljoin(BASE,"pair.html#billing"),wait_until="load")
        outer=p
    staff=p.frame(name="rui-demo-admin")
    client=p.frame(name="rui-demo-user")
    check_billing(ctx,p,outer,staff,client)
def portable_pair(ctx,p):
    outer=p.frame_locator("#offline-pair")
    expect(outer.locator("#scenario")).to_have_value("home")
    outer.locator("#scenario").select_option("booking")
    staff=p.frame(name="rui-demo-admin");client=p.frame(name="rui-demo-user")
    expect(client.locator("#sheet-title")).to_have_text("预约到店")
    assert not outer.locator("#warning").is_visible()
    click(client,"pick-time:16:30");field(client,"contact").check();save(client)
    id=snapshot(client)["bookings"][-1]["id"]
    expect(staff.locator('[data-act="booking:'+id+'"]')).to_be_visible()
    click(client,"cross-admin:"+id)
    expect(staff.locator("#sheet-title")).to_have_text("预约详情")
    click(staff,"confirm:"+id);save(staff)
    expect(client.locator("#sheet .chip")).to_have_text("已确认")
    snap(p,"offline-pair-confirmed")
    outer.locator("#scenario").select_option("content")
    click(client,"story:assessment-video")
    client.wait_for_function("()=>document.querySelector('#clip')?.duration>18")
    assert client.locator("#clip").evaluate("el=>el.src.startsWith('blob:')")
    click(client,"close")
    outer.locator("#scenario").select_option("training")
    expect(client.locator("#sheet-title")).to_have_text("AI 安排")
    click(client,"close");click(client,"course:breath");click(client,"play:breath")
    client.wait_for_function("()=>document.querySelector('#audio')?.currentTime>.1")
    assert client.locator("#audio").evaluate("el=>el.src.startsWith('blob:')")
    click(client,"close")
    outer.locator("#exit").click()
    expect(p.locator("#offline-pair")).to_have_count(0)
    assert visit(p,id)["status"]=="已确认"
    expect(p.locator("#page")).to_have_attribute("data-page","today")
    click(p,"about");click(p,"offline-pair")
    expect(outer.locator("#scenario")).to_be_visible()
    p.set_viewport_size({"width":390,"height":844})
    outer.locator('[data-switch=user]').click()
    expect(outer.locator("#user-window")).to_be_visible()
    outer.locator("#exit").click()
    expect(p.locator("#offline-pair")).to_have_count(0)
def guided_pair(ctx,p):
    p.goto(urljoin(BASE,"pair.html#intake"),wait_until="load")
    staff=p.frame(name="rui-demo-admin");client=p.frame(name="rui-demo-user")
    for view in (staff,client):assert view is not None
    expect(p.locator("#scenario")).to_have_value("intake")
    expect(client.locator("#sheet-title")).to_have_text("安全建档")
    expect(client.locator("#sheet")).to_contain_text("周知晴")
    for _ in range(4):save(client)
    expect(p.locator("#hint")).to_contain_text("建档已提交")
    click(client,"cross-review:u-b")
    expect(staff.locator("#sheet-title")).to_have_text("方案审核")
    approve(staff)
    expect(p.locator("#hint")).to_contain_text("已通过演示审核")
    expect(client.locator('[data-act="course:breath"]').first).to_be_visible()
    p.locator("#scenario").select_option("training")
    expect(staff.locator("#sheet")).to_contain_text("今日完成")
    expect(client.locator("#sheet-title")).to_have_text("AI 安排")
    save(client);save(client)
    expect(staff.locator("#sheet")).to_contain_text("08:00、20:30")
    expect(p.locator("#hint")).to_contain_text("安排已采用")
    click(client,"course:breath");click(client,"play:breath")
    client.wait_for_function("()=>document.querySelector('#audio')?.currentTime>.1")
    client.locator("#audio").evaluate("el=>{el.currentTime=el.duration-.3}")
    expect(client.locator("#sheet-title")).to_have_text("本次训练完成")
    expect(staff.locator("#sheet")).to_contain_text("1 / 2 节")
    click(client,"feedback:breath|刚好")
    expect(staff.locator("#sheet")).to_contain_text("刚好")
    expect(p.locator("#hint")).to_contain_text("已记录感受")
    snap(p,"pair-training")
    p.reload(wait_until="load")
    expect(p.locator("#scenario")).to_have_value("training")
    client=p.frame(name="rui-demo-user")
    expect(client.locator("#sheet-title")).to_have_text("AI 安排")
    for width in [320,375,390,540,740,768,1024,1040,1119,1280]:
        p.set_viewport_size({"width":width,"height":840})
        assert p.locator("header").evaluate("h=>h.scrollWidth<=h.clientWidth+1"),width
        assert p.locator("#hint").is_visible()
        if width in (320,390):snap(p,"pair-guided-"+str(width))
    p.set_viewport_size({"width":390,"height":820})
    p.locator("#scenario").select_option("booking")
    expect(client.locator("#sheet-title")).to_have_text("预约到店")
    click(client,"pick-time:15:00");field(client,"contact").check();save(client)
    expect(p.locator("#hint")).to_contain_text("意向已提交")
    id=snapshot(client)["bookings"][-1]["id"]
    click(client,"cross-admin:"+id)
    staff=p.frame(name="rui-demo-admin")
    expect(staff.locator("#sheet-title")).to_have_text("预约详情")
    click(staff,"confirm:"+id);save(staff)
    expect(p.locator("#hint")).to_contain_text("时间已确认")
    p.locator('[data-switch=user]').click()
    expect(client.locator("#sheet .chip")).to_have_text("已确认")
def pair_flow(ctx,p):
    click(p,"about")
    p.locator(".pair-link").click()
    p.wait_for_url(urljoin(BASE,"pair.html"))
    p.wait_for_load_state("load")
    staff=p.frame(name="rui-demo-admin");client=p.frame(name="rui-demo-user")
    expect(staff.locator("#page")).to_have_attribute("data-page","home")
    expect(client.locator("#page")).to_have_attribute("data-page","today")
    assert not p.locator("#warning").is_visible()
    for width,height in [(1680,990),(1440,944),(1280,820),(1110,814),(390,844)]:
        p.set_viewport_size({"width":width,"height":height})
        if width<1040:
            p.locator("[data-switch=user]").click()
            assert not p.locator("#admin-window").is_visible()
        p.wait_for_timeout(130)
        snap(p,"pair-"+str(width))
    p.set_viewport_size({"width":1440,"height":940})
    p.locator("#scenario").select_option("booking")
    expect(client.locator("#sheet-title")).to_have_text("预约到店")
    click(client,"pick-time:14:00");field(client,"contact").check();save(client)
    id=snapshot(client)["bookings"][-1]["id"]
    expect(staff.locator('[data-act="booking:'+id+'"]')).to_be_visible()
    click(client,"cross-admin:"+id)
    expect(staff.locator("#sheet-title")).to_have_text("预约详情")
    click(staff,"confirm:"+id);save(staff)
    expect(client.locator("#sheet .chip")).to_have_text("已确认")
    assert visit(client,id)["status"]=="已确认"
    snap(p,"pair-confirmed")
    p.locator("#scenario").select_option("review")
    expect(client.locator("#sheet-title")).to_have_text("上报身体不适")
    save(client)
    expect(staff.locator('[data-act="review:u-a"]')).to_be_visible()
    click(client,"cross-review:u-a")
    expect(staff.locator("#sheet-title")).to_have_text("不适复核")
    approve(staff)
    expect(client.locator('[data-act="course:breath"]').first).to_be_visible()
    assert not person(client)["pause"]
    p.locator("#scenario").select_option("content")
    expect(client.locator(".content-item")).to_have_count(6)
    click(staff,"publish:assessment-article");save(staff)
    expect(client.locator(".content-item")).to_have_count(5)
    p.locator("#scenario").select_option("campaign")
    expect(client.locator('[data-act="hold"]')).to_be_visible()
    click(client,"hold")
    expect(staff.locator('[data-act="user:u-d"]')).to_be_visible()
    p.locator("#scenario").select_option("home")
    expect(staff.locator("#page")).to_have_attribute("data-page","home")
    expect(client.locator("#page")).to_have_attribute("data-page","today")
    p.locator("#exit").click()
    expect(p.locator("#page")).to_have_attribute("data-page","home")
flows=[pair_flow,guided_pair,billing_pair,portable_pair,memory_only,calendar_flow,followup_flow,self_booking_time,booking_flow,safety_flow,signoff_flow,intake_flow,plan_flow,audio_flow,recover_audio,player_failures,midnight,library_flow,campaign_flow,two_tabs,concurrent_forms,mobile_flow,resilience]
errors=[]
def run():
    failed=[]
    with sync_playwright() as pw:
        browser=pw.chromium.launch(channel="chrome",headless=True,args=["--mute-audio"])
        for flow in flows:
            if len(sys.argv)>1 and flow.__name__ not in sys.argv[1:]:continue
            if flow in [pair_flow,guided_pair] and BASE.endswith("rui-demo.html"):continue
            if flow==portable_pair and not BASE.endswith("rui-demo.html"):continue
            if flow==player_failures and BASE.startswith("file:///"):continue
            ctx=browser.new_context(viewport={"width":1366,"height":860},locale="zh-CN",timezone_id="Asia/Shanghai",reduced_motion="reduce")
            ctx.set_default_timeout(4800)
            p=ctx.new_page()
            errors.clear()
            p.on("pageerror",lambda error:errors.append(str(error)))
            p.on("console",lambda msg:errors.append(msg.text[:160]) if msg.type=="error" else None)
            def monitor(req):
                if BASE.endswith("rui-demo.html") and req.url.startswith(("file:","http:","https:")) and req.url.split("#")[0]!=BASE:
                    errors.append("Not standalone: "+req.url.split("/")[-1])
                if not req.url.startswith(("data:","blob:","file://","http://127.0.0.1:")):errors.append("Non-local URL: "+req.url[:120])
            ctx.on("request",monitor)
            try:
                where=BASE+"#admin/home" if BASE.endswith("rui-demo.html") and flow!=portable_pair else BASE
                p.goto(where,wait_until="domcontentloaded")
                flow(ctx,p)
                assert not errors,errors
                print("PASS",flow.__name__,flush=True)
            except Exception:
                failed.append(flow.__name__)
                print("FAIL",flow.__name__,errors,flush=True)
                traceback.print_exc(limit=5)
                snap(p,"failed-"+flow.__name__)
            finally:
                ctx.close()
        browser.close()
    if failed:raise SystemExit("Failed: "+", ".join(failed))
if __name__=="__main__":run()

