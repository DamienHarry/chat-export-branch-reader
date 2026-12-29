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
        click("#clear")
        assert "PRIVATE_" not in get("body").text_content()
        assert not p.evaluate("localStorage.length||sessionStorage.length")
        assert not errors,errors
        print("Passed ZIP selection, privacy, branch search, exports, cancellation, layouts and both languages",engine,flush=True)
        c.close()
        browser.close()

if __name__=="__main__":
    main()
