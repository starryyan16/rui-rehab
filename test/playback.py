"""Optional full-duration playback check. No time changes, seeking or profile access."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os, time, json, sys
ROOT=Path(__file__).resolve().parents[1]
BASE=os.environ.get("RUI_TEST_URL","http://127.0.0.1:8768/rui/")
if "--offline" in sys.argv:
    BASE=(ROOT/"delivery"/"rui-demo.html").as_uri()
OUT=ROOT / "review" / ("playback-file" if BASE.startswith("file:") else "playback-web")
assert BASE.startswith(("http://127.0.0.1:", "file:///"))
def verify_videos(page,trigger,usage):
    before=usage()
    clips=json.loads((ROOT/"src/videos.json").read_text())
    results=[]
    trigger("nav:library")
    for entry in clips:
        if not entry.get("visible"):continue
        code=entry["id"]
        trigger("story:"+code)
        page.wait_for_function("document.getElementById('clip')?.readyState>=1")
        clip=page.locator("#clip")
        duration=clip.evaluate("el=>el.duration")
        assert abs(duration-entry["durationSec"])<1,(code,duration)
        start=time.monotonic()
        clip.evaluate("el=>el.play()")
        page.wait_for_function("document.getElementById('clip')?.ended",timeout=int((duration+15)*1000))
        elapsed=time.monotonic()-start
        status=clip.evaluate("el=>[el.playbackRate,el.videoWidth,el.videoHeight,el.error?.message||'']")
        assert status[0]==1 and status[1]>0 and status[2]>0 and not status[3],status
        assert abs(elapsed-duration)<7,(code,duration,elapsed)
        assert "已看完" in page.locator("#clip-state").inner_text()
        trigger("close")
        assert usage()==before
        results.append(dict(clip=code,duration=duration,elapsed=round(elapsed,2),dimensions=status[1:3]))
        print("PASS video",code,duration,"seconds",status[1:3])
        (OUT/"videos.json").write_text(json.dumps(results,ensure_ascii=False,indent=1))
    page.reload(wait_until="load")
    marks=page.evaluate('JSON.parse(localStorage.getItem("rui-pair-demo-v1")).users[0].viewed')
    assert all(abs(marks[v["id"]]-v["durationSec"])<.05 for v in clips if v.get("visible"))
    assert usage()==before
    trigger("nav:today")
    print("PASS: all published videos finished normally without changing effective days.")

def run():
    OUT.mkdir(exist_ok=True,parents=True)
    records=[]
    errors=[]
    with sync_playwright() as pw:
        browser=pw.chromium.launch(channel="chrome",headless=True,args=["--mute-audio"])
        ctx=browser.new_context(viewport={"width":390,"height":844},locale="zh-CN",timezone_id="Asia/Shanghai")
        p=ctx.new_page()
        p.on("pageerror",lambda error:errors.append(str(error)))
        p.on("console",lambda msg:errors.append(msg.text[:180]) if msg.type=="error" else None)
        p.goto(BASE+"#user/today",wait_until="networkidle")
        p.set_default_timeout(8000)
        def trigger(cmd):
            p.locator('[data-act="'+cmd+'"]:visible').first.click()
        usage=lambda:p.evaluate('JSON.parse(localStorage.getItem("rui-pair-demo-v1")).users[0].effective.length')
        initial=usage()
        if "--include-video" in sys.argv or "--video-only" in sys.argv:
            verify_videos(p,trigger,usage)
            assert not errors, errors
        if "--video-only" in sys.argv:
            browser.close()
            return
        for idx,(course,label) in enumerate([("breath","呼吸放松"),("slow5","5 秒慢肌训练")]):
            start=time.monotonic()
            trigger("course:"+course)
            trigger("play:"+course)
            p.wait_for_function("document.getElementById('audio')?.currentTime>.05")
            duration=p.locator("#audio").evaluate("a=>a.duration")
            print(label, "时长",duration, "秒，1 倍速自然播放")
            checkpoints=[]
            while p.locator("#audio").count():
                elapsed=time.monotonic()-start
                assert elapsed<duration+130,"playback timed out"
                sample=p.evaluate("""()=>{
                    let a=document.getElementById('audio');
                    if(!a)return null;
                    return {playhead:a.currentTime,rate:a.playbackRate,paused:a.paused,error:a.error?.message||'',
                      phase:document.getElementById('phase').textContent,caption:document.getElementById('phase-caption').textContent,
                      displayed:document.getElementById('elapsed').textContent};
                  }""")
                if sample:
                    assert not sample["error"] and sample["rate"]==1 and not sample["paused"], sample
                    assert abs(sample["playhead"]-elapsed)<10, (sample,elapsed)
                    assert sample["phase"] and "undefined" not in sample["caption"]
                    checkpoints.append(sample)
                    if len(checkpoints)%5==1:
                        print(course,sample["displayed"],sample["phase"],sample["caption"],"errors",errors)
                        p.screenshot(path=OUT/("full-"+course+"-"+str(len(checkpoints))+".png"))
                    (OUT/"playback-partial.json").write_text(json.dumps({"recordings":records,"current":course,"last":sample,"errors":errors},ensure_ascii=False,indent=1))
                p.wait_for_timeout(int(1000*max(2,min(30,duration-elapsed+1))))
            p.get_by_text("本次训练完成",exact=True).wait_for()
            wall=time.monotonic()-start
            assert abs(wall-duration)<15
            assert usage()==initial+idx
            p.screenshot(path=OUT/("full-"+course+"-finished.png"))
            trigger("feedback:"+course+"|刚好")
            records.append({"course":course,"duration":duration,"elapsed":round(wall,2),"samples":checkpoints})
            print("自然结束并记录反馈",course,wall)
        p.reload(wait_until="networkidle")
        assert not p.evaluate("sessionStorage.getItem('rui-playback-position-v1')")
        assert usage()==initial+1
        assert p.locator(".patient-hero").get_by_text("今日训练已完成",exact=True).count()==1
        assert len(p.evaluate('JSON.parse(localStorage.getItem("rui-pair-demo-v1")).users[0].feedback'))==2
        assert not errors, errors
        (OUT/"playback.json").write_text(json.dumps(records,ensure_ascii=False,indent=1))
        browser.close()
        print("PASS: two audio tracks finished naturally and exactly one effective day persisted.")
if __name__=="__main__":run()
