import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, expect, it, vi } from 'vitest'
import Gallery from '../src/pages/Gallery'
import { deleteAnalysis, getHistory } from '../src/services/MentorService'
import type { SavedAnalysis } from '../src/services/MentorService'

vi.mock('../src/services/MentorService', () => ({ getHistory: vi.fn(), deleteAnalysis: vi.fn() }))

const analyses: SavedAnalysis[] = [
    { id: 'premier', imageUrl: 'data:image/webp;base64,aW1hZ2U=', feedback: { resume: 'Travaillez les ombres' }, createdAt: '2026-11-20T12:00:00Z' },
    { id: 'second', imageUrl: '', feedback: {}, createdAt: '2026-11-21T12:00:00Z' }
]

beforeEach(() => {
    vi.mocked(getHistory).mockReset()
    vi.mocked(deleteAnalysis).mockReset()
    vi.mocked(getHistory).mockResolvedValue({ corrections: analyses, maxCorrections: 10 })
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    vi.spyOn(window, 'confirm').mockReturnValue(true)
})

function page() {
    return render(
        <MemoryRouter initialEntries={['/gallery']}>
            <Routes>
                <Route path="/gallery" element={<Gallery />} />
                <Route path="/login" element={<h1>Connexion</h1>} />
            </Routes>
        </MemoryRouter>
    )
}

