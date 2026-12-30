import { useEffect, useState, useRef } from 'react'
import { supabase } from './supabaseClient'
import { TYPES, TYPE_ICONS, today, modeOf } from './constants'
import WeekView from './WeekView'
import BlockEditor, { defaultBlocks, efBlock } from './BlockEditor'
import { computeSession, formatDuration, ZONES } from './paces'

export default function Sessions({ athletes, tab, go }) {
  const [sessions, setSessions] = useState([])
  const [error, setError] = useState(null)
  const [form, setForm] = useState({
    athlete_id: '',
    date: today(),
    type: 'footing',
    distance_km: '',
    title: '',
    details: '',
    blocks: [efBlock()],
  })
  // 'all' = tous les athlètes ; sinon l'id de l'athlète sélectionné
  const [selectedId, setSelectedId] = useState('all')
  const [editingId, setEditingId] = useState(null)   // id de la séance en cours de modification, sinon null
  const formRef = useRef(null)                        // pour faire défiler la page jusqu'au formulaire
  const [notice, setNotice] = useState(null)   // message de confirmation après l'ajout d'une séance
  const [feedbacks, setFeedbacks] = useState({})   // les retours des athlètes, rangés par id de séance
  const [notifying, setNotifying] = useState(false)   // envoi en cours
const [notifyMsg, setNotifyMsg] = useState(null)    // résultat affiché sous le bouton

  // Le message disparaît quand on change d'onglet
  useEffect(() => { setNotice(null) }, [tab])

  // À chaque retour sur l'onglet Planning, on recharge séances et retours :
  // un athlète a pu envoyer un retour entre-temps
  useEffect(() => {
    if (tab === 'planning') {
      loadSessions()
      loadFeedbacks()
    }
  }, [tab])

  // Le formulaire pointe toujours sur un athlète existant (le premier au départ,
  // ou le premier de la liste si celui qui était choisi a été supprimé)
  useEffect(() => {
    setForm((f) =>
      athletes.some((a) => a.id === f.athlete_id)
        ? f
        : { ...f, athlete_id: athletes[0]?.id ?? '' }
    )
  }, [athletes])

  async function loadSessions() {
    const { data, error } = await supabase
      .from('sessions')
      .select('*')
      .order('date', { ascending: false })
    if (error) setError(error.message)
    else setSessions(data)
  }

  async function loadFeedbacks() {
  const { data, error } = await supabase.from('feedbacks').select('*')
  if (error) return setError(error.message)
  // La liste devient un objet : { idSéance: retour }
  setFeedbacks(Object.fromEntries(data.map((f) => [f.session_id, f])))
}

  function update(field) {
    return (e) => setForm({ ...form, [field]: e.target.value })
  }

  // Formulaire vide, sur l'athlète donné
  function blankForm(athleteId) {
    return {
      athlete_id: athleteId, date: today(), type: 'footing',
      distance_km: '', title: '', details: '', blocks: [efBlock()]
    }
  }

  // Charge une séance existante dans le formulaire
  function startEdit(s) {
    setEditingId(s.id)
    setForm({
      athlete_id: s.athlete_id,
      date: s.date,
      type: s.type,
      distance_km: s.distance_km ?? '',
      // Un titre automatique ("EF 45 min") est vidé, pour être recalculé si tu changes la durée
      title: /^(EF|Sortie longue) [\d.]+ min$/.test(s.title) ? '' : s.title,
      details: s.details ?? '',
      blocks: s.blocks?.length ? s.blocks : startBlocks(s.type),
    })
    go('form')
    window.scrollTo({ top: 0 })
  }

  // cancelEdit : on revient au planning
  function cancelEdit() {
    setEditingId(null)
    setForm(blankForm(form.athlete_id))
    go('planning')
  }

  // Crée une séance, ou enregistre les modifications si on est en train d'en modifier une
  async function saveSession(e) {
    e.preventDefault()
    setError(null)
    const row = {
      ...form,
      title: form.title.trim() || (isSimple ? `${autoName} ${minutes} min` : ''),
      distance_km: hasWork ? calc.km : (form.distance_km === '' ? null : Number(form.distance_km)),
      blocks: hasWork ? form.blocks : [],
    }
    if (editingId) {
      // .select('id') permet de savoir si une ligne a vraiment été modifiée :
      // la sécurité de la base refuse parfois sans renvoyer d'erreur
      const { data, error } = await supabase
        .from('sessions').update(row).eq('id', editingId).select('id')
      if (error) return setError(error.message)
      if (!data?.length) return setError('Modification refusée ou séance introuvable.')
      setEditingId(null)
      setForm(blankForm(form.athlete_id))
      go('planning')
    } else {
      const { error } = await supabase.from('sessions').insert(row)
      if (error) return setError(error.message)
      setForm({ ...form, title: '', details: '', distance_km: '', blocks: startBlocks(form.type) })
      setNotice('Séance ajoutée ✓')     // ← création réussie : on reste sur le formulaire
    }
    loadSessions()
  }

  async function removeSession(id) {
    if (id === editingId) cancelEdit()
    const { error } = await supabase.from('sessions').delete().eq('id', id)
    if (error) setError(error.message)
    else setSessions(sessions.filter((s) => s.id !== id))
  }

  const athlete = athletes.find((a) => a.id === form.athlete_id)
  const hasWork = form.blocks.some((b) => b.role === 'work')
  const calc = computeSession(form.blocks, athlete?.paces)

  // Mode de saisie du type choisi : 'simple', 'choice' ou 'blocks'
  const mode = modeOf(form.type)
  // Séance 100 % EF : un seul bloc en EF, sans échauffement ni retour au calme
  const singleEf = form.blocks.length === 1 && form.blocks[0].zone === 'ef'
  // On n'affiche que la durée pour un footing, ou pour une sortie longue 100 % EF
  const isSimple = mode === 'simple' || (mode === 'choice' && singleEf)
  const minutes = isSimple ? (form.blocks[0]?.seconds ?? 0) / 60 : 0
  // Début du titre automatique : "EF 45 min" ou "Sortie longue 90 min"
  const autoName = form.type === 'sortie_longue' ? 'Sortie longue' : 'EF'

  // Blocs de départ selon le mode de saisie du type
  function startBlocks(type) {
    const m = modeOf(type)
    if (m === 'simple') return [efBlock()]
    if (m === 'choice') return [efBlock(90)]   // sortie longue : 90 min en EF par défaut
    return defaultBlocks()
  }

  // On ne réinitialise les blocs que si le mode de saisie change, pour ne pas perdre une saisie en cours
  function changeType(e) {
    const type = e.target.value
    setForm({ ...form, type, blocks: modeOf(type) !== mode ? startBlocks(type) : form.blocks })
  }

  // Athlète affiché : celui choisi, ou à défaut le premier (ou « tous » s'il n'y en a aucun)
  const current =
    selectedId === 'all' || athletes.some((a) => a.id === selectedId)
      ? selectedId
      : (athletes[0]?.id ?? 'all')

  // On rattache chaque séance à la version À JOUR de son athlète (nom et allures).
  // Les séances d'un athlète supprimé disparaissent de la liste.
  const withAthlete = sessions
    .map((s) => ({ ...s, athletes: athletes.find((a) => a.id === s.athlete_id) }))
    .filter((s) => s.athletes)

  // Les séances de l'athlète choisi (toutes si « Tous »)
  const visible = current === 'all' ? withAthlete : withAthlete.filter((s) => s.athlete_id === current)

  // Changer d'athlète change aussi celui du formulaire
  function pick(id) {
    setSelectedId(id)
    if (id !== 'all' && !editingId) setForm((f) => ({ ...f, athlete_id: id }))
  }

  // Envoie une notification à l'athlète choisi (ou à tous)
// Envoie une notification à l'athlète choisi (ou à tous)
async function notify() {
  const targets = current === 'all' ? athletes : athletes.filter((a) => a.id === current)
  const label = current === 'all' ? 'tous les athlètes' : targets[0]?.name
  if (!window.confirm(`Prévenir ${label} que sa semaine est publiée ?`)) return

  setNotifying(true)
  setNotifyMsg(null)
  const reached = []   // athlètes qui ont reçu la notification
  const missed = []    // athlètes qui ne peuvent pas la recevoir

  for (const a of targets) {
    const { data, error } = await supabase.functions.invoke('send-push', {
      body: { athlete_id: a.id },
    })
    if (error) {
      // Détail renvoyé par la fonction, s'il y en a un
      const body = await error.context?.json?.().catch(() => null)
      setNotifyMsg(`Erreur : ${body ? JSON.stringify(body) : error.message}`)
      setNotifying(false)
      return
    }
    if (data?.sent > 0) reached.push(a.name)
    else missed.push(a.name)
  }

  setNotifyMsg(
    (reached.length ? `Notifié : ${reached.join(', ')}. ` : '') +
    (missed.length ? `Pas de notification possible pour : ${missed.join(', ')} (appareil non abonné).` : '')
  )
  setNotifying(false)
}

  // Onglet « Athlètes » : c'est Athletes.jsx qui s'affiche. Ici on ne montre rien,
  // mais le composant reste monté, donc le formulaire en cours n'est pas perdu.
  if (tab === 'athletes') return null

  // Onglet « Nouvelle séance »
  if (tab === 'form') {
    return (
      <section>
        <h2>{editingId ? 'Modifier la séance' : 'Nouvelle séance'}</h2>

        <form ref={formRef} className="card form-grid" onSubmit={saveSession}>
          {editingId && (
            <p className="full">
              <strong>Modification d'une séance</strong>{' '}
              <span className="muted">— les km seront recalculés avec les allures actuelles.</span>
            </p>
          )}
          <select value={form.athlete_id} onChange={update('athlete_id')} required disabled={!!editingId}>
            <option value="">— athlète —</option>
            {athletes.map((a) => (
              <option key={a.id} value={a.id}>{a.name}</option>
            ))}
          </select>
          <input type="date" value={form.date} onChange={update('date')} required />
          <select value={form.type} onChange={changeType}>
            {Object.entries(TYPES).map(([value, label]) => (
              <option key={value} value={value}>{TYPE_ICONS[value]} {label}</option>
            ))}
          </select>
          {!hasWork && (
            <input type="number" step="0.1" min="0" placeholder="km"
              value={form.distance_km} onChange={update('distance_km')} />
          )}
          <input className="full"
            placeholder={isSimple ? 'Titre (facultatif)' : 'Titre (ex : 8×400 m)'}
            value={form.title} onChange={update('title')} required={!isSimple} />
          <div className="full">
            {mode === 'choice' && (
              <div className="chips">
                {/* Les gardes !isSimple / isSimple évitent de réinitialiser la saisie si on reclique sur le mode actif */}
                <button type="button" className={`chip ${isSimple ? 'chip--on' : ''}`}
                  onClick={() => !isSimple && setForm({ ...form, blocks: [efBlock(90)] })}>
                  100 % EF
                </button>
                <button type="button" className={`chip ${!isSimple ? 'chip--on' : ''}`}
                  onClick={() => isSimple && setForm({ ...form, blocks: defaultBlocks() })}>
                  Avec blocs d'allure
                </button>
              </div>
              
            )}
            {isSimple ? (
              // Séance EF : une seule information, la durée
              <label>
                <span className="muted">Durée (min)</span>
                <input type="number" min="1" required
                  value={minutes || ''}
                  onChange={(e) => setForm({ ...form, blocks: [efBlock(Number(e.target.value) || 0)] })} />
              </label>
            ) : (
              <BlockEditor blocks={form.blocks} onChange={(blocks) => setForm({ ...form, blocks })} />
            )}
            {hasWork && athlete && (
              <p className="muted">
                ≈ {calc.km} km · {formatDuration(calc.seconds)}
                {calc.missing.length > 0 &&
                  ` — allure manquante : ${calc.missing.map((z) => ZONES[z]).join(', ')} (total partiel)`}
              </p>
            )}
          </div>
          <textarea className="full" placeholder="Détails : échauffement, allure, récup…"
            value={form.details} onChange={update('details')} />
          <button className="full">{editingId ? 'Enregistrer les modifications' : 'Envoyer la séance'}</button>
          {editingId && (
            <button type="button" className="ghost full" onClick={cancelEdit}>Annuler</button>
          )}
        </form>

        {notice && <p className="muted">{notice}</p>}
        {error && <p className="error">{error}</p>}
      </section>
    )
  }

  // Onglet « Planning »
  return (
    <section>
      <h2>Planning</h2>
      <div className="chips">
        {athletes.map((a) => (
          <button type="button" key={a.id}
            className={`chip ${current === a.id ? 'chip--on' : ''}`}
            onClick={() => pick(a.id)}>
            {a.name}
          </button>
        ))}
        <button type="button"
          className={`chip ${current === 'all' ? 'chip--on' : ''}`}
          onClick={() => pick('all')}>
          Tous
        </button>
      </div>
      {/* ⬇️ ICI : colle le bouton Notifier et le message */}
      <button type="button" className="ghost" onClick={notify}
              disabled={notifying || athletes.length === 0}>
        🔔 {notifying ? 'Envoi…' : current === 'all'
              ? 'Notifier tous les athlètes'
              : `Notifier ${athletes.find((a) => a.id === current)?.name ?? ''}`}
      </button>
      {notifyMsg && <p className="muted">{notifyMsg}</p>}

      {error && <p className="error">{error}</p>}

      <WeekView sessions={visible} showAthlete={current === 'all'} onDelete={removeSession}
          onEdit={startEdit} feedbacks={feedbacks} />
    </section>
  )
}