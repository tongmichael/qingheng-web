import { BadRequestException, Injectable, ServiceUnavailableException } from '@nestjs/common'
import { fetchPool, fetchStock, snapshot, stockRE } from '../../../packages/market'
import {
  fetchTechnologyInputs,
  validDate,
  type TechnologyInputs,
} from '../../../packages/market/technology'
import type { Asset, Pool } from '../../../packages/core/types'
@Injectable()
export class MarketService {
  private readonly entries = new Map<
    string,
    { at: number; value: Promise<Pool | Asset | TechnologyInputs> }
  >()
  private active = 0
  private pending = new Set<string>()
  private async read(key: string, load: () => Promise<Pool | Asset | TechnologyInputs>, force = false) {
    const hit = this.entries.get(key)
    if (hit && (!force || this.pending.has(key)) && Date.now() - hit.at < 300000) return hit.value
    if (this.active >= 6) throw new ServiceUnavailableException('请求较多，请稍后重试')
    if (this.entries.size >= 40) this.entries.delete(this.entries.keys().next().value!)
    this.active++
    this.pending.add(key)
    const value = load()
    this.entries.set(key, { at: Date.now(), value })
    try {
      return await value
    } catch {
      this.entries.delete(key)
      throw new ServiceUnavailableException('暂无足够行情或估值数据')
    } finally {
      this.active--
      this.pending.delete(key)
    }
  }
  pool(force = false) {
    return process.env.MARKET_OFFLINE === '1' ? snapshot() : this.read('pool', fetchPool, force)
  }
  technology(code: unknown, day: unknown) {
    if (typeof code !== 'string' || !stockRE.test(code) || !validDate(day))
      throw new BadRequestException('证券或交易日无效')
    if (process.env.MARKET_OFFLINE === '1') throw new ServiceUnavailableException('离线模式')
    return this.read('technology:' + code + ':' + day, () => fetchTechnologyInputs(code, day))
  }
  stock(code: unknown, force = false) {
    if (typeof code !== 'string' || !stockRE.test(code)) throw new BadRequestException('股票代码无效')
    if (process.env.MARKET_OFFLINE === '1') throw new ServiceUnavailableException('离线模式')
    return this.read(code, () => fetchStock(code), force)
  }
}