it('affiche le chargement puis les dessins, leurs résumés et le compteur', async () => {
    page()
    expect(screen.getByRole('status')).toHaveTextContent('Chargement de votre historique…')
    expect(await screen.findByText('2 / 10 analyses sauvegardées')).toBeInTheDocument()
    expect(screen.queryByText('Chargement de votre historique…')).not.toBeInTheDocument()
    expect(screen.getByText('Travaillez les ombres')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Dessin analysé le 20/11/2026' })).toHaveAttribute('src', analyses[0].imageUrl)
    expect(screen.getByText('Le dessin n’est plus disponible. Vous pouvez réessayer de supprimer cette analyse.')).toBeInTheDocument()
    expect(screen.getByText('Retrouvez le retour de votre mentor sur ce dessin.')).toBeInTheDocument()
})

it('propose de lancer une analyse quand la galerie est vide', async () => {
    vi.mocked(getHistory).mockResolvedValue({ corrections: [], maxCorrections: 10 })
    page()
    expect(await screen.findByRole('heading', { name: 'Votre carnet attend ses premiers dessins' })).toBeInTheDocument()
    expect(screen.getByText('0 / 10 analyses sauvegardées')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Analyser un dessin' })).toHaveAttribute('href', '/mentorship')
})

it('ouvre le détail de l’analyse puis revient à la liste avec le focus sur le titre', async () => {
    page()
    fireEvent.click((await screen.findAllByRole('button', { name: 'Voir l’analyse' }))[0])
    const heading = screen.getByRole('heading', { name: 'Votre analyse sauvegardée' })
    expect(heading).toHaveFocus()
    expect(screen.getByRole('heading', { name: 'Le regard de votre mentor' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Votre dessin analysé' })).toHaveAttribute('src', analyses[0].imageUrl)
    expect(screen.getByText('Travaillez les ombres')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Retour à l’historique' }))
    expect(screen.getByRole('heading', { name: 'Mon historique' })).toHaveFocus()
    expect(screen.getAllByRole('button', { name: 'Voir l’analyse' })).toHaveLength(2)
    expect(getHistory).toHaveBeenCalledTimes(1)
})

it('conserve l’analyse si la suppression est annulée', async () => {
    vi.mocked(window.confirm).mockReturnValue(false)
    page()
    fireEvent.click((await screen.findAllByRole('button', { name: 'Supprimer' }))[0])
    expect(window.confirm).toHaveBeenCalledWith('Supprimer définitivement cette analyse et son dessin ?')
    expect(deleteAnalysis).not.toHaveBeenCalled()
    expect(screen.getByText('2 / 10 analyses sauvegardées')).toBeInTheDocument()
})

it('verrouille les suppressions en cours puis retire seulement l’analyse supprimée', async () => {
    let finish!: (deleted: boolean) => void
    vi.mocked(deleteAnalysis).mockReturnValue(new Promise(resolve => { finish = resolve }))
    page()
    fireEvent.click((await screen.findAllByRole('button', { name: 'Supprimer' }))[0])
    expect(deleteAnalysis).toHaveBeenCalledExactlyOnceWith('premier')
    expect(screen.getByRole('button', { name: 'Suppression…' })).toBeDisabled()
    const otherButton = screen.getByRole('button', { name: 'Supprimer' })
    expect(otherButton).toBeDisabled()
    fireEvent.click(otherButton)
    expect(deleteAnalysis).toHaveBeenCalledTimes(1)
    expect(screen.getByText('Travaillez les ombres')).toBeInTheDocument()
    await act(async () => finish(true))
    expect(screen.getByRole('status')).toHaveTextContent('L’analyse a été supprimée. Une place a été libérée.')
    expect(screen.getByText('1 / 10 analyses sauvegardées')).toBeInTheDocument()
    expect(screen.queryByText('Travaillez les ombres')).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Analyse du 21/11/2026' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Supprimer' })).toBeEnabled()
    expect(screen.getByRole('heading', { name: 'Mon historique' })).toHaveFocus()
})

it('affiche la galerie vide après la suppression du dernier dessin', async () => {
    vi.mocked(getHistory).mockResolvedValue({ corrections: [analyses[0]], maxCorrections: 10 })
    vi.mocked(deleteAnalysis).mockResolvedValue(true)
    page()
    fireEvent.click(await screen.findByRole('button', { name: 'Supprimer' }))
    expect(await screen.findByRole('heading', { name: 'Votre carnet attend ses premiers dessins' })).toBeInTheDocument()
    expect(screen.getByText('0 / 10 analyses sauvegardées')).toBeInTheDocument()
})

it('conserve le dessin après un échec de suppression et permet de réessayer', async () => {
    vi.mocked(deleteAnalysis).mockRejectedValueOnce(new Error('Impossible de supprimer cette analyse.')).mockResolvedValueOnce(true)
    page()
    fireEvent.click((await screen.findAllByRole('button', { name: 'Supprimer' }))[0])
    expect(await screen.findByRole('alert')).toHaveTextContent('Impossible de supprimer cette analyse.')
    expect(screen.getByText('2 / 10 analyses sauvegardées')).toBeInTheDocument()
    const card = screen.getByText('Travaillez les ombres').closest('article')!
    fireEvent.click(within(card).getByRole('button', { name: 'Supprimer' }))
    await screen.findByText('1 / 10 analyses sauvegardées')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(deleteAnalysis).toHaveBeenNthCalledWith(2, 'premier')
})

it('affiche une erreur de chargement sans présenter une fausse galerie vide', async () => {
    vi.mocked(getHistory).mockRejectedValue(new Error('Impossible de charger votre historique.'))
    page()
    expect(await screen.findByRole('alert')).toHaveTextContent('Impossible de charger votre historique.')
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    expect(screen.queryByText('Votre carnet attend ses premiers dessins')).not.toBeInTheDocument()
})

it('redirige vers la connexion si la session est absente au chargement', async () => {
    vi.mocked(getHistory).mockResolvedValue(null)
    page()
    expect(await screen.findByRole('heading', { name: 'Connexion' })).toBeInTheDocument()
})

it('redirige vers la connexion si la session expire lors de la suppression', async () => {
    vi.mocked(deleteAnalysis).mockResolvedValue(false)
    page()
    fireEvent.click((await screen.findAllByRole('button', { name: 'Supprimer' }))[0])
    expect(await screen.findByRole('heading', { name: 'Connexion' })).toBeInTheDocument()
})

it('annule le chargement lorsque la page est quittée et ignore son rejet tardif', async () => {
    let reject!: (error: Error) => void
    vi.mocked(getHistory).mockReturnValue(new Promise((_, fail) => { reject = fail }))
    const view = page()
    await waitFor(() => expect(getHistory).toHaveBeenCalledTimes(1))
    const signal = vi.mocked(getHistory).mock.calls[0][0]!
    expect(signal.aborted).toBe(false)
    view.unmount()
    expect(signal.aborted).toBe(true)
    await act(async () => reject(new Error('Requête annulée')))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})
