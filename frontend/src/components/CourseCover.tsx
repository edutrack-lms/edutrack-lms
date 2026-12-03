import { useId, useState } from "react"

interface CourseCoverProps {
  title: string
  category?: string | null
  image?: string | null
  className?: string
}

// Covers depend only on saved course metadata, so they also work offline.
function themeFor(title: string, category?: string | null) {
  const text = `${title} ${category || ""}`.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase()
  if (/react/.test(text)) return { start: "#113a35", end: "#477c6d", accent: "#d2e9d3", label: "REACT", kind: "react" }
  if (/python|du lieu|data|sql/.test(text)) return { start: "#253e36", end: "#829a83", accent: "#e5eddb", label: /sql|postgres/.test(text) ? "SQL & DATABASE" : "PYTHON", kind: "data" }
  if (/design|thiet ke|figma|ui\/ux/.test(text)) return { start: "#534637", end: "#b09a7c", accent: "#f0e6d1", label: "UI / UX DESIGN", kind: "design" }
  if (/web|html|css|javascript/.test(text)) return { start: "#0e493d", end: "#6d9980", accent: "#dbead4", label: "WEB DEVELOPMENT", kind: "web" }
  return { start: "#183e32", end: "#55775f", accent: "#e6eeda", label: "LEARN WITH EDUTRACK", kind: "book" }
}

export function CourseCover({ title, category, image, className = "" }: CourseCoverProps) {
  const id = useId().replace(/:/g, "")
  const [failedImage, setFailedImage] = useState<string | null>(null)
  if (image && failedImage !== image) {
    return <img src={image} alt={`Ảnh bìa khóa học ${title}`} loading="lazy" className={`w-full h-full object-cover ${className}`} onError={() => setFailedImage(image)} />
  }
  const t = themeFor(title, category)
  return (
    <svg viewBox="0 0 800 450" preserveAspectRatio="xMidYMid slice" role="img" aria-label={`Ảnh bìa khóa học ${title}`} className={`w-full h-full ${className}`}>
      <defs>
        <linearGradient id={`cover-${id}`} x1="0" y1="0" x2="1" y2="1"><stop stopColor={t.start} /><stop offset="1" stopColor={t.end} /></linearGradient>
        <pattern id={`grid-${id}`} width="40" height="40" patternUnits="userSpaceOnUse"><path d="M40 0H0V40" fill="none" stroke="white" strokeOpacity=".07" /></pattern>
      </defs>
      <rect width="800" height="450" fill={`url(#cover-${id})`} />
      <rect width="800" height="450" fill={`url(#grid-${id})`} />
      <circle cx="720" cy="40" r="210" fill="white" opacity=".06" /><circle cx="40" cy="450" r="170" fill={t.accent} opacity=".09" />
      <g transform="translate(400 206)" fill="none" stroke={t.accent} strokeWidth="9" strokeLinecap="round" strokeLinejoin="round">
        {t.kind === "react" ? <>
          <ellipse rx="146" ry="53" /><ellipse rx="146" ry="53" transform="rotate(60)" /><ellipse rx="146" ry="53" transform="rotate(120)" /><circle r="18" fill={t.accent} stroke="none" />
        </> : t.kind === "data" ? <>
          <path d="M-120-74v148c0 48 240 48 240 0V-74" fill="white" fillOpacity=".06" /><ellipse cy="-74" rx="120" ry="40" /><path d="M-120-5c0 52 240 52 240 0M-120 54c0 52 240 52 240 0" /><path d="M-45-73h90" strokeWidth="6" />
        </> : t.kind === "design" ? <>
          <rect x="-150" y="-104" width="180" height="180" rx="23" fill="white" fillOpacity=".08" /><circle cx="77" cy="22" r="91" fill="white" fillOpacity=".06" /><path d="M-82-42l30 90 22-42 43-21z" fill={t.accent} stroke="none" /><path d="M-150 112h300" strokeOpacity=".35" />
        </> : t.kind === "web" ? <>
          <rect x="-166" y="-104" width="332" height="214" rx="18" fill="white" fillOpacity=".07" /><path d="M-166-54h332" strokeOpacity=".4" /><path d="M-73-9l-43 36 43 36M73-9l43 36-43 36M18-17l-36 88" /><circle cx="-137" cy="-80" r="5" fill={t.accent} stroke="none" /><circle cx="-114" cy="-80" r="5" fill={t.accent} stroke="none" />
        </> : <>
          <path d="M0-81c-45-31-99-33-148-13V89C-99 69-45 71 0 102c45-31 99-33 148-13V-94C99-114 45-112 0-81z" fill="white" fillOpacity=".08" /><path d="M0-81v183M-112-43l69 9M-112-8l69 9M43-34l69-9M43 1l69-9" />
        </>}
      </g>
      <text x="400" y="374" fill="white" textAnchor="middle" fontFamily="Arial, sans-serif" fontSize="25" fontWeight="700" letterSpacing="4">{t.label}</text>
      <text x="742" y="418" fill="white" opacity=".6" textAnchor="end" fontFamily="Arial, sans-serif" fontSize="14" letterSpacing="2">EDUTRACK</text>
    </svg>
  )
}
