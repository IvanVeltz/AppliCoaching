import { TYPES, today, dateParts } from './constants'
import { describeBlocks } from './paces'
import FeedbackForm from './FeedbackForm'
import { TYPE_ICONS } from './constants'

export default function SessionCard({ session: s, showAthlete, onDelete, onEdit, feedback, onFeedback }) {
  const { weekday, day, month } = dateParts(s.date)
  const isToday = s.date === today()

  return (
    <li className={`session ${isToday ? 'session--today' : ''}`}>
      <div className="session__date">
        <span>{weekday}</span>
        <strong>{day}</strong>
        <span>{month}</span>
      </div>

      <div className="session__body">
        <div className="session__meta">
          <span className="tag">{TYPES[s.type]}</span>
          {isToday && <span className="tag tag--accent">Aujourd'hui</span>}
          {showAthlete && <span className="muted">{s.athletes?.name}</span>}
        </div>
        {/* L'icône du type s'ajoute devant le titre, sauf si tu as déjà mis un emoji au début du titre */}
        <div className="session__title">
          {!/^\p{Extended_Pictographic}/u.test(s.title) && `${TYPE_ICONS[s.type]} `}
          {s.title}
        </div>
        {s.blocks?.length > 0 && (
          <ul className="session__blocks">
            {describeBlocks(s.blocks, s.athletes?.paces).map((line, i) => <li key={i}>{line}</li>)}
          </ul>
        )}
      </div>

      {s.distance_km > 0 && (
        <div className="session__km">
          <strong>{s.distance_km}</strong>
          <span>km</span>
        </div>
      )}

      {/* La description sort de la colonne du milieu : elle occupe toute la largeur */}
      {s.details && <p className="session__details">{s.details}</p>}
      {/* Côté athlète seulement (onFeedback n'existe pas côté coach), et une fois la séance arrivée */}
      {onFeedback && s.date <= today() && (
        <FeedbackForm feedback={feedback} onSave={(values) => onFeedback(s, values)} />
      )}
      {/* Côté coach : le retour de l'athlète, en lecture seule */}
      {!onFeedback && feedback && (
        <div className="feedback feedback--read">
          <p><strong>Retour de l'athlète :</strong> effort {feedback.rpe}/10</p>
          {feedback.comment && <p>{feedback.comment}</p>}
        </div>
      )}
      {(onEdit || onDelete) && (
        <div className="session__actions">
          {onEdit && <button className="ghost" onClick={() => onEdit(s)}>Modifier</button>}
          {onDelete && <button className="ghost" onClick={() => onDelete(s.id)}>Supprimer</button>}
        </div>
      )}
    </li>
  )
}