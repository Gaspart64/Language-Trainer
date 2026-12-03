#!/usr/bin/env python3
"""Run the Reader smoke flow against a served static build (requires Python Playwright + Chromium)."""
from __future__ import annotations
import argparse
import json
from datetime import datetime, timezone
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_REPORT = ROOT / "reports" / "reader-browser-smoke.json"


def run(base_url: str, report_path: Path) -> dict:
    result = {
        "run_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "base_url": base_url,
        "viewport": {"width": 390, "height": 844},
        "flow": [],
    }
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(headless=True, executable_path="/usr/bin/chromium", args=["--no-sandbox"])
        result["browser"] = browser.version
        context = browser.new_context(viewport=result["viewport"], service_workers="allow")
        page = context.new_page()
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.goto(base_url, wait_until="domcontentloaded")
        expect(page.locator(".home-intro h1")).to_be_visible(timeout=30000)
        page.evaluate("() => navigator.serviceWorker.ready.then(() => true)")
        if not page.evaluate("() => Boolean(navigator.serviceWorker.controller)"):
            page.reload(wait_until="domcontentloaded")
        page.wait_for_function("() => Boolean(navigator.serviceWorker.controller)", timeout=30000)
        result["flow"].append("app loaded and service worker controls page")

        page.locator("#settings-open").click()
        expect(page.locator(".settings-page h1")).to_be_visible()
        page.locator("#unlock-all").click(no_wait_after=True)
        expect(page.locator(".home-intro h1")).to_be_visible(timeout=5000)
        expect(page.locator("#toast")).to_contain_text("All populated units", timeout=5000)
        page.locator("#settings-open").click()
        expect(page.locator("#unlock-all")).to_be_checked()
        page.locator("#back-home").click()
        result["flow"].append("settings unlock-all change returns to home")

        page.locator("#reader-open").click()
        expect(page.locator(".reader-heading h1")).to_be_visible()
        passage = "La casa es pequeña."
        page.locator("#reader-input").fill(passage)
        page.locator("#reader-submit").click()
        expect(page.locator("#reader-match-count")).to_contain_text("of", timeout=30000)
        expect(page.locator("#reader-dictionary-status")).to_contain_text("available offline", timeout=30000)
        rendered_words = page.locator("#reader-display [data-reader-word]")
        assert [word.strip() for word in rendered_words.all_text_contents()] == ["La", "casa", "es", "pequeña"]
        slider = page.locator("#reader-helper")
        expect(slider).to_be_enabled()
        slider.evaluate("el => { el.value = '100'; el.dispatchEvent(new Event('input', { bubbles: true })); }")
        expect(page.locator("#reader-helper-value")).to_have_text("100%")
        expect(page.locator("#reader-display .reader-gloss").first).to_be_visible()
        expect(page.locator("#reader-display")).to_contain_text("house")
        expect(page.locator("#reader-display")).to_contain_text(".")
        word = page.locator('[data-reader-word]').filter(has_text=__import__('re').compile(r"^es$"))
        word.click()
        expect(page.locator("#reader-details")).to_contain_text("ser")
        result["flow"].append("paste/read, slider to 100%, tap on es shows ser detail")

        page.evaluate("() => navigator.serviceWorker.ready.then(() => true)")
        context.set_offline(True)
        page.reload(wait_until="domcontentloaded")
        expect(page.locator(".home-intro h1")).to_be_visible(timeout=30000)
        page.locator("#reader-open").click()
        page.locator("#reader-input").fill(passage)
        page.locator("#reader-submit").click()
        expect(page.locator("#reader-match-count")).to_contain_text("of", timeout=30000)
        expect(page.locator("#reader-dictionary-status")).to_contain_text("available offline", timeout=30000)
        slider = page.locator("#reader-helper")
        slider.evaluate("el => { el.value = '100'; el.dispatchEvent(new Event('input', { bubbles: true })); }")
        expect(page.locator("#reader-display .reader-gloss").first).to_be_visible()
        expect(page.locator("#reader-details")).not_to_contain_text("Dictionary request failed")
        result["flow"].append("offline reload reopens cached app and passage dictionary")
        result["horizontal_overflow_px"] = page.evaluate("() => document.documentElement.scrollWidth - document.documentElement.clientWidth")
        if result["horizontal_overflow_px"] > 2:
            raise AssertionError(f"Phone viewport has horizontal overflow: {result['horizontal_overflow_px']} px")
        if errors:
            raise AssertionError("Browser page errors: " + " | ".join(errors))
        result["page_errors"] = errors
        result["ok"] = True
        context.close()
        browser.close()

    report_path.parent.mkdir(parents=True, exist_ok=True)
    report_path.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return result


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--url", default="http://127.0.0.1:8000/")
    parser.add_argument("--report", type=Path, default=DEFAULT_REPORT)
    args = parser.parse_args()
    try:
        print(json.dumps(run(args.url, args.report), ensure_ascii=False, indent=2))
    except Exception as error:
        print(json.dumps({"ok": False, "error": str(error)}, ensure_ascii=False, indent=2))
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
