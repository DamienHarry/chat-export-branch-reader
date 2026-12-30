"""Exercise the two-export workflow with invented data and no external server."""
import json
import os

from playwright.sync_api import expect, sync_playwright

from browser_test import ORIGIN, ROOT, archive


def sample(name):
    return json.loads((ROOT / "examples" / (name + ".json")).read_text(encoding="utf-8"))


def data(value, name="PRIVATE-PART.json"):
    raw = value if isinstance(value, bytes) else json.dumps(value, ensure_ascii=False).encode()
    mime = "application/zip" if name.endswith(".zip") else "application/json"
    return dict(name=name, mimeType=mime, buffer=raw)


def main():
    raw = (ROOT / "index.html").read_bytes()
    errors = []
    engine = os.getenv("TEST_ENGINE", "chromium")
    if engine not in ("chromium", "firefox", "webkit"):
        raise ValueError("Unexpected engine")
    with sync_playwright() as pw:
        browser = getattr(pw, engine).launch(executable_path=os.getenv(engine.upper() + "_PATH") or None)
        ctx = browser.new_context(offline=engine == "chromium", locale="en-US", accept_downloads=True)

        def route(request):
            if request.request.url.split("#")[0] == ORIGIN:
                return request.fulfill(content_type="text/html; charset=utf-8", body=raw)
            errors.append("Unexpected network request")
            request.abort()

        ctx.route("**/*", route)
        page = ctx.new_page()
        page.on("pageerror", lambda err: errors.append(str(err)))
        page.set_default_timeout(12000)
        get, click = page.locator, page.click

        def start(anchor=""):
            page.goto("about:blank")
            page.goto(ORIGIN + ("#" + anchor if anchor else ""))

        def put(side, *parts):
            picker = get("#snapFile" + side)
            picker.set_input_files(list(parts))
            assert picker.input_value() == ""

        def drop(where, value):
            get(where).evaluate("""(node, content) => {
                const dt=new DataTransfer();
                dt.items.add(new File([content],"PRIVATE-DROP.json",{type:"application/json"}));
                node.dispatchEvent(new DragEvent("drop",{bubbles:true,cancelable:true,dataTransfer:dt}));
            }""", json.dumps(value, ensure_ascii=False))

        def save(selector):
            with page.expect_download() as result:
                click(selector)
            text = result.value.path().read_bytes().decode("utf-8")
            if selector == "#downloadCounts":
                stem = json.loads(text)["format"].split("/")[0]
                assert result.value.suggested_filename == stem + ".json"
            return text

        def search(value):
            get("#snapSearch").fill(value)
            get("#snapSearch").press("Enter")

        def source(which):
            return get("#state" + which)

        def verify_layout():
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")

        for lang in ("", "-zh"):
            start("rewind" + lang)
            expect(get("#changes")).to_be_visible()
            expect(get("#readerRoot")).to_be_hidden()
            expect(get("#countPairs")).to_have_text("5 / 5")
            expect(get("#whichTurn")).to_have_text("1 / 2")
            expect(get(".isA.snapCard")).to_contain_text("23:40")
            expect(get(".isB.snapCard")).to_contain_text("23:10")
            before = json.loads(save("#downloadCounts"))
            assert before["messages"]["movedOff"] == before["messages"]["edited"] == 1
            assert before["messages"]["repeated"] == 1
            assert before["before"]["visible"] == before["after"]["visible"] == 11
            for width in (320, 390, 768, 1280):
                page.set_viewport_size({"width": width, "height": 844})
                verify_layout()
            click(".openOriginal")
            expect(get("#changes")).to_be_hidden()
            expect(get("#path")).to_have_value("1")
            expect(get(".jump")).to_contain_text("23:40")
            txt = save("#txt")
            assert "23:40" in txt and "23:10" not in txt
            click("#returnVersions")
            click("[data-mode=edits]")
            expect(get("#countPairs")).to_have_text("1 / 5")
            expect(get(".snapCard.isA mark")).to_have_text("8")
            expect(get(".snapCard.isB mark")).to_have_text("9")
            assert json.loads(save("#downloadCounts")) == before
            click("[data-mode=copies]")
            expect(get(".openMatch")).to_be_visible()
            click(".openMatch")
            expect(get(".jump")).to_contain_text("6")
            click("#returnVersions")
            get("#snapFilter").select_option("only")
            expect(get("#countPairs")).to_have_text("2 / 5")
            expect(get(".snapCard")).to_have_count(1)
            get("#pairList button").last.click()
            expect(get(".snapCard.isB")).to_have_count(1)
            get("#snapFilter").select_option("all")
            search("23:40")
            expect(get("#countPairs")).to_have_text("1 / 5")
            expect(get(".snapCard.isA mark")).to_have_text("23:40")
            click("#lang")
            expect(get(".snapCard.isA")).to_contain_text("Lantern" if lang else "灯塔湾")
            click("#reverseExports")
            expect(get(".snapCard.isA")).to_contain_text("23:10")
            expect(get(".snapCard.isB")).to_contain_text("23:40")
            click("#forgetExports")
            expect(get("#snapReview")).to_be_hidden()
            assert "23:40" not in get("#changes").text_content()
            click("#backToReader")
            expect(get("#readerRoot")).to_be_visible()
        print("Default path recovery, direct export, edits, repeated words, filters, swap and both languages", engine, flush=True)

        start("rewritten")
        expect(get("#pairTitle")).to_have_text("Doors open")
        start("echo-zh")
        expect(get("#pairTitle")).to_have_text("站台编号")
        click("#lang")
        first, second = sample("before"), sample("after")
        first[0]["title"] = "PRIVATE-A <i>plain</i>"
        second[2]["title"] = "PRIVATE-B <b>literal</b>"
        secret = "PRIVATE-REPLY </script><img src='invalid'>"
        for item in (first[0], second[2]):
            item["id"] = "PRIVATE-EXPORT-ID"
            item["mapping"]["coast"]["message"]["content"]["parts"] = [secret]
            item["mapping"]["hidden"] = {
                "parent": "q",
                "message": {"author": {"role": "tool"},
                            "content": {"content_type": "text", "parts": ["PRIVATE-HIDDEN"]}},
            }
        package = archive([
            ("local/conversations-10.json", first[2:]),
            ("local/conversations-2.json", first[:2]),
            ("local/ignored.json", first),
            ("local/photo.jpg", b"PRIVATE-ASSET"),
        ])
        put("A", data(package, "PRIVATE-SOURCE.zip"))
        expect(source("A")).to_contain_text("2 parts")
        expect(get("#snapReview")).to_be_hidden()
        expect(source("B")).to_contain_text("Drop")
        put("B", data(second[:1]), data(second[1:], "PRIVATE-SECOND.json"))
        expect(get("#snapReview")).to_be_visible()
        expect(get("#pairTitle")).to_have_text("PRIVATE-B <b>literal</b>")
        expect(get("#pairMeta")).to_contain_text("File 2 · #2")
        expect(get("#turnDesk")).to_contain_text("PRIVATE-A")
        expect(get("#turnBody")).to_contain_text(secret)
        expect(get("#changes img,#pairTitle b,#turnDesk i:not(.miniLine i)")).to_have_count(0)
        assert "PRIVATE-HIDDEN" not in get("#changes").text_content()
        assert "PRIVATE-SOURCE" not in get("body").inner_text()
        assert "PRIVATE" not in save("#offline")
        report = save("#downloadCounts")
        assert "PRIVATE" not in report and "rows" not in json.loads(report)
        assert json.loads(report)["renamed"] == 1
        search("PRIVATE-HIDDEN")
        expect(get("#countPairs")).to_have_text("0 / 5")
        search("private-reply")
        expect(get(".snapCard.isA mark")).to_have_text("PRIVATE-REPLY")
        click(".openOriginal")
        expect(get(".jump")).to_contain_text(secret)
        assert "PRIVATE" not in save("#offline")
        click("#returnVersions")
        expect(get("#snapSearch")).to_have_value("private-reply")

        put("B", data(b'[{"PRIVATE-MALFORMED":'))
        expect(get("#snapStatus")).to_be_visible()
        expect(get("#snapReview")).to_be_hidden()
        expect(get("#downloadCounts")).to_have_count(0)
        expect(source("A")).to_contain_text("2 parts")
        assert "PRIVATE" not in get("#changes").text_content()
        drop("#changesHeading", second)
        expect(get("#snapStatus")).to_contain_text("Drop files")
        drop("#sourceB .token", second)
        expect(get("#snapStatus")).to_be_hidden()
        expect(get("#turnBody")).to_contain_text(secret)
        put("B", data(second), data([{"id": "PRIVATE-EXPORT-ID"}]))
        expect(get("[data-mode=check] strong")).to_have_text("3")
        click("[data-mode=check]")
        expect(get(".pending")).to_contain_text("more than once")
        expect(get("#turnNav")).to_be_hidden()
        expect(get(".openOriginal")).to_have_count(0)
        put("A", data(package, "one.zip"), data(first))
        expect(get("#snapStatus")).to_be_visible()
        expect(get("#snapReview")).to_be_hidden()
        click("#forgetExports")
        assert "PRIVATE" not in get("body").text_content()
        print("ZIP and multi-file input, literal text, privacy, drag targets, stale results and ambiguous IDs", engine, flush=True)

        start()
        library = sample("before")
        library[0]["title"] = "PRIVATE-LIBRARY"
        get("#files").set_input_files(data(library))
        expect(get("#title")).to_have_text("PRIVATE-LIBRARY")
        get("#query").fill("pine")
        expect(get("#path")).to_have_value("1")
        click("#versions")
        expect(get("#snapWaiting")).to_be_visible()
        click("#sampleExports")
        click(".openOriginal")
        click("#returnVersions")
        click("#backToReader")
        expect(get("#title")).to_have_text("PRIVATE-LIBRARY")
        expect(get("#query")).to_have_value("pine")
        expect(get("#path")).to_have_value("1")
        click("#versions")
        put("A", data(first))
        put("B", data(second))
        expect(get(".openOriginal")).to_be_visible()
        click(".openOriginal")
        click("#clear")
        assert "PRIVATE" not in get("body").text_content()
        click("#versions")
        expect(get("#snapReview")).to_be_hidden()

        # Hold a synthetic stream while changing one slot. Releasing that
        # stream after a new result is on screen must not revive the old data.
        page.evaluate("""() => {
          const native=File.prototype.stream;
          window.originalStream=native;
          File.prototype.stream=function(){
            if(this.name!=="DELAY.json")return native.call(this);
            const blob=this;
            return new ReadableStream({start(controller){
              window.finishHeld=async()=>{
                controller.enqueue(new Uint8Array(await blob.arrayBuffer()));
                controller.close();
              };
            }});
          };
        }""")
        put("A", data(first, "DELAY.json"))
        page.wait_for_function("typeof window.finishHeld==='function'")
        put("B", data(sample("after")))
        put("A", data(sample("before")))
        expect(get("#pairTitle")).to_have_text("The last train")
        page.evaluate("async() => {await window.finishHeld();File.prototype.stream=window.originalStream;}")
        click("#reverseExports")
        expect(get("#pairTitle")).to_have_text("The last train")
        assert "PRIVATE" not in get("body").text_content()
        click("#forgetExports")

        many = []
        for i in range(41):
            obj = sample("before")[1]
            obj["conversation_id"] = "PRIVATE-" + str(i)
            obj["title"] = "Conversation " + str(i)
            many.append(obj)
        put("A", data(many))
        put("B", data(list(reversed(many))))
        expect(get("#countPairs")).to_have_text("41 / 41")
        assert json.loads(save("#downloadCounts"))["matched"] == 41
        expect(get("#pairList button")).to_have_count(18)
        click("#newerPairs")
        expect(get("#pairTitle")).to_have_text("Conversation 18")
        click("#newerPairs")
        expect(get("#pairList button")).to_have_count(5)
        click("#olderPairs")
        expect(get("#pairTitle")).to_have_text("Conversation 18")
        expect(get("#whichTurn")).to_have_text("1 / 2")
        click("#newerTurn")
        expect(get("#whichTurn")).to_have_text("2 / 2")
        search("Conversation 40")
        expect(get("#countPairs")).to_have_text("1 / 41")
        # Contradictory keys must not silently collapse 82 records into 41.
        conflict = [{**item, "id": "conflicting"} for item in many]
        put("A", data(conflict))
        put("B", data(conflict))
        expect(get("#countPairs")).to_have_text("82 / 82")
        expect(get("[data-mode=check] strong")).to_have_text("82")
        assert json.loads(save("#downloadCounts"))["matched"] == 0
        click("#forgetExports")
        get("#followA").check()
        expect(get("#sourceB")).to_be_disabled()
        get("#focusWord").fill("PRIVATE-NO-HIT")
        put("A", data(sample("before")))
        expect(get("#snapStatus")).to_be_visible()
        expect(get("#sourceB")).to_be_disabled()
        assert "PRIVATE-NO-HIT" not in get("#snapStatus").text_content()
        get("#focusWord").fill("18:30")
        put("A", data(sample("before")))
        expect(get("#sourceB")).to_be_enabled()
        expect(get("#followA")).to_be_disabled()
        expect(get("#focusWord")).to_have_attribute("readonly", "")
        put("B", data(archive([("conversations.json", sample("after"))]), "later.zip"))
        expect(get("#countPairs")).to_have_text("1 / 1")
        expect(get("#pairTitle")).to_have_text("Doors open")
        expect(get("#snapNotice")).to_contain_text("A kept 1 of 4")
        expect(get("#reverseExports")).to_be_disabled()
        expect(get(".snapCard.isB")).to_contain_text("19:30")
        assert "18:30" not in get(".snapCard.isB").text_content()
        report=save("#downloadCounts")
        assert "18:30" not in report
        assert json.loads(report)["format"]=="branch-follow/1"
        assert json.loads(report)["after"]["scanned"]==4
        # A replacement forces a fresh B scan even if it is the same file.
        put("A", data(sample("before")))
        expect(get("#snapReview")).to_be_hidden()
        expect(get("#sourceB")).to_be_enabled()
        expect(source("B")).to_contain_text("Drop")
        drop("#sourceB .token", [])
        expect(get("#countPairs")).to_have_text("1 / 1")
        expect(get("#pairBadge")).to_have_text("Only in A")
        assert json.loads(save("#downloadCounts"))["matched"] == 0
        click("#forgetExports")
        expect(get("#focusWord")).to_have_value("")
        assert not get("#followA").is_checked()
        assert not errors, errors
        ctx.close()
        browser.close()
        print("Saved library, replacement races and key-based paging", engine, flush=True)


if __name__ == "__main__":
    main()
