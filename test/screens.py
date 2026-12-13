"""Capture static and interactive views in disposable browser profiles."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import sys, os
ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT / "review"
URL=os.environ.get("RUI_TEST_URL",(ROOT / "site" / "index.html").as_uri())
def screen(page,name):
    page.wait_for_timeout(320)
    page.screenshot(path=OUT/(name+".png"),animations="disabled")
    print(name,page.title(),page.locator("#page").evaluate("(e)=>[e.scrollWidth,e.clientWidth,e.scrollHeight,e.clientHeight]"))
def click(p,cmd):
    p.locator('[data-act="'+cmd+'"]:visible').first.click()
def run():
    OUT.mkdir(exist_ok=True)
    errors=[]
    with sync_playwright() as pw:
        b=pw.chromium.launch(channel="chrome",headless=True)
        ctx=b.new_context(viewport={"width":1440,"height":960},locale="zh-CN",timezone_id="Asia/Shanghai",reduced_motion="reduce")
        p=ctx.new_page()
        p.set_default_timeout(4500)
        p.on("pageerror",lambda e:errors.append(str(e)))
        p.on("console",lambda msg:errors.append(msg.text[:180]) if msg.type=="error" else None)
        p.goto(URL,wait_until="networkidle")
        print("load",p.locator("body").inner_text()[:110],errors)
        screen(p,"admin")
        for size in [(1280,800),(1024,740),(768,980),(390,844),(320,700)]:
            p.set_viewport_size(dict(zip(["width","height"],size)))
            screen(p,"admin-"+str(size[0]))
        p.set_viewport_size({"width":390,"height":844})
        click(p,"mode:user")
        screen(p,"patient-390")
        click(p,"new-book")
        screen(p,"book-390")
        click(p,"close")
        click(p,"course:breath")
        click(p,"play:breath")
        screen(p,"player-390")
        click(p,"close")
        click(p,"nav:plan")
        screen(p,"plan-390")
        p.set_viewport_size({"width":1440,"height":940})
        click(p,"nav:today")
        screen(p,"patient")
        click(p,"mode:admin")
        click(p,"nav:apps")
        screen(p,"apps")
        click(p,"module:0:收银开单")
        screen(p,"cashier")
        print("errors",errors)
        b.close()
        assert not errors
if __name__=="__main__":run()

