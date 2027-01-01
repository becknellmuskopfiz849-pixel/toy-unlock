import json, urllib.request, concurrent.futures, time, sys

API = "https://api.bilibili.com/x/toy/list"
HDR = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131 Safari/537.36",
       "Referer": "https://www.bilibili.com/"}

def get(pn, ps=100):
    url = f"{API}?pn={pn}&ps={ps}"
    for attempt in range(4):
        try:
            r = urllib.request.Request(url, headers=HDR)
            with urllib.request.urlopen(r, timeout=25) as resp:
                d = json.loads(resp.read().decode())
            if d.get("code") == 0:
                return d["data"]
        except Exception as e:
            time.sleep(1 + attempt)
    return None

first = get(1, 100)
if not first:
    print("FAIL first page"); sys.exit(1)
total = first["data"] if False else first["total"]
ps = first["ps"]
pages = (total + ps - 1) // ps
print(f"total={total} ps={ps} pages={pages}", flush=True)

out = {}
def handle(data):
    for it in data.get("list") or []:
        if it.get("visibility") != "PUBLIC": continue
        url = it.get("url") or ""
        if "/toy/" not in url: continue
        slug = url.split("/toy/")[1].split("/")[0]
        if slug:
            out[slug] = {"id": it.get("id"), "t": it.get("title") or ""}

handle(first)
with concurrent.futures.ThreadPoolExecutor(max_workers=8) as ex:
    futs = {ex.submit(get, pn, ps): pn for pn in range(2, pages + 1)}
    done = 0
    for f in concurrent.futures.as_completed(futs):
        d = f.result()
        if d: handle(d)
        done += 1
        if done % 40 == 0:
            print(f"  {done}/{pages-1} pages, {len(out)} toys", flush=True)

compact = {k: [v["id"], v.get("t") or ""] for k, v in out.items()}
with open("toymap.json", "w", encoding="utf-8") as f:
    f.write(json.dumps(compact, ensure_ascii=False, separators=(",", ":")))
print("DONE", len(out), "toys written to toymap.json")
