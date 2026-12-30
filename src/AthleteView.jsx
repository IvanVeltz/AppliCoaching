import { useEffect, useState } from 'react'
import { supabase } from './supabaseClient'
import WeekView from './WeekView'
import NotificationButton from './NotificationButton'

export default function AthleteView() {
  const [sessions, setSessions] = useState([])
  const [error, setError] = useState(null)
  const [feedbacks, setFeedbacks] = useState({})   // les retours, rangés par id de séance

  useEffect(() => {
    supabase.from('sessions').select('*, athletes(paces)').order('date')
      .then(({ data, error }) => {
        if (error) setError(error.message)
        else setSessions(data)
      })
    supabase.from('feedbacks').select('*').then(({ data, error }) => {
      if (error) return setError(error.message)
      setFeedbacks(Object.fromEntries((data ?? []).map((f) => [f.session_id, f])))
    })
  }, [])

  // Crée le retour, ou le remplace s'il existe déjà (une seule ligne par séance).
  // Renvoie un message d'erreur, ou null si tout va bien.
  async function saveFeedback(session, { rpe, comment }) {
    const { data, error } = await supabase
      .from('feedbacks')
      .upsert(
        {
          session_id: session.id, athlete_id: session.athlete_id, rpe, comment,
          updated_at: new Date().toISOString()
        },
        { onConflict: 'session_id' }
      )
      .select()
      .single()
    if (error) return error.message
    setFeedbacks((f) => ({ ...f, [session.id]: data }))
    return null
  }

  return (

    <>
      {error && <p className="error">{error}</p>}
      <NotificationButton />
      <WeekView sessions={sessions} feedbacks={feedbacks} onFeedback={saveFeedback} />

      {error && <p className="error">{error}</p>}
      <WeekView sessions={sessions} feedbacks={feedbacks} onFeedback={saveFeedback} />
    </>
  )
}