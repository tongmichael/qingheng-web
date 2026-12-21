# 青衡科技股研究与统一标签 · 接手先读

**0.4.1　|　行情截至 2026-12-18　|　公共评级与个人模拟分开**

新版入口见 [企业质量与反向 DCF](QUALITY.md) 和 [同样本对照](comparison.md)。以下为继承的 0.3 公共口径。

全站使用统一的五档价格标签。行业决定如何计算价格基准，科技股额外展示反向 DCF。用户的仓位、周期、成本和偏好不得改变公共分和标签。旧版行业分仍为主分。新增的融合试验分保留在研究页，不接入主榜。一般企业入口为 checkCompany，具体说明见 [QUALITY.md](QUALITY.md)。

| 下一步要做什么 | 读取 |
|---|---|
| 了解结论与失败场景 | [RESULTS.md](RESULTS.md) 和 [机器可读证据](evidence.json) |
| 公式、数据来源、时间口径、重跑 | [METHOD.md](METHOD.md) |
| 接入单只股票、转换东方财富三张报表 | [security-review.ts](../../packages/core/security-review.ts) |
| 改全站五档价格、个人模拟动作 | [rating-tags.ts](../../packages/core/rating-tags.ts) |
| 改科技行业假设、增速求解或压力检查 | [tech-dcf.ts](../../packages/core/tech-dcf.ts) |
| 复用行业估值与单元测试 | [industry-value.ts](../../packages/core/industry-value.ts) · [tech-review.test.ts](../../tests/tech-review.test.ts) |
| 交互试算和同样本比较 | [tech-lab/index.html](../../apps/web/public/tech-lab/index.html)，站内入口 `./tech-lab/index.html` |

## 接口示例

```ts
import { reviewSecurity, personalTags, toStatements } from '@core/security-review'

// s 为现有 IndustrySnapshot，day 为统一的已完成收盘日。
// extra 可省略。只有科技股需要新增请求，按股票详情懒加载并缓存。
const reports = toStatements(s.code, { income, cash, balance })
const view = reviewSecurity(s, day, { code: s.code, date: day, marketCap, reports })
const personal = personalTags(view, {
  code: s.code, asOf: day, holding: false,
  tradeRisk: 'unknown', fundamentals: 'unknown'
})
```

- 列表无须拉取全部报表。已有 `IndustryValue` 时可直接从 `@core/rating-tags` 调用 `priceLabel(v)`。列表仅显示综合分。个股详情与策略说明统一读取 `labels.price`。旧 `valuation.tag` 只供兼容与诊断，避免在不同页面重复解释旧文案。
- `view.labels.condition` 展示完整、倍数分歧、盈利待核、有限参考或数据不足。`price===null` 时保留空值和原因，不能替换为零分。指数与基金沿用类别判断，显示暂不适用。
- `view.technology` 为空表示未请求或不适用。`available=false` 时显示具体原因。`implied.state==='solved'` 才能报告 `growthPct`。并列标注数据日、报表期、假设利润率、三种折现率、`warnings`。亏损股若没有公共分，也可有单独 DCF 结果。
- 市值取同日 `TOTAL_MARKET_CAP`，单位为元。禁止直接传网站以亿元计的 `quote.cap`。若行情日期或代码不同，不拼接。前一日的行情回退标记必须保留。
- `personal.action` 仅供个人模拟。交易限制、ST、重大风险、财务异常和个人风险限额由接入方独立核查。未知传 `unknown`，未通过传 `blocked`，真实核验通过才传 `pass`。不要把历史脚本中的条件假设复制到生产代码。
- **不要把“可考虑买入”作为默认公开推荐或自动下单指令。** 严格时点下只有 15 条记录可观察 21 日结果，3 条盈利，平均 −3.97%。没有可观察满 252 日的记录。建议在个人模拟里标注“研究中”，在积累按日保存的原始公告前不将它宣传为经过验证的买点。

## 全站标准

| 价格标签 | 全部个股共用的条件 |
|---|---|
| 估值过低 | 折价至少 30%，且完整评级、至少两项有效、每项相对历史中位数均不高于 0.90 倍 |
| 估值偏低 | 折价至少 10%，未满足上档 |
| 估值合理 | 折价和溢价都不足 10%，表示接近模型中枢 |
| 估值偏高 | 溢价至少 10%，未满足下档 |
| 估值过高 | 溢价至少 40%，且完整评级、至少两项有效、每项相对历史中位数均不低于 1.10 倍 |

分歧或亏损保留单独提示。五档只衡量本股相对价格位置。相同分数不代表不同行业的收益和风险相同。

个人动作依序检查资料一致性、独立风险、估值是否过高、证据是否完整和科技专项检查。风险未通过、估值过高或已持仓且偏高时提示**复核风险**。风险状态未知或必需数据未取得时**暂不判断**。证据有限或专项未通过时**观察**。其余已有仓位给**持有**，空仓且公共分至少 65 并且偏低或过低才给**可考虑买入**。同一交易日同一股票的估值不能随该动作改变。

## 结论

240 只沪深科技股分为 180 只主样本、60 只复核样本。在 9,596 条可配对的 252 日股票月记录上，行业分、增长压力分和融合试验分的最高组减最低组分别是 13.45、6.57 和 9.28 个百分点。在 60 只复核股票中，融合试验分同样落后。因此保留原有公共分，用反向 DCF 解释“这个价格需要多高的增长”，不把隐含增速直接当业绩预测。
