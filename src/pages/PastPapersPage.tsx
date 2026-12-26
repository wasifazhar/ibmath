import { Download, FileText, FolderOpen, Search } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import PageHeader from '../components/PageHeader'
import { STATIC_PAST_PAPERS } from '../data/pastPapers'

const rawApiUrl = import.meta.env.VITE_API_BASE_URL || import.meta.env.VITE_REACT_APP_BASE_URL || "https://backend-olive-alpha-20.vercel.app"
const API_BASE_URL = rawApiUrl.replace(/\/+$/, '')

/**
 * Past papers are stored through the existing Resources system
 * (backend / Google Drive), not in this repo, so large PDFs do not
 * bloat the frontend. To publish a paper, upload the PDF as a
 * resource with:
 *
 *   subject: exactly one of the subjects in CATEGORIES below, e.g.
 *            "IB AA HL Past Papers" or "IB AA SL Past Papers"
 *            (2018-2020: "Old Syllabus Maths HL Past Papers" /
 *             "Old Syllabus Maths SL Past Papers")
 *   title:   "<Year> <May|November> [TZ1|TZ2] Paper <1|2|3>"
 *            plus " Markscheme" for markschemes,
 *            e.g. "2024 May TZ1 Paper 1" and
 *                 "2024 May TZ1 Paper 1 Markscheme"
 *   description: optional notes shown on the card.
 *
 * Year, session, timezone, paper number and paper/markscheme are
 * parsed from the title (falling back to the description) for the
 * filters below.
 */

interface ResourceItem {
  _id: string
  title: string
  description: string
  subject: string
  viewUrl: string
  downloadUrl: string
}

interface Category {
  id: string
  label: string
  subject: string
  years: number[]
  blurb: string
}

const range = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => to - i)

const CATEGORIES: Category[] = [
  {
    id: 'aa-hl',
    label: 'IB AA HL',
    subject: 'IB AA HL Past Papers',
    years: range(2021, 2026),
    blurb: 'Mathematics: Analysis and Approaches, Higher Level (first exams 2021).',
  },
  {
    id: 'aa-sl',
    label: 'IB AA SL',
    subject: 'IB AA SL Past Papers',
    years: range(2021, 2026),
    blurb: 'Mathematics: Analysis and Approaches, Standard Level (first exams 2021).',
  },
  {
    id: 'old-hl',
    label: 'Old Syllabus Maths HL',
    subject: 'Old Syllabus Maths HL Past Papers',
    years: range(2018, 2020),
    blurb: 'Pre-2021 syllabus Mathematics HL papers (2018-2020).',
  },
  {
    id: 'old-sl',
    label: 'Old Syllabus Maths SL',
    subject: 'Old Syllabus Maths SL Past Papers',
    years: range(2018, 2020),
    blurb: 'Pre-2021 syllabus Mathematics SL papers (2018-2020).',
  },
]

const ALL_YEARS = range(2018, 2026)

interface ParsedPaper {
  resource: ResourceItem
  category: Category
  year: number | null
  session: 'May' | 'November' | null
  timezone: string | null
  paper: number | null
  isMarkscheme: boolean
}

function parsePaper(resource: ResourceItem, category: Category): ParsedPaper {
  const text = `${resource.title} ${resource.description ?? ''}`
  const yearMatch = text.match(/\b(20(?:1[89]|2[0-6]))\b/)
  const paperMatch = text.match(/paper\s*([123])\b/i)
  const tzMatch = text.match(/\bTZ\s*([12])\b/i)
  return {
    resource,
    category,
    year: yearMatch ? Number(yearMatch[1]) : null,
    session: /november|\bnov\b/i.test(text) ? 'November' : /may/i.test(text) ? 'May' : null,
    timezone: tzMatch ? `TZ${tzMatch[1]}` : null,
    paper: paperMatch ? Number(paperMatch[1]) : null,
    isMarkscheme: /markscheme|mark\s*scheme/i.test(text),
  }
}

const selectStyle: React.CSSProperties = {
  padding: '12px 16px',
  borderRadius: '12px',
  border: '1px solid rgba(0,0,0,0.1)',
  boxShadow: '0 4px 20px rgba(0,0,0,0.05)',
  fontSize: '0.95rem',
  fontFamily: 'inherit',
  background: '#fff',
  color: 'var(--navy)',
  cursor: 'pointer',
}

