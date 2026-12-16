const CATEGORIES = {
  'mejor-sticker': ['Nominado 1', 'Nominado 2', 'Nominado 3', 'Nominado 4'],
  'mejor-audio': ['Nominado 1', 'Nominado 2', 'Nominado 3', 'Nominado 4'],
  'mejor-meme': ['Nominado 1', 'Nominado 2', 'Nominado 3', 'Nominado 4'],
  'mejor-juego': ['Nominado 1', 'Nominado 2', 'Nominado 3', 'Nominado 4'],
  'mayor-enojo': ['Nominado 1', 'Nominado 2', 'Nominado 3', 'Nominado 4'],
  'respuesta-mas-random-de-revolico': ['Nominado 1', 'Nominado 2', 'Nominado 3', 'Nominado 4'],
  'revolico': ['Nominado 1', 'Nominado 2', 'Nominado 3', 'Nominado 4'],
  'la-mayor-pepinada': ['Nominado 1', 'Nominado 2', 'Nominado 3', 'Nominado 4'],
  'el-pepi-del-ano': ['Nominado 1', 'Nominado 2', 'Nominado 3', 'Nominado 4'],
  'mejor-foto-con-ia': ['Nominado 1', 'Nominado 2', 'Nominado 3', 'Nominado 4'],
  'la-mayor-sorpresa': ['Nominado 1', 'Nominado 2', 'Nominado 3', 'Nominado 4'],
  'la-mayor-estafada': ['Nominado 1', 'Nominado 2', 'Nominado 3', 'Nominado 4'],
  'cagadas-en-el-trabajo': ['Nominado 1', 'Nominado 2', 'Nominado 3', 'Nominado 4'],
  'mayor-desgraciado': ['Nominado 1', 'Nominado 2', 'Nominado 3', 'Nominado 4'],
  'mayor-migajero': ['Nominado 1', 'Nominado 2', 'Nominado 3', 'Nominado 4'],
  'mayor-manco': ['Nominado 1', 'Nominado 2', 'Nominado 3', 'Nominado 4'],
  'mayor-hackeado': ['Nominado 1', 'Nominado 2', 'Nominado 3', 'Nominado 4'],
}}

function json(data, status = 200, origin = '*') {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Cache-Control': 'no-store',
    },
  })
}

function corsOrigin(request, env) {
  const origin = request.headers.get('Origin') || ''
  const allowed = (env.ALLOWED_ORIGIN || '').trim()
  if (allowed && origin === allowed) return origin
  if (/^https:\/\/[a-z0-9-]+\.github\.io$/i.test(origin)) return origin
  if (/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) return origin
  if (!origin && allowed) return allowed
  return '*'
}

function cleanName(value) {
  return String(value || '').trim().replace(/\s+/g, ' ').slice(0, 40)
}

async function getOrCreateVoterId(db, name) {
  await db.prepare('INSERT OR IGNORE INTO voters (name) VALUES (?)').bind(name).run()
  const row = await db.prepare('SELECT id FROM voters WHERE name = ? COLLATE NOCASE').bind(name).first()
  return row ? row.id : null
}

function isRevealed(env) {
  const raw = String((env && env.REVEAL_AT) || '').trim()
  if (!raw) return { revealed: false, revealAt: null }
  const ms = Date.parse(raw)
  if (Number.isNaN(ms)) return { revealed: false, revealAt: raw }
  return { revealed: Date.now() >= ms, revealAt: new Date(ms).toISOString() }
}

