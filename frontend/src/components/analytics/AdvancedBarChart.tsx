import { useEffect, useRef } from 'react'
import { Chart, BarController, BarElement, CategoryScale, LinearScale, Tooltip } from 'chart.js'

Chart.register(BarController, BarElement, CategoryScale, LinearScale, Tooltip)

export function AdvancedBarChart({ labels, values, unit, percent = false }: {
  labels: string[]; values: (number | null)[]; unit: string; percent?: boolean
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    if (!canvas.current) return
    const chart = new Chart(canvas.current, {
      type: 'bar',
      data: { labels, datasets: [{ label: unit, data: values, backgroundColor: '#2563eb', borderRadius: 4 }] },
      options: {
        responsive: true, maintainAspectRatio: false, animation: false,
        scales: { y: { beginAtZero: true, ...(percent ? { max: 100 } : {}), ticks: { precision: percent ? 2 : 0 }, title: { display: true, text: unit } } },
      },
    })
    return () => chart.destroy()
  }, [labels, values, unit, percent])
  return <div aria-hidden="true" className="h-64 min-w-0"><canvas ref={canvas} /></div>
}
