#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
把 B站 Toy 作品页镜像成「同源可注入」的静态页。

原理：
  GitHub Pages 只能放同源文件，而同源页面才能注入 window.toy。
  作品页 HTML 本身很小（5~60KB），资源全在 CDN 上。
  所以：抓 HTML → 加 <base href="CDN作品目录/"> 让相对路径指向 CDN →
        插入解锁桩 → 存成 m/<slug>.html（同源）→ 直接打开就是本机版效果。

用法：
  python3 mirror.py --top 300          # 抓前 300 个热门作品
  python3 mirror.py --slug xiaojingyu  # 只抓一个
"""
import json, os, re, sys, time, urllib.request, argparse, concurrent.futures

UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
HDR = {"User-Agent": UA, "Referer": "https://www.bilibili.com/", "Accept-Language": "zh-CN,zh;q=0.9"}
API = "https://api.bilibili.com/x/toy/list"
CDN = "https://www.bilibilitoy.com"
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "m")
STUB = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "stub.js")


def http_get(url, timeout=30):
    for attempt in range(3):
        try:
            req = urllib.request.Request(url, headers=HDR)
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return r.status, r.read(), dict(r.headers)
        except Exception:
            if attempt == 2:
                return 0, b"", {}
            time.sleep(1 + attempt)


def load_toymap():
    """从 toymap.json 读取全站映射（slug -> [id, title]）"""
    for cand in [os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "toymap.json"),
                 "toymap.json"]:
        if os.path.exists(cand):
            with open(cand, encoding="utf-8") as f:
                m = json.load(f)
            return [{"slug": k, "id": v[0], "title": v[1] if len(v) > 1 else k, "play": 0}
                    for k, v in m.items()]
    return []


def fetch_toy_list(pages=5, ps=100):
    """取作品列表（API 分页，ps 上限 20）"""
    items = []
    for pn in range(1, pages + 1):
        st, body, _ = http_get(f"{API}?pn={pn}&ps={ps}&sort=play")
        if st != 200:
            continue
        try:
            d = json.loads(body.decode())
        except Exception:
            continue
        for it in (d.get("data") or {}).get("list") or []:
            if it.get("visibility") != "PUBLIC":
                continue
            url = it.get("url") or ""
            if "/toy/" not in url:
                continue
            slug = url.split("/toy/")[1].split("/")[0]
            items.append({
                "slug": slug,
                "id": it.get("id"),
                "title": it.get("title") or slug,
                "play": it.get("play_count") or 0,
            })
    # 去重 + 按播放量排序
    seen, out = set(), []
    for x in sorted(items, key=lambda a: -a["play"]):
        if x["slug"] in seen:
            continue
        seen.add(x["slug"])
        out.append(x)
    return out


def resolve_ver(slug, toy_id):
    """用 id-v1 让 CDN 302 到最新版本，返回真实版本目录"""
    import urllib.error
    url = f"{CDN}/toy/{slug}/{toy_id}-v1/index.html"
    req = urllib.request.Request(url, headers=HDR)
    class NoRedirect(urllib.request.HTTPRedirectHandler):
        def redirect_request(self, *a, **k):
            return None
    opener = urllib.request.build_opener(NoRedirect)
    try:
        opener.open(req, timeout=20)
        return None
    except urllib.error.HTTPError as e:
        if e.code in (301, 302, 303, 307, 308):
            loc = e.headers.get("Location") or ""
            m = re.search(r"/toy/[^/]+/([^/]+)/index\.html", loc)
            return m.group(1) if m else None
    except Exception:
        return None
    return None


def build_one(item, stub_text):
    slug, toy_id = item["slug"], item["id"]
    # 直接 GET id-v1（urllib 自动跟随 302 到最新版），一次请求同时完成解析+抓取
    st, body, hdr = http_get(f"{CDN}/toy/{slug}/{toy_id}-v1/index.html")
    if st != 200 or not body:
        return None
    text0 = body.decode("utf-8", "ignore")
    # 从返回的 HTML 里抠真实版本目录（页内资源路径带版本号）
    mver = re.search(r"/toy/" + re.escape(slug) + r"/([0-9]+-v[0-9]+)/", text0)
    if not mver:
        return None
    ver = mver.group(1)
    base_url = f"{CDN}/toy/{slug}/{ver}/"
    st, body, hdr = http_get(base_url + "index.html")
    if st != 200 or not body:
        return None
    try:
        html = body.decode("utf-8", "ignore")
    except Exception:
        return None
    if "<html" not in html.lower():
        return None

    # 不兼容检测：ES module 页（跨域 CORS 加载会 403）或含 modes/ 子页（顶层导航会触发
    # B站防嵌套跳转）→ 这两类保持走兼容模式（play.html iframe），不生成坏镜像
    low = html.lower()
    if 'type="module"' in low or "type='module'" in low or "/modes/" in low:
        return None

    # 去掉「不在 iframe 就跳回 bilibili.com」的脚本
    html = html.replace("if(window.self===window.top){window.location.replace",
                        "if(false){window.location.replace")
    # /toy/... 绝对路径 → CDN 绝对地址
    html = re.sub(r'(src|href)="/toy/', r'\1="' + CDN + '/toy/', html)

    meta = json.dumps({"toy_id": int(toy_id), "author_mid": 0, "room": False}, separators=(",", ":"))
    inj = (
        f'<base href="{base_url}">'
        f'<script>window.__TOY_META__={meta};window.__TOY_SLUG__="{slug}";</script>'
        f'<script>{stub_text}</script>'
    )
    m = re.search(r"<head[^>]*>", html, re.I)
    html = (html[:m.end()] + inj + html[m.end():]) if m else (inj + html)

    # 尺寸兜底（拆掉 B站宿主的 100% 高度限制）
    html = html.replace("</head>",
                        "<style>html,body{margin:0;height:100%;overflow:hidden}</style></head>", 1)

    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, slug + ".html")
    with open(path, "w", encoding="utf-8") as f:
        f.write(html)
    return {"slug": slug, "ver": ver, "bytes": len(html), "title": item["title"]}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--top", type=int, default=300, help="抓热门前 N 个")
    ap.add_argument("--slug", default=None, help="只抓一个作品")
    ap.add_argument("--workers", type=int, default=6)
    args = ap.parse_args()

    stub_text = open(STUB, encoding="utf-8").read()

    toys = load_toymap()
    by_slug = {x["slug"]: x for x in toys}
    if args.slug:
        if args.slug not in by_slug:
            print("toymap 里没有这个作品:", args.slug)
            return 1
        items = [by_slug[args.slug]]
    else:
        items = toys[: args.top]

    print(f"目标 {len(items)} 个作品")
    done, fail = 0, 0
    with concurrent.futures.ThreadPoolExecutor(max_workers=args.workers) as ex:
        futs = [ex.submit(build_one, it, stub_text) for it in items]
        for f in concurrent.futures.as_completed(futs):
            r = f.result()
            if r:
                done += 1
                if done % 20 == 0:
                    print(f"  {done} ok, {fail} fail", flush=True)
            else:
                fail += 1

    # 索引：哪些作品已镜像
    idx = {}
    if os.path.isdir(OUT):
        for fn in os.listdir(OUT):
            if fn.endswith(".html"):
                idx[fn[:-5]] = True
    with open(os.path.join(os.path.dirname(OUT), "mirrored.json"), "w", encoding="utf-8") as f:
        json.dump({"slugs": sorted(idx), "n": len(idx)}, f, ensure_ascii=False, separators=(",", ":"))
    print(f"DONE: {done} 成功, {fail} 失败, 共镜像 {len(idx)} 个")
    return 0


if __name__ == "__main__":
    sys.exit(main())
