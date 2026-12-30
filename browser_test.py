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
            expect(get("#clipSave")).to_be_enabled()
            expect(get("#clipPreview")).to_be_visible()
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
            expect(get("#clipReview")).to_be_visible()
            expect(get("#clipSave")).to_be_disabled()
            click("#clipExact")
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
            expect(get("#clipPreview")).to_be_visible()
            expect(get("#clipSave")).to_be_enabled()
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
        expect(get("#clipSave")).to_be_enabled()
        expect(preview.locator("article div").first).to_contain_text("<script>⟦…⟧(1)</script>")
        # Simulated slow navigation. Even a late load event on a detached frame
        # cannot reveal old text or enable a download of that earlier document.
        state=p.evaluate("""() => {
          const format=document.querySelector('#clipFormat');
          const save=document.querySelector('#clipSave');
          const update=()=>format.dispatchEvent(new Event('change'));
          update();
          const prev=document.querySelector('#clipPreview');
          const pending=prev.hidden&&save.disabled;
          update();
          const next=document.querySelector('#clipPreview');
          prev.dispatchEvent(new Event('load'));
          const guarded=!prev.isConnected&&next.hidden&&save.disabled;
          const input=document.querySelector('#clipTerms');
          input.value="PRIVATE_TEST_9";
          input.dispatchEvent(new Event('input'));
          next.dispatchEvent(new Event('load'));
          return [pending,guarded,!next.isConnected&&save.disabled];
        }""")
        assert state==[True,True,True],state
        expect(get("#clipSave")).to_be_enabled()
        expect(get("#clipPreview")).to_be_visible()
        assert "PRIVATE_TEST_9" not in get("#clipPreview").get_attribute("srcdoc")
        assert get("#clipPreview").get_attribute("sandbox")==""
        expect(preview.locator("article div").first).to_contain_text("<script>alert(1)</script>")
        assert not downloads
        click("#clipClose")
        assert get("#clipPreview").get_attribute("srcdoc") is None
        assert get("#clipTerms").input_value()=="" and "PRIVATE_" not in receive("#offline").decode()
        click("#clear")
        assert "PRIVATE_" not in get("body").text_content()
        assert not p.evaluate("localStorage.length||sessionStorage.length")
        assert not errors,errors
        print("Passed ZIP selection, privacy, branch search, excerpt privacy, file previews, exports, cancellation, layouts and both languages",engine,flush=True)
        for lang in ("en","zh"):
            p.goto(ORIGIN+"#clues"+("-zh" if lang=="zh" else ""))
            p.reload()
            expect(get("html")).to_have_attribute("lang",lang)
            expect(get("#clueCompare")).to_be_visible()
            expect(get(".clueRoute")).to_have_count(2)
            assert get(".clueCells .hasClue").all_text_contents()==["A #4","B #4"]
            for width in (320,390,560,660,695,812,1290):
                p.set_viewport_size({"width":width,"height":880})
                assert get("#clueDesk").evaluate("e=>e.scrollWidth<=e.clientWidth+1")
            click("#clueCompare")
            expect(get("#selectionList mark")).to_have_text("Pine Valley")
            expect(get("#referenceList mark")).to_have_text("Lantern Bay")
            click("#swap")
            expect(get("#selectionList mark")).to_have_text("Lantern Bay")
            expect(get("#referenceList mark")).to_have_text("Pine Valley")
            path=receive("#txt").decode("utf-8-sig")
            assert "Lantern Bay" in path and "Pine Valley" not in path
            click("#clueTrail .back")
            click("#sameClues")
            expect(get(".clueRoute")).to_have_count(1)
            expect(get("#clueClip")).to_be_visible()
            click("#clueClip")
            expect(get("#clipFirst")).to_have_value("3")
            expect(get("#clipLast")).to_have_value("4")
            expect(get("#clipChecks input:checked")).to_have_count(2)
            click("#clipClose")
            click("#clueTrail .back")
            get("#clueInput").fill("XY\nxy")
            click("#runClues")
            expect(get("#clueNotice")).to_have_class("meta error")
            expect(get("#cluePanel")).to_be_empty()
            p.keyboard.press("Escape")
            expect(get("#clueDesk")).not_to_be_visible()
            click("#tryZip")
            get("#phraseMode").select_option("together")
            get("#scanClues").fill("Pine Valley\nLantern Bay")
            click("#importChecked")
            expect(get("#failure")).to_be_visible()
            # An empty same-path search preserves the old library.
            assert get("#history .entry").count()==3
            get("#phraseMode").select_option("any")
            click("#importChecked")
            expect(get("#clueCompare")).to_be_visible()
            assert get("#history .entry").count()==1
            assert get("#scanClues").input_value()==""
            click("#closeClue")
            expect(get("#clueInput")).to_have_value("")
            click("#tryZip")
            get("#phraseMode").select_option("together")
            click("#tryPhrase")
            click("#importChecked")
            expect(get("#clueClip")).to_be_visible()
            click(".clueRoute button")
            expect(get("#messageList mark").first).to_have_text("itinerary")
            click("#clueTrail [aria-pressed=false]")
            expect(get("#clueTrail button[aria-pressed=true]")).to_contain_text("B #4")
            click("#clueTrail .clearTrail")
            expect(get("#clueTrail")).to_be_hidden()
        p.goto(ORIGIN+"#three")
        p.reload()
        expect(get("#clueProof summary")).to_contain_text("A + B + C")
        click("#clueProof summary")
        expect(get("#clueProof button")).to_have_count(3)
        get("#clueProof button").nth(1).click()
        expect(get("#path")).to_have_value("2")
        assert "Bookshop" not in receive("#txt").decode()
        # Search a non-sample export. The title and an intervening private
        # line are excluded from the two selected messages in the excerpt.
        def msg(parent,body,role="assistant"):
            return {"parent":parent,"message":{"author":{"role":role},
                "content":{"content_type":"text","parts":[body]}}}
        private_record={"title":"PRIVATE_TITLE","current_node":"last","mapping":{
            "first":msg(None,"İzmir PRIVATE_A","user"),
            "mid":msg("first","PRIVATE_NOT_NEEDED"),
            "last":msg("mid","ok <script>PRIVATE_B</script>")}}
        second=chat("PRIVATE_A PRIVATE_B")
        bad=chat("PRIVATE_A PRIVATE_B")
        bad["mapping"]["start"]["parent"]="missing"
        put(archive([("conversations.json",[private_record,second,bad])]))
        get("#phraseMode").select_option("any")
        get("#scanClues").fill("PRIVATE_A\nPRIVATE_B")
        click("#importChecked")
        expect(get("#clueBrowse")).to_be_visible()
        expect(get("#cluePanel h3")).to_have_text("Local check")
        expect(get("#clueOrigin")).to_contain_text("1 · #2")
        click("#clueNext")
        expect(get("#cluePanel h3")).to_have_text("PRIVATE_TITLE")
        expect(get("#clueOrigin")).to_contain_text("1 · #1")
        click("#clueClip")
        expect(get("#clipChecks input")).to_have_count(3)
        assert get("#clipChecks input:checked").evaluate_all("els=>els.map(e=>e.value)")==["1","3"]
        expect(get("#clipSave")).to_be_enabled()
        excerpt=receive("#clipSave").decode("utf-8-sig")
        assert all(k in excerpt for k in ("PRIVATE_A","PRIVATE_B"))
        assert all(k not in excerpt for k in ("PRIVATE_NOT_NEEDED","PRIVATE_TITLE","<script>PRIVATE_B"))
        click("#clipClose")
        expect(get("#messageList mark").first).to_have_text("PRIVATE_A")
        saved_app=receive("#offline")
        assert b"PRIVATE_" not in saved_app
        click("#clear")
        assert not get("#clueInput").input_value() and "PRIVATE_" not in get("body").text_content()
        # Reopen the serialized standalone page, including its script hashes.
        raw=saved_app
        p.goto(ORIGIN+"#three-zh")
        p.reload()
        expect(get("html")).to_have_attribute("lang","zh")
        expect(get("#clueProof summary")).to_contain_text("A + B + C")
        click("#closeClue")
        click("#tryZip")
        expect(get("#parts input:checked")).to_have_count(2)
        click("#cancelRead")
        assert "PRIVATE_" not in get("body").text_content()
        assert not errors,errors
        print("Passed clues, split cover, role matches, ZIP scope, shortest span, Unicode and private excerpts",engine,flush=True)
        c.close()
        browser.close()

if __name__=="__main__":
    main()
