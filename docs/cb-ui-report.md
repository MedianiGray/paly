# 结局图鉴 / 共谋入口 · 浏览器实测

- build：`index.html` 399268 B · sha256 前 12 位 `bb08654b89c5`
- 图鉴卡片数：20（应 ≥ 20）
- 未解锁卡显示「？？？」：20/20（设计如此，通关才出标题）
- 共谋四条 hint 命中「· 共谋。」：4/4（其余 16 条不含该词）
- 共谋四条标题（通关后可见）：两个人的实验、先付钱的人、两个人的规矩、今天这瓶水
- 锁文案（`pact_*` 旗名）出现：4/4
- JS 错误：0
- 判定：**PASS**

截图：`docs/screens/cb-gallery-bb08654b89c5.png`（文件名带同一指纹，换构建就对不上）

复跑：`python3 tools/build.py --assets local --out index.html && python3 tools/probe_cb_ui.py`
