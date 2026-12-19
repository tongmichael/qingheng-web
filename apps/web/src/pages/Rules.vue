<script setup lang="ts">
import { refs } from '@core/indicators'
import { indices, useStandard } from '../standard'
import { consUrl } from '../../../../packages/market/members'
const std = useStandard()
import { standalone, useMarket } from '../market'
import { MODEL } from '@core/valuation'
const m = useMarket()
</script>
<template>
  <section class="card stack prose">
    <div class="row space wrap">
      <h2>综合分与研究信号</h2>
      <small>{{ MODEL }} · 研究版</small>
    </div>
    <div class="note">
      估值日 {{ m.ratingDay }} · {{ m.archiveMode ? '已发布的收盘存档' : '收盘数据' }}。50
      分表示股价等于参考价。分数越高，相同盈利或净资产对应的价格越低。分数不衡量公司整体质量，也不代表上涨概率。
    </div>
    <p>
      市场观察使用同一版模型。个人持仓、成本、自选名单、风险偏好和分批计划都不会改变结果。<RouterLink
        to="/plan"
        >我的策略管理</RouterLink
      >只用于个人试算、回测和模拟仓位限制。
    </p>
    <h3>第一步 · 算出两种参考价</h3>
    <p>
      <b>历史估值 H</b>　将收盘价除以当日滚动市盈率，再乘以历史市盈率中位数。取之前 36
      个完整月，每月最后一条可用记录。正值至少 24 个月，占有记录月份的 80%
      以上，最近有效记录距估值日不超过 70 天。25% 和 75% 分位用于估计低、高情景。
    </p>
    <p>
      <b>基本面估值 F</b>　采用最近两份已披露年报的加权 ROE 算术平均值 R，最高计 30%。稳态增速 t 取 2.5%
      和 R 的一半中的较小值。要求回报率 r 在低、中、高估值情景分别为 11.5%、10%、8.5%。
    </p>
    <p>
      银行按<a
        href="https://pages.stern.nyu.edu/~adamodar/pdfiles/blog/BanksInvestments2023.pdf#page=12"
        target="_blank"
        rel="noreferrer"
        >稳定增长市净率模型</a
      >，合理 PB = (R − t) ÷ (r − t)。每股净资产乘以合理 PB
      得到参考价。结果对坏账、拨备和资本充足率敏感，当前模型未单独估算这些因素。
    </p>
    <p>
      一般企业用<a
        href="https://pages.stern.nyu.edu/adamodar/pdfiles/eqnotes/packetA2a.pdf#page=9"
        target="_blank"
        rel="noreferrer"
        >两阶段盈利估值</a
      >，按支持增长所需的留存比例，折现前五年的可分配盈利和其后的稳态价值。两种估值都依赖当前盈利，一次性收益可能同时推高结果。
    </p>
    <details>
      <summary>展开增长率和两阶段公式</summary>
      <p>
        最新累计报告与两份年报去重后，取营收和归母利润同比增速各自的中位数。两者较小值为 g，下限
        −5%，上限取 15% 与 0.8R 的较小值。令 q = (1 + g) ÷ (1 + r)。
      </p>
      <p>
        合理 PE = (1 − max(0, g) ÷ R) × (q + q² + q³ + q⁴ + q⁵) + q⁵ × (1 + t) × (1 − t ÷ R) ÷ (r −
        t)。基本面价格为收盘价除以滚动 PE，再乘以合理 PE。
      </p>
    </details>
    <h3>第二步 · 检查分歧，换算综合分</h3>
    <p>
      较高的参考价达到较低的两倍，或收盘价同时高于低参考价至少 10% 且低于高参考价至少
      10%，显示“估值分歧”。页面会列出历史与基本面分数，综合分留空。
    </p>
    <p>
      其余合格个股的参考价 V = √(H × F)。综合分 = 100 ÷ [1 + (收盘价 ÷ V)⁴]。例如参考价 10 元，收盘价 8
      元对应 70.9 分，收盘价 12 元对应 32.5 分。研究信号按溢价率和两种模型的一致性确定。
    </p>
    <div class="scroll">
      <table>
        <thead>
          <tr>
            <th>研究信号</th>
            <th>按收盘价相对参考价划分</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="[label, rule] in [
              ['显著低估', '折价至少 30%，比两项估值均低至少 10%，且低于低情景价'],
              ['偏低', '折价至少 10%，未满足显著低估'],
              ['合理', '折价或溢价不足 10%'],
              ['偏高', '溢价至少 10%，未满足严重高估'],
              ['严重高估', '溢价至少 40%，比两项估值均高至少 10%，且高于高情景价'],
            ]"
            :key="label"
          >
            <td>{{ label }}</td>
            <td style="white-space: normal">{{ rule }}</td>
          </tr>
        </tbody>
      </table>
    </div>
    <h3>什么时候没有分数？</h3>
    <p>
      指数、基金、风险警示股与部分强周期、地产、保险、证券等行业暂不适用。行情与估值日期错位、财报不足或盈利不稳定时暂停合成。点按综合分或打开估值详情查看原因。空白不代表零分。
    </p>
    <details>
      <summary>交易日、财报和历史样本的口径</summary>
      <p>
        以固定上证指数行情确定交易日，盘中取上一个已收盘日。内置标的同一存档日直接使用已发布的历史评级，历史报价另行标记。新交易日需要对应的收盘价、15
        点后报价和同日估值。无法确认新交易日时显示标有日期的存档，不用盘中价搭配旧
        PE。表内日样本分位与模型按月取样的分位可有差异。
      </p>
      <p>
        仅使用估值日前已公告的报告。最新报告期末不能超过 200 天，最近年报期末不能超过 510
        天。最新一期及两份连续年报归母利润须为正，年报 ROE 均为正，平均至少 4%，相差不超过 10
        个百分点。最新利润或营收同比低于 −30% 或超过 100%
        时暂停合成。一般企业还要求两年每股经营现金流合计与每股收益合计的比值不低于 50%。
      </p>
    </details>
    <small
      >公式参考公开估值方法。回报率、增长上限、分数曲线和分档是青衡研究假设，未验证未来收益。低、高情景只反映假设变化的影响。</small
    >
  </section>
  <section id="gold-method" class="card stack prose">
    <h2>黄金 · 如何看价格位置和利率</h2>
    <p>
      参考<a :href="refs.gold" rel="noreferrer" target="_blank">世界黄金协会的黄金回报归因框架</a
      >，把利率、汇率与价格动量分开显示。青衡没有复刻协会的回归模型，没有给这些因素人为加权，也不把股票市盈率或股息率用于黄金。
    </p>
    <h3>报价、日线与月线</h3>
    <p>
      东方财富提供上金所 Au99.99、国际现货 XAU/USD、华安黄金 ETF
      518880、美元指数及离岸人民币汇率。国际现货备用报价来自
      <a href="https://gold-api.com/faqs" target="_blank" rel="noreferrer">Gold API</a
      >，显示其取价时刻，不跨来源计算涨跌。ETF
      备用行情来自腾讯证券，国内现货日线可由本地服务从上金所补取。报价涨跌只比较同一行情源的前收。按北京时间保守截取日线，国内黄金到
      15:30、场内基金到 15:00、国际市场到次日
      06:00。境外休市和夏令时切换可造成时差。月线按每月最后一条可得收盘价汇总，未完月会随交易日变化。
    </p>
    <h3>价格分位与区间回撤</h3>
    <p>
      在最近一年或三年内，收盘价不高于最近收盘价的交易日数除以总交易日数，便是价格分位。色带位置按（收盘价
      − 区间低点）÷（高点 − 低点）计算。距高点为最近收盘价 ÷ 区间最高收盘价 −
      1。低分位只说明过去更高的日子较多。
    </p>
    <h3>人民币金价的变化</h3>
    <p>
      对齐共同日期后，国际金价比值乘以美元兑离岸人民币汇率比值，再减 1
      得到折算涨跌幅。这是汇率影响的情景分解，不是同一时刻的可交易价差。ETF
      比较按场内价格计算，不代表实际持有人收益。
    </p>
    <h3>利率与政策方向</h3>
    <p>
      按照<a :href="refs.fed" rel="noreferrer" target="_blank">美联储议息日历</a>，对比<a
        :href="refs.ny"
        rel="noreferrer"
        target="_blank"
        >纽约联储</a
      >公布的决议日和后一个有效日的目标区间上下限。同幅上调标作加息，同幅下调标作降息，区间相同表示维持。数据不足或最新区间不匹配时等待核验。有效联邦基金利率单列，不用于判定加息。
    </p>
    <p>
      <a :href="refs.real" rel="noreferrer" target="_blank">美国财政部</a>的 10 年期实际收益率按最近 20
      个观测区间的百分点差乘 100，得到基点变化。美元指数及美元兑离岸人民币按期末除以期初减 1
      计算变化。不同数据的最新日期可能不同，静态站无法在线读取时会标明快照。
    </p>
    <RouterLink to="/gold">查看黄金行情</RouterLink>
  </section>
  <section class="card stack prose">
    <h2>公开指标 · 先看数据，再看规则</h2>
    <p>官方指数样本、趋势、动量和股息率单独展示，不参与综合分。指数入选不表示买入时机。</p>
    <h3>官方名单如何选股</h3>
    <p>
      以<a :href="refs.dividend" target="_blank" rel="noreferrer">中证红利低波动指数编制方案</a
      >为例，样本空间要求过去三年连续现金分红，规模与成交金额满足条件，再检查平均股利支付率。按三年平均现金股息率选出前
      75 名，再按一年波动率由低至高选出 50 名。实际调整还包括老样本保留等细则。
    </p>
    <p>
      下表直接读取中证指数公布的名单。标的池只展示当前关注股票和名单的交集，指数本身不作为股票匹配。点击名称可查看原始名单。
    </p>
    <div class="scroll">
      <table>
        <thead>
          <tr>
            <th>官方样本表</th>
            <th>代码</th>
            <th>数量</th>
            <th>名单日期</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(s, i) in indices" :key="s.code">
            <td>
              <a :href="consUrl(s.code)" target="_blank" rel="noreferrer">{{ s.name }}</a>
            </td>
            <td>{{ s.code }}</td>
            <td>{{ std.books[i].members.length }}</td>
            <td>{{ std.books[i].date }} {{ std.books[i].fallback ? '快照' : '' }}</td>
          </tr>
        </tbody>
      </table>
    </div>
    <h3>价格指标如何复算</h3>
    <p>
      <a :href="refs.macd" target="_blank" rel="noreferrer">MACD</a> 快线等于 12 期指数均线减去 26
      期指数均线，信号线为快线的 9
      期指数均线。指数均线以首段简单均值起算。快线上穿、下穿信号线分别标为当日金叉和死叉。盘中可能变化。
    </p>
    <p>
      <a :href="refs.rsi" target="_blank" rel="noreferrer">RSI</a> 用 14 期 Wilder
      平滑的上涨幅度除以上涨与下跌幅度之和，再乘 100。高于 70 或低于 30
      分别是传统的超买、超卖区间。强趋势下可持续很久，两者都不是自动买卖指令。
    </p>
    <p>
      <a :href="refs.sma" target="_blank" rel="noreferrer">简单均线</a>为最近 50 或 200
      个观测值的平均数。A 股和指数基于最近 241
      个价格观测，使用未复权收盘和可得盘中价，和使用复权价的平台可能不同。PE
      分位按近期有效正值样本中不高于当前 PE 的比例计算。
    </p>
    <h3>如何判断方法是否有效</h3>
    <p>
      我的策略管理按时间先后做回测，另比较每个月开始持有三年的结果。历史成分、退市记录和当时已经公布的财报是个股选股回测的必要数据。目前没有据此验证个股评分。用今天的名单测试往年会引入幸存者偏差。
    </p>
  </section>
  <section class="card stack prose">
    <h2>数据、回测与隐私</h2>
    <p>
      当前为{{
        standalone
          ? '静态网站，打开和刷新时由浏览器直连数据源'
          : '本地服务，行情经 NestJS 查询并缓存约 5 分钟'
      }}。报价成功 {{ m.synced }} / {{ m.list.length + m.failed.length }}，ETF 报价
      {{ m.pool.funds.filter((x) => !x.fallback).length }} /
      {{ m.pool.funds.length }}。请分开核对报价、PE、PB 与股息日期。指数 PB
      来自理杏仁历史快照，不计入评分。跨域限制、网络、节假日和停牌可能造成延迟。只取到报价时保留原估值日。
    </p>
    <p>
      <a href="https://www.csindex.com.cn/" target="_blank" rel="noreferrer">中证指数</a>
      提供指数行情、估值及股息参考，<a
        href="https://data.eastmoney.com/"
        target="_blank"
        rel="noreferrer"
        >东方财富</a
      >
      提供个股估值与定期报告，<a href="https://stock.qq.com/" target="_blank" rel="noreferrer"
        >腾讯证券</a
      >
      提供报价与历史行情。日线不足 241 条、有效正 PE 样本不足 120 个或关键估值缺失时暂停新股评分。
    </p>
    <p>
      回测使用内置 ETF 历史含分红收益序列，并尝试补齐最新共同交易日，按共同交易日计算。固定收益按每年 242
      个交易日折算，单边成本按权益成交额扣减。仅比较三种仓位规则，不检验当前个股评分的预测能力。税费、流动性和跟踪偏差可能改变结果。
    </p>
    <p>
      模拟盘不会向券商下单。持仓、资金、自选和偏好仅存当前浏览器，清除站点数据会丢失，共用同一浏览器配置可互相看到。查询和刷新会把证券代码发送给行情服务，服务方可见网络地址。分享链接只携带证券代码。
    </p>
    <a href="https://github.com/tongmichael/qingheng-web" rel="noreferrer" target="_blank"
      >查看 GitHub 源码</a
    >
  </section>
</template>
