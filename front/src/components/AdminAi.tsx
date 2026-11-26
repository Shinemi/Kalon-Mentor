import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { getAdminAiStatus } from '../services/AdminService'
import type { AdminAiStatus } from '../services/AdminService'

const AdminAi = () => {
    const [status, setStatus] = useState<AdminAiStatus | null>(null)
    const [error, setError] = useState('')
    const [revision, setRevision] = useState(0)
    const navigate = useNavigate()

    const refresh = () => {
        setStatus(null)
        setError('')
        setRevision(value => value + 1)
    }

    useEffect(() => {
        const controller = new AbortController()

        const loadStatus = async () => {
            try {
                const data = await getAdminAiStatus(controller.signal)
                if (controller.signal.aborted) return

                if (!data) {
                    navigate('/login', { replace: true })
                    return
                }

                setStatus(data)
            } catch (error) {
                if (controller.signal.aborted) return

                setError(error instanceof Error ? error.message : 'Impossible de charger les données IA.')
            }
        }

        loadStatus()
        return () => controller.abort()
    }, [navigate, revision])

    if (error) return <><p role="alert">{error}</p><button type="button" className="button-primary" onClick={refresh}>Réessayer</button></>
    if (!status) return <p role="status">Chargement des données IA…</p>

    return (
        <div className="admin-ai">
            <p>État relevé le {new Date(status.checkedAt).toLocaleString('fr-FR', { timeZone: 'Europe/Paris' })} (heure de Paris).</p>
            <button type="button" className="button-primary" onClick={refresh}>Actualiser les données IA</button>
            <dl>
                <dt>Configuration Gemini</dt>
                <dd>{status.configured ? 'Clé API configurée' : 'Clé API absente'} — {status.model}</dd>
                <dt>Appels Gemini aujourd’hui</dt>
                <dd>{status.usage.daily}</dd>
                <dt>Appels Gemini ce mois-ci</dt>
                <dd>{status.usage.monthly}</dd>
                <dt>Appels enregistrés depuis le début du suivi</dt>
                <dd>{status.usage.requests}, dont {status.usage.failed} en échec et {status.usage.rateLimited} refusés avec un statut 429.</dd>
                <dt>Tokens d’entrée / de sortie / total</dt>
                <dd>{status.usage.measured ? `${status.usage.inputTokens} / ${status.usage.outputTokens} / ${status.usage.totalTokens}` : 'Aucune mesure de tokens disponible.'}</dd>
                <dt>Couverture des mesures de tokens</dt>
                <dd>{status.usage.measured} / {status.usage.requests} appels. Le total inclut les tokens supplémentaires signalés par Gemini, dont ceux de réflexion.</dd>
                <dt>Quota du projet Gemini</dt>
                <dd>{status.message} <a href="https://aistudio.google.com/rate-limit" target="_blank" rel="noopener noreferrer">Voir les quotas Gemini</a></dd>
            </dl>
            <p>{status.trackingSince ? `Premier appel enregistré le ${new Date(status.trackingSince).toLocaleString('fr-FR', { timeZone: 'Europe/Paris' })}.` : 'Aucun appel enregistré depuis l’activation du suivi.'} Les périodes suivent l’heure de Paris. Les appels sont comptés à leur fin, y compris les échecs.</p>
            <p>Ce suivi couvre les appels enregistrés par cette application depuis son activation. Les appels anciens ou provenant d’autres applications du projet Google ne sont pas inclus. Les tokens absents des réponses ne sont pas estimés. Les coûts facturés et quotas restants ne sont pas connectés. La présence de la clé ne vérifie pas sa validité.</p>
        </div>
    )
}

export default AdminAi
