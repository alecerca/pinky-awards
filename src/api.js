const API_BASE = (import.meta.env.VITE_API_BASE || '').replace(/\/$/, '')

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
