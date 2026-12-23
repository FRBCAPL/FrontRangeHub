from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
    b = pw.chromium.launch(channel='msedge', headless=True, args=['--enable-gpu', '--use-angle=d3d11'])
    p = b.new_page()
    p.on('pageerror', lambda e: print('PAGEERROR', str(e)[:600]))
    p.on('console', lambda m: print('CONSOLE', m.type, m.text[:600]))
    p.on('response', lambda r: print('HTTP', r.status, r.url) if r.status >= 400 else None)
    p.on('requestfailed', lambda r: print('FAILED', r.url, r.failure))
    p.goto('http://127.0.0.1:8362/eightball.html')
    p.wait_for_timeout(10000)
    print(p.evaluate('({loading:document.querySelector("#loading").textContent,hidden:document.querySelector("#loading").hidden,eightball:!!window.eightball,practice:!!window.practice})'))
    b.close()
