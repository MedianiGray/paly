# 把纯前端单体接上云端：两条路，照抄即可

现在线上那台机器是**纯前端单体**：所有档案存在各自浏览器的 `localStorage` 里，不上传任何东西。
接上云端只多一件事：**一张全站共用的榜**。前端不用改，把地址填进单体中枢的「总控台」即可。

两条路都给了完整代码，都在本目录里。

---

## 先选路

| | A · Cloudflare Workers | B · 腾讯云开发 CloudBase |
|---|---|---|
| 费用 | 免费额度每天 10 万次请求，校园站点用不完 | 有免费额度（按量计费，超出才付费） |
| 实名 | 不要 | **要**（微信扫码实名，你本人操作） |
| 国内访问 | 通常能通，偶有波动 | 国内直连，最稳 |
| 上手 | 一条命令部署 | 控制台点几下 + 上传代码包 |
| 数据落点 | Workers KV（键值） | 云数据库集合 `paly_runs` |
| 适合 | 想立刻看到榜 | 要求国内访问稳定、愿意实名 |

**我的判断**：先走 A 把链路跑通（十分钟、零成本、不用实名），确认中枢能连上；之后如果要长期给同学用、要求国内稳，再走 B。两边接口契约一模一样，换路只需在中枢里改一个地址。

实名、开通、付费这三步只能你本人做，我把代码、命令、参数位置全部写死在下面对应小节。

---

## A · Cloudflare Workers（推荐先走这条）

### A1 准备
1. 注册 Cloudflare 账号：<https://dash.cloudflare.com/sign-up>（邮箱即可，免费）。
2. 本机装 Node 18+，然后：

```bash
cd cloud
npm install          # 只装 wrangler，一个开发依赖
npx wrangler login   # 浏览器弹窗授权，登录你刚注册的账号
```

### A2 建 KV 命名空间（这就是存榜的柜子）

```bash
npx wrangler kv namespace create PALY
```

输出里有一行 `id = "xxxxxxxxxxxxxxxx"`。**把这个 id 填进 `cloud/wrangler.toml` 的 `kv_namespaces[0].id`**（现在那里是占位串）。

### A3 部署

```bash
npx wrangler deploy
```

成功后终端会打印形如：

```
https://paly-cloud.<你的子域>.workers.dev
```

**这个地址就是 endpoint**，形如 `https://paly-cloud.abc123.workers.dev`（不带结尾斜杠）。

### A4 放行你的站点（CORS）
`cloud/wrangler.toml` 里已经写好：

```toml
[vars]
ALLOW_ORIGIN = "https://medianigray.github.io"
```

如果要连本地调试页，改成 `"*"` 再 `npx wrangler deploy` 一次（`*` 意味着任何网站都能往你的榜里写，调试期可以，长期别用）。

### A5 自检（三条 curl，全过才算通）

```bash
BASE="https://paly-cloud.abc123.workers.dev"     # 换成你自己的

curl -s "$BASE/health"
# 期望：{"ok":true,"v":1,"pages":40}

curl -s -X POST "$BASE/runs" -H 'content-type: application/json' \
  -d '{"k":"lru","s":3060,"r":"GODLIKE","ch":2}'
# 期望：{"ok":true,"id":"lru-...","rank":1}

curl -s "$BASE/top?k=lru&n=5"
# 期望：{"ok":true,"k":"lru","rows":[{"n":"匿名","s":3060,"r":"GODLIKE","t":...}]}
```

三条都回 `ok:true`，就把它填进中枢（下一节）。

### A6 之后怎么改
- 改代码：编辑 `cloud/worker.js` → `npx wrangler deploy`。
- 看日志：`npx wrangler tail`。
- 清空某张榜：`npx wrangler kv key delete --binding=PALY "top:lru"`。

---

## B · 腾讯云开发 CloudBase

> 这一节的三步（注册、实名、开通环境）必须你本人操作；下面是每一步点哪里、填什么。

### B1 注册与实名
1. 打开 <https://console.cloud.tencent.com/tcb>，用微信或 QQ 登录。
2. 首次进入会要求**实名认证**（个人：身份证 + 人脸；企业另说）。校园个人用途选个人。
3. 实名通过后「新建环境」：计费方式选**按量计费**，套餐选免费的入门档；环境名填 `paly`，地域选**广州**（离南宁近）。
4. 建完记下 **环境 ID**，形如 `paly-1abc2d3e`。

### B2 建集合与索引
控制台 → 数据库 → 新建集合，名字 **`paly_runs`**。权限选「所有用户可读，仅创建者可写」（云函数用管理员身份写，不受这条限制）。

集合建好后加两条索引（数据库 → paly_runs → 索引管理）：
- `k` 升序 + `s` 降序（复合索引，榜单查询用）
- `ip` 升序（防刷计数用）

### B3 上传云函数
1. 控制台 → 云函数 → 新建 → 函数名 **`rank`**，运行时 **Node.js 16**。
2. 把 `cloud/cloudbase/rank/` 整个目录（含 `index.js` 和 `package.json`）打包成 zip 上传，或在「在线编辑」里直接粘贴 `index.js` 内容。
3. 依赖装 `@cloudbase/node-sdk`（在线编辑页有「依赖安装」，点一下装好）。

### B4 开 HTTP 访问
云函数详情 → **HTTP 访问服务** → 新增触发路径：
- 路径：`/rank`
- 方法：`GET, POST, OPTIONS`
- 免鉴权：**开**（榜是公开读、匿名写，鉴权反而挡住前端）

保存后拿到对外地址，形如：

```
https://paly-1abc2d3e.service.tcloudbase.com/rank
```

### B5 改 CORS 白名单
`cloud/cloudbase/rank/index.js` 里有一行：

```js
'access-control-allow-origin': 'https://medianigray.github.io',
```

上线前把它换成你实际的站点域名（当前就是这一串，不用动；本地调试可临时改 `*`）。

### B6 自检
同 A5，把 `BASE` 换成 B4 那个地址，三条 curl 全过即可。

---

## 中枢里怎么用

打开 `core.html`（单体中枢）→ 滚到「总控台 CONSOLE」→ CLOUD 卡：

1. 把 endpoint 粘进输入框 → 点 **探测**。状态灯变青、显示 `v1 · 40 页` 就是通了。
2. 点 **同步本机记录**：把本机档案里每页前 5 条推上去（最多 60 条）。
3. 探测成功后，这一张卡会显示该页云端 TOP 5；再点任意舱室进去打完一局，结算时会自动往云端投一次（前端已接 `PALY_NET.submit`）。

没填 endpoint 时整站行为完全不变：`mode=local`，榜只在本机。

---

## 已知边界（别指望它替你做的）

- **没有账号系统**。榜上的名字固定「匿名」——加登录就要收手机号/邮箱，与「无需登录」的定位冲突。要昵称，得在提交时带名字，前端留了字段位置但默认不填。
- **KV 是最终一致**。并发写入时可能丢一两条，学生站点规模无所谓；要严格排序换成 D1（SQLite）即可，`worker.js` 里换一段代码，命令 `wrangler d1 create`。
- **防刷是粗的**。同 IP 每分钟 20 条 + 分数上限 99999 + 字段截断，挡不住手工刷榜；真有人刷，就去 KV 里删键。
- **免费额度的边界**：Cloudflare 每天 10 万请求；CloudBase 免费档有读写次数上限。按 40 页 × 每天几十个同学算，远远用不到。
