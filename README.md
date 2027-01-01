# Toy 全解锁 · 静态版

粘贴 B站 Toy 分享链接，在解锁状态下直接游玩：免登录 / 免关注 / 免三连 / 免充电。

**打开站点：https://becknellmuskopfiz849-pixel.github.io/toy-unlock/**

## 原理

纯静态壳页（GitHub Pages）模拟 B站 Toy 宿主的 RPC 通道（`toy-sdk-rpc` postMessage 协议）：

- 作品页 iframe 直连 `bilibilitoy.com`，资源全部走 B站官方 CDN，本站不做任何代理；
- 作品里的 toy-sdk 检测到不在 B站宿主内时，会向父窗口发 `ready` / `request{kind:...}`；
- 壳页按协议应答 `hello` / `response`：关注=已关注、三连=已三连、充电=已解锁、
  登录=假身份（mid 13450091）、云存档=localStorage 本地兜底。

仅供学习研究，作品版权归各自作者所有，请支持正版：去 B站给喜欢的 Toy 作者三连。
