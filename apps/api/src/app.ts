import 'reflect-metadata'
import { Controller, Get, Inject, Module, Query } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import type { NestExpressApplication } from '@nestjs/platform-express'
import { resolve } from 'node:path'
import { MarketService } from './market.service'
import { initialBooks, initialGold, loadGold, loadBooks } from '../../../packages/market/reference'
import { extendHistory } from '../../../packages/market/extension'
import type { ReturnRow } from '../../../packages/core/types'
import history from '../../../packages/market/data/history.json'
@Controller('api')
class MarketController {
  constructor(@Inject(MarketService) private readonly market: MarketService) {}
  @Get('pool') pool(@Query('refresh') refresh: string) {
    return this.market.pool(refresh === '1')
  }
  @Get('stock') stock(@Query('code') code: unknown, @Query('refresh') refresh: string) {
    return this.market.stock(code, refresh === '1')
  }
  @Get('technology') technology(@Query('code') code: unknown, @Query('day') day: unknown) {
    return this.market.technology(code, day)
  }
  @Get('gold') gold() {
    return process.env.MARKET_OFFLINE === '1' ? initialGold : loadGold()
  }
  @Get('members') members() {
    return process.env.MARKET_OFFLINE === '1' ? initialBooks : loadBooks()
  }
  @Get('history') history() {
    return process.env.MARKET_OFFLINE === '1'
      ? history
      : extendHistory(history as ReturnRow[]).catch(() => history)
  }
  @Get('health') health() {
    return { name: 'qingheng', version: 'v1', offline: process.env.MARKET_OFFLINE === '1' }
  }
}
@Module({ controllers: [MarketController], providers: [MarketService] })
class AppModule {}
export async function createApp() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { logger: ['warn', 'error'] })
  app.disable('x-powered-by')
  app.useStaticAssets(resolve('dist/web'))
  return app
}
