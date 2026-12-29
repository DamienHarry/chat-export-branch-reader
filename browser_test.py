"""Optional browser checks. Use synthetic exports in an isolated Playwright context."""
from pathlib import Path
import io
import json
import os
import zipfile
from playwright.sync_api import sync_playwright, expect

ROOT=Path(__file__).resolve().parent
ORIGIN="https://branch-reader.test/"
def archive(items):
    out=io.BytesIO()
    with zipfile.ZipFile(out,"w",zipfile.ZIP_DEFLATED) as z:
        for key,data in items:
            z.writestr(key,data if isinstance(data,bytes) else json.dumps(data,ensure_ascii=False))
    return out.getvalue()

def chat(value):
    return {"title":"Local check","mapping":{
        "start":{"parent":None,"message":{"author":{"role":"user"},"content":{"content_type":"text","parts":[value]}}},
        "next":{"parent":"start","message":{"author":{"role":"assistant"},"content":{"content_type":"text","parts":["ok"]}}}
    },"current_node":"next"}

def main():
    errors=[]
    engine=os.getenv("TEST_ENGINE","chromium")
    if engine not in ("chromium","firefox","webkit"):raise ValueError("Unknown engine")
    capture=os.getenv("CAPTURE_DOCS")=="1"
    raw=(ROOT/"index.html").read_bytes()
    with sync_playwright() as pw:
        browser=getattr(pw,engine).launch(executable_path=os.getenv(engine.upper()+"_PATH") or None)
        c=browser.new_context(offline=engine=="chromium",locale="en-US",accept_downloads=True)
        def route(r):
            if r.request.url==ORIGIN:return r.fulfill(content_type="text/html; charset=utf-8",body=raw)
            errors.append("Unexpected network request");r.abort()
        c.route("**/*",route)
        p=c.new_page()
        p.on("pageerror",lambda e:errors.append(str(e)))
        p.set_default_timeout(12000)
        p.goto(ORIGIN)
        get,click=p.locator,p.click
        def receive(sel):
            with p.expect_download() as event:click(sel)
            return event.value.path().read_bytes()
        def put(data,name="PRIVATE_ARCHIVE.zip"):
            get("#files").set_input_files({"name":name,"mimeType":"application/zip","buffer":data})
        def layout():
            assert p.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
            if get("#archive").is_visible():
                assert get("#archive").evaluate("e=>e.scrollWidth<=e.clientWidth+1")
        for lang in ("en","zh"):
            p.set_viewport_size({"width":1310,"height":928})
            expect(get("html")).to_have_attribute("lang",lang)
            click("#tryZip")
            expect(get("#parts input:checked")).to_have_count(2)
            assert "about.json" not in get("#archive").inner_text()
            example=receive("#saveZip")
            with zipfile.ZipFile(io.BytesIO(example)) as z:
                assert z.testzip() is None and len(z.namelist())==3
            click("#tryPhrase")
            expect(get("#phrase")).to_have_value("Lantern Bay")
            for w in (320,375,615,730,900,1310):
                p.set_viewport_size({"width":w,"height":920})
                layout()
            if capture:
                get("#archive").screenshot(path=ROOT/("import-"+lang+".png"))
            click("#importChecked")
            expect(get("#archive")).to_be_hidden()
            expect(get("#count")).to_contain_text("1 / 1")
            expect(get("#selectionNote")).to_be_visible()
            expect(get("#messageList")).to_contain_text("Lantern Bay")
            expect(get("#path")).to_have_value("1")
            click("#compare")
            assert "mountains" in get("#referenceList").inner_text()
            assert "Lantern Bay" in get("#selectionList").inner_text()
            md=receive("#md")
            assert b"Lantern Bay" in md and b"mountains" not in md
            # The excerpt comes from the reading side only, even if full-path titles are on.
            get("#withTitle").check()
            click("#excerpt")
            expect(get("#clip")).to_be_visible()
            expect(get("#clipFirst")).to_have_value("3")
            expect(get("#clipLast")).to_have_value("4")
            expect(get("#clipChecks input:checked")).to_have_count(2)
            get("#clipTerms").fill("Lantern Bay\nSea Cliffs")
            preview=p.frame_locator("#clipPreview")
            expect(preview.locator("article").nth(1)).to_contain_text("⟦…⟧")
            expect(get("#clipCounts")).to_contain_text("1 / 1")
            for w in (320,375,615,730,815,970,1310):
                p.set_viewport_size({"width":w,"height":920})
                layout()
                assert get("#clip").evaluate("e=>e.scrollWidth<=e.clientWidth+1")
                assert preview.locator("body").evaluate("e=>e.scrollWidth<=innerWidth+1")
            if capture:
                get("#clip").screenshot(path=ROOT/("excerpt-"+lang+".png"))
            html=receive("#clipSave").decode()
            assert get("#clipPreview").get_attribute("srcdoc")==html
            assert "Harbor" in html and html.count("⟦…⟧")==2
            for word in ("mountains","Lantern","Sea Cliffs","Designing","first-time","route-a","conversations","PRIVATE_"):
                assert word not in html,word
            get("#clipFirst").fill("1")
            get("#clipChecks input").nth(1).uncheck()
            get("#clipTerms").fill("Lantern\nSEA CLIFFS")
            expect(get("#clipNotice")).to_contain_text("#2")
            expect(get("#clipCounts")).to_contain_text("1 / 0")
            get("#clipFormat").select_option("md")
            saved=receive("#clipSave").decode()
            assert saved==get("#clipSource").text_content() and "first-time" in saved
            assert "Sea Cliffs" in saved and "Lantern" not in saved and "Lead with" not in saved
            assert "mountains" not in saved and "Designing" not in saved
            get("#clipFirst").fill("5")
            expect(get("#clipError")).to_be_visible()
            expect(get("#clipSave")).to_be_disabled()
            assert get("#clipSource").text_content()=="" and get("#clipPreview").get_attribute("srcdoc") is None
            get("#clipFirst").fill("4")
            get("#clipChecks input").first.uncheck()
            expect(get("#clipError")).to_be_visible()
            expect(get("#clipSave")).to_be_disabled()
            get("#clipFormat").select_option("html")
            p.keyboard.press("Escape")
            expect(get("#clip")).to_be_hidden()
            expect(get("#clipTerms")).to_have_value("")
            expect(get("#clipChecks input")).to_have_count(0)
            assert "Lantern Bay" in receive("#md").decode()
            click("#swap")
            click("#excerpt")
            expect(preview.locator("body")).to_contain_text("mountains")
            assert "Lantern" not in get("#clipPreview").get_attribute("srcdoc")
            click("#clipClose")
            assert not get("#clip").is_visible()
            click("#example")
            expect(get("#selectionNote")).to_be_hidden()
            p.set_viewport_size({"width":1310,"height":928})
            click("#compare")
            if capture and lang=="en":p.screenshot(path=ROOT/"compare.png",full_page=True)
            click("#compare")
            click("#lang")
        hidden="PRIVATE_ATTACHMENT"
        choice=archive([("export/conversations-010.json",[chat("PRIVATE_B")]),
                        ("export/conversations-002.json",[chat("PRIVATE_A")]),
                        ("export/att.bin",hidden.encode()),("export/user.json",{"private":True})])
        put(choice)
        expect(get("#parts b").first).to_have_text("conversations-002.json")
        assert get("#files").input_value()==""
        assert "att.bin" not in get("#archive").inner_text()
        click("#pickAll")
        assert get("#importChecked").is_disabled()
        get("#parts input").last.check()
        click("#importChecked")
        expect(get("#messageList")).to_contain_text("PRIVATE_B")
        assert "PRIVATE_A" not in get("body").text_content() and hidden not in get("body").text_content()
        assert "File 2" in get("#about").inner_text()
        assert b"PRIVATE_" not in receive("#offline")

        put(archive([("conversations.json",b"[1,")]))
        get("#archive").wait_for()
        click("#importChecked")
        expect(get("#failure")).to_be_visible()
        assert "PRIVATE_B" in get("#messageList").text_content()
        p.keyboard.press("Escape")
        expect(get("#archive")).to_be_hidden()
        put(archive([("other.json",[chat("PRIVATE_OTHER")])]))
        expect(get("#status")).to_contain_text("No conversations")
        assert "PRIVATE_B" in get("#messageList").text_content()
        put(choice)
        get("#phrase").fill("PRIVATE_QUERY_NO_MATCH")
        click("#importChecked")
        expect(get("#failure")).to_contain_text("No readable")
        click("#cancelRead")
        assert get("#phrase").input_value()=="" and get("#parts").inner_text()==""
        assert "PRIVATE_" not in p.url
        injected='PRIVATE_TEST_9 </div><img src="https://bad.invalid/x"><script>alert(1)</script>\n![img](https://bad.invalid/test) &amp;'
        put(archive([("conversations.json",[chat(injected)])]))
        click("#importChecked")
        expect(get("#messageList")).to_contain_text("PRIVATE_TEST_9")
        click("#excerpt")
        get("#clipTerms").fill("PRIVATE_TEST\nTEST_9")
        expect(get("#clipCounts")).to_contain_text("1 / 1")
        expect(preview.locator("article div").first).to_have_text(injected.replace("PRIVATE_TEST_9","⟦…⟧"))
        assert preview.locator("script,img,a,form").count()==0
        assert "PRIVATE_" not in receive("#clipSave").decode()
        get("#clipTerms").evaluate("e=>e.value='PRIVATE_TEST_9\\nalert'")
        downloads=[]
        p.on("download",lambda d:downloads.append(d.suggested_filename))
        click("#clipSave")
        expect(preview.locator("article div").first).to_contain_text("<script>⟦…⟧(1)</script>")
        assert not downloads
        click("#clipClose")
        assert get("#clipPreview").get_attribute("srcdoc") is None
        assert get("#clipTerms").input_value()=="" and "PRIVATE_" not in receive("#offline").decode()
        click("#clear")
        assert "PRIVATE_" not in get("body").text_content()
        assert not p.evaluate("localStorage.length||sessionStorage.length")
        assert not errors,errors
        print("Passed ZIP selection, privacy, branch search, excerpt privacy, file previews, exports, cancellation, layouts and both languages",engine,flush=True)
        c.close()
        browser.close()

if __name__=="__main__":
    main()
