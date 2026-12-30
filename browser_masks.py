"""Use synthetic conversations and block all external requests."""
from pathlib import Path
import json
import os

from playwright.sync_api import expect, sync_playwright

ROOT=Path(__file__).resolve().parent
URL="https://mask.test/"
marker="PRIVATE_摘录_123"


def test(browser, engine, lang):
    ctx=browser.new_context(offline=engine=="chromium", accept_downloads=True,
        locale="en-US" if lang=="zh" else "zh-CN", viewport={"width":1250,"height":950})
    errors=[]
    def route(r):
        if r.request.url==URL:
            return r.fulfill(path=ROOT/"index.html",content_type="text/html; charset=utf-8")
        errors.append(r.request.url[:80])
        r.abort()
    ctx.route("**/*",route)
    p=ctx.new_page()
    documents=[]
    p.on("pageerror",lambda e:errors.append(str(e)))
    p.on("download",lambda d:documents.append(d.suggested_filename))
    p.set_default_timeout(10000)
    p.goto(URL+"#mask"+("-zh" if lang=="zh" else ""))
    loc=p.locator
    preview=p.frame_locator("#clipPreview").locator("body")

    def fit():
        assert p.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
        assert loc("#clip").evaluate("e=>e.scrollWidth <= e.clientWidth + 1")

    def download(kind):
        with p.expect_download() as event:
            loc("#clipSave").click()
        d=event.value
        assert d.suggested_filename=="conversation-excerpt."+kind
        raw=d.path().read_bytes().decode()
        d.delete()
        if kind=="html":
            assert raw==loc("#clipPreview").get_attribute("srcdoc")
        else:
            assert raw==loc("#clipSource").text_content()
        return raw

    def masked(value):
        assert value.count("⟦…⟧")==4 and "Gate 7" in value
        for word in ("Lan","Ｌ","ＢＡＹ","Bay","reviewTitle","source lines","原文第","<script"):
            assert word not in value

    expect(loc("html")).to_have_attribute("lang",lang)
    expect(loc("#clipReview")).to_be_visible()
    expect(loc("#reviewWhere")).to_contain_text("#2")
    expect(loc("#reviewWhere")).to_contain_text("2–3")
    expect(loc("#clipSave")).to_be_disabled()
    expect(preview).to_contain_text("ＬＡＮＴＥＲＮ")
    for width in [320,360,411,760,761,854,1250]:
        p.set_viewport_size({"width":width,"height":950})
        fit()
    loc("#clipMore").click()
    expect(loc("#clipSave")).to_be_enabled()
    expect(preview).not_to_contain_text("ＬＡＮＴＥＲＮ")
    expect(loc("#clipMore")).to_have_attribute("aria-pressed","true")
    if os.getenv("CAPTURE_DOCS")=="1":
        loc("#clip").screenshot(path=ROOT/("variants-"+lang+".png"))
    masked(download("html"))
    loc("#clipFormat").select_option("md")
    masked(download("md"))
    loc("#clipExact").click()
    assert "ＬＡＮＴＥＲＮ" in download("md")
    loc("#clipChecks input").last.uncheck()
    expect(loc("#clipReview")).to_be_hidden()
    expect(loc("#clipSave")).to_be_enabled()
    loc("#clipChecks input").last.check()
    expect(loc("#clipReview")).to_be_visible()
    expect(loc("#clipSave")).to_be_disabled()
    loc("#clipMore").click()
    # A silently restored phrase or checkbox cannot download a different selection.
    loc("#clipTerms").evaluate("e=>e.value='LANTERN BAY'")
    loc("#clipSave").click()
    expect(loc("#clipSave")).to_be_disabled()
    loc("#clipMore").click()
    loc("#clipChecks input").first.evaluate("e=>e.checked=false")
    loc("#clipSave").click()
    expect(loc("#clipSave")).to_be_disabled()
    expect(loc("#clipSource")).not_to_contain_text("Can I share")
    assert len(documents)==3
    loc("#clipFormat").select_option("html")
    loc("#clipTerms").fill("A")
    loc("#clipTerms").fill("Can I share\nGATE 7")
    expect(loc("#clipReview")).to_be_visible()
    expect(loc("#clipSave")).to_be_disabled()
    loc("#clipMore").click()
    expect(loc("#clipSave")).to_be_enabled()
    assert "Gate 7" not in download("html")
    p.keyboard.press("Escape")
    expect(loc("#clip")).to_be_hidden()
    expect(loc("#clipTerms")).to_have_value("")
    assert loc("#reviewWhere").text_content()=="" and loc("#clipPreview").get_attribute("srcdoc") is None

    # Try the real import path with mixed-width letters and a private title.
    conversation={"title":marker,"current_node":"end","mapping":{"end":{"parent":None,
        "message":{"author":{"role":"assistant"},"content":{"content_type":"text",
            "parts":["Kept 星桥街\nCAFÉ\ncafe\u0301\nＣＡＦＥ\u0301"]}}}}}
    loc("#files").set_input_files({"name":"conversations.json","mimeType":"application/json",
        "buffer":json.dumps([conversation],ensure_ascii=False).encode()})
    expect(loc("body")).to_contain_text(marker)
    loc("#excerpt").click()
    loc("#clipTerms").fill("CAFÉ")
    expect(loc("#clipSave")).to_be_disabled()
    expect(loc("#clipReview")).to_be_visible()
    loc("#clipMore").click()
    val=download("html")
    assert val.count("⟦…⟧")==3 and "Kept 星桥街" in val
    assert not any(x in val for x in (marker,"cafe","ＣＡＦＥ","CAFÉ"))
    loc("#clipClose").click()
    with p.expect_download() as saved:
        loc("#offline").click()
    copy=saved.value.path().read_bytes()
    assert marker.encode() not in copy and "星桥街".encode() not in copy
    assert p.evaluate("!localStorage.length && !sessionStorage.length")
    ctx.close()
    assert not errors,errors
    print(engine,lang,"HTML and Markdown, exact and expanded, stale form state, real import, private app copy, 7 widths passed")


if __name__=="__main__":
    engine=os.getenv("TEST_ENGINE","chromium")
    assert engine in ("chromium","firefox","webkit")
    with sync_playwright() as pw:
        b=getattr(pw,engine).launch(executable_path=os.getenv(engine.upper()+"_PATH"))
        for lang in ["en","zh"]:
            test(b,engine,lang)
        b.close()
