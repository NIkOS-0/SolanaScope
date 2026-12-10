import { useEffect, useRef } from "react"
import {
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  HistogramSeries,
  createChart,
  type CandlestickData,
  type HistogramData,
  type UTCTimestamp,
} from "lightweight-charts"

import type { PoolOhlcv } from "../types"

interface PriceChartProps {
  ohlcv: PoolOhlcv
}

const UP_COLOR = "#34d399"
const DOWN_COLOR = "#f87171"
const UP_VOLUME = "rgba(52, 211, 153, 0.32)"
const DOWN_VOLUME = "rgba(248, 113, 113, 0.32)"

export function PriceChart({ ohlcv }: PriceChartProps) {
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    const count = Math.min(
      ohlcv.ts.length,
      ohlcv.open.length,
      ohlcv.high.length,
      ohlcv.low.length,
      ohlcv.close.length,
      ohlcv.volume.length,
    )
    if (count === 0) return

    const chart = createChart(container, {
      autoSize: true,
      layout: {
        background: { type: ColorType.Solid, color: "#0e141c" },
        textColor: "#8b9bb0",
        fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
        fontSize: 11,
      },
      grid: {
        vertLines: { color: "rgba(255, 255, 255, 0.035)" },
        horzLines: { color: "rgba(255, 255, 255, 0.035)" },
      },
      rightPriceScale: {
        borderColor: "#1f2a37",
        scaleMargins: { top: 0.08, bottom: 0.28 },
      },
      timeScale: {
        borderColor: "#1f2a37",
        timeVisible: true,
        secondsVisible: false,
      },
      crosshair: {
        mode: CrosshairMode.Normal,
      },
    })

    const precision = pricePrecision(ohlcv.close[count - 1])
    const candles = chart.addSeries(CandlestickSeries, {
      upColor: UP_COLOR,
      downColor: DOWN_COLOR,
      borderUpColor: UP_COLOR,
      borderDownColor: DOWN_COLOR,
      wickUpColor: UP_COLOR,
      wickDownColor: DOWN_COLOR,
      priceFormat: { type: "price", precision, minMove: 10 ** -precision },
    })

    const volume = chart.addSeries(HistogramSeries, {
      priceFormat: { type: "volume" },
      priceScaleId: "volume",
    })
    volume.priceScale().applyOptions({ scaleMargins: { top: 0.78, bottom: 0 } })

    const candleData: CandlestickData<UTCTimestamp>[] = []
    const volumeData: HistogramData<UTCTimestamp>[] = []

    for (let index = 0; index < count; index += 1) {
      const time = ohlcv.ts[index] as UTCTimestamp
      const open = ohlcv.open[index]
      const close = ohlcv.close[index]

      candleData.push({
        time,
        open,
        high: ohlcv.high[index],
        low: ohlcv.low[index],
        close,
      })
      volumeData.push({
        time,
        value: ohlcv.volume[index],
        color: close >= open ? UP_VOLUME : DOWN_VOLUME,
      })
    }

    candles.setData(candleData)
    volume.setData(volumeData)
    chart.timeScale().fitContent()

    return () => chart.remove()
  }, [ohlcv])

  return <div ref={containerRef} className="price-chart" role="img" aria-label="Price candlestick chart with volume" />
}

function pricePrecision(price: number | undefined): number {
  if (!price) return 4
  if (price >= 100) return 2
  if (price >= 1) return 4
  if (price >= 0.01) return 6
  return 10
}
