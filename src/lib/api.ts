// ---------------------------------------------------------------------------
// Aviation Intelligence API client
// All backend calls go through here. BASE_URL defaults to localhost:3001
// and can be overridden via VITE_API_URL in .env for staging/production.
// ---------------------------------------------------------------------------
import type { Metric, Topic, Forum, Answer } from '../types'

const BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:3001'

function authHeaders(): Record<string, string> {
  const token = localStorage.getItem('auth_token')
  return token ? { Authorization: `Bearer ${token}` } : {}
}

function handleUnauthorized(res: Response) {
  if (res.status === 401) {
    localStorage.removeItem('auth_token')
    window.location.href = '/login'
  }
}

async function get<T>(path: string): Promise<T> {
  const res = await fetch(`${BASE}${path}`, { headers: authHeaders() })
  if (!res.ok) { handleUnauthorized(res); throw new Error(`API ${res.status} ${path}`) }
  return res.json() as Promise<T>
}

async function del<T>(path: string): Promise<T> {
  const res = await fetch(`${BASE}${path}`, { method: 'DELETE', headers: authHeaders() })
  if (!res.ok) { handleUnauthorized(res); throw new Error(`API ${res.status} ${path}`) }
  return res.json() as Promise<T>
}

async function post<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify(body),
  })
  if (!res.ok) { handleUnauthorized(res); throw new Error(`API ${res.status} ${path}`) }
  return res.json() as Promise<T>
}

// ---------------------------------------------------------------------------
// Response shapes from the backend (may include extra fields vs. frontend types)
// ---------------------------------------------------------------------------
export interface ApiTopic extends Omit<Topic, 'id'> {
  id: number
  url: string | null
  synopsis: string | null
  updatedAt: string
}

export interface ApiForum extends Forum {
  id: number
  url: string
  scraperType: string
  enabled: boolean
}

export interface ScraperRunEntry {
  id: number
  forumId: number
  forumName: string
  startedAt: string
  completedAt: string | null
  itemsCollected: number
  status: 'running' | 'ok' | 'warn' | 'err'
  error: string | null
}

export interface ApiScraper {
  id: number
  name: string
  url: string
  code: string
  status: 'healthy' | 'degraded' | 'down'
  isRunning: boolean
  lastRun: string
  lastRunAbs: string
  items: number
  avg: number
  rate: number | null
  history: number[]
  lastArticleAt: string
}

export interface ApiLogEntry {
  time: string
  level: 'ok' | 'warn' | 'err'
  src: string
  msg: string
}

export interface NewForumPayload {
  name: string
  handle: string
  url: string
  scraperType: string
  scraperConfig?: Record<string, unknown>
}

export interface ApiKeyFeedItem {
  feedType: 'press' | 'community' | 'jobs' | 'listings'
  feedCode: string
}

export interface ApiKeyWithFeeds {
  id: number
  key: string
  name: string
  createdAt: string
  lastUsedAt: string | null
  feeds: ApiKeyFeedItem[]
}

export interface ApiRelease {
  id: number
  source: string        // e.g. 'FAA'
  sourceName?: string
  category: string      // 'Safety' | 'Regulation' | 'Industry'
  doc: string           // docRef or externalId
  headline: string
  url: string | null
  imageUrl?: string | null
  time: string          // "32 min ago"
  date: string          // "2026-06-12 13:30 UTC"
  summary: string
  jurisdiction: string
  effective: string
  fullContent?: string | null
  artyTitle?: string | null
  artyHtml?: string | null
}

export interface ApiEmailAccount {
  id: number
  label: string
  host: string
  port: number
  tls: boolean
  user: string
  status: 'healthy' | 'down' | 'unchecked'
  lastCheckedAt: string | null
}

export interface ApiEmailAccountInput {
  label?: string
  host: string
  port?: number
  tls?: boolean
  user: string
  password: string
}

export interface ApiEmailMessage {
  id: number
  fromAddress: string
  fromName: string | null
  subject: string | null
  receivedAt: string | null
  hasAttachments: boolean
  createdAt: string
  articleId: number | null
  artyTitle: string | null
}

export interface ApiEmailMessageDetail {
  id: number
  accountId: number
  uid: number
  messageId: string | null
  fromAddress: string
  fromName: string | null
  subject: string | null
  bodyText: string | null
  bodyHtml: string | null
  receivedAt: string | null
  hasAttachments: boolean
  createdAt: string
}

export interface ApiEmailAttachment {
  id: number
  filename: string | null
  contentType: string
  sizeBytes: number | null
  extractedText: string | null
}

export interface ApiEmailArticle {
  id: number
  messageId: number
  artyTitle: string
  artyHtml: string
  processedAt: string
}

