"""Verify rui roles against a disposable local database and isolated Chrome profiles."""
import os
import secrets
import socket
import subprocess
import tempfile
import time
import urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "review/live"
NAMES = {"patient": "林小禾", "lead": "吴负责人", "pro": "宋老师", "desk": "前台小周"}
password = lambda: secrets.token_urlsafe(20)


def click(p, action, key=None):
    prefix = "#sheet " if p.locator("#sheet[open]").count() else ""
    locator = prefix + f'button[data-action="{action}"]'
    if key is not None:
        locator += f'[data-id="{key}"]'
    p.locator(locator).first.click()


def field(p, name):
    return p.locator(f'[name="{name}"]')


def submit(p, action, success=True):
    with p.expect_response(lambda r: r.url.endswith("/api/" + action) and r.request.method == "POST") as caught:
        p.locator(f'form[data-api="{action}"] button[type=submit]').click()
    response = caught.value
    response.finished()
    expect(p.locator("[aria-busy=true]")).to_have_count(0)
    assert response.ok == success, (action, response.status, response.json().get("error"))
    return response.json()


def shot(p, name):
    problems = p.evaluate("""()=>{
      const list=[document.documentElement,...document.querySelectorAll('main,dialog,.panel,.sheet-body,.login,.bar,.btn')];
      return list.filter(el=>el.clientWidth>0&&el.scrollWidth>el.clientWidth+2).map(el=>[el.tagName,el.className]);
    }""")
    assert not problems, (name, problems)
    p.screenshot(path=OUT/(name+".png"), animations="disabled")


def login(p, name, secret, success=True):
    field(p, "username").fill(name)
    field(p, "password").fill(secret)
    return submit(p, "login", success)


def sign(p, decision, secret):
    click(p, "refresh")
    expect(p.locator("[aria-busy=true]")).to_have_count(0)
    click(p, "review")
    if decision == "resume" and "尚无已批准" in p.locator("#sheet").inner_text():
        expect(field(p, "decision")).to_contain_text("完成不适复核")
    if decision != "opinion":
        field(p, "decision").select_option(decision)
    else:
        assert not field(p, "decision").count()
    field(p, "note").fill("虚构机构试用记录，已查阅当前档案。")
    if decision == "approve":
        shot(p, "review")
    field(p, "password").fill(secret)
    field(p, "confirm").check()
    return submit(p, "review")


