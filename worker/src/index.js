const ADMIN_PASSWORD = 'ladrillo01'

const DEFAULT_CATEGORIES = [
  { id: 'mejor-sticker', emoji: '🧩', name: 'Mejor Sticker', description: 'El sticker que merece estar en el museo del grupo.', nominees: ['Nominado 1', 'Nominado 2', 'Nominado 3', 'Nominado 4'] },
  { id: 'mejor-audio', emoji: '🎙️', name: 'Mejor Audio', description: 'Ese audio que se volvio patrimonio historico.', nominees: ['Nominado 1', 'Nominado 2', 'Nominado 3', 'Nominado 4'] },
  { id: 'mejor-meme', emoji: '😂', name: 'Mejor Meme', description: 'El meme que rompio el chat y la dignidad ajena.', nominees: ['Nominado 1', 'Nominado 2', 'Nominado 3', 'Nominado 4'] },
  { id: 'mejor-juego', emoji: '🎮', name: 'Mejor Juego', description: 'El juego que nos tuvo pegados y discutiendo.', nominees: ['Nominado 1', 'Nominado 2', 'Nominado 3', 'Nominado 4'] },
  { id: 'mayor-enojo', emoji: '🤬', name: 'Mayor Enojo', description: 'El momento donde la paciencia pidio vacaciones.', nominees: ['Nominado 1', 'Nominado 2', 'Nominado 3', 'Nominado 4'] },
  { id: 'respuesta-mas-random-de-revolico', emoji: '🎲', name: 'Respuesta mas random de Revolico', description: 'Una respuesta que nadie vio venir, ni el mismo Revolico.', nominees: ['Nominado 1', 'Nominado 2', 'Nominado 3', 'Nominado 4'] },
  { id: 'revolico', emoji: '🌀', name: 'Revolico', description: 'La categoria de la risa.', nominees: ['revolico'] },
  { id: 'la-mayor-pepinada', emoji: '🤦', name: 'La mayor pepinada', description: 'Esa jugada maestra... pero al reves.', nominees: ['Nominado 1', 'Nominado 2', 'Nominado 3', 'Nominado 4'] },
  { id: 'el-pepi-del-ano', emoji: '🏆', name: 'El pepi del ano', description: 'El titulo mas codiciado (y menos deseado).', nominees: ['Nominado 1', 'Nominado 2', 'Nominado 3', 'Nominado 4'] },
  { id: 'mejor-foto-con-ia', emoji: '🤖', name: 'Mejor foto con IA', description: 'Cuando la inteligencia artificial supero a la natural.', nominees: ['Nominado 1', 'Nominado 2', 'Nominado 3', 'Nominado 4'] },
  { id: 'la-mayor-sorpresa', emoji: '😱', name: 'La mayor sorpresa', description: 'El plot twist que nadie tenia en el bingo.', nominees: ['Nominado 1', 'Nominado 2', 'Nominado 3', 'Nominado 4'] },
  { id: 'la-mayor-estafada', emoji: '💸', name: 'La mayor estafada', description: 'El momento donde la billetera lloro en silencio.', nominees: ['Nominado 1', 'Nominado 2', 'Nominado 3', 'Nominado 4'] },
  { id: 'cagadas-en-el-trabajo', emoji: '💼', name: 'Cagadas en el trabajo', description: 'Errores profesionales con calidad de anecdota.', nominees: ['Nominado 1', 'Nominado 2', 'Nominado 3', 'Nominado 4'] },
  { id: 'mayor-desgraciado', emoji: '🌧️', name: 'Mayor desgraciado', description: 'La mala suerte lo eligio como personaje principal.', nominees: ['Nominado 1', 'Nominado 2', 'Nominado 3', 'Nominado 4'] },
  { id: 'mayor-migajero', emoji: '🫠', name: 'Mayor migajero', description: 'Maestria en el arte milenario de repartir migajas.', nominees: ['Nominado 1', 'Nominado 2', 'Nominado 3', 'Nominado 4'] },
  { id: 'mayor-manco', emoji: '👐', name: 'Mayor manco', description: 'El talento tambien es saber perder con estilo.', nominees: ['Nominado 1', 'Nominado 2', 'Nominado 3', 'Nominado 4'] },
  { id: 'mayor-hackeado', emoji: '🕵️', name: 'Mayor hackeado', description: 'La ciberseguridad le mando un "nos vemos".', nominees: ['Nominado 1', 'Nominado 2', 'Nominado 3', 'Nominado 4'] },
]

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

