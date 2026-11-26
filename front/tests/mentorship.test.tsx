import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, expect, it, vi } from 'vitest'
import Mentorship from '../src/pages/Mentorship'
import { analyseImage } from '../src/services/MentorService'

vi.mock('../src/services/MentorService', () => ({ analyseImage: vi.fn(), saveAnalysis: vi.fn() }))

const image = new File(['dessin'], 'dessin.png', { type: 'image/png' })

beforeEach(() => {
    vi.mocked(analyseImage).mockReset()
})

function page() {
    render(<MemoryRouter initialEntries={[{ pathname: '/mentorship', state: { image } }]}><Mentorship /></MemoryRouter>)
}

it('exige l’attestation, permet de la retirer et la réinitialise pour un autre dessin', async () => {
    page()
    const checkbox = screen.getByRole('checkbox', { name: 'Je certifie être l’auteur du dessin envoyé.' })
    const button = screen.getByRole('button', { name: 'Analyser mon dessin' })
    await screen.findByAltText('Aperçu de votre dessin')
    expect(checkbox).not.toBeChecked()
    expect(button).toBeDisabled()
    fireEvent.click(button)
    expect(analyseImage).not.toHaveBeenCalled()
    fireEvent.click(checkbox)
    expect(button).toBeEnabled()
    fireEvent.click(checkbox)
    expect(button).toBeDisabled()
    fireEvent.click(checkbox)
    fireEvent.change(screen.getByLabelText('Choisir un dessin'), {
        target: { files: [new File(['autre'], 'autre.png', { type: 'image/png' })] }
    })
    expect(checkbox).not.toBeChecked()
    expect(button).toBeDisabled()
    await screen.findByAltText('Aperçu de votre dessin')
    fireEvent.click(checkbox)
    fireEvent.click(screen.getByRole('button', { name: 'Retirer le dessin' }))
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Choisir un dessin'), { target: { files: [image] } })
    expect(screen.getByRole('checkbox')).not.toBeChecked()
})

it('transmet l’attestation et verrouille la case pendant l’analyse', async () => {
    vi.mocked(analyseImage).mockReturnValue(new Promise(() => {}))
    page()
    await screen.findByAltText('Aperçu de votre dessin')
    const checkbox = screen.getByRole('checkbox')
    fireEvent.click(checkbox)
    fireEvent.click(screen.getByRole('button', { name: 'Analyser mon dessin' }))
    await waitFor(() => expect(analyseImage).toHaveBeenCalledWith(image, true))
    expect(checkbox).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Analyse en cours…' })).toBeDisabled()
})
