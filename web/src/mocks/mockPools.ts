import type { PoolDetailResponse, PoolOhlcv, PoolTimeframe, PoolWindow } from "../types"

const TIMEFRAME_MS: Record<PoolTimeframe, number> = {
  "1m": 60_000,
  "5m": 300_000,
  "15m": 900_000,
  "1h": 3_600_000,
  "4h": 14_400_000,
  "1d": 86_400_000,
}

interface MockPoolMeta {
  symbol: string
  name: string
  dex: string
  baseMint: string
  quoteMint: string
  price: number
  marketCap: number | null
  fdv: number
  liquidity: number
  volume24: number
  change24: number
  buys24: number
  sells24: number
  buyers24: number
  sellers24: number
  ageHours: number
}

const DEFAULT_META: MockPoolMeta = {
  symbol: "TEST",
  name: "TEST / SOL",
  dex: "pumpswap",
  baseMint: "So11111111111111111111111111111111111111112",
  quoteMint: "So11111111111111111111111111111111111111112",
  price: 0.0002,
  marketCap: null,
  fdv: 200_000,
  liquidity: 50_000,
  volume24: 120_000,
  change24: 1.8,
  buys24: 1200,
  sells24: 1100,
  buyers24: 430,
  sellers24: 390,
  ageHours: 120,
}

const MOCK_META: Record<string, MockPoolMeta> = {
  ArsSEdX1AWsu2cR51F4RHTcg45MPowLEuoqHmFHpDtwW: {
    ...DEFAULT_META,
    symbol: "STRN",
    name: "STRN / SOL",
    baseMint: "ArsSEdX1AWsu2cR51F4RHTcg45MPowLEuoqHmFHpDtwW",
    quoteMint: "So11111111111111111111111111111111111111112",
    price: 0.0002268629707,
    fdv: 226862.970677216,
    liquidity: 159664.5177,
    volume24: 26409458.0982192,
    change24: -1.4,
    buys24: 37527,
    sells24: 31507,
    buyers24: 8421,
    sellers24: 7112,
    ageHours: 4.616887038333333,
  },
  DNbigxWkHfPoV3e2VXgdAFD1vNHu1tkhNB7qBxYAUFgc: {
    ...DEFAULT_META,
    symbol: "FUNNY",
    name: "FUNNY / SOL",
    baseMint: "DNbigxWkHfPoV3e2VXgdAFD1vNHu1tkhNB7qBxYAUFgc",
    quoteMint: "So11111111111111111111111111111111111111112",
    price: 0.0004050588638,
    marketCap: 390981.382841397,
    fdv: 390981.382841397,
    liquidity: 41377.4763,
    volume24: 39791.2877546042,
    change24: 2.6,
    buys24: 43377,
    sells24: 42180,
    buyers24: 9871,
    sellers24: 9540,
    ageHours: 179.02049814944442,
  },
}

function seededRandom(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state += 0x6d2b79f5
    let value = state
    value = Math.imul(value ^ (value >>> 15), value | 1)
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61)
    return ((value ^ (value >>> 14)) >>> 0) / 4_294_967_296
  }
}

function seedFor(address: string, timeframe: PoolTimeframe): number {
  let seed = timeframe.length * 97
  for (const character of address) seed = (seed * 31 + character.charCodeAt(0)) >>> 0
  return seed
}

function mockOhlcv(address: string, timeframe: PoolTimeframe, price: number, volume24: number): PoolOhlcv {
  const random = seededRandom(seedFor(address, timeframe))
  const step = TIMEFRAME_MS[timeframe]
  const count = 120
  const end = Math.floor(Date.now() / step) * step
  const candlesPerDay = 86_400_000 / step
  const baseVolume = volume24 / candlesPerDay

  const ts: number[] = []
  const open: number[] = []
  const high: number[] = []
  const low: number[] = []
  const close: number[] = []
  const volume: number[] = []

  let previous = price * (0.92 + random() * 0.16)
  for (let index = 0; index < count; index += 1) {
    const drift = (random() - 0.5) * 0.028
    const next = Math.max(previous * (1 + drift), 0.0000000001)
    const wickUp = random() * 0.012
    const wickDown = random() * 0.012

    ts.push(Math.floor((end - (count - 1 - index) * step) / 1000))
    open.push(previous)
    high.push(Math.max(previous, next) * (1 + wickUp))
    low.push(Math.min(previous, next) * (1 - wickDown))
    close.push(next)
    volume.push(baseVolume * (0.35 + random() * 1.35))
    previous = next
  }

  return { timeframe, ts, open, high, low, close, volume }
}

function windows<T>(value: T): Record<PoolWindow, T> {
  return { m5: value, h1: value, h6: value, h24: value }
}

export function mockPoolDetail(address: string, timeframe: PoolTimeframe = "1h"): PoolDetailResponse {
  const meta = MOCK_META[address] ?? DEFAULT_META
  const ohlcv = mockOhlcv(address, timeframe, meta.price, meta.volume24)
  const lastPrice = ohlcv.close[ohlcv.close.length - 1] ?? meta.price
  const asOf = new Date(ohlcv.ts[ohlcv.ts.length - 1] * 1000).toISOString()

  return {
    snapshot: {
      pool_address: address,
      base_token_mint: meta.baseMint,
      quote_token_mint: meta.quoteMint,
      symbol: meta.symbol,
      name: meta.name,
      dex: meta.dex,
      price_usd: lastPrice,
      market_cap_usd: meta.marketCap,
      fdv_usd: meta.fdv,
      liquidity_usd: meta.liquidity,
      volume_usd: windows(meta.volume24),
      price_change_pct: windows(meta.change24),
      buys: windows(meta.buys24),
      sells: windows(meta.sells24),
      buyers: windows(meta.buyers24),
      sellers: windows(meta.sellers24),
      pool_created_at: new Date(Date.now() - meta.ageHours * 3_600_000).toISOString(),
      as_of: asOf,
      extra: {},
    },
    ohlcv,
  }
}
