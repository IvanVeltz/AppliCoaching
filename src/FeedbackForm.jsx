import { useState } from 'react'

// Retour de l'athlète sur une séance : note d'effort sur 10 + commentaire facultatif.
// "feedback" = retour déjà enregistré (ou undefined), "onSave" = fonction qui l'envoie à la base.
export default function FeedbackForm({ feedback, onSave }) {
  const [open, setOpen] = useState(false)
  const [rpe, setRpe] = useState(feedback?.rpe ?? 5)
  const [comment, setComment] = useState(feedback?.comment ?? '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)

  async function submit(e) {
    e.preventDefault()
    setSaving(true)
    setError(null)
    const err = await onSave({ rpe, comment: comment.trim() || null })
    setSaving(false)
    if (err) setError(err)
    else setOpen(false)            // enregistré : on referme le formulaire
  }

  // Retour déjà donné, formulaire fermé : on l'affiche avec un bouton pour le corriger
  if (feedback && !open) {
    return (
      <div className="feedback">
        <p><strong>Ton retour :</strong> effort {feedback.rpe}/10</p>
        {feedback.comment && <p className="muted">{feedback.comment}</p>}
        <button type="button" className="ghost" onClick={() => setOpen(true)}>Modifier mon retour</button>
      </div>
    )
  }

  // Pas encore de retour, formulaire fermé
  if (!open) {
    return (
      <div className="feedback">
        <button type="button" onClick={() => setOpen(true)}>Donner mon retour</button>
      </div>
    )
  }

  // Formulaire ouvert
  return (
    <form className="feedback" onSubmit={submit}>
      <label>
        Effort ressenti : <strong>{rpe}/10</strong>
        <input type="range" min="1" max="10" step="1"
               value={rpe} onChange={(e) => setRpe(Number(e.target.value))} />
      </label>
      <textarea placeholder="Comment s'est passée la séance ? (facultatif)"
                value={comment} onChange={(e) => setComment(e.target.value)} />
      {error && <p className="error">{error}</p>}
      <div className="row">
        <button disabled={saving}>{saving ? 'Envoi…' : 'Envoyer'}</button>
        <button type="button" className="ghost" onClick={() => setOpen(false)}>Annuler</button>
      </div>
    </form>
  )
}