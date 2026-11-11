import { useCallback, useState } from 'react'
import { advancedAnalyticsClient, binLabel } from '@/lib/advancedAnalytics'
import { formatAnalyticsMetric as metric } from '@/lib/analytics'
import { useAdvancedResource } from '@/hooks/useAdvancedResource'
import { AdvancedBarChart } from '@/components/analytics/AdvancedBarChart'
import { AdvancedChartBoundary, AdvancedPanel, Empty, GeneratedAt, Pagination, TableRegion, tableClass } from '@/components/analytics/AdvancedShared'
import type { VideoAnalytics } from '@/types/advancedAnalytics'

const proxyNote = 'Vị trí tối đa có thể chịu ảnh hưởng của thao tác tua (seek) và phiên chưa kết thúc; không phải điểm thoát thực hoặc bằng chứng xem liên tục.'

export function VideoAnalyticsPanel({ courseId }: { courseId: string }) {
  const [page, setPage] = useState(1)
  const [videoId, setVideoId] = useState<string | null>(null)
  const resource = useAdvancedResource(useCallback(signal => advancedAnalyticsClient.videos(courseId, page, signal), [courseId, page]))
  const data = resource.data
  const selected = data?.items.find(v => v.videoId === videoId) ?? data?.items[0]
  return <AdvancedPanel title="Phân tích video" {...resource}>
    {data && <>
      <p className="mb-3 text-sm text-slate-600">Phiên đạt vị trí 90% có thể do tua; không thay thế trạng thái hoàn thành bài học. Mẫu vị trí là phiên, không phải số người học duy nhất.</p>
      <TableRegion label="Bảng phân tích video"><table data-testid="analytics-video-table" className={tableClass}>
        <caption className="sr-only">Số liệu từng video; thời gian tính bằng giây</caption>
        <thead><tr>{['Video / thời lượng', 'Thời gian xem đã ghi nhận', 'Phiên mẫu / bị loại', 'Phiên đạt vị trí 90%', 'Điểm rơi ước tính theo vị trí tối đa', 'Phân bố vị trí'].map(s => <th scope="col" key={s}>{s}</th>)}</tr></thead>
        <tbody>{data.items.map(v => <tr key={v.videoId} data-video-id={v.videoId}>
          <th scope="row">{v.title}<span className="block text-xs font-normal">{v.duration} giây</span></th>
          <td>{metric(v.totalWatchTime, ' giây')}</td><td>{v.positionSampleSessions} / {v.excludedPositionSessions}</td>
          <td>{v.completionSessions} phiên · {metric(v.videoCompletionRate, '%')}</td>
          <td title={proxyNote}>{proxyText(v)}</td>
          <td><button type="button" className="rounded border px-3 py-2 text-blue-700 focus-visible:ring-2" aria-pressed={selected?.videoId === v.videoId} aria-label={`Xem phân bố vị trí: ${v.title}`} onClick={() => setVideoId(v.videoId)}>Xem phân bố</button></td>
        </tr>)}</tbody>
      </table></TableRegion>
      {data.items.length === 0 && <Empty>{data.total === 0 ? 'Chưa có video sẵn sàng với thời lượng hợp lệ.' : 'Trang hiện tại không có video. Hãy quay về trang trước.'}</Empty>}
      <Pagination label="video" page={data.page} limit={data.limit} total={data.total} onPage={p => { setVideoId(null); setPage(p) }} />
      {selected && <section data-testid="analytics-position-chart" aria-label="Phân bố vị trí video" className="mt-6 min-w-0 border-t pt-4">
        <h3 className="font-semibold">Vị trí tối đa theo phiên — {selected.title}</h3>
        <p className="my-2 text-sm">{selected.positionSampleSessions} phiên mẫu · {selected.excludedPositionSessions} phiên bị loại khỏi mẫu vị trí.</p>
        <p className="mb-3 text-sm text-slate-600" title={proxyNote}>{proxyNote}</p>
        {selected.positionSampleSessions === 0 && <Empty>Chưa có mẫu vị trí hợp lệ.</Empty>}
        <AdvancedChartBoundary key={selected.videoId}><AdvancedBarChart labels={selected.positionBins.map(b => binLabel(b.lowerPercent, b.upperPercent, b.upperInclusive))} values={selected.positionBins.map(b => b.count)} unit="Phiên mẫu" /></AdvancedChartBoundary>
        <table className="w-full text-sm [&_th]:py-2 [&_td]:py-2"><caption className="sr-only">Phân bố phần trăm vị trí tối đa của video</caption>
          <thead><tr><th scope="col" className="text-left">Khoảng vị trí (%)</th><th scope="col" className="text-right">Phiên</th></tr></thead>
          <tbody>{selected.positionBins.map(b => <tr key={b.key} className="border-b"><th scope="row" className="text-left font-normal">{binLabel(b.lowerPercent, b.upperPercent, b.upperInclusive)}</th><td className="text-right">{b.count}</td></tr>)}</tbody>
        </table>
      </section>}
      <GeneratedAt value={data.generatedAt} />
    </>}
  </AdvancedPanel>
}
function proxyText(video: VideoAnalytics) {
  const proxy = video.dropOffProxy
  if (!proxy) return video.positionSampleSessions === 0 ? 'Chưa có mẫu vị trí' : 'Không có mẫu dưới 90%'
  const bin = video.positionBins.find(b => b.key === proxy.binKey)
  return `${bin ? binLabel(bin.lowerPercent, bin.upperPercent, bin.upperInclusive) : proxy.binKey}% · ${proxy.count} phiên · ${proxy.shareOfSample}% mẫu`
}
