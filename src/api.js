const API_BASE = (import.meta.env.VITE_API_BASE || '').replace(/\/+$/, '')
const MOCK = import.meta.env.VITE_MOCK === '1'

async function request(path, options = {}) {
  if (!API_BASE) {
    throw new Error('Missing VITE_API_BASE. Set it to your Worker URL.')
  }
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`)
  }
  return data
}

const MOCK_STORAGE_KEY = 'pinky-awards-mock-v1'

function mockDefault() {
  const categories = [
    { id: 'mejor-sticker', name: 'Mejor Sticker', description: 'El sticker que merece estar en el museo del grupo.', emoji: '🧩', nominees: [{ name: 'Nominado 1', context: '' }, { name: 'Nominado 2', context: '' }, { name: 'Nominado 3', context: '' }] },
    { id: 'revolico', name: 'Revolico', description: 'La categoria de la risa.', emoji: '🌀', nominees: [{ name: 'revolico', context: '' }] },
  ]
  return { categories, votes: {}, myVotes: {}, media: {}, settings: { closed: false, revealed: false }, protagonists: {} }
}

function mockLoad() {
  try {
    const raw = localStorage.getItem(MOCK_STORAGE_KEY)
    if (!raw) return mockDefault()
    const parsed = JSON.parse(raw)
    return { ...mockDefault(), ...parsed }
  } catch {
    return mockDefault()
  }
}

function mockSave(state) {
  localStorage.setItem(MOCK_STORAGE_KEY, JSON.stringify(state))
}

function mockResults(state) {
  const byCategory = {}
  for (const cat of state.categories) {
    const nominees = {}
    for (const n of cat.nominees) nominees[n.name] = 0
    byCategory[cat.id] = { total: 0, nominees }
  }
  for (const voterVotes of Object.values(state.myVotes || {})) {
    for (const [categoryId, nominee] of Object.entries(voterVotes || {})) {
      const bucket = byCategory[categoryId]
      if (!bucket || typeof bucket.nominees[nominee] !== 'number') continue
      bucket.nominees[nominee] += 1
      bucket.total += 1
    }
  }
  const voters = Object.keys(state.myVotes || {}).filter((name) => Object.keys(state.myVotes[name] || {}).length > 0)
  return {
    categories: state.categories,
    totalVotes: Object.values(byCategory).reduce((sum, b) => sum + b.total, 0),
    totalVoters: voters.length,
    voters,
    revealed: Boolean(state.settings?.revealed),
    closed: Boolean(state.settings?.closed),
    byCategory,
  }
}

async function mockRequest(path, options = {}) {
  const method = (options.method || 'GET').toUpperCase()
  const body = options.body ? JSON.parse(options.body) : {}
  const url = new URL(path, 'http://mock.local')
  const p = url.pathname
  const state = mockLoad()

  if (method === 'GET' && p === '/api/results') return mockResults(state)
  if (method === 'GET' && p === '/api/votes') {
    const name = url.searchParams.get('name') || ''
    return { votes: (state.myVotes && state.myVotes[name]) || {} }
  }
  if (method === 'POST' && p === '/api/vote') {
    const voter = String(body.voter || '').trim()
    const categoryId = String(body.categoryId || '')
    const nominee = String(body.nominee || '')
    if (!voter || !categoryId || !nominee) throw new Error('Datos incompletos.')
    state.myVotes[voter] = { ...(state.myVotes[voter] || {}), [categoryId]: nominee }
    mockSave(state)
    return { ok: true }
  }
  if (method === 'GET' && p === '/api/voter-votes') {
    const voters = Object.entries(state.myVotes || {}).map(([name, votes]) => ({
      name,
      votes: Object.entries(votes || {}).map(([categoryId, nominee]) => {
        const cat = state.categories.find((c) => c.id === categoryId)
        return { categoryId, categoryName: cat ? cat.name : categoryId, nominee }
      }),
    }))
    return { voters }
  }
  if (method === 'GET' && p === '/api/media') {
    const key = `${url.searchParams.get('categoryId') || ''}::${url.searchParams.get('nominee') || ''}`
    return { items: (state.media && state.media[key]) || [] }
  }
  if (method === 'POST' && p === '/api/admin/login') return { ok: true }
  if (method === 'POST' && p === '/api/admin/protagonists') {
    const items = []
    for (const cat of state.categories) for (const n of cat.nominees) items.push({ categoryId: cat.id, name: n.name, protagonist: state.protagonists?.[`${cat.id}::${n.name}`] || '' })
    return { items }
  }
  if (method === 'POST' && p === '/api/admin/settings') {
    state.settings = { ...(state.settings || {}), [body.key]: Boolean(body.value) }
    mockSave(state)
    return { ok: true, settings: state.settings }
  }
  if (method === 'POST' && p === '/api/admin/category/update') {
    const cat = state.categories.find((c) => c.id === body.categoryId)
    if (cat) cat.description = String(body.description || '')
    mockSave(state)
    return { ok: true }
  }
  if (method === 'POST' && p === '/api/admin/nominee/add') {
    const cat = state.categories.find((c) => c.id === body.categoryId)
    if (cat && !cat.nominees.some((n) => n.name === body.name)) cat.nominees.push({ name: String(body.name || ''), context: String(body.context || '') })
    state.protagonists = { ...(state.protagonists || {}), [`${body.categoryId}::${body.name}`]: String(body.protagonist || '') }
    mockSave(state)
    return { ok: true }
  }
  if (method === 'POST' && p === '/api/admin/nominee/update') {
    const cat = state.categories.find((c) => c.id === body.categoryId)
    const nom = cat && cat.nominees.find((n) => n.name === body.oldName)
    if (nom) { nom.name = String(body.name || nom.name); nom.context = String(body.context || '') }
    const oldKey = `${body.categoryId}::${body.oldName}`
    const newKey = `${body.categoryId}::${body.name || body.oldName}`
    state.protagonists = { ...(state.protagonists || {}) }
    const protagonist = String(body.protagonist || '')
    delete state.protagonists[oldKey]
    state.protagonists[newKey] = protagonist
    if (body.oldName !== body.name) {
      const mediaKeyOld = oldKey
      const mediaKeyNew = newKey
      if (state.media?.[mediaKeyOld]) { state.media[mediaKeyNew] = state.media[mediaKeyOld]; delete state.media[mediaKeyOld] }
    }
    mockSave(state)
    return { ok: true }
  }
  if (method === 'POST' && p === '/api/admin/media/add') {
    const key = `${body.categoryId}::${body.nominee}`
    state.media = { ...(state.media || {}) }
    state.media[key] = [...(state.media[key] || []), { id: Date.now(), name: body.name || 'archivo', mime: String((body.data || '').match(/^data:([^;]+);/)?.[1] || ''), data: body.data }]
    mockSave(state)
    return { ok: true }
  }
  if (method === 'POST' && p === '/api/admin/media/delete') {
    for (const key of Object.keys(state.media || {})) state.media[key] = (state.media[key] || []).filter((item) => item.id !== body.id)
    mockSave(state)
    return { ok: true }
  }
  if (method === 'POST' && p === '/api/admin/voter/delete') {
    delete state.myVotes[body.name]
    mockSave(state)
    return { ok: true }
  }
  if (method === 'POST' && p === '/api/admin/category/add') {
    const id = String(body.name || 'cat').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
    state.categories.push({ id, name: body.name, description: body.description || '', emoji: body.emoji || '🏆', nominees: (body.nominees || []).map((n) => ({ name: n.name || n, context: n.context || '' })) })
    mockSave(state)
    return { ok: true }
  }
  throw new Error(`Mock no implementado: ${method} ${p}`)
}

export function getResults() {
  return request('/api/results')
}

export function getMyVotes(voter) {
  return request(`/api/votes?name=${encodeURIComponent(voter)}`)
}

export function castVote(payload) {
  return request('/api/vote', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function getVoterVotes() {
  return request('/api/voter-votes')
}

export function getMedia(categoryId, nominee) {
  return request(`/api/media?categoryId=${encodeURIComponent(categoryId)}&nominee=${encodeURIComponent(nominee)}`)
}

export function adminLogin(password) {
  return request('/api/admin/login', { method: 'POST', body: JSON.stringify({ password }) })
}

export function adminGetProtagonists(password) {
  return request('/api/admin/protagonists', { method: 'POST', body: JSON.stringify({ password }) })
}

export function adminSetSetting(password, key, value) {
  return request('/api/admin/settings', { method: 'POST', body: JSON.stringify({ password, key, value }) })
}

export function adminDeleteVoter(password, name) {
  return request('/api/admin/voter/delete', { method: 'POST', body: JSON.stringify({ password, name }) })
}

export function adminAddCategory(password, payload) {
  return request('/api/admin/category/add', { method: 'POST', body: JSON.stringify({ password, ...payload }) })
}

export function adminUpdateCategory(password, payload) {
  return request('/api/admin/category/update', { method: 'POST', body: JSON.stringify({ password, ...payload }) })
}

export function adminAddNominee(password, payload) {
  return request('/api/admin/nominee/add', { method: 'POST', body: JSON.stringify({ password, ...payload }) })
}

export function adminUpdateNominee(password, payload) {
  return request('/api/admin/nominee/update', { method: 'POST', body: JSON.stringify({ password, ...payload }) })
}

export function adminUploadMedia(password, payload) {
  return request('/api/admin/media/add', { method: 'POST', body: JSON.stringify({ password, ...payload }) })
}

export function adminDeleteMedia(password, id) {
  return request('/api/admin/media/delete', { method: 'POST', body: JSON.stringify({ password, id }) })
}
