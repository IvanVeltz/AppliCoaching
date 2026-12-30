import { useEffect, useState } from 'react'
import { supabase } from './supabaseClient'

// La clé publique est fournie en texte ; le navigateur la veut en octets
function urlBase64ToUint8Array(base64) {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4)
  const raw = atob((base64 + padding).replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(raw, (c) => c.charCodeAt(0))
}

export default function NotificationButton() {
  // Ce navigateur sait-il recevoir des notifications ? (sur iPhone : seulement si l'appli est installée)
  const supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window

  const [subscribed, setSubscribed] = useState(false)   // cet appareil est-il déjà abonné ?
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  // Au départ, on regarde si l'appareil a déjà un abonnement
  useEffect(() => {
    if (!supported) return
    navigator.serviceWorker.ready
      .then((reg) => reg.pushManager.getSubscription())
      .then((sub) => setSubscribed(!!sub))
  }, [supported])

  async function enable() {
    setBusy(true)
    setError(null)
    try {
      // Le navigateur demande l'autorisation à l'athlète
      const permission = await Notification.requestPermission()
      if (permission !== 'granted') {
        setError('Notifications refusées. Tu peux les réautoriser dans les réglages du navigateur.')
        return
      }
      // On crée l'abonnement de cet appareil
      const reg = await navigator.serviceWorker.ready
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(import.meta.env.VITE_VAPID_PUBLIC_KEY),
      })
      // Et on l'enregistre dans la base (user_id se remplit tout seul avec auth.uid())
      const { endpoint, keys } = sub.toJSON()
      const { error } = await supabase
        .from('push_subscriptions')
        .upsert({ endpoint, p256dh: keys.p256dh, auth: keys.auth }, { onConflict: 'endpoint' })
      if (error) throw error
      setSubscribed(true)
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  async function disable() {
    setBusy(true)
    setError(null)
    try {
      const reg = await navigator.serviceWorker.ready
      const sub = await reg.pushManager.getSubscription()
      if (sub) {
        await supabase.from('push_subscriptions').delete().eq('endpoint', sub.endpoint)
        await sub.unsubscribe()
      }
      setSubscribed(false)
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  // Navigateur non compatible : on explique quoi faire
  if (!supported) {
    return (
      <p className="muted">
        Pour recevoir les notifications sur iPhone, installe d'abord l'appli sur l'écran d'accueil
        (Partager → Sur l'écran d'accueil), puis ouvre-la depuis l'icône.
      </p>
    )
  }

  return (
    <div className="card">
      {subscribed ? (
        <>
          <p>🔔 Notifications activées sur cet appareil.</p>
          <button type="button" className="ghost" onClick={disable} disabled={busy}>Désactiver</button>
        </>
      ) : (
        <>
          <p>Reçois une notification quand ton coach publie ta semaine.</p>
          <button type="button" onClick={enable} disabled={busy}>
            {busy ? '…' : 'Activer les notifications'}
          </button>
        </>
      )}
      {error && <p className="error">{error}</p>}
    </div>
  )
}