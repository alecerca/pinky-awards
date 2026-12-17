import { useEffect, useMemo, useState } from 'react'
import './App.css'
import {
  adminAddCategory,
  adminAddNominee,
  adminDeleteMedia,
  adminDeleteVoter,
  adminGetProtagonists,
  adminLogin,
  adminSetSetting,
  adminUpdateCategory,
  adminUpdateNominee,
  adminUploadMedia,
  castVote,
  getMedia,
  getMyVotes,
  getResults,
  getVoterVotes,
} from './api'

const STORAGE_KEY = 'pinky-awards-voter'
const ADMIN_PASSWORD = 'ladrillo01'
const MAX_MEDIA_BYTES = 1000000

function readFileAsDataUrl(file) {
  if (file.size > MAX_MEDIA_BYTES) {
    return Promise.reject(new Error('El archivo es demasiado grande (maximo 1 MB).'))
  }
  if (!file.type.startsWith('image/') && !file.type.startsWith('audio/')) {
    return Promise.reject(new Error('Solo se permiten imagenes o audios.'))
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error('No se pudo leer el archivo.'))
    reader.readAsDataURL(file)
  })
}

function emptyResults() {
  return {
    categories: [],
    totalVotes: 0,
    totalVoters: 0,
    voters: [],
    revealed: false,
    closed: false,
    byCategory: {},
  }
}

function normalizeResults(payload) {
  const base = emptyResults()
  if (!payload) return base
  base.categories = Array.isArray(payload.categories)
    ? payload.categories.map((cat) => ({
        id: String(cat.id || ''),
        name: String(cat.name || ''),
        description: String(cat.description || ''),
        emoji: String(cat.emoji || '🏆'),
        nominees: Array.isArray(cat.nominees)
          ? cat.nominees.map((n) => ({
              name: String(n.name || ''),
              context: String(n.context || ''),
            }))
          : [],
      }))
    : []
  base.totalVotes = Number(payload.totalVotes || 0)
  base.totalVoters = Number(payload.totalVoters || 0)
  base.voters = Array.isArray(payload.voters)
    ? payload.voters.filter((name) => typeof name === 'string' && name.trim())
    : []
  base.revealed = Boolean(payload.revealed)
  base.closed = Boolean(payload.closed)
  base.byCategory = payload.byCategory && typeof payload.byCategory === 'object' ? payload.byCategory : {}
  return base
}

function rankCategory(category, byCategory) {
  const result = byCategory[category.id] || { total: 0, nominees: {} }
  const total = Number(result.total || 0)
  const nominees = category.nominees.map((nominee) => ({
    name: nominee.name,
    context: nominee.context || '',
    votes: Number((result.nominees && result.nominees[nominee.name]) || 0),
  }))
  nominees.sort((a, b) => b.votes - a.votes)

  let lastVotes = null
  let lastRank = 0
  const ranked = nominees.map((nominee, index) => {
    if (nominee.votes !== lastVotes) {
      lastRank = index + 1
      lastVotes = nominee.votes
    }
    return {
      ...nominee,
      rank: lastRank,
      percent: total > 0 ? Math.round((nominee.votes / total) * 100) : 0,
    }
  })

  return {
    ...category,
    total,
    ranked,
    winners: ranked.filter((nominee) => nominee.rank === 1),
  }
}

