import { ZONES, effortsOf } from './paces'

// Séance de départ : échauffement et retour au calme déjà là, en EF
export const defaultBlocks = () => [
  { role: 'warmup', zone: 'ef', seconds: 900, unit: 'min' },
  { role: 'cooldown', zone: 'ef', seconds: 600, unit: 'min' },
]

// Séance EF simple : un seul bloc d'endurance, défini par sa durée (en minutes)
export const efBlock = (min = 30) => ({
  role: 'work', zone: 'ef', reps: 1, seconds: min * 60, rest_seconds: 0,
})

// Nouveau bloc d'effort : une seule répétition d'un seul effort, qu'on peut enrichir ensuite
const newWork = () => ({
  role: 'work', reps: 1, rest_seconds: 0,
  efforts: [{ zone: 'seuil', meters: 1000, unit: 'm' }],
})

// L'unité affichée est mémorisée dans l'effort ; pour les anciens blocs, on la déduit
const unitOf = (e) => e.unit ?? (e.meters != null ? 'm' : e.seconds % 60 === 0 ? 'min' : 's')

// Champ « quantité + unité » : mètres, minutes ou secondes (les durées sont stockées en secondes)
function Amount({ item, onChange }) {
  const unit = unitOf(item)
  const value = unit === 'm' ? item.meters : unit === 'min' ? item.seconds / 60 : item.seconds

  function set(u, n) {
    onChange(u === 'm'
      ? { ...item, unit: u, meters: n, seconds: undefined }
      : { ...item, unit: u, seconds: u === 'min' ? n * 60 : n, meters: undefined })
  }

  return (
    <>
      <input className="num" type="number" min="0" step="any" value={value || ''}
             onChange={(e) => set(unit, Number(e.target.value) || 0)} />
      <select value={unit} onChange={(e) => set(e.target.value, value || 0)}>
        <option value="m">m</option>
        <option value="min">min</option>
        <option value="s">s</option>
      </select>
    </>
  )
}

// blocks : liste complète des blocs ; onChange reçoit la nouvelle liste
export default function BlockEditor({ blocks, onChange }) {
  const warmup = blocks.find((b) => b.role === 'warmup')
  const cooldown = blocks.find((b) => b.role === 'cooldown')
  const work = blocks.filter((b) => b.role === 'work')

  // Reconstruit la liste dans l'ordre : échauffement, efforts, retour au calme
  const emit = (w, wk, c) => onChange([...(w ? [w] : []), ...wk, ...(c ? [c] : [])])
  const updateWork = (i, patch) =>
    emit(warmup, work.map((b, j) => (j === i ? { ...b, ...patch } : b)), cooldown)

  // Modifie la liste d'efforts d'un bloc. On efface les anciens champs à plat (zone, meters, seconds),
  // car la liste d'efforts les remplace.
  const setEfforts = (i, list) =>
    updateWork(i, { efforts: list, zone: undefined, meters: undefined, seconds: undefined })
  const setEffort = (i, k, effort) =>
    setEfforts(i, effortsOf(work[i]).map((e, j) => (j === k ? effort : e)))
  const addEffort = (i) =>
    setEfforts(i, [...effortsOf(work[i]), { zone: 'vma', seconds: 30, unit: 's' }])
  const removeEffort = (i, k) =>
    setEfforts(i, effortsOf(work[i]).filter((_, j) => j !== k))

  return (
    <div className="blocks">
      {warmup && (
        <div className="block">
          <span className="muted">Échauffement (EF)</span>
          <Amount item={warmup} onChange={(b) => emit(b, work, cooldown)} />
        </div>
      )}

      {work.map((b, i) => {
        const efforts = effortsOf(b)
        return (
          <div className="block block--work" key={i}>
            <div className="block__line">
              <input className="num" type="number" min="1" value={b.reps || ''} aria-label="Répétitions"
                     onChange={(e) => updateWork(i, { reps: Number(e.target.value) || 1 })} />
              <span>×</span>
              <div className="block__efforts">
                {efforts.map((e, k) => (
                  <div className="block__effort" key={k}>
                    <Amount item={e} onChange={(ne) => setEffort(i, k, ne)} />
                    <select value={e.zone} onChange={(ev) => setEffort(i, k, { ...e, zone: ev.target.value })}>
                      {Object.entries(ZONES).map(([z, label]) => <option key={z} value={z}>{label}</option>)}
                    </select>
                    {/* type="button" : sans ça, un bouton dans un formulaire l'enverrait */}
                    {efforts.length > 1 && (
                      <button type="button" className="ghost" aria-label="Retirer cet effort"
                              onClick={() => removeEffort(i, k)}>✕</button>
                    )}
                  </div>
                ))}
                <button type="button" className="ghost" onClick={() => addEffort(i)}>
                  + Enchaîner un effort
                </button>
              </div>
            </div>
            <div className="block__line">
              <span className="muted">récup</span>
              <input className="num" type="number" min="0" placeholder="0" value={b.rest_seconds || ''}
                     onChange={(e) => updateWork(i, { rest_seconds: Number(e.target.value) || 0 })} />
              <span className="muted">s EF entre chaque répétition</span>
              <button type="button" className="ghost"
                      onClick={() => emit(warmup, work.filter((_, j) => j !== i), cooldown)}>
                Supprimer le bloc
              </button>
            </div>
          </div>
        )
      })}

      <button type="button" className="ghost"
              onClick={() => emit(warmup, [...work, newWork()], cooldown)}>
        + Ajouter un bloc
      </button>

      {cooldown && (
        <div className="block">
          <span className="muted">Retour au calme (EF)</span>
          <Amount item={cooldown} onChange={(b) => emit(warmup, work, b)} />
        </div>
      )}
    </div>
  )
}