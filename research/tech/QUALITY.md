# 青衡 0.4.1 · 当前估值与企业质量

基于 GitHub v1 的 53af000。先读 [对照结果](comparison.md)，再看 [原模型、数据和统计](METHOD.md)。新增标签展示、一般企业财报诊断与科技股增长压力分析。公共价格分、五档标签、个人动作和原有价格初筛均未加权修改。

## 结论与接入

- 行情表、详情及 CSV 以“当前估值”显示原有五档。收盘存档保留日期和存档提示。指数不参与。未知数据不补零。五档为相对本股历史中枢的偏离，与目标价有区别。
- 科技股详情“查看增长测算”按需拉取同日市值、PS 和三张报表。沿用 packages/market/technology.ts 中的 reviewTechnology。packages/core/tech-dcf.ts 的 technologyStudy 成功时新增 quality 和 stress。前者给出 score、coverage、checks、risks、flag。后者给出 anchorPct、requiredMarginPct、marginGapPp、years。百分比以 14 表示 14%。缺报表或时点不一致保留不可用原因。原历史试算页仍展示 0.3 对照。
- 0.4.1 通过 packages/market/technology.ts 中的 checkCompany 核对证券、日期、收盘价与 PS。packages/core/security-review.ts 的 qualityScope 路由至一般企业、银行或暂不适用。一般企业通过 statementStudy 取得同一时点三表和质量信号。银行展示原有四项同期变化，不追加分值。保险、非银金融、房地产和未知行业不套用。仅 12 类科技股做反向 DCF，回测结论只覆盖该研究样本。0.4 的试验分 researchScores 只供离线验证。
- 原有 9,596 条一年期股票月中，原公共分、0.3 融合和 0.4 试验的高低组差分别为 13.45、9.28、9.70 个百分点。扩大到 11,244 条后，单加利润率压力为 15.06，原公共分 14.99，差异很小。原配对中单加压力降至 12.83。半导体排序仍反向。没有充分理由改主榜。
- 风险提示组一年期跌幅至少 20% 的比例为 16.32%，未提示组为 19.81%。风险检查未有效识别未来大跌，不作为买入否决条件。该标签解释财报异常，不能估计下跌概率。低估且经营恶化可能伴随周期修复，这一可能原因尚待验证。

## 存档和页面

- 运行 pnpm refresh:quality，以 close-book.json 为准生成 packages/market/data/quality-book.json。保存计算结果，不打包三张原始报表。内置股票中的长江电力、中国神华、中国移动、东山精密已有 2026-12-18 收盘存档。若估值日变更应重新生成。
- 个股详情在打开估值页后才发请求。取数失败只允许同代码、行业、日期、价格、市销率完全匹配的存档。证券或价格冲突、风险警示或纯报价状态不回填。界面标示存档及报表期。线上公共数据接口可能限流或拒绝跨域，未命中的标的显示不可用。
- 科技股试算页在原五个参数外新增另设增速。上半区反解所需增速，下半区在指定增速下试算利润率和年限。比较表由 comparison.json 生成。前一版本标签和压力分统计仍从 evidence.json 读取。

## 计算

1. 企业质量等权计通过项占有效项百分比，至少六项。滚动归母净利润为正、经营现金流为正、盈利且经营现金流不低于净利润、经营现金流覆盖资本开支且有盈余、收入同比未降、净债务不超过归母权益一半、毛利率同比下降不超过 1 个百分点、权益回报同比下降不超过 1 个百分点。后两项缺可比数据为 null。权益回报采用滚动归母利润除以期末归母权益。借鉴 [FinanceToolkit](https://github.com/JerBouma/FinanceToolkit) 的财务检查思路，非标准 F-Score。
2. 以下六项中任两项触发经营风险提示。未盈利，经营现金流非正或不到正利润一半，收入同比跌超 10%，毛利率同比跌超 3 个百分点，上年权益回报为正且本期不足其 70%，净债务高于归母权益。可比数据缺失可能少报风险。参考 [行业估值项目](https://github.com/Mirror-Heart/dcf-valuation-system/blob/main/valuation_batch.py)，门槛为研究假设。
3. 保留原有五年增长率反解。借鉴 [implied-expectations](https://github.com/Keenan-ux/implied-expectations)，固定 10% 折现率和历史基准增长 g（近一年同比和两年复合的均值，缺两年则用同比，限制在 −10% 到 40%）。从起始税后经营利润率线性过渡至末年 m，记原模型企业价值为 V(m)。第五年所需 m = (市场企业价值 − V(0)) / (V(1) − V(0))。这是线性外推压力测试，极端值可能对应负终值或超过毛利率，不作为可实现预测。固定目标利润率后从 1 到 20 年逐个重算过渡路径，首次覆盖市值对应企业价值的年数为最短达标预测期，全部未达标返回 null。两个问题独立求解。可计算利润率不代表原来的增长率有唯一解。
4. 试验分 = 0.85 × 公共分 + 0.15 × 质量分 − 15 × 是否触发风险 − 0.5 × 限幅后利润率差。差值为所需利润率减假设利润率，单位百分点，限制 −10 至 20。总分限制 0 至 100。单项对照只改变对应项。代码、阈值为独立实现，未引入第三方运行依赖。

## 回测与复现

数据取自 [东方财富估值](https://data.eastmoney.com/gzfx/) 和 [合并财报](https://data.eastmoney.com/bbsj/)。原样本 240 只沪深科技股，180 主样本和 60 复核，2018 年起日线预热，2021 年起共 71 个完整月末，次日收盘进入，双边各 0.15%。按公告和更新日均早于信号日筛选。参考 [Qlib 历史时点说明](https://github.com/microsoft/qlib/blob/main/docs/advanced/PIT.rst)。只有修订后记录时无法重建原始公告，许多财报滞后。财报不超过 250 天的子样本没有可作 252 日分组的月份，故省略该行。历史分类回填、重叠窗口和退市处理仍有限制。

在仓库根目录使用 Node 24。已有原始缓存时跳过 fetch。原始行情不打包。

~~~powershell
$cache = '.temp/tech-v04'
node research/tech/fetch.mjs $cache
node research/tech/panel.mjs $cache
node research/tech/evaluate.mjs $cache
node research/tech/compare.mjs $cache
node research/tech/build-web.mjs
pnpm test
pnpm typecheck
pnpm build:static
pnpm test:e2e
~~~

compare.mjs 输出 comparison.md 和 comparison.json。stats.mjs 与旧版共用秩相关、分组和近似区间计算。区间针对单个模型的高低组收益差，未检验模型差异显著性。原始数据供应商后续修订可能影响复跑。建议按日保存独立财报版本，再做未观察过的时间段验证。
