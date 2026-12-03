import { useEffect, useRef } from 'react'
import {
  Chart,
  BarController,
  BarElement,
  CategoryScale,
  LinearScale,
  Tooltip
} from 'chart.js'

Chart.register(BarController, BarElement, CategoryScale, LinearScale, Tooltip)

export default function ProgressChart({
  buckets
}: {
  buckets: { label: string; count: number }[]
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    if (!canvas.current) return
    const chart = new Chart(canvas.current, {
      type: 'bar',
      data: {
        labels: buckets.map((bucket) => bucket.label),
        datasets: [
          {
            label: 'Học viên',
            data: buckets.map((bucket) => bucket.count),
            backgroundColor: [
              '#a5b8ad',
              '#c4d8c7',
              '#8daf9c',
              '#176b55',
              '#24523f',
              '#b7ac96'
            ],
            borderRadius: 4
          }
        ]
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        scales: {
          x: {
            beginAtZero: true,
            ticks: { precision: 0 },
            title: { display: true, text: 'Số học viên' }
          },
          y: { grid: { display: false } }
        }
      }
    })
    return () => chart.destroy()
  }, [buckets])
  // The adjacent visible table exposes the same numbers without canvas access.
  return (
    <div className="h-64 min-w-0" aria-hidden="true">
      <canvas ref={canvas} />
    </div>
  )
}
