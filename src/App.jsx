import { useEffect, useMemo, useState } from 'react'
import './App.css'
import { categories } from './categories'
import { castVote, getMyVotes, getResults } from './api'

const STORAGE_KEY = 'pinky-awards-voter'

function emptyResults() {
  const byCategory = {}
  for (const category of categories) {
    const nominees = {}
    for (const nominee of category.nominees) nominees[nominee] = 0
    byCategory[category.id] = { total: 0, nominees }
  }
  return { totalVotes: 0, totalVoters: 0, voters: [], revealed: false, revealAt: null, byCategory }
}

function normalizeResults(payload) {
  const base = emptyResults()
  if (!payload || !payload.byCategory) return base
  for (const category of categories) {
    const incoming = payload.byCategory[category.id]
    if (!incoming) continue
    base.byCategory[category.id].total = Number(incoming.total || 0)
    for (const nominee of category.nominees) {
      base.byCategory[category.id].nominees[nominee] = Number(
        (incoming.nominees && incoming.nominees[nominee]) || 0,
      )
    }
  }
  base.totalVotes = Number(payload.totalVotes || 0)
  base.totalVoters = Number(payload.totalVoters || 0)
  base.voters = Array.isArray(payload.voters)
    ? payload.voters.filter((name) => typeof name === 'string' && name.trim())
    : []
  base.revealed = Boolean(payload.revealed)
  base.revealAt = typeof payload.revealAt === 'string' ? payload.revealAt : null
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

function App() {
  const [nameInput, setNameInput] = useState(() => localStorage.getItem(STORAGE_KEY) || '')
  const [voter, setVoter] = useState(() => (localStorage.getItem(STORAGE_KEY) || '').trim())
  const [results, setResults] = useState(() => emptyResults())
  const [myVotes, setMyVotes] = useState({})
  const [pendingCategory, setPendingCategory] = useState('')
  const [loading, setLoading] = useState(true)
  const [status, setStatus] = useState({ kind: '', text: '' })

  const configured = Boolean(import.meta.env.VITE_API_BASE)

  const votedCount = useMemo(() => Object.keys(myVotes).length, [myVotes])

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
        setStatus({
          kind: 'error',
          text: 'Falta configurar VITE_API_BASE con la URL de tu Worker.',
        })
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
                  {name}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </header>

      <main className="shell main">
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
        </div>

        {loading ? <p className="loading">Abriendo el sobre...</p> : null}

        <div className="categories">
          {categories.map((category, index) => {
            const categoryResult = results.byCategory[category.id]
            const total = categoryResult?.total || 0
            const myVote = myVotes[category.id]
            const isPending = pendingCategory === category.id

            return (
              <section className="category-card" key={category.id}>
                <div className="category-top">
                  <div className="category-title-wrap">
                    <span className="category-index">0{index + 1}</span>
                    <span className="category-emoji" aria-hidden="true">
                      {category.emoji}
                    </span>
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
                    const votes = categoryResult?.nominees?.[nominee] || 0
                    const percent = total > 0 ? Math.round((votes / total) * 100) : 0
                    const selected = myVote === nominee
                    return (
                      <button
                        key={nominee}
                        type="button"
                        className={`nominee ${selected ? 'selected' : ''}`}
                        onClick={() => handleVote(category.id, nominee)}
                        disabled={isPending}
                        aria-pressed={selected}
                      >
                        <div className="nominee-row">
                          <span className="nominee-name">{nominee}</span>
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
                    )
                  })}
                </div>
                {isPending ? <p className="card-note">Guardando voto...</p> : null}
              </section>
            )
          })}
        </div>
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