export default function PastPapersPage() {
  const [resources, setResources] = useState<ResourceItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [categoryId, setCategoryId] = useState<string>('all')
  const [year, setYear] = useState<string>('all')
  const [session, setSession] = useState<string>('all')
  const [paper, setPaper] = useState<string>('all')
  const [kind, setKind] = useState<string>('all')
  const [searchQuery, setSearchQuery] = useState('')

  useEffect(() => {
    async function fetchResources() {
      try {
        const res = await fetch(`${API_BASE_URL}/api/resources`)
        if (!res.ok) throw new Error('Failed to fetch past papers')
        const data = await res.json()
        const apiResources: ResourceItem[] = data.resources || []
        const seen = new Set(apiResources.map(r => `${r.title.trim().toLowerCase()}|${(r.subject ?? '').trim().toLowerCase()}`))
        const merged = [
          ...apiResources,
          ...STATIC_PAST_PAPERS.filter(p => !seen.has(`${p.title.trim().toLowerCase()}|${p.subject.trim().toLowerCase()}`)),
        ]
        setResources(merged)
      } catch (err: any) {
        // Static Drive-hosted papers still show if the API is down.
        setResources(STATIC_PAST_PAPERS)
        if (STATIC_PAST_PAPERS.length === 0) setError(err.message)
      } finally {
        setLoading(false)
      }
    }
    fetchResources()
  }, [])

  const papers = useMemo<ParsedPaper[]>(() => {
    const bySubject = new Map(CATEGORIES.map(c => [c.subject.toLowerCase(), c]))
    return resources
      .flatMap(resource => {
        const category = bySubject.get((resource.subject ?? '').trim().toLowerCase())
        return category ? [parsePaper(resource, category)] : []
      })
      .sort((a, b) =>
        (b.year ?? 0) - (a.year ?? 0) ||
        (a.session ?? '').localeCompare(b.session ?? '') ||
        (a.paper ?? 0) - (b.paper ?? 0) ||
        Number(a.isMarkscheme) - Number(b.isMarkscheme),
      )
  }, [resources])

  const countFor = (id: string) =>
    id === 'all' ? papers.length : papers.filter(p => p.category.id === id).length

  const visibleYears = categoryId === 'all'
    ? ALL_YEARS
    : CATEGORIES.find(c => c.id === categoryId)?.years ?? ALL_YEARS

  const filtered = papers.filter(p =>
    (categoryId === 'all' || p.category.id === categoryId) &&
    (year === 'all' || p.year === Number(year)) &&
    (session === 'all' || p.session === session) &&
    (paper === 'all' || p.paper === Number(paper)) &&
    (kind === 'all' || (kind === 'markscheme') === p.isMarkscheme) &&
    (`${p.resource.title} ${p.resource.description ?? ''} ${p.category.label}`
      .toLowerCase()
      .includes(searchQuery.toLowerCase())),
  )

  const chooseCategory = (id: string) => {
    setCategoryId(id)
    setYear('all')
  }

  return (
    <>
      <PageHeader
        title="Past Papers"
        subtitle="IB Mathematics AA HL & SL past papers and markschemes, 2018-2026, in PDF format."
      />
      <div style={{ maxWidth: '1200px', margin: '0 auto', padding: '60px 24px' }}>

        {/* Folder / category picker */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '20px', marginBottom: '40px' }}>
          {CATEGORIES.map(category => {
            const active = categoryId === category.id
            return (
              <button
                key={category.id}
                type="button"
                onClick={() => chooseCategory(active ? 'all' : category.id)}
                aria-pressed={active}
                style={{
                  textAlign: 'left',
                  background: active ? 'var(--navy)' : '#fff',
                  color: active ? '#fff' : 'var(--navy)',
                  borderRadius: '16px',
                  padding: '24px',
                  boxShadow: '0 12px 40px rgba(0,0,0,0.06)',
                  border: active ? '1px solid var(--navy)' : '1px solid rgba(0,0,0,0.05)',
                  cursor: 'pointer',
                  fontFamily: 'inherit',
                }}
              >
                <FolderOpen size={28} style={{ color: 'var(--gold)', marginBottom: '12px' }} />
                <div style={{ fontSize: '1.15rem', fontWeight: 700, marginBottom: '6px' }}>{category.label}</div>
                <div style={{ fontSize: '0.9rem', lineHeight: 1.5, color: active ? 'rgba(255,255,255,0.8)' : '#555', marginBottom: '10px' }}>
                  {category.blurb}
                </div>
                <div style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--gold)' }}>
                  {category.years[category.years.length - 1]}-{category.years[0]} · {countFor(category.id)} PDF{countFor(category.id) === 1 ? '' : 's'}
                </div>
              </button>
            )
          })}
        </div>

        {/* Filters */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', justifyContent: 'center', marginBottom: '40px' }}>
          <div style={{ position: 'relative', flex: '1 1 260px', maxWidth: '420px' }}>
            <div style={{ position: 'absolute', left: '16px', top: '50%', transform: 'translateY(-50%)', color: '#999' }}>
              <Search size={20} />
            </div>
            <input
              type="text"
              placeholder="Search e.g. 2024 May Paper 1..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{
                width: '100%',
                padding: '12px 16px 12px 48px',
                borderRadius: '12px',
                border: '1px solid rgba(0,0,0,0.1)',
                boxShadow: '0 4px 20px rgba(0,0,0,0.05)',
                fontSize: '0.95rem',
                outline: 'none',
                fontFamily: 'inherit',
                boxSizing: 'border-box',
              }}
              onFocus={(e) => e.currentTarget.style.borderColor = 'var(--gold)'}
              onBlur={(e) => e.currentTarget.style.borderColor = 'rgba(0,0,0,0.1)'}
            />
          </div>
          <select aria-label="Year" value={year} onChange={(e) => setYear(e.target.value)} style={selectStyle}>
            <option value="all">All years</option>
            {visibleYears.map(y => <option key={y} value={y}>{y}</option>)}
          </select>
          <select aria-label="Session" value={session} onChange={(e) => setSession(e.target.value)} style={selectStyle}>
            <option value="all">May &amp; November</option>
            <option value="May">May</option>
            <option value="November">November</option>
          </select>
          <select aria-label="Paper" value={paper} onChange={(e) => setPaper(e.target.value)} style={selectStyle}>
            <option value="all">All papers</option>
            <option value="1">Paper 1</option>
            <option value="2">Paper 2</option>
            <option value="3">Paper 3</option>
          </select>
          <select aria-label="Type" value={kind} onChange={(e) => setKind(e.target.value)} style={selectStyle}>
            <option value="all">Papers &amp; markschemes</option>
            <option value="paper">Question papers</option>
            <option value="markscheme">Markschemes</option>
          </select>
        </div>

        {/* Results */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '30px' }}>
          {loading && <div style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '40px' }}>Loading past papers...</div>}
          {error && <div style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '40px', color: 'red' }}>{error}</div>}

          {!loading && !error && filtered.map(({ resource, category, isMarkscheme }) => (
            <div key={resource._id} style={{ background: '#fff', borderRadius: '16px', padding: '30px', boxShadow: '0 12px 40px rgba(0,0,0,0.06)', border: '1px solid rgba(0,0,0,0.05)' }}>
              <div style={{ background: 'rgba(15,32,68,0.05)', width: '60px', height: '60px', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '20px', color: 'var(--navy)' }}>
                <FileText size={28} />
              </div>
              <div style={{ fontSize: '0.85rem', color: 'var(--gold)', fontWeight: 600, marginBottom: '8px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                {category.label} · {isMarkscheme ? 'Markscheme' : 'Question Paper'} · PDF
              </div>
              <h3 style={{ color: 'var(--navy)', fontSize: '1.25rem', marginBottom: '12px', fontWeight: 700 }}>{resource.title}</h3>
              {resource.description && (
                <p style={{ color: '#555', lineHeight: 1.6, marginBottom: '24px' }}>{resource.description}</p>
              )}
              <div style={{ display: 'flex', gap: '10px' }}>
                <a href={resource.viewUrl} target="_blank" rel="noreferrer" className="btn btn-ghost" style={{ flex: 1, justifyContent: 'center', gap: '8px', border: '1px solid rgba(0,0,0,0.1)' }}>
                  View
                </a>
                <a href={resource.downloadUrl} className="btn btn-primary" style={{ flex: 1, justifyContent: 'center', gap: '8px' }}>
                  <Download size={16} /> Download
                </a>
              </div>
            </div>
          ))}

          {!loading && !error && filtered.length === 0 && (
            <div style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '40px', color: 'var(--text-secondary)' }}>
              {papers.length === 0
                ? 'Past papers are being added — check back soon.'
                : 'No past papers match these filters yet.'}
            </div>
          )}
        </div>
      </div>
    </>
  )
}
