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
    // L'athlète peut masquer la barre ; son choix est mémorisé sur son appareil
    const [hidden, setHidden] = useState(() => {
        try { return localStorage.getItem('notifHidden') === '1' } catch { return false }
    })



    // Au départ, on regarde si l'appareil a déjà un abonnement
    useEffect(() => {
        if (!supported) return
        navigator.serviceWorker.ready
            .then((reg) => reg.pushManager.getSubscription())
            .then((sub) => setSubscribed(!!sub))
    }, [supported])

    function hide() {
        setHidden(true)
        try { localStorage.setItem('notifHidden', '1') } catch { /* stockage indisponible */ }
    }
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


    if (!supported) {
        if (hidden) return null
        return (
            <p className="notif-line muted">
                Notifications : sur iPhone, installe d'abord l'appli sur l'écran d'accueil.
            </p>
        )
    }

    // Déjà activées : une seule petite ligne
    if (subscribed) {
        return (
            <p className="notif-line muted">
                🔔 Notifications activées ·{' '}
                <button type="button" className="link" onClick={disable} disabled={busy}>désactiver</button>
                {error && <span className="error"> {error}</span>}
            </p>
        )
    }

    // Pas encore activées, et l'athlète n'a pas masqué la barre
    if (hidden) return null
    return (
        <div className="notif-bar">
            <span>🔔 Être prévenu quand ta semaine est publiée</span>
            <button type="button" onClick={enable} disabled={busy}>{busy ? '…' : 'Activer'}</button>
            <button type="button" className="ghost" aria-label="Masquer" onClick={hide}>✕</button>
            {error && <p className="error">{error}</p>}
        </div>
    )
}