// ---------------------------------------------------------------------------
// API namespaces
// ---------------------------------------------------------------------------
export const api = {
  community: {
    metrics: () => get<{ metrics: Metric[] }>('/api/metrics/community'),
    topics:  () => get<{ topics: ApiTopic[] }>('/api/topics'),
    forums:  () => get<{ forums: ApiForum[] }>('/api/forums'),
    ask:     (query: string) =>
      post<{ answer: Answer; sourceCount: number }>('/api/ask/community', { query }),
  },

  scraper: {
    status: () => get<{ scrapers: ApiScraper[] }>('/api/scraper/status'),
    runs:   (limit = 20) => get<{ runs: ScraperRunEntry[]; log: ApiLogEntry[] }>(`/api/scraper/runs?limit=${limit}`),
    runAll: () => post<{ message: string }>('/api/scraper/run-all', {}),
    runOne: (forumId: number) => post<{ message: string }>(`/api/scraper/run/${forumId}`, {}),
  },

  health: {
    metrics: () => get<{ metrics: Metric[] }>('/api/metrics/health'),
  },

  forums: {
    list:   () => get<{ forums: ApiForum[] }>('/api/forums'),
    add:    (data: NewForumPayload) => post<{ forum: ApiForum }>('/api/forums', data),
    toggle: (id: number, enabled: boolean) =>
      post<{ forum: ApiForum }>(`/api/forums/${id}`, { enabled }),
  },

  dashboard: {
    metrics:  () => get<{ metrics: import('../types').Metric[] }>('/api/metrics/dashboard'),
    releases: (limit = 20, source?: string) => get<{ releases: ApiRelease[] }>(`/api/releases?limit=${limit}${source ? `&source=${encodeURIComponent(source)}` : ''}`),
    release:  (id: number) => get<{ release: ApiRelease }>(`/api/releases/${id}`),
    ask:      (query: string) =>
      post<{ answer: import('../types').Answer; sourceCount: number }>('/api/ask/press', { query }),
  },

  keys: {
    list: () => get<{ keys: ApiKeyWithFeeds[] }>('/api/keys'),
    create: (name: string) => post<{ key: ApiKeyWithFeeds }>('/api/keys', { name }),
    revoke: (id: number) => post<{ ok: boolean }>(`/api/keys/${id}`, {}),
    setFeeds: (id: number, feeds: ApiKeyFeedItem[]) =>
      fetch(`${BASE}/api/keys/${id}/feeds`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ feeds }),
      }).then(r => r.json()) as Promise<{ key: ApiKeyWithFeeds }>,
  },

  email: {
    account:       () => get<{ account: ApiEmailAccount | null }>('/api/email/account'),
    saveAccount:   (data: ApiEmailAccountInput) => post<{ account: ApiEmailAccount }>('/api/email/account', data),
    deleteAccount: () => del<{ ok: boolean }>('/api/email/account'),
    metrics:       () => get<{ metrics: import('../types').Metric[] }>('/api/email/metrics'),
    messages:      (limit = 50, offset = 0) =>
      get<{ messages: ApiEmailMessage[]; total: number }>(`/api/email/messages?limit=${limit}&offset=${offset}`),
    message:       (id: number) =>
      get<{ message: ApiEmailMessageDetail; attachments: ApiEmailAttachment[]; article: ApiEmailArticle | null }>(`/api/email/messages/${id}`),
    check:         () => post<{ message: string }>('/api/email/check', {}),
  },

  press: {
    sourceStatus: () => get<{ scrapers: ApiScraper[] }>('/api/releases/sources/status'),
    runs:         (limit = 40) => get<{ log: ApiLogEntry[] }>(`/api/releases/runs?limit=${limit}`),
    runAll:       () => post<{ message: string }>('/api/releases/run-all', {}),
    runOne:       (sourceId: number) => post<{ message: string }>(`/api/releases/run/${sourceId}`, {}),
  },

  jobs: {
    metrics: () => get<{ metrics: import('../types').Metric[] }>('/api/metrics/jobs'),
    list: (params?: { limit?: number; offset?: number; category?: string; location?: string }) => {
      const q = new URLSearchParams()
      if (params?.limit)    q.set('limit',    String(params.limit))
      if (params?.offset)   q.set('offset',   String(params.offset))
      if (params?.category) q.set('category', params.category)
      if (params?.location) q.set('location', params.location)
      return get<{ jobs: ApiJob[]; total: number }>(`/api/jobs?${q}`)
    },
    detail: (id: number) => get<{ job: ApiJobDetail }>(`/api/jobs/${id}`),
    run:    () => post<{ message: string }>('/api/jobs/run', {}),
  },

  listings: {
    metrics: () => get<{ metrics: import('../types').Metric[] }>('/api/metrics/listings'),
    list: (params?: { limit?: number; offset?: number; make?: string; type?: string }) => {
      const q = new URLSearchParams()
      if (params?.limit)  q.set('limit',  String(params.limit))
      if (params?.offset) q.set('offset', String(params.offset))
      if (params?.make)   q.set('make',   params.make)
      if (params?.type)   q.set('type',   params.type)
      return get<{ listings: ApiListing[]; total: number }>(`/api/listings?${q}`)
    },
    detail: (id: number) => get<{ listing: ApiListingDetail }>(`/api/listings/${id}`),
    run:    () => post<{ message: string }>('/api/listings/run', {}),
  },
}

export interface ApiJob {
  id: number
  externalId: string
  source: string
  title: string
  url: string
  categories: string[]
  locationTags: string[]
  imageUrl: string | null
  hasContent: boolean
  time: string
  publishedAt: string
  snippet: string | null
  contactName:   string | null
  contactEmail:  string | null
  contactPhone:  string | null
  contactSource: string | null
}

export interface ApiJobDetail extends ApiJob {
  fullContent: string | null
}

export interface ApiListing {
  id:           number
  externalId:   string
  source:       string
  title:        string
  make:         string | null
  model:        string | null
  year:         string | null
  serialNumber: string | null
  totalTime:    string | null
  price:        string | null
  location:     string | null
  imageUrl:     string | null
  url:          string
  aircraftType: string | null
  snippet:      string | null
  sellerName:    string | null
  companyName:   string | null
  contactName:   string | null
  contactEmail:  string | null
  contactPhone:  string | null
  contactSource: string | null
}

export interface ApiListingDetail extends ApiListing {
  registration: string | null
  description:  string | null
  images:       string[]
}
