<script setup lang="ts">
import { computed, ref } from 'vue'
import { Calculator, BookOpen, ChartNoAxesCombined, ArrowUpRight } from 'lucide-vue-next'
import { candidateScore, priceTags, labelVersion } from '@core/rating-tags'
import { technologyVersion, techProfiles } from '@core/tech-dcf'
import { industryVersion, sectors } from '@core/industry-value'
import { archiveBook, archiveDate, seed } from '../../../../packages/market'
import IndustryEvidence from './IndustryEvidence.vue'
import RatingSteps from './RatingSteps.vue'
import { fmt, badge } from '../format'
const price = ref(8),
  ratio = computed(() => price.value / 10)
const score = computed(() => 100 / (1 + ratio.value ** 4))
const picked = ref('600036')
const examples = seed.rows.filter((o) => archiveBook.has(o.code))
const example = computed(() => archiveBook.get(picked.value)!)
const industry = ref('银行')
const spec = computed(() => sectors.find((v) => v[0] === industry.value)!)
const metrics = [
  ['PE', '市盈率', '利润', '市值 ÷ 近一年归母净利润'],
  ['PB', '市净率', '净资产', '市值 ÷ 最近披露的归母净资产'],
  ['PS', '市销率', '收入', '市值 ÷ 近一年营业收入'],
  ['PCF', '市现率', '经营现金流', '市值 ÷ 近一年经营现金流净额'],
]
const labels = [
  [priceTags[0], '折价至少 30%，每项比值均不超过 0.90，且通过极端评级检查。'],
  [priceTags[1], '折价至少 10%，未达到估值过低条件。'],
  [priceTags[2], '折价或溢价都不到 10%。'],
  [priceTags[3], '溢价至少 10%，未达到估值过高条件。'],
  [priceTags[4], '溢价至少 40%，每项比值均不低于 1.10，且通过极端评级检查。'],
]
</script>
<template>
  <section class="card stack prose scoreIntro">
    <div class="row wrap space">
      <h2 class="row"><Calculator :size="21" />综合分与当前估值</h2>
      <small>{{ industryVersion }}</small>
    </div>
    <div class="introGrid">
      <div class="scoreStory">
        <small>青衡　/　个股估值</small>
        <h3>这只股票和自己过去比，<br />现在贵不贵？</h3>
        <p>
          50
          分表示收盘价等于模型参考价。分数越高，相对越便宜。每个行业关注的指标不同，所有人使用同一套换算规则。
        </p>
        <div class="rail"><i :style="{ left: score + '%' }"></i></div>
        <div class="row space"><span>0　偏贵</span><span>50　持平</span><span>偏便宜　100</span></div>
      </div>
      <div class="tryScore">
        <div class="row space"><b>试算一笔</b><small>假设参考价为 10 元</small></div>
        <div class="row space base">
          <strong>{{ fmt(price) }} <small>元</small></strong
          ><strong class="tryResult">{{ fmt(score) }} <small>分</small></strong>
        </div>
        <input aria-label="演示收盘价" type="range" min="5" max="15" step="0.1" v-model.number="price" />
        <div class="row space">
          <small>5 元</small><button class="plain" @click="price = 10">回到 10 元</button
          ><small>15 元</small>
        </div>
        <div class="trialMath">
          <b>价格比</b>　{{ fmt(price) }} ÷ 10 = {{ fmt(ratio) }}<br /><b>综合分</b>　100 ÷ (1 +
          {{ fmt(ratio) }}⁴) ≈ {{ fmt(score) }}
        </div>
        <small>拖动试算只改变这个例子。分数不代表上涨概率。</small>
      </div>
    </div>
  </section>
  <section class="card stack prose origins">
    <h2 class="row"><BookOpen :size="20" />算法从哪里来？</h2>
    <p>
      青衡使用<b>历史相对估值法</b>。先看买下相同的利润、净资产、收入或现金流，今天要花多少钱，再与这家公司过去三年的水平比较。行业决定看哪些指标，比较对象始终是这家公司自己。
    </p>
    <div class="originsGrid">
      <div>
        <b>公开方法</b>
        <p>
          <a
            target="_blank"
            rel="noreferrer"
            href="https://www.cfainstitute.org/insights/professional-learning/refresher-readings/2026/market-based-valuation-price-enterprise-value-multiples"
            >CFA Institute 估值倍数教材</a
          >介绍了用价格倍数进行比较的方法和中位数的用法。
        </p>
      </div>
      <div>
        <b>公开数据</b>
        <p>
          <a target="_blank" rel="noreferrer" href="https://data.eastmoney.com/gzfx/detail/600036.html"
            >东方财富</a
          >提供历史倍数、行业与银行报告。<a target="_blank" rel="noreferrer" href="https://stock.qq.com/"
            >腾讯证券</a
          >提供行情，用于核对收盘日和价格。
        </p>
      </div>
      <div>
        <b>青衡的规则</b>
        <p>
          观察期、行业权重、银行修正、四次方公式和评级门槛均由青衡设定。数据提供方和 CFA Institute
          均未给出本站评分。
        </p>
      </div>
    </div>
    <small
      >当前版本 {{ industryVersion }}。个人风险偏好、持仓和买入成本都不参与计算。<a
        href="https://github.com/tongmichael/qingheng-web/blob/v1/packages/core/industry-value.ts"
        target="_blank"
        rel="noreferrer"
        >查看算法源码</a
      ></small
    >
  </section>
  <section class="card stack prose guideRules">
    <h2>从原始数据到综合分</h2>
    <h3>1　先选指标，按行业分配权重</h3>
    <div class="row space wrap">
      <select aria-label="选择估值行业" v-model="industry">
        <option v-for="s in sectors" :key="s[0]">{{ s[0] }}</option></select
      ><small>{{ sectors.length }} 套行业权重 · 切换查看，不改变股票所属行业</small>
    </div>
    <div class="sectorBox">
      <div v-for="([code, name], i) in metrics" :key="code" class="metric">
        <span>{{ name }} {{ code }}</span>
        <div class="gauge"><i :style="{ width: spec[1][i] + '%' }"></i></div>
        <b>{{ spec[1][i] }}%</b>
      </div>
      <p>{{ spec[3] }}。</p>
    </div>
    <details>
      <summary>四个指标分别怎么算？</summary>
      <p v-for="[code, name, base, def] in metrics" :key="code">
        <b>{{ name }} {{ code }}</b> = {{ def }}，反映市场为每元{{ base }}支付的价格。
      </p>
      <small
        >使用数据源已计算的倍数，依次为
        PE_TTM、PB_MRQ、PS_TTM、PCF_OCF_TTM。行业来自数据源的细分行业，按青衡规则归入上述类别。</small
      >
    </details>
    <h3>2　给每项找一个历史基准</h3>
    <p>
      取估值日之前 36
      个完整月份，每月取最后一条记录。把每项的正数从小到大排列，取正中间的数。若个数为偶数，取中间两个数的平均值。这样个别极高的月份就不容易拉高基准。
    </p>
    <div class="equation">单项比值 = 当前倍数 ÷ 历史中位数</div>
    <p>
      例如市盈率从历史中位数 10 倍降至 8 倍，比值就是 0.8。计算时，把过小或过大的比值限制在 0.25 到 4
      之间。
    </p>
    <h3>3　按权重合并，再做银行修正</h3>
    <p>
      采用加权几何平均。把每项比值按权重乘方后相乘。同样权重下，一项是历史的两倍、另一项是一半，两者刚好抵消。
    </p>
    <div class="equation">
      合并值 G = 各项「比值<sup>权重</sup>」相乘<br />银行 G = 市盈率比值<sup>0.30</sup> × 市净率比值<sup
        >0.70</sup
      ><br />价格比 R = G ÷ (1 + 修正值 ÷ 100)
    </div>
    <p>只有银行有修正。资产质量好转时，允许价格比历史基准略高。其他行业修正值为零，R 就等于 G。</p>
    <details>
      <summary>银行的四项修正怎样算？</summary>
      <p>
        取估值日前已公告、且更新日期也早于估值日的最新报告，报告期末距估值日不超过 600
        天。和上一年同一报告期比较，变化量 = 本期数值 − 去年同期数值，单位为百分点。
      </p>
      <div class="equation">
        不良贷款率变化 × (−12)<br />拨备覆盖率变化 × 0.04<br />核心一级资本充足率变化 × 1.5<br />净息差变化
        × 8
      </div>
      <p>
        每项结果限制在 −3 到 +3 之间，四项相加，保留两位小数。缺项按 0
        处理。有效项少于两项或没有可比报告时取消修正，标为有限参考。例如不良贷款率由 1.2% 降到
        1.1%，该项修正为 (−0.1) × (−12) = +1.2。
      </p>
    </details>
    <h3>4　换成参考价、溢价率和综合分</h3>
    <div class="equation">
      参考价 = 收盘价 ÷ R<br />溢价率 = (R − 1) × 100%<br />综合分 = 100 ÷ (1 + R⁴)
    </div>
    <p>
      R 等于 1 时正好是 50 分。四次方控制分数对价格差距的敏感度。比如 R 为 0.8 和 1.25 时，分数分别为
      70.94 和 29.06。两个价格比互为倒数，两个分数相加为 100。
    </p>
    <small
      >综合分直接使用未舍入的
      R。参考价、溢价率和分数各自保留两位小数，不用已舍入的参考价反推分数。</small
    >
  </section>
  <section class="card stack prose exampleCard">
    <div class="row wrap space">
      <h2>跟着真实收盘数据算一遍</h2>
      <select aria-label="选择换算示例" v-model="picked">
        <option v-for="o in examples" :key="o.code" :value="o.code">{{ o.name }}</option>
      </select>
    </div>
    <small>固定示例 · {{ archiveDate }} · 便于逐项复核，实时行情请看市场观察。</small>
    <RatingSteps :rating="example" />
    <details>
      <summary>为什么和旧版得分不同？</summary>
      <p>
        0.1 版将历史市盈率和基本面估价合并，银行估价受假设回报率影响较大。0.2
        版改为比较多项历史倍数，银行同时检查资产质量。两版分数不能直接比较。例如招商银行在同一收盘日，旧版
        71.70 分，新版 {{ fmt(archiveBook.get('600036')?.score) }} 分，变化来自算法。
      </p>
    </details>
  </section>
  <section class="card stack prose signalsGuide">
    <h2>当前估值怎么定？</h2>
    <p>
      行业决定怎么算参考价，所有个股共用以下五档。按溢价率分档，分数本身不作为买入指令。“估值合理”只表示接近它自己的历史水平。
    </p>
    <div v-for="[label, rule] in labels" :key="label" class="flag">
      <span class="tag" :class="badge(label)">{{ label }}</span><span>{{ rule }}</span>
    </div>
    <p>
      极端评级要求至少两个有效指标，数据完整且没有风险提示。判断方向用原始比值。溢价率按两位小数分档。
    </p>
    <p>
      <b>倍数分歧</b>　有指标比值不超过 0.90，同时有指标不低于
      1.10。价格标签继续保留，另在“数据核验”提示分歧。没有分歧但盈利为负或市盈率不可用时，若其他指标足够，会提示“盈利待核”。两种情况都不能给出极端评级。
    </p>
    <small
      >{{ labelVersion }} ·
      <a
        href="https://github.com/tongmichael/qingheng-web/blob/v1/packages/core/rating-tags.ts"
        target="_blank"
        rel="noreferrer"
        >核对五档标签规则</a
      ></small
    >
    <details>
      <summary>有限参考、无法评估、暂不适用有什么区别？</summary>
      <p>
        <b>有限参考</b
        >　部分指标缺失、银行风险资料不完整、倍数分歧或盈利待核时保留符合条件的分数。地产和保险还有专门的资产风险，结果也仅作有限参考。
      </p>
      <p>
        <b>无法评估</b>　必须有上个月数据和至少 24
        个月记录。每个参与计算的指标需要当前值为正且历史正值至少 18
        个。有效项目须包含至少一个权重最高的指标，原始权重合计至少
        65%。其余项目按原权重占有效权重的比例重新分配。
      </p>
      <p>
        市净率必须为正，银行还要求市盈率为正。行业不明、风险警示、日期错位或数据不足时不出分。股票查询还受行情源覆盖限制。<b>暂不适用</b>　指数、ETF
        不参与个股评分。
      </p>
    </details>
  </section>
  <section class="card stack prose adviceGuide">
    <h2>列表里的买入建议怎么看？</h2>
    <p>
      只看估值日的公开数据。所有访客使用相同规则，个人仓位和风险偏好不参与。点列表里的建议可查看原因。
    </p>
    <p>
      <b>买入候选</b>　数据核验完整，估值偏低或过低，且综合分至少
      {{ candidateScore }}
      分。通过的是价格初筛，仍需核对财报、交易风险和个人资金安排。科技股还需检查增长假设。
    </p>
    <p>
      <b>继续观察</b>　估值合理或低估但分数未达标。<b>等待回落</b>　估值偏高。<b>暂不买入</b>　估值过高。
    </p>
    <p>
      先检查数据。指标分歧、盈利待核或仅能有限参考时提示“先核实”。估值缺失或收盘数据超过 7
      天时提示“暂不判断”。指数不适用。
    </p>
    <small>这套筛选未经独立买点验证，不代表上涨概率，也不会触发下单。</small>
  </section>
  <IndustryEvidence />
  <section class="card stack prose qualityGuide">
    <h2>企业质量和低估风险怎么看？</h2>
    <p>
      个股详情的“估值”页会按需核对财报。一般企业的质量分等于通过项数除以有效项数，再乘
      100。银行单独看不良贷款率、拨备、资本和息差。证券、保险和房地产暂不使用一般企业的检查表。
    </p>
    <details>
      <summary>八项质量检查与六类经营风险</summary>
      <p>
        检查归母利润、经营现金流、经营现金流减资本开支是否为正，正利润是否有足额经营现金流，收入是否未降，净债务是否不高于归母权益一半，毛利率和期末权益回报率是否各自同比下降不超过
        1 个百分点。缺可比数据的项目不计分。
      </p>
      <p>
        未盈利、经营现金流非正或不足正利润的一半、收入降幅超过 10%、毛利率下降超过 3
        个百分点、上年权益回报为正且本期不足上年的 70%、净债务超过净资产，出现两项即提示多项风险。
      </p>
    </details>
    <p>
      科技股样本中，低估且触发多项风险的记录有 16.32% 在 252 个交易日后亏损至少 20%，未触发组为
      19.81%。风险提示只能帮助核查财报。其他行业的预测能力尚未检验。
    </p>
    <a
      href="https://github.com/tongmichael/qingheng-web/blob/v1/research/tech/comparison.md"
      target="_blank"
      rel="noreferrer"
      >查看质量与估值的对照检验 ↗</a
    >
  </section>
  <section class="card stack prose techGuide">
    <div class="row space wrap">
      <h2>科技股的价格需要多快的增长？</h2>
      <a class="row" href="./tech-lab/index.html" target="_blank" rel="noreferrer"
        >试算增长与查看检验 <ArrowUpRight :size="16"
      /></a>
    </div>
    <p>
      点开有数据的科技股，在“估值”里可以反推未来五年每年要增加多少营收，才能支撑当天的价格。它用来检查价格背后的假设，不预测业绩，也不改变综合分和五档标签。
    </p>
    <p>
      方法参考纽约大学
      <a
        href="https://pages.stern.nyu.edu/~adamodar/pdfiles/eqnotes/dcfval.pdf#page=156"
        target="_blank"
        rel="noreferrer"
        >Damodaran 的现金流折现课程</a
      >。市值、利润表、现金流量表和资产负债表来自<a
        href="https://data.eastmoney.com/bbsj/"
        target="_blank"
        rel="noreferrer"
        >东方财富</a
      >。下列参数由青衡设定。
    </p>
    <details>
      <summary>怎样从股价反推出年均增长率？</summary>
      <p>
        先把总市值换成企业价值。用同一收盘日的总市值除以市销率，得到起始营收。用短期及长期借款、长短期债券、一年内到期的非流动负债和租赁负债，减去货币资金，估算净负债。债务明细和少数股东权益缺项按零近似。
      </p>
      <div class="equation">
        企业价值 ≈ 总市值 + 净负债 + 少数股东权益<br />第 t 年营收 = 起始营收 × (1 + 年均增速 g)ᵗ<br />当年再投资
        = 营收增加额 ÷ K，营收下降时取零<br />当年自由现金流 = 当年营收 × 当年税后经营利润率 − 当年再投资
      </div>
      <p>
        每投入 1 元能增加 K 元收入。利润率在五年内逐步过渡到第五年水平。第六年起长期增长率 h 设为
        2.5%，折现率 r 分别取 8.5%、10%、11.5%。
      </p>
      <div class="equation">
        第六年现金流 = 第五年营收 × [(1 + h) × 第五年利润率 − h ÷ K]<br />前五年现值 = 每年现金流分别除以
        (1 + r)ᵗ 后相加<br />后续现值 = 第六年现金流 ÷ (r − h) ÷ (1 + r)⁵
      </div>
      <p>
        寻找让两段现值之和等于企业价值的 g。先在 −20% 到 100% 之间每隔 1
        个百分点检查一次，现值须一直增加。再把范围对半缩小 55
        次。超出范围、数据不全或无法确定唯一结果时不报具体增速。
      </p>
    </details>
    <details>
      <summary>各类科技股的假设和财报要求</summary>
      <div v-for="profile in techProfiles" :key="profile.name" class="line wrap">
        <span>{{ profile.name }}</span><b
          >行业利润率 {{ fmt(profile.margin * 100, 1) }}%　K = {{ profile.turnover }}</b
        >
      </div>
      <p>
        起始经营利润率 =（营业利润 + 财务费用）÷ 营收。正值乘 80% 估算税后水平，再限制在 −15% 到 30%
        之间。财务费用缺失时按零估计并提示。第五年利润率取行业假设的 65% 加起始值的 35%，范围为行业假设的
        65% 到 145%。
      </p>
      <p>
        三张表必须同一期，公告和修订都要早于估值日。超过 250 天提示偏旧，超过 600
        天停止测算。近一年数值取本年累计加上年全年，再减上年同期。
      </p>
      <p>
        历史增长基准取营收同比和两年复合增速的平均值，缺两年数据只用同比，限制在 −10% 至
        40%。增长差距等于 10% 折现时的隐含增速减去这一基准。
      </p>
    </details>
    <details>
      <summary>现价要求多高的利润率和多长的增长期？</summary>
      <p>
        固定历史基准增速，反求第五年需要的税后经营利润率。另用预设目标利润率，逐个试算 1 到 20
        年的预测期，每次都让利润率在期末达到目标。首个足以支撑当日企业价值的年数即最短达标期。两种结果对应不同假设，极端利润率只表示压力。
      </p>
    </details>
    <details>
      <summary>为什么没有把增长测算加入综合分？</summary>
      <p>
        0.4 试验将质量、风险和利润率压力同时纳入。在 11,244 条一年期记录中，行业分高低组差为 14.99
        个百分点，试验分为 12.32。原公共分仍用于排序。
      </p>
      <p>
        240 只科技股中，持有 252 个交易日、0.3 版三种方法都能比较的共有 9,596
        条股票月记录。最高分组减最低分组的平均收益差分别为行业分 13.45、增长压力分 6.57、融合分 9.28
        个百分点。融合方案在这批样本里没有改善结果。
      </p>
      <p>
        按严格的财报日期检验，模拟买入只有 15 条可观察 21 日的记录，其中 3 条盈利，平均收益
        −3.97%。没有可观察满 252 日的记录，无法证明买点有效。
      </p>
    </details>
    <small
      >{{ technologyVersion }} ·
      <a
        href="https://github.com/tongmichael/qingheng-web/blob/v1/packages/core/tech-dcf.ts"
        target="_blank"
        rel="noreferrer"
        >查看科技股测算源码</a
      ></small
    >
  </section>
  <section class="card stack prose labLinks">
    <div class="row space wrap">
      <h2 class="row"><ChartNoAxesCombined :size="20" />用历史数据检验</h2>
      <a class="row" href="./valuation-lab/index.html" target="_blank" rel="noreferrer"
        >看分组与行业结果 <ArrowUpRight :size="16"
      /></a>
    </div>
    <p>
      在 540 只股票的主样本中，每月按分数分成五组，比较随后 252 个交易日的表现。评分月份从 2021 年 1 月到
      2025 年 11 月，历史数据截至 2026 年 12 月 18 日。
    </p>
    <div class="valuesBack">
      <div
        v-for="[k, v] in [
          ['最低分组', '−0.18%'],
          ['中间组', '+10.42%'],
          ['最高分组', '+6.38%'],
        ]"
        :key="k"
      >
        <small>{{ k }}</small><b>{{ v }}</b>
      </div>
    </div>
    <p>
      上表是各组平均收益。最高分组中只有 46.83%
      的个股观测取得正收益。银行单独分组时，高分组比低分组平均少赚 4.00 个百分点。高分不保证盈利。
    </p>
    <small
      >样本仅覆盖部分股票，持有期相互重叠。行业分类、停牌、退市和交易成本都会影响结果。这里检验个股分数，“我的策略管理”里的回测检验资金分配。</small
    >
  </section>
