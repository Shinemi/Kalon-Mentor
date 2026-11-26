import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, expect, it, vi } from 'vitest'
import AdminAi from '../src/components/AdminAi'
import { getAdminAiStatus } from '../src/services/AdminService'
import type { AdminAiStatus } from '../src/services/AdminService'

vi.mock('../src/services/AdminService', () => ({ getAdminAiStatus: vi.fn() }))

const status: AdminAiStatus = {
    quotaAvailable: false, quota: null, message: 'Consultez Google AI Studio.',
    configured: true, model: 'gemini-3-flash-preview', checkedAt: '2026-11-26T12:00:00Z', trackingSince: '2026-11-25T12:00:00Z',
    usage: { daily: 3, monthly: 8, requests: 8, failed: 2, rateLimited: 1, measured: 6, inputTokens: 120, outputTokens: 30, totalTokens: 180 }
}

beforeEach(() => {
    vi.mocked(getAdminAiStatus).mockReset().mockResolvedValue(status)
})

function page() {
    render(<MemoryRouter><Routes>
        <Route path="/" element={<AdminAi />} />
        <Route path="/login" element={<h1>Connexion</h1>} />
    </Routes></MemoryRouter>)
}

function value(label: string) {
    return screen.getByText(label, { selector: 'dt' }).nextElementSibling as HTMLElement
}

it('affiche la consommation et la couverture mesurées sans inventer un quota restant', async () => {
    page()
    expect(screen.getByRole('status')).toHaveTextContent('Chargement des données IA…')
    await screen.findByText('Appels Gemini aujourd’hui')
    expect(value('Appels Gemini aujourd’hui')).toHaveTextContent('3')
    expect(value('Appels Gemini ce mois-ci')).toHaveTextContent('8')
    expect(value('Tokens d’entrée / de sortie / total')).toHaveTextContent('120 / 30 / 180')
    expect(value('Couverture des mesures de tokens')).toHaveTextContent('6 / 8 appels')
    expect(value('Appels enregistrés depuis le début du suivi')).toHaveTextContent('8, dont 2 en échec et 1 refusés')
    expect(within(value('Quota du projet Gemini')).getByRole('link')).toHaveAttribute('href', 'https://aistudio.google.com/rate-limit')
    expect(screen.getByText(/Les coûts facturés et quotas restants ne sont pas connectés/)).toBeInTheDocument()
})

it('actualise les compteurs depuis le serveur', async () => {
    page()
    await screen.findByText('Appels Gemini aujourd’hui')
    vi.mocked(getAdminAiStatus).mockResolvedValue({ ...status, usage: { ...status.usage, daily: 4 } })
    fireEvent.click(screen.getByRole('button', { name: 'Actualiser les données IA' }))
    await screen.findByText('Appels Gemini aujourd’hui')
    expect(value('Appels Gemini aujourd’hui')).toHaveTextContent('4')
    expect(getAdminAiStatus).toHaveBeenCalledTimes(2)
})

it('distingue un suivi vide d’une consommation de tokens mesurée à zéro', async () => {
    vi.mocked(getAdminAiStatus).mockResolvedValue({ ...status, configured: false, trackingSince: null,
        usage: { daily: 0, monthly: 0, requests: 0, failed: 0, rateLimited: 0, measured: 0, inputTokens: 0, outputTokens: 0, totalTokens: 0 } })
    page()
    expect(await screen.findByText('Aucune mesure de tokens disponible.')).toBeInTheDocument()
    expect(value('Configuration Gemini')).toHaveTextContent('Clé API absente')
    expect(screen.getByText(/Aucun appel enregistré depuis l’activation du suivi/)).toBeInTheDocument()
})

it('permet de réessayer après une erreur sans afficher de faux zéros', async () => {
    vi.mocked(getAdminAiStatus).mockRejectedValueOnce(new Error('Suivi indisponible'))
    page()
    expect(await screen.findByRole('alert')).toHaveTextContent('Suivi indisponible')
    expect(screen.queryByText('Appels Gemini aujourd’hui')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    await screen.findByText('Appels Gemini aujourd’hui')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})

it('redirige vers la connexion quand la session a expiré', async () => {
    vi.mocked(getAdminAiStatus).mockResolvedValue(null)
    page()
    expect(await screen.findByRole('heading', { name: 'Connexion' })).toBeInTheDocument()
})
