import { useEffect, useMemo, useState } from 'react'
import './App.css'
import {
  adminAddCategory,
  adminAddNominee,
  adminDeleteVoter,
  adminLogin,
  adminUpdateNominee,
  castVote,
  getMyVotes,
  getResults,
  getVoterVotes,
} from './api'

const STORAGE_KEY = 'pinky-awards-voter'
const ADMIN_PASSWORD = 'ladrillo01'

function emptyResults() {
  return {
    categories: [],
    totalVotes: 0,
    totalVoters: 0,
    voters: [],
    revealed: false,
    revealAt: null,
    closed: false,
    closeAt: null,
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
  base.revealAt = typeof payload.revealAt === 'string' ? payload.revealAt : null
  base.closed = Boolean(payload.closed)
  base.closeAt = typeof payload.closeAt === 'string' ? payload.closeAt : null
  base.byCategory = payload.byCategory && typeof payload.byCategory === 'object' ? payload.byCategory : {}
  return base
}

function formatRevealDate(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat('es-AR', {
    dateStyle: 'long',
    timeStyle: 'short',
  }).format(date)
}

function rankCategory(category, byCategory) {
  const result = byCategory[category.id] || { total: 0, nominees: {} }
  const total = Number(result.total || 0)
  const nominees = category.nominees.map((nominee) => ({
    name: nominee.name,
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

  const [newCategory, setNewCategory] = useState({ name: '', emoji: '🏆', description: '', nominees: '' })
  const [newNominee, setNewNominee] = useState({})
  const [editNominee, setEditNominee] = useState({})
  const [voterVotesOpen, setVoterVotesOpen] = useState(false)
  const [voterVotes, setVoterVotes] = useState(null)
  const [voterVotesLoading, setVoterVotesLoading] = useState(false)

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

  function toggleContext(categoryId, nomineeName) {
    const key = `${categoryId}::${nomineeName}`
    setOpenContext((prev) => ({ ...prev, [key]: !prev[key] }))
  }

  async function runAdmin(action) {
    setAdminBusy(true)
    setStatus({ kind: '', text: '' })
    try {
      await action()
      await refresh(voter)
      setStatus({ kind: 'ok', text: 'Cambio guardado.' })
    } catch (err) {
      setStatus({ kind: 'error', text: err.message || 'No se pudo guardar el cambio.' })
    } finally {
      setAdminBusy(false)
    }
  }

  function handleDeleteVoter(name) {
    if (!window.confirm(`Eliminar a "${name}" y todos sus votos?`)) return
    runAdmin(() => adminDeleteVoter(adminPassword, name))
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
    const entry = newNominee[categoryId] || { name: '', context: '' }
    const name = (entry.name || '').trim()
    if (!name) return
    runAdmin(async () => {
      await adminAddNominee(adminPassword, { categoryId, name, context: (entry.context || '').trim() })
      setNewNominee((prev) => ({ ...prev, [categoryId]: { name: '', context: '' } }))
    })
  }

  function startEditNominee(categoryId, nominee) {
    const key = `${categoryId}::${nominee.name}`
    setEditNominee((prev) => ({ ...prev, [key]: { name: nominee.name, context: nominee.context || '' } }))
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
      await adminUpdateNominee(adminPassword, {
        categoryId,
        oldName: nominee.name,
        name,
        context: (draft.context || '').trim(),
      })
      cancelEditNominee(categoryId, nominee.name)
    })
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
              <p className="section-note">Agrega categorias, nominados y contexto. Los cambios son en vivo.</p>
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
        <div className={`reveal-banner ${results.revealed ? 'revealed' : ''}`}>
          <p className="reveal-title">
            {results.revealed ? 'Resultados revelados' : 'Resultados ocultos'}
          </p>
          <p className="reveal-text">
            {results.revealed
              ? 'Ya se saben los ganadores. Que empiece el drama.'
              : results.revealAt
                ? `Los porcentajes se revelan el ${formatRevealDate(results.revealAt)}.`
                : 'Los porcentajes se revelan el dia de la gala.'}
          </p>
          <p className={`reveal-sub ${results.closed ? 'closed' : ''}`}>
            {results.closed
              ? (results.closeAt ? `Votacion cerrada (${formatRevealDate(results.closeAt)}).` : 'Votacion cerrada.')
              : (results.closeAt
                  ? `La votacion cierra el ${formatRevealDate(results.closeAt)}.`
                  : 'La votacion sigue abierta hasta que se anuncie el cierre.')}
          </p>
        </div>

        {results.revealed ? (
          <section className="gala" aria-label="Gala de revelacion">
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
              {galaCategories.map((category, index) => (
                <section className="gala-card" key={category.id}>
                  <div className="gala-card-top">
                    <span className="category-index">{String(index + 1).padStart(2, '0')}</span>
                    <span className="category-emoji" aria-hidden="true">{category.emoji}</span>
                    <div>
                      <h3 className="category-name">{category.name}</h3>
                      <p className="category-desc">{category.description}</p>
                    </div>
                    <span className="pill">{category.total} votos</span>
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
                      {category.winners[0] ? category.winners[0].percent : 0}% · {category.winners[0] ? category.winners[0].votes : 0} votos
                    </p>
                  </div>

                  <ol className="gala-ranking">
                    {category.ranked.map((nominee) => (
                      <li className={`rank-row ${nominee.rank === 1 ? 'is-winner' : ''}`} key={nominee.name}>
                        <span className="rank-number">#{nominee.rank}</span>
                        <div className="rank-main">
                          <div className="rank-row-top">
                            <span className="rank-name">{nominee.name}</span>
                            <span className="rank-score">
                              {nominee.percent}% <span className="nominee-count">({nominee.votes})</span>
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
              ))}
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
                Votando como <strong>{voter}</strong>. Llevas {votedCount}/{categories.length}.
              </>
            ) : (
              'Pone tu nombre para empezar.'
            )}
          </p>
        </div>

        <div className={`reveal-banner ${results.revealed ? 'revealed' : ''}`}>
          <p className="reveal-title">
            {results.revealed ? 'Resultados revelados' : 'Resultados ocultos'}
          </p>
          <p className="reveal-text">
            {results.revealed
              ? 'Ya se saben los ganadores. Que empiece el drama.'
              : results.revealAt
                ? `Los porcentajes se revelan el ${formatRevealDate(results.revealAt)}.`
                : 'Los porcentajes se revelan el dia de la gala.'}
          </p>
          <p className={`reveal-sub ${results.closed ? 'closed' : ''}`}>
            {results.closed
              ? (results.closeAt ? `Votacion cerrada (${formatRevealDate(results.closeAt)}).` : 'Votacion cerrada.')
              : (results.closeAt
                  ? `La votacion cierra el ${formatRevealDate(results.closeAt)}.`
                  : 'La votacion sigue abierta hasta que se anuncie el cierre.')}
          </p>
        </div>

        {results.closed ? (
          <p className="closed-banner" role="status">
            La votacion esta cerrada. Ya no se pueden cambiar ni emitir votos.
          </p>
        ) : null}

        {loading ? <p className="loading">Abriendo el sobre...</p> : null}

        <div className="categories">
          {categories.map((category, index) => {
            const categoryResult = results.byCategory[category.id] || { total: 0, nominees: {} }
            const total = categoryResult.total || 0
            const myVote = myVotes[category.id]
            const isPending = pendingCategory === category.id
            const isClosed = Boolean(results.closed)

            return (
              <section className="category-card" key={category.id}>
                <div className="category-top">
                  <div className="category-title-wrap">
                    <span className="category-index">{String(index + 1).padStart(2, '0')}</span>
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
                        {isContextOpen && !nominee.context && !isEditing ? (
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