</template>

<style scoped>
.introGrid,
.originsGrid {
  display: grid;
  gap: 20px;
  grid-template-columns: 1fr 0.94fr;
}
.scoreStory,
.tryScore {
  padding: clamp(19px, 2vw, 30px);
  border-radius: 15px;
}
.scoreStory {
  background: #103b37;
  color: white;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 14px;
}
.scoreStory h3 {
  font-size: clamp(1.3rem, 2vw, 1.85rem);
  line-height: 1.38;
  font-weight: 650;
}
.scoreStory p {
  color: #d8ece8;
  font-size: 0.95rem;
  line-height: 1.77;
}
.scoreStory small {
  color: #84e5c7;
  letter-spacing: 0.12em;
}
.scoreStory .row {
  color: #d4e5df;
  font-size: 0.85rem;
}
.rail {
  position: relative;
  height: 7px;
  background: linear-gradient(90deg, #ee8c76, #e4ca8b, #7cdbc1);
  border-radius: 5px;
  margin: 10px 7px -4px;
}
.rail i {
  width: 17px;
  height: 17px;
  border-radius: 50%;
  border: 3px solid #fff;
  background: #146457;
  position: absolute;
  transform: translate(-50%, -5px);
}
.tryScore {
  display: grid;
  align-content: center;
  gap: 10px;
  background: #f1f7f6;
}
.tryScore strong {
  font-size: 1.8rem;
  line-height: 1.3;
}
.tryScore strong small {
  display: inline;
  font-size: 0.9rem;
}
.tryResult,
.originsGrid b,
.tryScore button {
  color: #087265;
}
.tryScore input {
  width: 100%;
  min-height: 22px;
  padding: 0;
  margin: 0;
  cursor: pointer;
  accent-color: #10796b;
}
.trialMath {
  background: white;
  border-radius: 10px;
  padding: 12px;
  line-height: 1.9;
  font-size: 0.95rem;
}
.originsGrid {
  grid-template-columns: repeat(3, 1fr);
  gap: 14px;
}
.originsGrid div,
.sectorBox,
.valuesBack {
  padding: 16px 18px;
  border-radius: 11px;
  background: #f5f8f9;
}
.originsGrid p {
  font-size: 0.92rem;
  margin-top: 6px;
}
.equation {
  background: #ecf7f4;
  padding: 13px 16px;
  border-radius: 10px;
  line-height: 1.9;
  overflow-wrap: anywhere;
  color: #09584d;
  font-weight: 600;
}
details {
  font-size: 0.95rem;
  line-height: 1.75;
}
details p,
details .equation,
details small {
  margin-top: 10px;
}
.sectorBox p {
  margin-top: 10px;
  font-size: 0.91rem;
}
.metric {
  display: grid;
  grid-template-columns: 110px minmax(50px, 1fr) 40px;
  align-items: center;
  gap: 14px;
  padding: 6px 0;
  font-size: 0.94rem;
}
.metric b {
  text-align: right;
}
.gauge {
  height: 9px;
  background: #dfe9e8;
  border-radius: 8px;
  overflow: hidden;
}
.gauge i {
  display: block;
  height: 100%;
  background: #2a9683;
  border-radius: 8px;
}
.flag {
  display: grid;
  grid-template-columns: 105px 1fr;
  gap: 14px;
  align-items: center;
  font-size: 0.94rem;
  line-height: 1.75;
  color: #405861;
}
.flag .tag {
  justify-self: start;
}
.valuesBack {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
  text-align: center;
}
.valuesBack b {
  display: block;
  font-size: 1.28rem;
  color: #164b44;
}
@media (max-width: 990px) {
  .introGrid,
  .originsGrid {
    grid-template-columns: 1fr;
    gap: 12px;
  }
  .scoreStory h3 {
    font-size: 1.55rem;
  }
  .flag {
    gap: 5px;
    grid-template-columns: 99px 1fr;
  }
}
@media (max-width: 550px) {
  .scoreStory,
  .tryScore {
    padding: 17px;
  }
  .scoreStory h3 {
    font-size: 1.32rem;
  }
  .valuesBack {
    padding: 14px 5px;
  }
  .valuesBack b {
    font-size: 1.02rem;
  }
  .metric {
    grid-template-columns: 95px 1fr 33px;
    gap: 8px;
  }
  .trialMath {
    font-size: 0.85rem;
  }
  .scoreStory {
    gap: 10px;
  }
  .tryScore strong {
    font-size: 1.55rem;
  }
  .flag {
    align-items: start;
  }
}
</style>