async function handleResults(db, env) {
  const reveal = isRevealed(env)
  const [totals, voters, voterRows, rows] = await Promise.all([
    db.prepare('SELECT COUNT(*) AS count FROM votes').first(),
    db.prepare('SELECT COUNT(DISTINCT voter_id) AS count FROM votes').first(),
    db.prepare(
      `SELECT DISTINCT v.name AS name
       FROM voters v
       INNER JOIN votes vo ON vo.voter_id = v.id
       ORDER BY v.created_at ASC`,
    ).all(),
    reveal.revealed
      ? db.prepare('SELECT category_id, nominee, COUNT(*) AS count FROM votes GROUP BY category_id, nominee').all()
      : Promise.resolve({ results: [] }),
  ])

  const byCategory = {}
  for (const [categoryId, nominees] of Object.entries(CATEGORIES)) {
    const nomineeMap = {}
    for (const nominee of nominees) nomineeMap[nominee] = 0
    byCategory[categoryId] = { total: 0, nominees: nomineeMap }
  }

  if (reveal.revealed) {
    for (const row of rows.results || []) {
      const bucket = byCategory[row.category_id]
      if (!bucket) continue
      if (typeof bucket.nominees[row.nominee] !== 'number') continue
      const count = Number(row.count || 0)
      bucket.nominees[row.nominee] = count
      bucket.total += count
    }
  }

  return {
    totalVotes: Number((totals && totals.count) || 0),
    totalVoters: Number((voters && voters.count) || 0),
    voters: (voterRows.results || []).map((row) => row.name),
    revealed: reveal.revealed,
    revealAt: reveal.revealAt,
    byCategory,
  }
}

async function handleMyVotes(db, name) {
  const clean = cleanName(name)
  if (!clean) return { voter: '', votes: {} }
  const voterRow = await db.prepare('SELECT id FROM voters WHERE name = ? COLLATE NOCASE').bind(clean).first()
  if (!voterRow) return { voter: clean, votes: {} }
  const rows = await db
    .prepare('SELECT category_id, nominee FROM votes WHERE voter_id = ?')
    .bind(voterRow.id)
    .all()
  const votes = {}
  for (const row of rows.results || []) votes[row.category_id] = row.nominee
  return { voter: clean, votes }
}

async function handleVote(db, payload) {
  const name = cleanName(payload && payload.name)
  const categoryId = String((payload && payload.categoryId) || '')
  const nominee = String((payload && payload.nominee) || '')

  if (!name) return { error: 'Name is required.', status: 400 }
  if (!Object.prototype.hasOwnProperty.call(CATEGORIES, categoryId)) {
    return { error: 'Invalid category.', status: 400 }
  }
  if (!CATEGORIES[categoryId].includes(nominee)) {
    return { error: 'Invalid nominee.', status: 400 }
  }

  const voterId = await getOrCreateVoterId(db, name)
  if (!voterId) return { error: 'Could not create voter.', status: 500 }

  await db
    .prepare(
      `INSERT INTO votes (voter_id, category_id, nominee, created_at, updated_at)
       VALUES (?, ?, ?, datetime('now'), datetime('now'))
       ON CONFLICT(voter_id, category_id)
       DO UPDATE SET nominee = excluded.nominee, updated_at = datetime('now')`,
    )
    .bind(voterId, categoryId, nominee)
    .run()

  return { ok: true }
}

export default {
  async fetch(request, env) {
    const origin = corsOrigin(request, env)
    if (request.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: {
          'Access-Control-Allow-Origin': origin,
          'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type',
          'Access-Control-Max-Age': '86400',
        },
      })
    }

    const url = new URL(request.url)
    const path = url.pathname

    try {
      if (request.method === 'GET' && path === '/api/health') {
        return json({ ok: true }, 200, origin)
      }
      if (request.method === 'GET' && path === '/api/results') {
        const data = await handleResults(env.DB)
        return json(data, 200, origin)
      }
      if (request.method === 'GET' && path === '/api/votes') {
        const data = await handleMyVotes(env.DB, url.searchParams.get('name') || '')
        return json(data, 200, origin)
      }
      if (request.method === 'POST' && path === '/api/vote') {
        const payload = await request.json().catch(() => null)
        const result = await handleVote(env.DB, payload)
        if (result.error) return json({ error: result.error }, result.status, origin)
        return json({ ok: true }, 200, origin)
      }
      return json({ error: 'Not found' }, 404, origin)
    } catch (err) {
      return json({ error: 'Server error', detail: String(err && err.message || err) }, 500, origin)
    }
  },
}
