# Toy 全解锁

粘贴 B站 Toy 分享链接，在解锁状态下直接游玩：免登录 / 免关注 / 免三连 / 免充电。

**打开：https://becknellmuskopfiz849-pixel.github.io/toy-unlock/**

## 两种模式

| 模式 | 触发条件 | 原理 | 解锁可靠性 |
|---|---|---|---|
| **同源镜像**（推荐） | 该作品已镜像（热门作品，`m/<workslug>.html`） | 抓作品 HTML + `<base>` 指向 B站 CDN + 注入解锁桩，页面跑在本站同源下 → 直接接管 `window.toy` | 100%（等同本机版） |
| **兼容模式** | 未镜像的作品 | iframe 直连 CDN + 模拟 B站宿主的 `toy-sdk-rpc` postMessage 协议 | 大部分作品可用 |

## 链接解析

- 首页把链接解析成 `slug`，再查 `toymap.json`（全站 ~6800 个作品的 `slug → [id,title]`）
- 有 id 时用 `…/<id>-v1/index.html`，B站 CDN 会 **302 跳到最新版本**，所以永远不用维护版本号
- 未收录的作品回退到无版本路径（`lingxu` 这类作品本来就没有版本目录）

## 自动更新

`.github/workflows/update-toymap.yml` 每天 03:17 UTC：

1. `scripts/grab_map.py` 抓全站 `slug→id` 表
2. `scripts/mirror.py` 镜像热门前 N 个作品成同源页
3. 有变化自动 commit 回 `pages` 分支

## 本地生成镜像

```bash
cd scripts
python3 mirror.py --slug xiaojingyu     # 单个
python3 mirror.py --top 400 --workers 4 # 批量
```

仅供学习研究，作品版权归各自作者。喜欢的话请去 B站给作者三连。