def run(browser, base, owner):
    errors = []

    def page(width):
        ctx = browser.new_context(viewport={"width": width, "height": 844}, locale="zh-CN",
                                  timezone_id="Asia/Shanghai", reduced_motion="reduce")
        p = ctx.new_page()
        p.set_default_timeout(7000)
        p.on("pageerror", lambda exc: errors.append(str(exc)))
        p.on("request", lambda req: errors.append("external request") if not req.url.startswith(
            (base, "data:", "blob:")) else None)
        p.goto(base+"rui/", wait_until="networkidle")
        expect(field(p, "username")).to_be_visible()
        return p

    a = page(1366)
    shot(a, "login")
    login(a, "owner", password(), False)
    expect(a.locator(".error")).to_be_visible()
    login(a, "owner", owner)
    people, credentials, ids = {}, {}, {}
    for role, display in NAMES.items():
        click(a, "new-account")
        temporary = password()
        field(a, "role").select_option(role)
        field(a, "display").fill(display)
        field(a, "username").fill(role)
        field(a, "password").fill(temporary)
        field(a, "confirm").check()
        result = submit(a, "accounts")
        ids[role] = next(u["id"] for u in result["users"] if u["username"] == role)
        p = page(390 if role in ("patient", "desk") else 1280)
        if role == "patient":
            shot(p, "login-phone")
        assert login(p, role, temporary)["user"]["mustChange"]
        expect(p.locator("form[data-api=password]")).to_be_visible()
        credentials[role] = password()
        for key, value in (("oldPassword", temporary), ("newPassword", credentials[role]),
                           ("confirmPassword", credentials[role])):
            field(p, key).fill(value)
        submit(p, "password")
        assert login(p, role, credentials[role])["user"]["role"] == role
        people[role] = p
    click(a, "manage", ids["patient"])
    field(a, "proId").select_option(str(ids["pro"]))
    submit(a, "assign")
    a.reload(wait_until="networkidle")
    shot(a, "admin")
    print("PASS login, forced password change, four roles, assignment")
    p = people["patient"]
    # Assignment after login changes the case revision. Fetch the new one before signing the intake.
    p.reload(wait_until="networkidle")
    click(p, "intake")
    field(p, "consent").check()
    for option in p.locator('input[type=radio][value=no]').all():
        option.check()
    assert submit(p, "intake")["patients"][0]["status"] == "待审核"
    click(p, "discomfort")
    field(p, "reason").fill("测试首次获批前的复核流程")
    assert submit(p, "feedback")["patients"][0]["status"] == "暂停待复核"
    check = sign(people["lead"], "resume", credentials["lead"])
    assert check["patients"][0]["status"] == "待审核"
    sign(people["pro"], "opinion", credentials["pro"])
    sign(people["lead"], "approve", credentials["lead"])
    p.reload(wait_until="networkidle")
    expect(p.locator("#view")).to_contain_text("已批准")
    shot(p, "patient")
    click(p, "proposal")
    field(p, "text").fill("早上起床后有空")
    candidate = submit(p, "proposal")["proposal"]
    assert candidate["confident"] and candidate["blocks"][0]["slot"] == "am"
    shot(p, "proposal")
    assert submit(p, "adopt")["patients"][0]["plan"]["blocks"] == candidate["blocks"]
    print("PASS intake, professional opinion, approval and model ranking")
    click(p, "tab", "appointments")
    click(p, "book")
    submit(p, "book")
    desk = people["desk"]
    desk.reload(wait_until="networkidle")
    shot(desk, "desk")
    click(desk, "confirm")
    submit(desk, "visit")
    click(p, "refresh")
    expect(p.locator("#view")).to_contain_text("已确认")
    click(p, "tab", "today")
    click(p, "tech")
    field(p, "reason").fill("测试音量按钮")
    assert submit(p, "feedback")["patients"][0]["status"] == "已批准"
    pro = people["pro"]
    pro.reload(wait_until="networkidle")
    click(pro, "review")
    click(pro, "resolve")
    result = submit(pro, "resolve")["patients"][0]
    assert result["status"] == "已批准" and not result["openReports"]
    p.reload(wait_until="networkidle")
    if p.locator('[data-action="start"]').count():
        click(p, "start")
        expect(p.locator("#playing")).to_contain_text("正在播放")
        shot(p, "player")
        with p.expect_response(lambda r: r.url.endswith("/api/pulse"), timeout=14000) as pulse:
            pass
        assert pulse.value.json()["ok"]
    click(p, "discomfort")
    field(p, "reason").fill("试用反馈，虚构不适记录")
    assert submit(p, "feedback")["patients"][0]["status"] == "暂停待复核"
    expect(p.locator('[data-action="start"],[data-action="proposal"]')).to_have_count(0)
    shot(p, "paused")
    sign(people["lead"], "resume", credentials["lead"])
    p.reload(wait_until="networkidle")
    expect(p.locator("#view")).to_contain_text("已批准")
    for role, tab in {**people, "admin":a}.items():
        tab.set_viewport_size({"width":320, "height":700})
        shot(tab, role+"-320")
    click(p, "me")
    click(p, "logout")
    expect(field(p, "username")).to_be_visible()
    assert not errors, errors
    print("PASS appointment sync, technical feedback, pause and resume, mobile and logout")


def main():
    OUT.mkdir(exist_ok=True, parents=True)
    with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
        with socket.socket() as sock:
            sock.bind(("127.0.0.1", 0))
            port = sock.getsockname()[1]
        base = f"http://127.0.0.1:{port}/"
        owner = password()
        env = {k:v for k,v in os.environ.items() if not k.startswith("RUI_") and k != "NODE_ENV"}
        env.update(RUI_DB=str(Path(tmp)/"live.db"), RUI_ADMIN="owner", RUI_PASSWORD=owner, PORT=str(port))
        server = subprocess.Popen(["node", "live/server.mjs"], cwd=ROOT, env=env, stdout=subprocess.DEVNULL)
        try:
            for _ in range(100):
                if server.poll() is not None:
                    raise RuntimeError("Local test server exited")
                try:
                    with urllib.request.urlopen(base+"rui/", timeout=1) as response:
                        if response.status == 200:
                            break
                except OSError:
                    time.sleep(.1)
            else:
                raise RuntimeError("Local test server did not start")
            browser = pw.chromium.launch(channel="chrome", headless=True, args=["--mute-audio"])
            try:
                run(browser, base, owner)
            finally:
                browser.close()
        finally:
            server.terminate()
            server.wait(timeout=10)


if __name__ == "__main__":
    main()