function cleanText(value, max = 200) {
  return String(value || '').trim().replace(/\s+/g, ' ').slice(0, max)
}

function slugify(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
}

async function ensureSchema(db) {
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS voters (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE COLLATE NOCASE,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS votes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      voter_id INTEGER NOT NULL,
      category_id TEXT NOT NULL,
      nominee TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(voter_id, category_id),
      FOREIGN KEY (voter_id) REFERENCES voters(id) ON DELETE CASCADE
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS categories (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      emoji TEXT NOT NULL DEFAULT '🏆',
      sort_order INTEGER NOT NULL DEFAULT 0
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS nominees (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      category_id TEXT NOT NULL,
      name TEXT NOT NULL,
      context TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0,
      protagonist TEXT NOT NULL DEFAULT '',
      UNIQUE(category_id, name),
      FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE CASCADE
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS nominee_media (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      category_id TEXT NOT NULL,
      nominee TEXT NOT NULL,
      name TEXT NOT NULL,
      mime TEXT NOT NULL,
      data TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_votes_category ON votes(category_id)`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_votes_nominee ON votes(category_id, nominee)`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_nominees_category ON nominees(category_id)`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_media_nominee ON nominee_media(category_id, nominee)`),
  ])

  const count = await db.prepare('SELECT COUNT(*) AS count FROM categories').first()
  if (Number(count && count.count) === 0) {
    const statements = []
    DEFAULT_CATEGORIES.forEach((cat, i) => {
      statements.push(
        db.prepare('INSERT OR IGNORE INTO categories (id, name, description, emoji, sort_order) VALUES (?, ?, ?, ?, ?)')
          .bind(cat.id, cat.name, cat.description, cat.emoji, i),
      )
      cat.nominees.forEach((name, j) => {
        statements.push(
          db.prepare('INSERT OR IGNORE INTO nominees (category_id, name, context, sort_order) VALUES (?, ?, ?, ?)')
            .bind(cat.id, name, '', j),
        )
      })
    })
    for (let i = 0; i < statements.length; i += 20) {
      await db.batch(statements.slice(i, i + 20))
    }
  }
  await ensureMigrations(db)
}

async function ensureMigrations(db) {
  const cols = await db.prepare('PRAGMA table_info(nominees)').all()
  if (!(cols.results || []).some((col) => col.name === 'protagonist')) {
    await db.prepare("ALTER TABLE nominees ADD COLUMN protagonist TEXT NOT NULL DEFAULT ''").run()
  }

  const done = await db.prepare("SELECT value FROM settings WHERE key = 'revolico_v1'").first()
  if (done) return
  await db.prepare("UPDATE categories SET description = 'La categoria de la risa.' WHERE id = 'revolico'").run()
  const rows = await db.prepare("SELECT id, name FROM nominees WHERE category_id = 'revolico'").all()
  const keep = (rows.results || []).find((row) => row.name === 'revolico')
  const removals = []
  for (const row of rows.results || []) {
    if (row.name === 'revolico') continue
    removals.push(db.prepare('DELETE FROM votes WHERE category_id = ? AND nominee = ?').bind('revolico', row.name))
    removals.push(db.prepare('DELETE FROM nominee_media WHERE category_id = ? AND nominee = ?').bind('revolico', row.name))
    removals.push(db.prepare('DELETE FROM nominees WHERE id = ?').bind(row.id))
  }
  for (let i = 0; i < removals.length; i += 20) await db.batch(removals.slice(i, i + 20))
  if (!keep) {
    await db.prepare("INSERT OR IGNORE INTO nominees (category_id, name, context, sort_order) VALUES ('revolico', 'revolico', '', 0)").run()
  }
  await setSetting(db, 'revolico_v1', true)
}

async function getCategories(db) {
  const [cats, noms] = await Promise.all([
    db.prepare('SELECT id, name, description, emoji, sort_order FROM categories ORDER BY sort_order ASC, rowid ASC').all(),
    db.prepare('SELECT category_id, name, context, protagonist, sort_order FROM nominees ORDER BY sort_order ASC, rowid ASC').all(),
  ])
  const byId = new Map()
  for (const cat of cats.results || []) {
    byId.set(cat.id, { id: cat.id, name: cat.name, description: cat.description || '', emoji: cat.emoji || '🏆', nominees: [] })
  }
  for (const nom of noms.results || []) {
    const cat = byId.get(nom.category_id)
    if (cat) cat.nominees.push({ name: nom.name, context: nom.context || '', protagonist: nom.protagonist || '' })
  }
  return Array.from(byId.values())
}

async function getOrCreateVoterId(db, name) {
  await db.prepare('INSERT OR IGNORE INTO voters (name) VALUES (?)').bind(name).run()
  const row = await db.prepare('SELECT id FROM voters WHERE name = ? COLLATE NOCASE').bind(name).first()
  return row ? row.id : null
}

async function getSettings(db) {
  const rows = await db.prepare("SELECT key, value FROM settings WHERE key IN ('closed','revealed')").all()
  const map = {}
  for (const row of rows.results || []) map[row.key] = row.value
  return { closed: map.closed === '1', revealed: map.revealed === '1' }
}

async function setSetting(db, key, value) {
  await db.prepare(
    "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
  ).bind(key, value ? '1' : '0').run()
}

function computeSpecialWinner(categories, byCategory) {
  const wins = new Map()
  for (const cat of categories) {
    const bucket = byCategory[cat.id]
    if (!bucket || !bucket.total) continue
    const max = Math.max(...Object.values(bucket.nominees))
    if (max <= 0) continue
    const credited = new Set()
    for (const nom of cat.nominees) {
      if (nom.protagonist && bucket.nominees[nom.name] === max) credited.add(nom.protagonist)
    }
    for (const name of credited) wins.set(name, (wins.get(name) || 0) + 1)
  }
  const top = Array.from(wins.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]
  return top ? { name: top[0], wins: top[1] } : null
}

async function handleResults(db) {
  const [categories, totals, voters, voterRows, settings] = await Promise.all([
    getCategories(db),
    db.prepare('SELECT COUNT(*) AS count FROM votes').first(),
    db.prepare('SELECT COUNT(DISTINCT voter_id) AS count FROM votes').first(),
    db.prepare(
      `SELECT DISTINCT v.name AS name
       FROM voters v
       INNER JOIN votes vo ON vo.voter_id = v.id
       ORDER BY v.created_at ASC`,
    ).all(),
    getSettings(db),
  ])

  const rows = settings.revealed
    ? await db.prepare('SELECT category_id, nominee, COUNT(*) AS count FROM votes GROUP BY category_id, nominee').all()
    : { results: [] }

  const byCategory = {}
  for (const cat of categories) {
    const nomineeMap = {}
    for (const nom of cat.nominees) nomineeMap[nom.name] = 0
    byCategory[cat.id] = { total: 0, nominees: nomineeMap }
  }

  if (settings.revealed) {
    for (const row of rows.results || []) {
      const bucket = byCategory[row.category_id]
      if (!bucket) continue
      if (typeof bucket.nominees[row.nominee] !== 'number') continue
      const count = Number(row.count || 0)
      bucket.nominees[row.nominee] = count
      bucket.total += count
    }
  }

  let specialWinner = null
  if (settings.revealed) {
    specialWinner = computeSpecialWinner(categories, byCategory)
    if (specialWinner) {
      const id = '__gran-razon'
      categories.unshift({
        id,
        name: 'la mayor razon para usar condon',
        description: 'La categoria oculta. Se la lleva quien gana mas categorias.',
        emoji: '🛡️',
        nominees: [{ name: specialWinner.name, context: '', protagonist: specialWinner.name }],
      })
      byCategory[id] = { total: specialWinner.wins, nominees: { [specialWinner.name]: specialWinner.wins } }
    }
  }

  const publicCategories = categories.map((cat) => ({
    ...cat,
    nominees: cat.nominees.map((nom) => ({ name: nom.name, context: nom.context })),
  }))

  return {
    categories: publicCategories,
    totalVotes: Number((totals && totals.count) || 0),
    totalVoters: Number((voters && voters.count) || 0),
    voters: (voterRows.results || []).map((row) => row.name),
    revealed: settings.revealed,
    closed: settings.closed,
    specialWinner,
    byCategory,
  }
}

async function handleVoterVotes(db) {
  const settings = await getSettings(db)
  if (!settings.revealed) return { error: 'Results are not revealed yet.', status: 403 }

  const [rows, categories] = await Promise.all([
    db.prepare(
      `SELECT v.name AS voter, c.id AS category_id, c.name AS category_name,
              c.sort_order AS category_order, vo.nominee AS nominee
       FROM voters v
       INNER JOIN votes vo ON vo.voter_id = v.id
       INNER JOIN categories c ON c.id = vo.category_id
       ORDER BY v.name COLLATE NOCASE ASC, c.sort_order ASC, c.rowid ASC`,
    ).all(),
    db.prepare('SELECT id, name FROM categories ORDER BY sort_order ASC, rowid ASC').all(),
  ])

  const categoryNames = new Map((categories.results || []).map((row) => [row.id, row.name]))
  const byVoter = new Map()
  for (const row of rows.results || []) {
    if (!byVoter.has(row.voter)) byVoter.set(row.voter, [])
    byVoter.get(row.voter).push({
      categoryId: row.category_id,
      categoryName: row.category_name || categoryNames.get(row.category_id) || row.category_id,
      nominee: row.nominee,
    })
  }

  return {
    voters: Array.from(byVoter.entries()).map(([name, votes]) => ({ name, votes })),
  }
}

async function handleMyVotes(db, name) {
  const clean = cleanName(name)
  if (!clean) return { voter: '', votes: {} }
  const voterRow = await db.prepare('SELECT id FROM voters WHERE name = ? COLLATE NOCASE').bind(clean).first()
  if (!voterRow) return { voter: clean, votes: {} }
  const rows = await db.prepare('SELECT category_id, nominee FROM votes WHERE voter_id = ?').bind(voterRow.id).all()
  const votes = {}
  for (const row of rows.results || []) votes[row.category_id] = row.nominee
  return { voter: clean, votes }
}

async function handleVote(db, payload) {
  const name = cleanName(payload && payload.name)
  const categoryId = String((payload && payload.categoryId) || '')
  const nominee = String((payload && payload.nominee) || '')

  if (!name) return { error: 'Name is required.', status: 400 }
  if (name.toLowerCase() === ADMIN_PASSWORD.toLowerCase()) return { error: 'Invalid name.', status: 400 }
  const settings = await getSettings(db)
  if (settings.closed) return { error: 'Voting is closed.', status: 403 }

  const cat = await db.prepare('SELECT id FROM categories WHERE id = ?').bind(categoryId).first()
  if (!cat) return { error: 'Invalid category.', status: 400 }
  const nom = await db.prepare('SELECT id FROM nominees WHERE category_id = ? AND name = ?').bind(categoryId, nominee).first()
  if (!nom) return { error: 'Invalid nominee.', status: 400 }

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

function requireAdmin(payload) {
  const password = String((payload && payload.password) || '')
  if (password !== ADMIN_PASSWORD) return { error: 'Unauthorized.', status: 401 }
  return null
}

async function handleAdminDeleteVoter(db, payload) {
  const auth = requireAdmin(payload)
  if (auth) return auth
  const name = cleanName(payload && payload.name)
  if (!name) return { error: 'Name is required.', status: 400 }
  const row = await db.prepare('SELECT id FROM voters WHERE name = ? COLLATE NOCASE').bind(name).first()
  if (!row) return { ok: true }
  await db.batch([
    db.prepare('DELETE FROM votes WHERE voter_id = ?').bind(row.id),
    db.prepare('DELETE FROM voters WHERE id = ?').bind(row.id),
  ])
  return { ok: true }
}

async function handleAdminAddCategory(db, payload) {
  const auth = requireAdmin(payload)
  if (auth) return auth
  const name = cleanText(payload && payload.name, 80)
  if (!name) return { error: 'Category name is required.', status: 400 }
  const description = cleanText(payload && payload.description, 200)
  const emoji = cleanText(payload && payload.emoji, 8) || '🏆'
  let id = slugify((payload && payload.id) || name)
  if (!id) id = `cat-${Date.now()}`
  const exists = await db.prepare('SELECT id FROM categories WHERE id = ?').bind(id).first()
  if (exists) id = `${id}-${Date.now().toString(36).slice(-4)}`
  const row = await db.prepare('SELECT COALESCE(MAX(sort_order), -1) + 1 AS next FROM categories').first()
  const sort = Number((row && row.next) || 0)
  await db.prepare('INSERT INTO categories (id, name, description, emoji, sort_order) VALUES (?, ?, ?, ?, ?)').bind(id, name, description, emoji, sort).run()
  const nominees = Array.isArray(payload && payload.nominees) ? payload.nominees : []
  const statements = []
  nominees.forEach((entry, i) => {
    const nName = cleanText(typeof entry === 'string' ? entry : entry && entry.name, 80)
    const nContext = cleanText(typeof entry === 'string' ? '' : entry && entry.context, 500)
    const nProtagonist = cleanText(typeof entry === 'string' ? '' : entry && entry.protagonist, 80)
    if (!nName) return
    statements.push(db.prepare('INSERT OR IGNORE INTO nominees (category_id, name, context, protagonist, sort_order) VALUES (?, ?, ?, ?, ?)').bind(id, nName, nContext, nProtagonist, i))
  })
  for (let i = 0; i < statements.length; i += 20) await db.batch(statements.slice(i, i + 20))
  return { ok: true, id }
}

async function handleAdminAddNominee(db, payload) {
  const auth = requireAdmin(payload)
  if (auth) return auth
  const categoryId = String((payload && payload.categoryId) || '')
  const name = cleanText(payload && payload.name, 80)
  const context = cleanText(payload && payload.context, 500)
  const protagonist = cleanText(payload && payload.protagonist, 80)
  if (!name) return { error: 'Nominee name is required.', status: 400 }
  const cat = await db.prepare('SELECT id FROM categories WHERE id = ?').bind(categoryId).first()
  if (!cat) return { error: 'Invalid category.', status: 400 }
  const row = await db.prepare('SELECT COALESCE(MAX(sort_order), -1) + 1 AS next FROM nominees WHERE category_id = ?').bind(categoryId).first()
  const sort = Number((row && row.next) || 0)
  await db.prepare('INSERT OR IGNORE INTO nominees (category_id, name, context, protagonist, sort_order) VALUES (?, ?, ?, ?, ?)').bind(categoryId, name, context, protagonist, sort).run()
  return { ok: true }
}

async function handleAdminUpdateNominee(db, payload) {
  const auth = requireAdmin(payload)
  if (auth) return auth
  const categoryId = String((payload && payload.categoryId) || '')
  const oldName = cleanText(payload && payload.oldName, 80)
  const name = cleanText(payload && payload.name, 80)
  const context = cleanText(payload && payload.context, 500)
  const protagonist = cleanText(payload && payload.protagonist, 80)
  if (!oldName || !name) return { error: 'Nominee name is required.', status: 400 }
  const existing = await db.prepare('SELECT id FROM nominees WHERE category_id = ? AND name = ?').bind(categoryId, oldName).first()
  if (!existing) return { error: 'Nominee not found.', status: 404 }

  if (name !== oldName) {
    const conflict = await db.prepare('SELECT id FROM nominees WHERE category_id = ? AND name = ?').bind(categoryId, name).first()
    if (conflict) return { error: 'Nominee already exists.', status: 409 }
    await db.batch([
      db.prepare('UPDATE nominees SET name = ?, context = ?, protagonist = ? WHERE category_id = ? AND name = ?').bind(name, context, protagonist, categoryId, oldName),
      db.prepare('UPDATE votes SET nominee = ? WHERE category_id = ? AND nominee = ?').bind(name, categoryId, oldName),
      db.prepare('UPDATE nominee_media SET nominee = ? WHERE category_id = ? AND nominee = ?').bind(name, categoryId, oldName),
    ])
  } else {
    await db.prepare('UPDATE nominees SET context = ?, protagonist = ? WHERE category_id = ? AND name = ?').bind(context, protagonist, categoryId, oldName).run()
  }
  return { ok: true }
}

async function handleAdminUpdateCategory(db, payload) {
  const auth = requireAdmin(payload)
  if (auth) return auth
  const categoryId = String((payload && payload.categoryId) || '')
  const description = cleanText(payload && payload.description, 200)
  const cat = await db.prepare('SELECT id FROM categories WHERE id = ?').bind(categoryId).first()
  if (!cat) return { error: 'Invalid category.', status: 400 }
  await db.prepare('UPDATE categories SET description = ? WHERE id = ?').bind(description, categoryId).run()
  return { ok: true }
}

async function handleAdminProtagonists(db, payload) {
  const auth = requireAdmin(payload)
  if (auth) return auth
  const rows = await db.prepare(
    'SELECT category_id, name, protagonist FROM nominees ORDER BY category_id ASC, sort_order ASC, rowid ASC',
  ).all()
  return {
    items: (rows.results || []).map((row) => ({
      categoryId: row.category_id,
      name: row.name,
      protagonist: row.protagonist || '',
    })),
  }
}

const MEDIA_MIMES = new Set([
  'image/png', 'image/jpeg', 'image/gif', 'image/webp',
  'audio/mpeg', 'audio/mp4', 'audio/ogg', 'audio/wav', 'audio/webm', 'audio/aac', 'audio/x-m4a',
])
const MAX_MEDIA_DATA = 1400000

function parseMediaData(value) {
  const raw = String(value || '')
  const match = /^data:([a-z0-9.+/-]+);base64,([A-Za-z0-9+/=]+)$/i.exec(raw)
  if (!match) return null
  const mime = match[1].toLowerCase()
  if (!MEDIA_MIMES.has(mime)) return null
  if (match[2].length > MAX_MEDIA_DATA) return null
  return { mime, data: raw }
}

async function handleGetMedia(db, payload) {
  const categoryId = String((payload && payload.categoryId) || '')
  const nominee = String((payload && payload.nominee) || '')
  if (!categoryId || !nominee) return { error: 'Missing category or nominee.', status: 400 }
  const rows = await db.prepare(
    'SELECT id, name, mime, data FROM nominee_media WHERE category_id = ? AND nominee = ? ORDER BY id ASC',
  ).bind(categoryId, nominee).all()
  return { items: rows.results || [] }
}

async function handleAdminUploadMedia(db, payload) {
  const auth = requireAdmin(payload)
  if (auth) return auth
  const categoryId = String((payload && payload.categoryId) || '')
  const nominee = String((payload && payload.nominee) || '')
  const name = cleanText(payload && payload.name, 120) || 'archivo'
  const media = parseMediaData(payload && payload.data)
  if (!media) return { error: 'Unsupported or oversized media file (max 1 MB).', status: 400 }
  const cat = await db.prepare('SELECT id FROM categories WHERE id = ?').bind(categoryId).first()
  if (!cat) return { error: 'Invalid category.', status: 400 }
  const nom = await db.prepare('SELECT id FROM nominees WHERE category_id = ? AND name = ?').bind(categoryId, nominee).first()
  if (!nom) return { error: 'Invalid nominee.', status: 400 }
  await db.prepare(
    'INSERT INTO nominee_media (category_id, nominee, name, mime, data) VALUES (?, ?, ?, ?, ?)',
  ).bind(categoryId, nominee, name, media.mime, media.data).run()
  return { ok: true }
}

async function handleAdminDeleteMedia(db, payload) {
  const auth = requireAdmin(payload)
  if (auth) return auth
  const id = Number((payload && payload.id) || 0)
  if (!id) return { error: 'Invalid media.', status: 400 }
  await db.prepare('DELETE FROM nominee_media WHERE id = ?').bind(id).run()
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
      await ensureSchema(env.DB)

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
      if (request.method === 'GET' && path === '/api/voter-votes') {
        const result = await handleVoterVotes(env.DB)
        if (result.error) return json({ error: result.error }, result.status, origin)
        return json(result, 200, origin)
      }
      if (request.method === 'GET' && path === '/api/media') {
        const result = await handleGetMedia(env.DB, {
          categoryId: url.searchParams.get('categoryId'),
          nominee: url.searchParams.get('nominee'),
        })
        if (result.error) return json({ error: result.error }, result.status, origin)
        return json(result, 200, origin)
      }
      if (request.method === 'POST' && path === '/api/vote') {
        const payload = await request.json().catch(() => null)
        const result = await handleVote(env.DB, payload)
        if (result.error) return json({ error: result.error }, result.status, origin)
        return json({ ok: true }, 200, origin)
      }

      // Admin
      if (request.method === 'POST' && path === '/api/admin/category/update') {
        const payload = await request.json().catch(() => null)
        const result = await handleAdminUpdateCategory(env.DB, payload)
        if (result.error) return json({ error: result.error }, result.status, origin)
        return json({ ok: true }, 200, origin)
      }
      if (request.method === 'POST' && path === '/api/admin/protagonists') {
        const payload = await request.json().catch(() => null)
        const result = await handleAdminProtagonists(env.DB, payload)
        if (result.error) return json({ error: result.error }, result.status, origin)
        return json(result, 200, origin)
      }
      if (request.method === 'POST' && path === '/api/admin/login') {
        const payload = await request.json().catch(() => null)
        const auth = requireAdmin(payload)
        if (auth) return json({ error: auth.error }, auth.status, origin)
        return json({ ok: true }, 200, origin)
      }
      if (request.method === 'POST' && path === '/api/admin/media/add') {
        const payload = await request.json().catch(() => null)
        const result = await handleAdminUploadMedia(env.DB, payload)
        if (result.error) return json({ error: result.error }, result.status, origin)
        return json({ ok: true }, 200, origin)
      }
      if (request.method === 'POST' && path === '/api/admin/media/delete') {
        const payload = await request.json().catch(() => null)
        const result = await handleAdminDeleteMedia(env.DB, payload)
        if (result.error) return json({ error: result.error }, result.status, origin)
        return json({ ok: true }, 200, origin)
      }
      if (request.method === 'POST' && path === '/api/admin/settings') {
        const payload = await request.json().catch(() => null)
        const auth = requireAdmin(payload)
        if (auth) return json({ error: auth.error }, auth.status, origin)
        const key = String((payload && payload.key) || '')
        if (!['closed', 'revealed'].includes(key)) return json({ error: 'Invalid setting.' }, 400, origin)
        await setSetting(env.DB, key, Boolean(payload && payload.value))
        const settings = await getSettings(env.DB)
        return json({ ok: true, settings }, 200, origin)
      }
      if (request.method === 'POST' && path === '/api/admin/voter/delete') {
        const payload = await request.json().catch(() => null)
        const result = await handleAdminDeleteVoter(env.DB, payload)
        if (result.error) return json({ error: result.error }, result.status, origin)
        return json({ ok: true }, 200, origin)
      }
      if (request.method === 'POST' && path === '/api/admin/category/add') {
        const payload = await request.json().catch(() => null)
        const result = await handleAdminAddCategory(env.DB, payload)
        if (result.error) return json({ error: result.error }, result.status, origin)
        return json(result, 200, origin)
      }
      if (request.method === 'POST' && path === '/api/admin/nominee/add') {
        const payload = await request.json().catch(() => null)
        const result = await handleAdminAddNominee(env.DB, payload)
        if (result.error) return json({ error: result.error }, result.status, origin)
        return json({ ok: true }, 200, origin)
      }
      if (request.method === 'POST' && path === '/api/admin/nominee/update') {
        const payload = await request.json().catch(() => null)
        const result = await handleAdminUpdateNominee(env.DB, payload)
        if (result.error) return json({ error: result.error }, result.status, origin)
        return json({ ok: true }, 200, origin)
      }

      return json({ error: 'Not found' }, 404, origin)
    } catch (err) {
      return json({ error: 'Server error', detail: String(err && err.message || err) }, 500, origin)
    }
  },
}
