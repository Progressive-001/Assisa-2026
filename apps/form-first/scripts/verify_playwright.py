import os
import subprocess
import sys
import time
from playwright.sync_api import sync_playwright

PORT = 4173
BASE_URL = f"http://127.0.0.1:{PORT}"
SHOT_DIR = "/tmp/assisa-verify"
os.makedirs(SHOT_DIR, exist_ok=True)


def wait_for_server(url: str, timeout: float = 15.0):
    import urllib.request
    start = time.time()
    while time.time() - start < timeout:
        try:
            with urllib.request.urlopen(url, timeout=1) as resp:
                if resp.status == 200:
                    return
        except Exception:
            time.sleep(0.25)
    raise RuntimeError(f"Server at {url} did not start within {timeout}s")


def main():
    server = subprocess.Popen(
        ["npx", "vite", "preview", "--port", str(PORT), "--host", "127.0.0.1", "--strictPort"],
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )
    try:
        wait_for_server(f"{BASE_URL}/try")
        print("Preview server running on", BASE_URL)

        matrix = [
            (390, 844, "light", "no-preference"),
            (390, 844, "light", "reduce"),
            (390, 844, "dark", "no-preference"),
            (390, 844, "dark", "reduce"),
            (1280, 800, "light", "no-preference"),
            (1280, 800, "light", "reduce"),
            (1280, 800, "dark", "no-preference"),
            (1280, 800, "dark", "reduce"),
        ]

        with sync_playwright() as p:
            browser = p.chromium.launch()

            for w, h, color_scheme, reduced_motion in matrix:
                label = f"{w}x{h}-{color_scheme}-{reduced_motion}"
                context = browser.new_context(
                    viewport={"width": w, "height": h},
                    color_scheme=color_scheme,
                    reduced_motion=reduced_motion,
                )
                page = context.new_page()

                console_errors = []
                page_errors = []
                external_requests = []

                page.on("console", lambda msg: console_errors.append(msg.text) if msg.type == "error" else None)
                page.on("pageerror", lambda err: page_errors.append(str(err)))
                page.on(
                    "request",
                    lambda req: external_requests.append(req.url)
                    if not req.url.startswith(BASE_URL)
                    and not req.url.startswith("data:")
                    and not req.url.startswith("blob:")
                    and "designarena.ai" not in req.url
                    and "rrweb" not in req.url
                    else None,
                )

                # The demo opens on its welcome; the form is two choices away.
                page.goto(f"{BASE_URL}/", wait_until="load")
                page.wait_for_timeout(350)
                assert page.locator("text=Start").first.is_visible(), f"[{label}] Welcome missing"
                page.locator("text=Start").first.click()
                page.wait_for_timeout(250)
                assert page.locator("text=What did you come for?").is_visible(), f"[{label}] Form choice missing"
                page.locator('[data-choice="bank"]').click()
                page.wait_for_timeout(250)
                assert page.locator("text=Which made-up customer").is_visible(), f"[{label}] Situations missing"
                page.locator('[data-scenario="salary"]').click()
                page.wait_for_timeout(350)

                # Core elements check
                stage = page.locator('[data-testid="form-stage"]')
                assert stage.count() == 1, f"[{label}] FormStage missing"

                caption = page.locator('[data-testid="assisa-caption"]')
                assert caption.is_visible(), f"[{label}] Caption missing"
                assert caption.get_attribute("aria-live") == "polite", f"[{label}] Caption missing aria-live=polite"

                cursor = page.locator('[data-testid="assisa-cursor"]')
                if reduced_motion == "reduce":
                    assert cursor.count() == 0, f"[{label}] Cursor must be hidden in reduced motion!"
                else:
                    assert cursor.count() == 1 and cursor.is_visible(), f"[{label}] Cursor must be visible!"

                # Theme token verification (desk dark vs light, paper stays light!)
                colors = page.evaluate("""() => {
                    const root = document.documentElement;
                    const style = getComputedStyle(root);
                    return {
                        theme: root.getAttribute('data-theme'),
                        desk: style.getPropertyValue('--desk').trim(),
                        paper: style.getPropertyValue('--paper').trim(),
                    };
                }""")
                assert colors["theme"] == color_scheme, f"[{label}] Expected theme {color_scheme}, got {colors}"
                if color_scheme == "dark":
                    assert colors["desk"].lower() == "#08090a", f"[{label}] Wrong dark desk: {colors['desk']}"
                    assert colors["paper"].lower() == "#f3f0e8", f"[{label}] Paper must stay light in dark mode: {colors['paper']}"
                else:
                    assert colors["desk"].lower() == "#f6f7f9", f"[{label}] Wrong light desk: {colors['desk']}"
                    assert colors["paper"].lower() == "#fcfbf7", f"[{label}] Wrong light paper: {colors['paper']}"

                # Screenshot initial state for visual inspection on key configs
                if label in (
                    "1280x800-light-no-preference",
                    "1280x800-dark-no-preference",
                    "390x844-light-no-preference",
                    "390x844-dark-reduce",
                ):
                    page.screenshot(path=f"{SHOT_DIR}/{label}-step1.png")

                # Tap suggestion for Step 1 (Savings account)
                sugg = page.locator('[data-testid="suggested-answer"]')
                assert sugg.is_visible(), f"[{label}] Suggestion missing on step 1"
                sugg.click()

                if reduced_motion == "reduce":
                    page.wait_for_timeout(150)
                else:
                    page.wait_for_timeout(1800)

                # Now on Step 2 (Full name) — tap suggestion to watch multi-act fill
                sugg = page.locator('[data-testid="suggested-answer"]')
                assert sugg.is_visible(), f"[{label}] Suggestion missing on step 2"
                assert "Adaeze" in (sugg.text_content() or ""), f"[{label}] Expected full name suggestion"
                sugg.click()

                if reduced_motion == "reduce":
                    page.wait_for_timeout(200)
                else:
                    # Wait for Title -> Surname -> First Name -> Other Names to complete
                    page.wait_for_timeout(7200)

                surname_text = page.locator('[data-field-id="surname"]').text_content() or ""
                first_text = page.locator('[data-field-id="first_name"]').text_content() or ""
                assert "Okafor" in surname_text, f"[{label}] Surname not filled: {surname_text}"
                assert "Adaeze" in first_text, f"[{label}] First name not filled: {first_text}"

                if label in ("1280x800-light-no-preference", "390x844-light-no-preference"):
                    page.screenshot(path=f"{SHOT_DIR}/{label}-step3-filled.png")

                assert len(external_requests) == 0, f"[{label}] External requests detected (CSP violation): {external_requests}"
                assert len(console_errors) == 0, f"[{label}] Console errors: {console_errors}"
                assert len(page_errors) == 0, f"[{label}] Page errors: {page_errors}"

                print(f"  PASS  {label}")
                context.close()

            # Full end-to-end read-back + Change -> Correction -> Resume -> Confirm -> Staff Console check
            for vp_name, w, h in [("desktop-readback", 1280, 800), ("phone-readback", 390, 844)]:
                context = browser.new_context(
                    viewport={"width": w, "height": h},
                    color_scheme="light",
                    reduced_motion="reduce",
                )
                page = context.new_page()
                page.goto(f"{BASE_URL}/", wait_until="load")
                page.wait_for_timeout(150)
                page.locator("text=Start").first.click()
                page.locator('[data-choice="bank"]').click()
                page.locator('[data-scenario="salary"]').click()
                page.wait_for_timeout(250)

                # Fill all 9 steps quickly via suggestions
                for step_i in range(9):
                    sugg = page.locator('[data-testid="suggested-answer"]')
                    sugg.wait_for(state="visible", timeout=4000)
                    sugg.click()
                    page.wait_for_timeout(180)

                # Verify read-back state
                yes_btn = page.locator('[data-testid="readback-yes-btn"]')
                change_btn = page.locator('[data-testid="readback-change-btn"]')
                yes_btn.wait_for(state="visible", timeout=4000)
                assert change_btn.is_visible()
                assert "Is this correct?" in (page.locator('[data-testid="assisa-caption"]').text_content() or "")

                # Verify button heights are 58px
                yes_box = yes_btn.bounding_box()
                assert yes_box and abs(yes_box["height"] - 58) <= 1, f"Yes button height expected 58px, got {yes_box}"

                page.screenshot(path=f"{SHOT_DIR}/{vp_name}.png")

                # Test Change -> tap Surname -> type Nwosu -> resume readback -> Confirm Yes -> Staff view
                if vp_name == "desktop-readback":
                    change_btn.click()
                    page.wait_for_timeout(120)
                    assert "Tap the field you want to change." in (page.locator('[data-testid="assisa-caption"]').text_content() or "")

                    page.locator('[data-field-id="surname"] button').click()
                    page.wait_for_timeout(120)
                    inp = page.locator('input[aria-label="Type your answer"]')
                    inp.fill("Nwosu")
                    inp.press("Enter")
                    page.wait_for_timeout(200)

                    # Should be back in read-back with updated surname
                    assert "Nwosu" in (page.locator('[data-field-id="surname"]').text_content() or "")
                    yes_btn.wait_for(state="visible", timeout=3000)
                    yes_btn.click()
                    page.wait_for_timeout(200)

                    # Visit Staff Console and verify corrected field + zero conversation
                    page.goto(f"{BASE_URL}/staff", wait_until="load")
                    page.wait_for_timeout(200)
                    body_text = page.locator("body").text_content() or ""
                    assert "Customer Confirmed" in body_text
                    assert "Nwosu" in body_text
                    assert "Surname" in body_text
                    assert "22481905317" not in body_text  # BVN masked by default!
                    page.screenshot(path=f"{SHOT_DIR}/staff-console.png")

                print(f"  PASS  {vp_name}")
                context.close()

            browser.close()
        print("ALL PLAYWRIGHT CHECKS PASSED!")
    finally:
        server.terminate()
        try:
            server.wait(timeout=5)
        except Exception:
            server.kill()


if __name__ == "__main__":
    main()