function App() {
  const [nameInput, setNameInput] = useState(() => localStorage.getItem(STORAGE_KEY) || '')
  const [voter, setVoter] = useState(() => (localStorage.getItem(STORAGE_KEY) || '').trim())
  const [results, setResults] = useState(() => emptyResults())
  const [myVotes, setMyVotes] = useState({})
  const [pendingCategory, setPendingCategory] = useState('')
  const [loading, setLoading] = useState(true)
  const [status, setStatus] = useState({ kind: '', text: '' })

  const [isAdmin, setIsAdmin] = useState(false)
  const [adminPassword, setAdminPassword] = useState('')
  const [adminBusy, setAdminBusy] = useState(false)
  const [openContext, setOpenContext] = useState({})
  const [media, setMedia] = useState({})
  const [protagonists, setProtagonists] = useState({})

  const [newCategory, setNewCategory] = useState({ name: '', emoji: '🏆', description: '', nominees: '' })
  const [newNominee, setNewNominee] = useState({})
  const [editNominee, setEditNominee] = useState({})
  const [editDescription, setEditDescription] = useState({})
  const [voterVotesOpen, setVoterVotesOpen] = useState(false)
  const [voterVotes, setVoterVotes] = useState(null)
  const [voterVotesLoading, setVoterVotesLoading] = useState(false)

  const EMOTIVE_WORDS = {
    title: 'Un pequeño mensaje',
    paragraphs: [
      'Gracias por estar, por votar y por reirnos de nosotros mismos.',
      'Lo importante es que sigamos siendo amigos y que nos sigamos cagando de risa de todo. Jugar siempre fue una excusa.',
    ],
    signature: 'Con cariño, Sanchiro',
  }

  const MISSED_EVENTS = [
    { id: 'e1', emoji: '💊', title: 'Las ETS contraatacan', note: 'Las balanitis del pepi.' },
    { id: 'e2', emoji: '👋', title: 'Internachional', note: 'Piedra dando un galletazo internacional.' },
    { id: 'e3', emoji: '🍞', title: 'Pan que explota', note: 'Los panes arabes del pepi.' },
    { id: 'e4', emoji: '🥷', title: 'Casi robo', note: 'Casi le roban el nano a Tito.' },
    { id: 'e5', emoji: '👂', title: 'Las orejas', note: 'Hay una leyenda que dice que sanchiro puede planear con sus guatacas.' },
    { id: 'e6', emoji: '🗣️', title: 'yu spik inglich', note: 'El pepi le pregunta a un chino si sabe hablar ingles, y el no sabe decir ni hello.' },
  ]

  const configured = Boolean(import.meta.env.VITE_API_BASE)
  const votedCount = useMemo(() => Object.keys(myVotes).length, [myVotes])
  const galaCategories = useMemo(
    () => results.categories.map((category) => rankCategory(category, results.byCategory)),
    [results],
  )

  async function refresh(currentVoter = voter) {
    const resultsPayload = await getResults()
    setResults(normalizeResults(resultsPayload))
    if (currentVoter) {
      const mine = await getMyVotes(currentVoter)
      setMyVotes(mine.votes || {})
    } else {
      setMyVotes({})
    }
  }

  useEffect(() => {
    let alive = true
    async function load() {
      if (!configured) {
        setLoading(false)
        setStatus({ kind: 'error', text: 'Falta configurar VITE_API_BASE con la URL de tu Worker.' })
        return
      }
      try {
        await refresh(voter)
        if (!alive) return
        setStatus({ kind: '', text: '' })
      } catch (err) {
        if (!alive) return
        setStatus({ kind: 'error', text: err.message || 'No se pudieron cargar los datos.' })
      } finally {
        if (alive) setLoading(false)
      }
    }
    load()
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [configured])

  useEffect(() => {
    if (loading) return
    const hash = window.location.hash.slice(1)
    if (!hash) return
    const el = document.getElementById(hash)
    if (el) el.scrollIntoView({ block: 'start' })
  }, [loading, results.revealed, results.categories.length])

  useEffect(() => {
    if (!results.revealed) return
    for (const category of galaCategories) {
      if (category.id === '__gran-razon') continue
      for (const winner of category.winners || []) {
        if (winner.name) loadMedia(category.id, winner.name)
      }
    }
  }, [results.revealed, galaCategories])

  async function handleSaveName(event) {
    event.preventDefault()
    const clean = nameInput.trim()
    if (!clean) {
      setStatus({ kind: 'error', text: 'Escribi tu nombre para votar.' })
      return
    }

    if (clean === ADMIN_PASSWORD) {
      if (!configured) {
        setStatus({ kind: 'error', text: 'Configura VITE_API_BASE para usar el panel admin.' })
        return
      }
      try {
        await adminLogin(clean)
        const data = await adminGetProtagonists(clean)
        const map = {}
        for (const item of Array.isArray(data.items) ? data.items : []) {
          map[`${item.categoryId}::${item.name}`] = item.protagonist || ''
        }
        setProtagonists(map)
        setIsAdmin(true)
        setAdminPassword(clean)
        setNameInput('')
        setStatus({ kind: 'ok', text: 'Panel de admin activado.' })
      } catch (err) {
        setStatus({ kind: 'error', text: err.message || 'No se pudo activar el admin.' })
      }
      return
    }

    localStorage.setItem(STORAGE_KEY, clean)
    setVoter(clean)
    setStatus({ kind: 'ok', text: `Listo, ${clean}. Ya podes votar.` })
    if (!configured) return
    try {
      const mine = await getMyVotes(clean)
      setMyVotes(mine.votes || {})
    } catch (err) {
      setStatus({ kind: 'error', text: err.message || 'No se pudo cargar tu usuario.' })
    }
  }

  async function handleVote(categoryId, nominee) {
    const clean = voter.trim()
    if (!clean) {
      setStatus({ kind: 'error', text: 'Primero pone tu nombre arriba.' })
      document.getElementById('voter-name')?.focus()
      return
    }
    if (!configured) {
      setStatus({ kind: 'error', text: 'Configura VITE_API_BASE para guardar votos reales.' })
      return
    }
    setPendingCategory(categoryId)
    setStatus({ kind: '', text: '' })
    try {
      await castVote({ name: clean, categoryId, nominee })
      await refresh(clean)
      setStatus({ kind: 'ok', text: 'Voto guardado. El destino ya fue decidido.' })
    } catch (err) {
      setStatus({ kind: 'error', text: err.message || 'No se pudo guardar el voto.' })
    } finally {
      setPendingCategory('')
    }
  }

  async function handleToggleVoterVotes() {
    if (voterVotesOpen) {
      setVoterVotesOpen(false)
      return
    }
    setVoterVotesLoading(true)
    try {
      if (!voterVotes) {
        const data = await getVoterVotes()
        setVoterVotes(Array.isArray(data.voters) ? data.voters : [])
      }
      setVoterVotesOpen(true)
    } catch (err) {
      setStatus({ kind: 'error', text: err.message || 'No se pudieron revelar los votantes.' })
    } finally {
      setVoterVotesLoading(false)
    }
  }

  async function loadMedia(categoryId, nomineeName, force = false) {
    const key = `${categoryId}::${nomineeName}`
    setMedia((prev) => (prev[key] && !force ? prev : { ...prev, [key]: { items: [], loading: true, error: '' } }))
    try {
      const data = await getMedia(categoryId, nomineeName)
      const items = Array.isArray(data.items) ? data.items : []
      setMedia((prev) => ({ ...prev, [key]: { items, loading: false, error: '' } }))
      return items
    } catch (err) {
      setMedia((prev) => ({ ...prev, [key]: { items: [], loading: false, error: err.message || 'No se pudieron cargar los archivos.' } }))
      return []
    }
  }

  function clearMedia(categoryId, nomineeName) {
    const key = `${categoryId}::${nomineeName}`
    setMedia((prev) => {
      const next = { ...prev }
      delete next[key]
      return next
    })
  }

  function toggleContext(categoryId, nomineeName) {
    const key = `${categoryId}::${nomineeName}`
    const opening = !openContext[key]
    setOpenContext((prev) => ({ ...prev, [key]: opening }))
    if (opening) loadMedia(categoryId, nomineeName)
  }

  function handleDeleteMedia(categoryId, nomineeName, id) {
    runAdmin(async () => {
      await adminDeleteMedia(adminPassword, id)
      await loadMedia(categoryId, nomineeName, true)
    })
  }

  async function runAdmin(action, okText = 'Cambio guardado.') {
    setAdminBusy(true)
    setStatus({ kind: '', text: '' })
    try {
      await action()
      await refresh(voter)
      setStatus({ kind: 'ok', text: okText })
    } catch (err) {
      setStatus({ kind: 'error', text: err.message || 'No se pudo guardar el cambio.' })
    } finally {
      setAdminBusy(false)
    }
  }

  function handleToggleSetting(key, value) {
    if (!adminPassword) return
    const labels = {
      closed: value ? 'Votaciones cerradas.' : 'Votaciones reabiertas.',
      revealed: value ? 'Resultados revelados. Que empiece la gala.' : 'Resultados ocultos de nuevo.',
    }
    runAdmin(async () => {
      const res = await adminSetSetting(adminPassword, key, value)
      if (res && res.settings) setResults((prev) => ({ ...prev, ...res.settings }))
    }, labels[key] || 'Cambio guardado.')
  }

  function handleDeleteVoter(name) {
    if (!window.confirm(`Eliminar a "${name}" y todos sus votos?`)) return
    runAdmin(() => adminDeleteVoter(adminPassword, name))
  }

  function handleSaveDescription(category) {
    const current = editDescription[category.id]
    if (current === undefined) return
    runAdmin(async () => {
      await adminUpdateCategory(adminPassword, { categoryId: category.id, description: current.trim() })
      await refresh()
      setEditDescription((prev) => {
        const next = { ...prev }
        delete next[category.id]
        return next
      })
    }, 'Descripcion actualizada.')
  }

  function handleAddCategory(event) {
    event.preventDefault()
    const name = newCategory.name.trim()
    if (!name) return
    const nominees = newCategory.nominees
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => ({ name: line, context: '' }))
    runAdmin(async () => {
      await adminAddCategory(adminPassword, {
        name,
        emoji: newCategory.emoji.trim() || '🏆',
        description: newCategory.description.trim(),
        nominees,
      })
      setNewCategory({ name: '', emoji: '🏆', description: '', nominees: '' })
    })
  }

  function handleAddNominee(categoryId) {
    const entry = newNominee[categoryId] || { name: '', context: '', protagonist: '' }
    const name = (entry.name || '').trim()
    if (!name) return
    runAdmin(async () => {
      const protagonist = (entry.protagonist || '').trim()
      await adminAddNominee(adminPassword, { categoryId, name, context: (entry.context || '').trim(), protagonist })
      setProtagonists((prev) => ({ ...prev, [`${categoryId}::${name}`]: protagonist }))
      setNewNominee((prev) => ({ ...prev, [categoryId]: { name: '', context: '', protagonist: '' } }))
    })
  }

  function startEditNominee(categoryId, nominee) {
    const key = `${categoryId}::${nominee.name}`
    setEditNominee((prev) => ({ ...prev, [key]: {
      name: nominee.name,
      context: nominee.context || '',
      protagonist: protagonists[key] || '',
      file: null,
    } }))
  }

  function cancelEditNominee(categoryId, nomineeName) {
    const key = `${categoryId}::${nomineeName}`
    setEditNominee((prev) => {
      const next = { ...prev }
      delete next[key]
      return next
    })
  }

  function handleSaveNominee(categoryId, nominee) {
    const key = `${categoryId}::${nominee.name}`
    const draft = editNominee[key]
    if (!draft) return
    const name = (draft.name || '').trim()
    if (!name) return
    runAdmin(async () => {
      const protagonist = (draft.protagonist || '').trim()
      await adminUpdateNominee(adminPassword, {
        categoryId,
        oldName: nominee.name,
        name,
        context: (draft.context || '').trim(),
        protagonist,
      })
      setProtagonists((prev) => {
        const next = { ...prev }
        delete next[key]
        next[`${categoryId}::${name}`] = protagonist
        return next
      })
      if (draft.file) {
        const data = await readFileAsDataUrl(draft.file)
        await adminUploadMedia(adminPassword, {
          categoryId,
          nominee: name,
          name: draft.file.name,
          data,
        })
      }
      clearMedia(categoryId, nominee.name)
      clearMedia(categoryId, name)
      if (openContext[key]) await loadMedia(categoryId, name, true)
      cancelEditNominee(categoryId, nominee.name)
    }, 'Listo. El contexto quedo actualizado.')
  }

  const categories = results.categories

  return (
    <div className="page">
      <div className="glow glow-a" aria-hidden="true" />
      <div className="glow glow-b" aria-hidden="true" />

      <header className="hero">
        <div className="shell hero-grid">
          <div className="hero-copy">
            <p className="eyebrow">Edicion privada para amigos</p>
            <h1 className="title">
              Pinky
              <span>Awards</span>
            </h1>
            <p className="lead">
              Una gala absurda, innecesariamente epica y 100% real. Vota en las categorias
              mas importantes de la historia de este grupo. Los votos quedan guardados para
              siempre. Bueno, para siempre en esta base.
            </p>
          </div>

          <div className="hero-card">
            <p className="hero-card-label">Tu identidad de gala</p>
            <form className="voter-form" onSubmit={handleSaveName}>
              <label className="field-label" htmlFor="voter-name">
                Nombre
              </label>
              <input
                id="voter-name"
                className="field"
                type="text"
                maxLength={40}
                placeholder="Ej: La Leyenda"
                value={nameInput}
                onChange={(event) => setNameInput(event.target.value)}
                autoComplete="nickname"
              />
              <button className="btn-primary" type="submit">
                Entrar a votar
              </button>
              <p className="helper">
                Usamos tu nombre para guardar tus votos. Sin password, esto es entre amigos.
              </p>
              <p className={`status-line ${status.kind}`} role="status" aria-live="polite">
                {status.text}
              </p>
            </form>
          </div>
        </div>

        <div className="shell stats" aria-label="Resumen">
          <div className="stat">
            <span className="stat-value">{categories.length}</span>
            <span className="stat-label">Categorias</span>
          </div>
          <div className="stat">
            <span className="stat-value">{results.totalVoters}</span>
            <span className="stat-label">Votantes</span>
          </div>
          <div className="stat">
            <span className="stat-value">{results.totalVotes}</span>
            <span className="stat-label">Votos emitidos</span>
          </div>
        </div>

        <div className="shell voters-panel" aria-label="Votantes registrados">
          <div className="voters-head">
            <p className="hero-card-label">Votantes</p>
            <p className="voters-note">
              {results.voters.length > 0
                ? 'Quien tira el primer voto queda en la historia.'
                : 'Todavia nadie voto. El primero se lleva la gloria.'}
            </p>
          </div>
          {results.voters.length > 0 ? (
            <ul className="voters-list">
              {results.voters.map((name) => (
                <li className="voter-chip" key={name}>
                  <span className="voter-dot" aria-hidden="true" />
                  <span className="voter-chip-name">{name}</span>
                  {isAdmin ? (
                    <button
                      type="button"
                      className="chip-remove"
                      onClick={() => handleDeleteVoter(name)}
                      disabled={adminBusy}
                      aria-label={`Eliminar ${name}`}
                      title="Eliminar votante y sus votos"
                    >
                      ×
                    </button>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </header>

      {isAdmin ? (
        <section className="shell admin-panel" aria-label="Panel de admin">
          <div className="section-head">
            <div>
              <p className="eyebrow">Modo admin</p>
              <h2 className="section-title admin-title">Panel de control</h2>
            </div>
            <div className="admin-head-actions">
              <p className="section-note">Controla la gala y edita categorias en vivo.</p>
              <button
                type="button"
                className="btn-ghost admin-exit"
                onClick={() => {
                  setIsAdmin(false)
                  setAdminPassword('')
                  setStatus({ kind: '', text: '' })
                }}
              >
                Salir de admin
              </button>
            </div>
          </div>

          <div className="admin-card admin-controls">
            <h3 className="admin-card-title">Control de la gala</h3>
            <div className="admin-control-grid">
              <div className="admin-control">
                <p className="admin-control-label">Votaciones</p>
                <p className="admin-control-state">{results.closed ? 'Cerradas' : 'Abiertas'}</p>
                <button
                  type="button"
                  className={`btn-primary admin-control-btn ${results.closed ? '' : 'danger'}`}
                  onClick={() => handleToggleSetting('closed', !results.closed)}
                  disabled={adminBusy}
                >
                  {results.closed ? 'Reabrir votaciones' : 'Cerrar votaciones'}
                </button>
              </div>
              <div className="admin-control">
                <p className="admin-control-label">Resultados</p>
                <p className="admin-control-state">{results.revealed ? 'Revelados' : 'Ocultos'}</p>
                <button
                  type="button"
                  className="btn-primary admin-control-btn"
                  onClick={() => handleToggleSetting('revealed', !results.revealed)}
                  disabled={adminBusy}
                >
                  {results.revealed ? 'Ocultar resultados' : 'Revelar votaciones'}
                </button>
              </div>
            </div>
          </div>

          <details className="admin-card admin-descriptions">
            <summary className="admin-card-title">Editar descripciones</summary>
            <div className="admin-desc-list">
              {results.categories.filter((cat) => cat.id !== '__gran-razon').map((category) => (
                <div className="admin-desc-row" key={category.id}>
                  <span className="admin-desc-name">{category.name}</span>
                  <input
                    className="field"
                    type="text"
                    maxLength={200}
                    value={editDescription[category.id] === undefined ? category.description : editDescription[category.id]}
                    aria-label={`Descripcion de ${category.name}`}
                    onChange={(e) => setEditDescription((prev) => ({ ...prev, [category.id]: e.target.value }))}
                  />
                  <button
                    type="button"
                    className="btn-primary admin-desc-save"
                    disabled={adminBusy || editDescription[category.id] === undefined}
                    onClick={() => handleSaveDescription(category)}
                  >
                    Guardar
                  </button>
                </div>
              ))}
            </div>
          </details>

          <form className="admin-card admin-add-category" onSubmit={handleAddCategory}>
            <h3 className="admin-card-title">Agregar categoria</h3>
            <div className="admin-grid">
              <label className="admin-field">
                <span>Nombre</span>
                <input
                  className="field"
                  type="text"
                  value={newCategory.name}
                  onChange={(e) => setNewCategory((p) => ({ ...p, name: e.target.value }))}
                  placeholder="Ej: Mejor Sticker"
                  maxLength={80}
                  required
                />
              </label>
              <label className="admin-field">
                <span>Emoji</span>
                <input
                  className="field"
                  type="text"
                  value={newCategory.emoji}
                  onChange={(e) => setNewCategory((p) => ({ ...p, emoji: e.target.value }))}
                  placeholder="🏆"
                  maxLength={8}
                />
              </label>
            </div>
            <label className="admin-field">
              <span>Descripcion</span>
              <input
                className="field"
                type="text"
                value={newCategory.description}
                onChange={(e) => setNewCategory((p) => ({ ...p, description: e.target.value }))}
                placeholder="De que va esta categoria"
                maxLength={200}
              />
            </label>
            <label className="admin-field">
              <span>Nominados (uno por linea)</span>
              <textarea
                className="field admin-textarea"
                value={newCategory.nominees}
                onChange={(e) => setNewCategory((p) => ({ ...p, nominees: e.target.value }))}
                placeholder={"Nominado 1\nNominado 2\nNominado 3"}
                rows={4}
              />
            </label>
            <button className="btn-primary admin-submit" type="submit" disabled={adminBusy}>
              Agregar categoria
            </button>
          </form>
        </section>
      ) : null}

      <main className="shell main">
        {results.closed && !results.revealed ? (
          <p className="closed-banner" role="status">
            La votacion esta cerrada. Ya no se pueden cambiar ni emitir votos.
          </p>
        ) : null}

        {results.revealed ? (
            <section className="gala" aria-label="Gala de revelacion">
              <div className="gala-credits">
                <p className="eyebrow">Antes de empezar</p>
                <h2 className="section-title">Creditos a los que trabajan de verdad</h2>
                <p className="credits-quote">
                  "Deberian pagarnos por esto."
                </p>

                <dl className="credits-list">
                  <div className="credits-row">
                    <dt>Jurado:</dt>
                    <dd>Tito, Willy y Sanchiro</dd>
                  </div>
                  <div className="credits-row">
                    <dt>Creador:</dt>
                    <dd>Sanchiro</dd>
                  </div>
                </dl>
              </div>

              <section className="gala-emotive" aria-label="Palabras emotivas">
                <p className="eyebrow">Un momento</p>
                <h2 className="section-title">{EMOTIVE_WORDS.title}</h2>
                <div className="emotive-body">
                  {EMOTIVE_WORDS.paragraphs.map((text, i) => (
                    <p key={i}>{text}</p>
                  ))}
                  <p className="emotive-signature">{EMOTIVE_WORDS.signature}</p>
                </div>
                  <p className="helper">Nunca le den el admin al pepi.</p>
              </section>

              <section className="gala-missed" aria-label="Eventos que no alcanzaron a entrar en las votaciones">
                <div className="missed-head">
                  <div>
                    <p className="eyebrow">Fuera de votacion</p>
                    <h2 className="section-title">Casi nominados</h2>
                  </div>
                  <p className="helper">Momentos legendarios que no alcanzaron a entrar en las categorias.</p>
                </div>

                <div className="missed-grid">
                  {MISSED_EVENTS.map((event) => (
                    <article className="missed-card" key={event.id}>
                      <span className="category-emoji" aria-hidden="true">{event.emoji}</span>
                      <div>
                        <h3 className="missed-title">{event.title}</h3>
                        <p className="category-desc">{event.note}</p>
                      </div>
                      <span className="pill">Mencion</span>
                    </article>
                  ))}
                </div>
              </section>

              <div className="gala-toolbar">
              <div>
                <p className="eyebrow">Noche de gala</p>
                <h2 className="section-title">Los ganadores</h2>
              </div>
              <button
                type="button"
                className="btn-ghost gala-reveal-btn"
                onClick={handleToggleVoterVotes}
                disabled={voterVotesLoading}
              >
                {voterVotesLoading
                  ? 'Abriendo sobres...'
                  : voterVotesOpen
                    ? 'Ocultar votantes'
                    : 'Revelar votantes'}
              </button>
            </div>

            {voterVotesOpen ? (
              <div className="voter-votes-panel">
                <h3 className="admin-card-title">Quien voto a quien</h3>
                <p className="helper">Se acabo el secreto. Aqui esta cada voto, con nombre y apellido.</p>
                {voterVotes && voterVotes.length > 0 ? (
                  <div className="voter-votes-grid">
                    {voterVotes.map((entry) => (
                      <div className="voter-votes-card" key={entry.name}>
                        <p className="voter-votes-name">{entry.name}</p>
                        <ul className="voter-votes-list">
                          {entry.votes.map((vote) => (
                            <li key={vote.categoryId}>
                              <span>{vote.categoryName}</span>
                              <strong>{vote.nominee}</strong>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="helper">Todavia no hay votos para mostrar.</p>
                )}
              </div>
            ) : null}

            <div className="gala-grid">
              {galaCategories.map((category, index) => {
                const isSpecial = category.id === '__gran-razon'
                const specialOffset = galaCategories[0]?.id === '__gran-razon' ? 1 : 0
                const n = isSpecial ? 0 : index + 1 - specialOffset
                const anchor = isSpecial ? 'gran-razon' : String(n)
                return (
                <section className={`gala-card ${isSpecial ? 'gala-card-special' : ''}`} key={category.id} id={anchor}>
                  <div className="gala-card-top">
                    {isSpecial ? (
                      <span className="category-index">★</span>
                    ) : (
                      <a className="category-index" href={`#${anchor}`} aria-label={`Ir a categoria ${n}`}>#{String(n).padStart(2, '0')}</a>
                    )}
                    <span className="category-emoji" aria-hidden="true">{category.emoji}</span>
                    <div>
                      <h3 className="category-name">{category.name}</h3>
                      <p className="category-desc">{category.description}</p>
                    </div>
                    <span className="pill">{isSpecial ? `${category.total} categorias` : `${category.total} votos`}</span>
                  </div>

                  <div className="winner-card">
                    <p className="winner-label">
                      {category.winners.length > 1 ? 'Empate historico' : 'Ganador'}
                    </p>
                    <p className="winner-name">
                      <span aria-hidden="true">👑</span>
                      {category.winners.map((winner) => winner.name).join(' / ')}
                    </p>
                    <p className="winner-stats">
                      {isSpecial
                        ? `${category.winners[0] ? category.winners[0].votes : 0} categorias ganadas`
                        : `${category.winners[0] ? category.winners[0].percent : 0}% · ${category.winners[0] ? category.winners[0].votes : 0} votos`}
                    </p>
                    {category.winners.some((winner) => winner.context) ? (
                      <div className="winner-context">
                        {category.winners.filter((winner) => winner.context).map((winner) => (
                          <p key={winner.name}>
                            {category.winners.length > 1 ? <strong>{winner.name}: </strong> : null}
                            {winner.context}
                          </p>
                        ))}
                      </div>
                    ) : null}
                    {category.winners.map((winner) => {
                      const key = `${category.id}::${winner.name}`
                      const items = media[key]?.items || []
                      if (!items.length) return null
                      return (
                        <div className="nominee-media winner-media" key={`media-${key}`}>
                          {category.winners.length > 1 ? <p className="winner-media-label">{winner.name}</p> : null}
                          {items.map((item) => (
                            <figure className="media-item" key={item.id}>
                              {item.mime.startsWith('image/') ? (
                                <img src={item.data} alt={item.name} className="media-image" />
                              ) : (
                                <audio controls src={item.data} className="media-audio" preload="metadata" />
                              )}
                              <figcaption className="media-caption">
                                <span className="media-name">{item.name}</span>
                              </figcaption>
                            </figure>
                          ))}
                        </div>
                      )
                    })}
                  </div>

                  <ol className="gala-ranking">
                    {category.ranked.map((nominee) => (
                      <li className={`rank-row ${nominee.rank === 1 ? 'is-winner' : ''}`} key={nominee.name}>
                        <span className="rank-number">#{nominee.rank}</span>
                        <div className="rank-main">
                          <div className="rank-row-top">
                            <span className="rank-name">{nominee.name}</span>
                            <span className="rank-score">
                              {isSpecial ? `${nominee.votes} categorias` : <>{nominee.percent}% <span className="nominee-count">({nominee.votes})</span></>}
                            </span>
                          </div>
                          <div className="bar" aria-hidden="true">
                            <div className="bar-fill" style={{ width: `${nominee.percent}%` }} />
                          </div>
                        </div>
                      </li>
                    ))}
                  </ol>
                </section>
                )
              })}
            </div>
          </section>
        ) : (
          <section className="voting" aria-label="Votacion">
        <div className="section-head">
          <div>
            <p className="eyebrow">Las categorias</p>
            <h2 className="section-title">El poder es tuyo</h2>
          </div>
          <p className="section-note">
            {voter ? (
              <>
                Votando como <strong>{voter}</strong>. Llevas {votedCount}/{categories.length}
              </>
            ) : (
              'Pone tu nombre para empezar.'
            )}
          </p>
        </div>


        {loading ? <p className="loading">Abriendo el sobre...</p> : null}

        <div className="categories">
          {categories.map((category, index) => {
            const isSpecial = category.id === '__gran-razon'
            const specialOffset = categories[0]?.id === '__gran-razon' ? 1 : 0
            const n = isSpecial ? 0 : index + 1 - specialOffset
            const anchor = isSpecial ? 'gran-razon' : String(n)
            const categoryResult = results.byCategory[category.id] || { total: 0, nominees: {} }
            const total = categoryResult.total || 0
            const myVote = myVotes[category.id]
            const isPending = pendingCategory === category.id
            const isClosed = Boolean(results.closed)

            return (
              <section className="category-card" key={category.id} id={anchor}>
                <div className="category-top">
                  <div className="category-title-wrap">
                    {isSpecial ? (
                      <span className="category-index">★</span>
                    ) : (
                      <a className="category-index" href={`#${anchor}`} aria-label={`Ir a categoria ${n}`}>#{String(n).padStart(2, '0')}</a>
                    )}
                    <span className="category-emoji" aria-hidden="true">{category.emoji}</span>
                    <div>
                      <h3 className="category-name">{category.name}</h3>
                      <p className="category-desc">{category.description}</p>
                    </div>
                  </div>
                  <div className="category-meta">
                    {results.revealed ? <span className="pill">{total} votos</span> : null}
                    {myVote ? <span className="pill pill-done">Tu voto: {myVote}</span> : null}
                  </div>
                </div>

                <div className="nominees">
                  {category.nominees.map((nominee) => {
                    const votes = (categoryResult.nominees && categoryResult.nominees[nominee.name]) || 0
                    const percent = total > 0 ? Math.round((votes / total) * 100) : 0
                    const selected = myVote === nominee.name
                    const contextKey = `${category.id}::${nominee.name}`
                    const isContextOpen = Boolean(openContext[contextKey])
                    const isEditing = Boolean(editNominee[contextKey])
                    const draft = editNominee[contextKey] || { name: nominee.name, context: nominee.context || '' }

                    return (
                      <div key={nominee.name} className={`nominee-wrap ${selected ? 'selected' : ''}`}>
                        <button
                          type="button"
                          className={`nominee ${selected ? 'selected' : ''}`}
                          onClick={() => handleVote(category.id, nominee.name)}
                          disabled={isPending || isClosed}
                          aria-pressed={selected}
                        >
                          <div className="nominee-row">
                            <span className="nominee-name">{nominee.name}</span>
                            {results.revealed ? (
                              <span className="nominee-score">
                                {percent}% <span className="nominee-count">({votes})</span>
                              </span>
                            ) : (
                              <span className="nominee-score nominee-secret">
                                {selected ? 'Tu voto' : 'Secreto'}
                              </span>
                            )}
                          </div>
                          {results.revealed ? (
                            <div className="bar" aria-hidden="true">
                              <div className="bar-fill" style={{ width: `${percent}%` }} />
                            </div>
                          ) : null}
                        </button>

                        <div className="nominee-actions">
                          <button
                            type="button"
                            className="btn-ghost"
                            onClick={() => toggleContext(category.id, nominee.name)}
                            aria-expanded={isContextOpen}
                          >
                            {isContextOpen ? 'Ocultar contexto' : 'Contexto'}
                          </button>
                          {isAdmin ? (
                            <button
                              type="button"
                              className="btn-ghost"
                              onClick={() => (isEditing ? cancelEditNominee(category.id, nominee.name) : startEditNominee(category.id, nominee))}
                            >
                              {isEditing ? 'Cancelar' : 'Editar'}
                            </button>
                          ) : null}
                        </div>

                        {isContextOpen && nominee.context ? (
                          <p className="nominee-context">{nominee.context}</p>
                        ) : null}
                        {isContextOpen && media[contextKey]?.loading ? (
                          <p className="nominee-context muted">Cargando archivos...</p>
                        ) : null}
                        {isContextOpen && media[contextKey]?.error ? (
                          <p className="nominee-context muted">{media[contextKey].error}</p>
                        ) : null}
                        {isContextOpen && media[contextKey]?.items?.length ? (
                          <div className="nominee-media">
                            {media[contextKey].items.map((item) => (
                              <figure className="media-item" key={item.id}>
                                {item.mime.startsWith('image/') ? (
                                  <img src={item.data} alt={item.name} className="media-image" />
                                ) : (
                                  <audio controls src={item.data} className="media-audio" preload="metadata" />
                                )}
                                <figcaption className="media-caption">
                                  <span className="media-name">{item.name}</span>
                                  {isAdmin ? (
                                    <button
                                      type="button"
                                      className="btn-ghost media-remove"
                                      onClick={() => handleDeleteMedia(category.id, nominee.name, item.id)}
                                      disabled={adminBusy}
                                    >
                                      Quitar
                                    </button>
                                  ) : null}
                                </figcaption>
                              </figure>
                            ))}
                          </div>
                        ) : null}
                        {isContextOpen && !nominee.context && !media[contextKey]?.items?.length && !media[contextKey]?.loading && !isEditing ? (
                          <p className="nominee-context muted">Sin contexto (todavia).</p>
                        ) : null}

                        {isAdmin && isEditing ? (
                          <div className="admin-edit-box">
                            <label className="admin-field">
                              <span>Nombre</span>
                              <input
                                className="field"
                                type="text"
                                value={draft.name}
                                maxLength={80}
                                onChange={(e) =>
                                  setEditNominee((prev) => ({
                                    ...prev,
                                    [contextKey]: { ...prev[contextKey], name: e.target.value },
                                  }))
                                }
                              />
                            </label>
                            <label className="admin-field">
                              <span>Protagonista (solo admin, no se muestra)</span>
                              <input
                                className="field"
                                type="text"
                                value={draft.protagonist || ''}
                                maxLength={80}
                                placeholder="Nombre de la persona protagonista"
                                onChange={(e) =>
                                  setEditNominee((prev) => ({
                                    ...prev,
                                    [contextKey]: { ...prev[contextKey], protagonist: e.target.value },
                                  }))
                                }
                              />
                            </label>
                            <label className="admin-field">
                              <span>Contexto</span>
                              <textarea
                                className="field admin-textarea"
                                rows={3}
                                maxLength={500}
                                value={draft.context}
                                placeholder="Explica por que este nominado esta aqui..."
                                onChange={(e) =>
                                  setEditNominee((prev) => ({
                                    ...prev,
                                    [contextKey]: { ...prev[contextKey], context: e.target.value },
                                  }))
                                }
                              />
                            </label>
                            <label className="admin-field">
                              <span>Imagen o audio (opcional, hasta 1 MB)</span>
                              <input
                                className="field"
                                type="file"
                                accept="image/*,audio/*"
                                onChange={(e) =>
                                  setEditNominee((prev) => ({
                                    ...prev,
                                    [contextKey]: { ...prev[contextKey], file: e.target.files?.[0] || null },
                                  }))
                                }
                              />
                              {draft.file ? <span className="helper">Listo para subir: {draft.file.name}</span> : null}
                            </label>
                            <button
                              type="button"
                              className="btn-primary admin-submit"
                              disabled={adminBusy}
                              onClick={() => handleSaveNominee(category.id, nominee)}
                            >
                              Guardar
                            </button>
                          </div>
                        ) : null}
                      </div>
                    )
                  })}
                </div>

                {isAdmin ? (
                  <div className="admin-add-nominee">
                    <p className="admin-mini-label">Agregar nominado</p>
                    <div className="admin-add-row">
                      <input
                        className="field"
                        type="text"
                        placeholder="Nombre del nominado"
                        maxLength={80}
                        value={(newNominee[category.id] && newNominee[category.id].name) || ''}
                        onChange={(e) =>
                          setNewNominee((prev) => ({
                            ...prev,
                            [category.id]: { ...(prev[category.id] || { name: '', context: '' }), name: e.target.value },
                          }))
                        }
                      />
                      <input
                        className="field"
                        type="text"
                        placeholder="Protagonista (solo admin)"
                        maxLength={80}
                        value={(newNominee[category.id] && newNominee[category.id].protagonist) || ''}
                        onChange={(e) =>
                          setNewNominee((prev) => ({
                            ...prev,
                            [category.id]: { ...(prev[category.id] || { name: '', context: '' }), protagonist: e.target.value },
                          }))
                        }
                      />
                      <button
                        type="button"
                        className="btn-primary admin-submit"
                        disabled={adminBusy}
                        onClick={() => handleAddNominee(category.id)}
                      >
                        Agregar
                      </button>
                    </div>
                    <textarea
                      className="field admin-textarea"
                      rows={2}
                      maxLength={500}
                      placeholder="Contexto (opcional)"
                      value={(newNominee[category.id] && newNominee[category.id].context) || ''}
                      onChange={(e) =>
                        setNewNominee((prev) => ({
                          ...prev,
                          [category.id]: { ...(prev[category.id] || { name: '', context: '' }), context: e.target.value },
                        }))
                      }
                    />
                  </div>
                ) : null}

                {isPending ? <p className="card-note">Guardando voto...</p> : null}
              </section>
            )
          })}
        </div>

          </section>
        )}
      </main>

      <footer className="shell footer">
        <p className="footer-brand">PINKY AWARDS</p>
        <p className="footer-note">
          Hecho para cerrar discusiones que nadie pidio cerrar. Votos secretos, drama en
          diferido.
        </p>
      </footer>
    </div>
  )
}

export default App
