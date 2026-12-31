# 正文级读世界（wtext）浏览器实测

- build 指纹：415655 B / sha256 16f045e05c81
- 用例：5 条 + 1 条对照（状态清零必须消失）

- PASS `c4` world={'event:memory_seen': 1} → 「你刚才看完了那段记忆」（反向句 `你提前断开了共振` 泄漏：False）
- PASS `c4` world={'event:memory_cut': 1} → 「你提前断开了共振」（反向句 `你刚才看完了那段记忆` 泄漏：False）
- PASS `b2` world={'visit:med': 2} → 「这层楼你今天是第二次来了」
- PASS `w5` world={'event:mirror': 1} → 「镜子那面墙你照过」
- PASS `z1b` world={'visit:med': 1} → 「这层楼你走过两次了」
- 对照：`b2` 状态清零后该句消失 = True

- JS 错误：0
- 判定：PASS

截图（同一指纹）：`wtext-ui-16f045e05c81.png`

复跑：`python3 tools/build.py --assets local --out index.html && python3 tools/probe_wtext_ui.py`
