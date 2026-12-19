# 青衡 · A 股研究工作台

[打开网站](https://qingheng-markets.famousskunk16384.chatgpt.site/) · [模拟盘](https://qingheng-markets.famousskunk16384.chatgpt.site/#/paper) · [策略回测](https://qingheng-markets.famousskunk16384.chatgpt.site/#/lab)

用一个页面看估值、风险与财报，记录虚拟交易，并用历史数据比较一次建仓、分批建仓和趋势策略。网站可以直接访问。开发者可以运行 Vue 3 和 NestJS 全栈版，或单独构建静态站。

## 先试一次

1. 在市场观察中输入 600036，打开招商银行。选中“多策略”或“财报”查看分项，再点星号保存自选。
2. 悬停或点按综合分，查看通过的条件和未通过原因。“建议买入”是规则筛选标签。综合分至少 70 分，估值、股息、波动、回撤、趋势、分数六项均通过，还要满足数据时效与财务风险条件。标签可能为空，无法保证收益。
3. 选择沪深 300，点击模拟交易，核对对应 ETF 510300 的价格、数量和费用。可选同一行情日 T+1 限制及仅允许候选买入。练习账户不接入券商，默认不限制信号。
4. 在仓位规划中修改本金与风险容忍度，再到策略回测选择时间和防守资产。回测检验仓位规则，不是对个股评分模型的历史验证。

## 从源码运行

使用 Node.js 24、pnpm 11 和 Git。根目录统一维护依赖，Git 默认分支为 v1。

~~~sh
git clone --branch v1 https://github.com/tongmichael/qingheng-web.git
cd qingheng-web
pnpm install --frozen-lockfile
pnpm dev
~~~

访问 http://127.0.0.1:5173/ ，开发时 Vite 代理 /api 到 127.0.0.1:18930。生产模式执行 pnpm build 后执行 pnpm start，前后端共用 http://127.0.0.1:18930/ 。可通过 HOST 和 PORT 设置监听地址及端口，默认仅监听本机。运行开发和生产服务时请错开端口。MARKET_OFFLINE=1 可让 NestJS 返回历史快照用于离线测试。

### 静态部署

~~~sh
pnpm build:static
pnpm preview:static
~~~

预览 http://127.0.0.1:18932/ 。将 out 目录的内容发布到静态主机，使用哈希路由和相对资源路径。无需常驻 Node 服务。静态版由访客浏览器直连公开行情源，不提供 /api 端点。GitHub 保存源码，网站的发布独立进行。仓库的 private 字段用于防止误发到 npm。

### 检查和测试

~~~sh
pnpm typecheck
pnpm test
pnpm build:static
pnpm test:e2e
~~~

测试使用 Node 测试运行器和 Playwright。浏览器用例默认使用已安装的 Chrome，阻断外部行情请求来验证快照降级。设置 LIVE=1 可包含联网查询测试。BASE_URL 可指定另一个预览站。各浏览器上下文均使用独立虚拟账户，不访问个人 Chrome 配置。pnpm format 用于统一源文件格式。

## 目录与扩展方法

| 路径 | 作用 |
| --- | --- |
| apps/web/src/pages | Vue 页面，市场、模拟盘、回测、仓位与规则 |
| apps/web/src/components | 可复用的价格图表、评分提示和证券详情 |
| apps/web/src/market.ts | Pinia 负责查询、刷新、偏好、自选及本地账户 |
| apps/api/src | NestJS 控制器、缓存、并发控制和 HTTP 服务 |
| packages/market | 两种运行模式共用公开数据解析、失败降级和快照 |
| packages/core | 独立的 TypeScript 评分、交易和回测逻辑 |
| tests | 领域算法、API 和浏览器回归用例 |

新增评分策略时，编辑 packages/core/research.ts 的 strategies，为估值、股息、低波、趋势分别给出权重，四项合计 100。首项是综合分；在末尾追加会同步更新多策略详情和规则表。修改候选条件时同时更新提示、说明和边界测试。新增仓位算法时扩展 packages/core/backtest.ts 的 Mode 和调仓逻辑，以及 Lab.vue 的展示和测试组合。不要把当日收盘后才能确定的信号用于当日成交。

### 本地接口

| GET 路径 | 返回 |
| --- | --- |
| /api/health | 服务版本及离线标记 |
| /api/pool | 研究池、ETF 报价及请求时间 |
| /api/stock?code=600036 | 指定股票的日线、估值和定期报告 |
| /api/history | 内置历史回测样本 |

行情查询按标的缓存约 5 分钟。点击刷新附带 refresh=1，重新拉取全池、ETF 和额外标的，重复的进行中请求会合并。新查股票只请求该股的历史窗口、财报和报价。点击自选后会在下次打开时重新查询。行情成功计数指报价，估值、股息和财报各有日期。静态站不依赖本地接口。上游不可用或浏览器跨域限制时可退回带日期的快照，池外股票可能无法取得。查询时数据提供方会收到代码和网络地址。

### 数据和边界

- [中证指数](https://www.csindex.com.cn/) 提供指数估值与股息参考。[腾讯证券](https://stock.qq.com/) 提供报价和价格历史，[东方财富](https://data.eastmoney.com/) 提供公司估值与财报。指数 PB 使用理杏仁历史参考，不参与评分。重新分发数据、商业使用或扩大访问规模前请确认供应商的使用许可和接口额度。
- snapshot.json 是 2026-12-18 的内置离线样本。history.json 是 2014 年起的交易日收益倍数，依次为日期、510300、510880、511010，含分红近似再投资。2014 年用于预热，末年仅到 2026-12-16。刷新市场不会重建历史样本。模拟使用参考价即时成交，不模拟滑点、拆股、分红或真实交易规则。
- 模拟账户、资金、自选和偏好仅在当前来源的浏览器 localStorage 保存，保留 qh1 旧数据格式。不同设备、端口、浏览器配置不会同步，清理后可能丢失。可先导出 CSV。分享链接只带证券代码，同码深市股票使用 sz 前缀与指数区分。
- 所有结果仅供工具研究和模拟练习，存在行情延迟、分红变动、估值口径差异和本金损失风险。
