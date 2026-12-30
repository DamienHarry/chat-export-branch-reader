"""Check mixed-provider and file-order imports with synthetic data in the built page."""
from pathlib import Path
import json
import os

from playwright.sync_api import sync_playwright, expect

from browser_test import ROOT, ORIGIN, archive
from browser_snapshots import data


def sample(name):
    return json.loads((ROOT / "examples/account" / (name + ".json")).read_text(encoding="utf-8"))


def check():
    engine = os.getenv("TEST_ENGINE", "chromium")
    if engine not in ("chromium", "firefox", "webkit"):
        raise ValueError("Unexpected browser")
    raw = (ROOT / "index.html").read_bytes()
    errors = []
    with sync_playwright() as pw:
        browser = getattr(pw, engine).launch(executable_path=os.getenv(engine.upper() + "_PATH") or None)
        context = browser.new_context(locale="en-US", offline=engine == "chromium", accept_downloads=True)

        def local(route):
            if route.request.url.split("#")[0] == ORIGIN:
                return route.fulfill(content_type="text/html; charset=utf-8", body=raw)
            errors.append("Unexpected network request")
            route.abort()

        context.route("**/*", local)
        page = context.new_page()
        page.set_default_timeout(15000)
        page.on("pageerror", lambda err: errors.append(str(err)))
        get, click = page.locator, page.click

        def start(where):
            page.goto("about:blank")
            page.goto(ORIGIN + where)

        def save(selector):
            with page.expect_download() as download:
                page.click(selector)
            return download.value.path().read_text(encoding="utf-8")

        def layout(width):
            page.set_viewport_size({"width": width, "height": 905})
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"), width

        def put(side, item):
            get("#snapFile" + side).set_input_files(item)

        for lang in ("en", "zh"):
            start("#claude" if lang == "en" else "#claude-zh")
            expect(get("html")).to_have_attribute("lang", lang)
            expect(get("#accountNote")).to_be_visible()
            expect(get("#countPairs")).to_have_text("2 / 2")
            expect(get("#pairMeta")).to_contain_text("Claude")
            expect(get("#pairList button").last).to_contain_text("ChatGPT")
            expect(get(".snapCard.isA")).to_contain_text("17")
            expect(get(".snapCard.isB")).to_contain_text("42")
            assert json.loads(save("#downloadCounts"))["matched"] == 2
            for width in (320, 375, 480, 768, 1070, 1290):
                layout(width)
            if os.getenv("CAPTURE_DOCS") == "1":
                page.screenshot(path=ROOT / ("account-" + lang + ".png"))
            click(".openOriginal")
            expect(get("#path")).to_have_value("1")
            expect(get("#about")).to_contain_text("Claude")
            text = save("#md")
            assert "17" in text and "42" not in text
            click("#returnVersions")
            get("#pairList button").last.click()
            expect(get("#pairMeta")).to_contain_text("ChatGPT")
            click("#lang")
            expect(get("#pairMeta")).to_contain_text("ChatGPT")
            click("#reverseExports")
            expect(get("#countPairs")).to_have_text("2 / 2")

        start("")
        click("#versions")
        expect(get("#tryClaude")).to_be_visible()
        for width in (320, 390, 780, 1200):
            layout(width)
        click("#tryClaude")
        expect(get("#accountNote")).to_be_visible()
        click("#forgetExports")
        get("#followA").check()
        get("#focusWord").fill("east stairs")
        put("A", data(sample("before")))
        expect(get("#sourceB")).to_be_enabled()
        body = archive([("conversations.json", sample("after")), ("ignored.bin", b"not read")])
        put("B", data(body, "local.zip"))
        expect(get("#countPairs")).to_have_text("1 / 1")
        counts = json.loads(save("#downloadCounts"))
        assert counts["after"]["scanned"] == 2 and counts["matched"] == 1
        assert counts["messages"]["movedOff"] == 1
        click("#forgetExports")

        flat = sample("before")[0]
        for msg in flat["chat_messages"]:
            msg.pop("parent_message_uuid")
        flat["chat_messages"][1].update({
            "text": "PRIVATE-FALLBACK",
            "attachments": [{"extracted_content": "PRIVATE-ATTACHMENT"}],
            "content": [
                {"type": "text", "text": "Visible line 17"},
                {"type": "thinking", "text": "PRIVATE-BLOCK"},
                {"type": "tool_result", "content": "PRIVATE-TOOL"},
            ],
        })
        put("A", data(flat))
        put("B", data(flat))
        expect(get("#pairList button")).to_have_count(2)
        counts = json.loads(save("#downloadCounts"))
        assert counts["matched"] == 0 and counts["counts"]["check"] == 2
        click(".openList")
        expect(get("#warning")).to_contain_text("file order")
        expect(get("#trailFrom")).to_contain_text("File order")
        expect(get("#compare")).to_be_hidden()
        expect(get("#messageList")).to_contain_text("Visible line 17")
        for selector in ("#txt", "#md"):
            text = save(selector)
            assert "File order only" in text and "Visible line 17" in text and "PRIVATE-" not in text
        assert "PRIVATE-" not in get("body").inner_text()
        assert "PRIVATE-" not in save("#offline")
        click("#returnVersions")
        click("#forgetExports")
        click("#backToReader")
        get("#files").set_input_files(data(flat))
        expect(get("#warning")).to_contain_text("file order")
        get("#query").fill("west desk")
        expect(get("#messageList .jump")).to_contain_text("42")
        click("#lang")
        expect(get("#warning")).to_contain_text("文件顺序")
        layout(320)
        click("#clear")
        assert "Visible line 17" not in get("body").inner_text()
        assert not errors, errors
        print(engine, "verified branch recovery, provider separation, ZIP follow, file order and text privacy")
        browser.close()


if __name__ == "__main__":
    check()
