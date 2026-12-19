# 青衡 · A 股研究工作台

[打开网站](https://qingheng-markets.famousskunk16384.chatgpt.site/) · [模拟盘](https://qingheng-markets.famousskunk16384.chatgpt.site/#/paper) · [黄金](https://qingheng-markets.famousskunk16384.chatgpt.site/#/gold) · [我的策略管理](https://qingheng-markets.famousskunk16384.chatgpt.site/#/plan) · [策略说明](https://qingheng-markets.famousskunk16384.chatgpt.site/#/rules)

用一个页面看估值、风险与财报，记录虚拟交易，并用历史数据比较一次建仓、分批建仓和趋势策略。网站可以直接访问。开发者可以运行 Vue 3 和 NestJS 全栈版，或单独构建静态站。

## 先试一次

1. 在市场观察中输入 600036，打开招商银行。查看统一研究信号与中证指数样本归属，点星号保存自选。
2. 在市场观察悬停或点按综合分，进入“估值”查看历史 PE 与基本面参考价。综合分 50 表示股价等于参考价，分数越高相对价格越低。出现分歧时保留分项，缺失值不参与排序。
3. 选择沪深 300，点击模拟交易，核对对应 ETF 510300 的价格、数量和费用。可选同一行情日 T+1 限制。练习账户不接入券商，研究信号不触发交易。
4. 在我的策略管理中修改本金、权益上限和分批次数，切换压力测试或回测，比较按月开始的三年持有结果。回测仅检验仓位规则。
5. 在黄金页切换国内现货、国际现货和华安黄金 ETF，切换日线与月线，选择 1 年或 3 年价格分位。按共同交易日对比汇率折算、现货及 ETF 的变化，明细可导出。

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
| apps/web/src/pages | Vue 页面，市场、黄金、模拟盘、我的策略管理与策略说明 |
| apps/web/src/components | 可复用的价格图表、评分提示和证券详情 |
| apps/web/src/market.ts | Pinia 负责查询、刷新、偏好、自选及本地账户 |
| apps/api/src | NestJS 控制器、缓存、并发控制和 HTTP 服务 |
| packages/market | 两种运行模式共用公开数据解析、失败降级和快照 |
| packages/core | 独立的 TypeScript 评分、交易和回测逻辑 |
| tests | 领域算法、API 和浏览器回归用例 |

### 全站统一估值

- packages/core/valuation.ts 的 rateStock(asset, asOf) 输出统一评级。综合分和研究信号分别取 score 与 tag。只使用标的收盘资料和统一的估值交易日，持仓、偏好、自选、模拟盘均不在计算链路内。变更方法时须同步版本、策略说明和测试。
- 依次计算个股近 36 个完整月的历史 PE 中位数参考价、银行稳态 PB 或一般企业两阶段盈利参考价，两项通过分歧检查后取几何平均 V。综合分 = 100 ÷ [1 + (收盘价 ÷ V)⁴]。评级分档和数据要求见站内策略说明。参考[银行估值](https://pages.stern.nyu.edu/~adamodar/pdfiles/blog/BanksInvestments2023.pdf#page=12)和[两阶段市盈率模型](https://pages.stern.nyu.edu/adamodar/pdfiles/eqnotes/packetA2a.pdf#page=9)，阈值是研究假设。尚未验证个股评级的未来收益。
- 以固定上证指数行情确定已收盘交易日。内置标的在发布日使用原始收盘档案统一计算的评级，单列存档日期。新交易日使用当日数据，时间、价格或口径不一致时暂停合成。回退报价不作为当日新评级输入。指数、基金和不适用行业不补算其他分数。静态版按浏览器直连，网络和缓存可能导致数据可用性或最新日期不同。
- 个人设置由我的策略管理维护。保存时保留规划本金、权益上限、回撤容忍度、建仓批次、防守年化假设。旧浏览器中的评分阈值与候选限制不再读取。用户的自选、持仓和历史流水保留。

新增仓位算法时扩展 packages/core/backtest.ts 的 Mode 和调仓逻辑，以及 Lab.vue 的展示和测试组合。不要把当日收盘后才能确定的信号用于当日成交。

### 本地接口

| GET 路径 | 返回 |
| --- | --- |
| /api/health | 服务版本及离线标记 |
| /api/pool | 研究池、ETF 报价及请求时间 |
| /api/stock?code=600036 | 指定股票的日线、估值和定期报告 |
| /api/history | 内置样本和校验通过的后续共同交易日收益倍数 |
| /api/gold | 黄金、汇率、联邦基金利率和美国十年期实际收益率，含各项更新时间或快照标记 |
| /api/members | 四份中证指数成分名单及日期 |

行情查询按标的缓存约 5 分钟。点击刷新附带 refresh=1，重新拉取全池、ETF 和额外标的，重复的进行中请求会合并。新查股票只请求该股的历史窗口、财报和报价。点击“加入标的”后会在下次打开时重新查询。星号单独管理自选，移除标的不会清空模拟持仓。成交量单位为手，总市值单位为亿元，年初至今以去年最后收盘价格计算，不含分红。行情成功计数指报价，估值、股息和财报各有日期。静态站不依赖本地接口。上游不可用或浏览器跨域限制时可退回带日期的快照，池外股票可能无法取得。查询时数据提供方会收到代码和网络地址。

### 黄金与公开指标

- packages/core/gold.ts 计算历史收盘价分位、区间位置与议息结果。packages/core/gold-comparison.ts 取四个市场共有的收盘日，国际金价与美元兑离岸人民币汇率的期末期初比值相乘，再减 1。交易时点有差异，不能把剩余差值当作可成交溢价。
- 参考[世界黄金协会](https://www.gold.org/goldhub/tools/gold-return-attribution-model)对影响因素的分类，页面只展示可核查的价格、动量、利率与汇率指标。行情优先取东方财富。国际报价可用 [Gold API](https://gold-api.com/faqs)，黄金 ETF 可用腾讯证券，本地服务可从上金所补取国内现货日线。政策方向取[纽约联储](https://www.newyorkfed.org/markets/reference-rates/effr)公布的目标范围，议息日期需按[美联储日历](https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm)维护，目前覆盖至 2028 年 1 月。实际利率来自[美国财政部](https://home.treasury.gov/resource-center/data-chart-center/interest-rates/TextView?type=daily_treasury_real_yield_curve)，静态站如遇跨域限制会显示快照和观测日期。
- 打开黄金页会尝试更新，同一会话内 3 分钟内再次访问可复用结果，手动刷新会立即重试。维护者可在构建前使用 pnpm refresh:gold 更新内置快照，任一来源失败就保留原文件。重新构建并发布后生效。
- packages/core/indicators.ts 计算均线、RSI 14 与 MACD。packages/market/members.ts 读取中证指数公布的当期名单，检查指数代码、数量和日期。当前名单只可用于当期筛选。

### 数据和边界

- [中证指数](https://www.csindex.com.cn/) 提供指数估值与股息参考。[腾讯证券](https://stock.qq.com/) 提供报价和价格历史，[东方财富](https://data.eastmoney.com/) 提供公司估值与财报。指数 PB 使用理杏仁历史参考，不参与评分。重新分发数据、商业使用或扩大访问规模前请确认供应商的使用许可和接口额度。
- snapshot.json 是 2026-12-18 的内置离线样本。history.json 是 2014 年起的交易日收益倍数，依次为日期、510300、510880、511010，含分红近似再投资。2014 年用于预热，内置末日为 2026-12-16。回测会尝试用腾讯行情的未复权和前复权收盘价差估算后续分红，校验失败时保留原样本。模拟使用参考价即时成交，不模拟滑点、拆股、分红或真实交易规则。
- 模拟账户、资金、自选和偏好仅在当前来源的浏览器 localStorage 保存，保留 qh1 旧数据格式。不同设备、端口、浏览器配置不会同步，清理后可能丢失。可先导出 CSV。分享链接只带证券代码，同码深市股票使用 sz 前缀与指数区分。
- 所有结果仅供工具研究和模拟练习，存在行情延迟、分红变动、估值口径差异和本金损失风险。
