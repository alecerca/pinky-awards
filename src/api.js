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
