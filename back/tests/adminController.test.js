'use strict'

jest.mock('../models/userModel', () => ({ findUserById: jest.fn(), findUsers: jest.fn(), recordActivity: jest.fn() }))
jest.mock('../models/analysisModel', () => ({ findAnalysisEventsByUser: jest.fn() }))
jest.mock('../models/aiUsageModel', () => ({ getUsage: jest.fn() }))
jest.mock('../models/resourceModel', () => ({ findCourses: jest.fn(), createCourse: jest.fn(), updateCourse: jest.fn(), retireCourse: jest.fn() }))

const request = require('supertest')
const jwt = require('jsonwebtoken')
const app = require('../app')
const users = require('../models/userModel')
const analyses = require('../models/analysisModel')
const aiUsage = require('../models/aiUsageModel')
const resources = require('../models/resourceModel')

const adminId = '11111111-1111-4111-8111-111111111111'
const targetId = '22222222-2222-4222-8222-222222222222'
const course = {
    title: ' Perspective ', category: 'perspective', order_index: 1,
    content: { level: 'Débutant', lesson: 'Construire un cube', exercise: 'Dessiner un cube' }
}
const endpoints = [
    ['get', '/access'], ['get', '/users'], ['get', `/users/${targetId}/analyses`],
    ['get', '/ai/status'], ['get', '/courses'], ['post', '/courses'],
    ['patch', `/courses/${targetId}`], ['delete', `/courses/${targetId}`]
]
let token

beforeEach(() => {
    jest.resetAllMocks()
    process.env.JWT_SECRET = 'secret-exclusivement-pour-les-tests'
    token = jwt.sign({ id: adminId, tokenVersion: 1 }, process.env.JWT_SECRET)
    users.findUserById.mockResolvedValue({ id: adminId, role: 'admin', token_version: 1 })
    jest.spyOn(console, 'error').mockImplementation(() => {})
})

afterEach(() => jest.restoreAllMocks())

function auth(req) {
    return req.set('Authorization', `Bearer ${token}`)
}

test.each(endpoints)('refuse sans session : %s %s', async (method, path) => {
    await request(app)[method](`/api/v1/admin${path}`).expect(401)
    expect(users.findUsers).not.toHaveBeenCalled()
    expect(analyses.findAnalysisEventsByUser).not.toHaveBeenCalled()
    expect(resources.createCourse).not.toHaveBeenCalled()
    expect(resources.findCourses).not.toHaveBeenCalled()
})

test.each(endpoints)('refuse un membre sans rôle admin : %s %s', async (method, path) => {
    users.findUserById.mockResolvedValue({ id: adminId, role: 'member', token_version: 1 })
    const response = await auth(request(app)[method](`/api/v1/admin${path}`)).send(course)
    expect(response.status).toBe(403)
    expect(users.findUsers).not.toHaveBeenCalled()
    expect(analyses.findAnalysisEventsByUser).not.toHaveBeenCalled()
    expect(resources.createCourse).not.toHaveBeenCalled()
    expect(resources.findCourses).not.toHaveBeenCalled()
})

test('autorise un administrateur et retourne la liste sans cache partagé', async () => {
    await auth(request(app).get('/api/v1/admin/access')).expect(200)
    const list = [{ id: targetId, username: 'artiste', role: 'member' }]
    users.findUsers.mockResolvedValue(list)
    const response = await auth(request(app).get('/api/v1/admin/users')).expect(200)
    expect(response.body).toEqual({ users: list, page: 1, pageSize: 20, hasNext: false })
    expect(response.headers['cache-control']).toBe('private, no-store')
})

test('ne présente pas un quota IA inconnu comme disponible', async () => {
    aiUsage.getUsage.mockResolvedValue({ checked_at: '2026-11-26T12:00:00Z', tracking_since: null,
        daily: 0, monthly: 0, requests: 0, failed: 0, rate_limited: 0, measured: 0, input_tokens: 0, output_tokens: 0, total_tokens: 0 })
    const response = await auth(request(app).get('/api/v1/admin/ai/status')).expect(200)
    expect(response.body).toMatchObject({ quotaAvailable: false, quota: null, trackingSince: null,
        usage: { daily: 0, monthly: 0, requests: 0, totalTokens: 0, measured: 0 } })
    expect(response.headers['cache-control']).toBe('private, no-store')
})

test('retourne la consommation réelle sans exposer la clé API', async () => {
    jest.replaceProperty(process, 'env', { ...process.env, GEMINI_API_KEY: 'cle-privee' })
    aiUsage.getUsage.mockResolvedValue({ checked_at: '2026-11-26T12:00:00Z', tracking_since: '2026-11-25T12:00:00Z',
        daily: 3, monthly: 8, requests: 8, failed: 2, rate_limited: 1, measured: 6, input_tokens: 120, output_tokens: 30, total_tokens: 180 })
    const response = await auth(request(app).get('/api/v1/admin/ai/status')).expect(200)
    expect(response.body).toMatchObject({ configured: true, model: 'gemini-3-flash-preview',
        usage: { daily: 3, monthly: 8, requests: 8, failed: 2, rateLimited: 1, measured: 6, inputTokens: 120, outputTokens: 30, totalTokens: 180 } })
    expect(JSON.stringify(response.body)).not.toContain('cle-privee')
})

test('renvoie une erreur sans faux compteurs si le suivi est indisponible', async () => {
    aiUsage.getUsage.mockRejectedValue(new Error('secret SQL'))
    const response = await auth(request(app).get('/api/v1/admin/ai/status')).expect(500)
    expect(response.body).not.toHaveProperty('usage')
    expect(JSON.stringify(response.body)).not.toContain('secret SQL')
})

test.each([{ events: [] }, { events: [{ created_at: new Date('2026-11-01T12:00:00Z') }] }])('retourne uniquement le total et les dates des analyses : %j', async ({ events }) => {
    users.findUserById.mockImplementation(async id => ({ id, role: 'admin', token_version: 1 }))
    analyses.findAnalysisEventsByUser.mockResolvedValue(events)
    const response = await auth(request(app).get(`/api/v1/admin/users/${targetId}/analyses`)).expect(200)
    expect(response.body).toEqual({ total: events.length, dates: events.map(event => event.created_at.toISOString()) })
    expect(analyses.findAnalysisEventsByUser).toHaveBeenCalledWith(targetId)
    expect(response.headers['cache-control']).toBe('private, no-store')
})

test('refuse un UUID invalide avant de chercher les analyses', async () => {
    const response = await auth(request(app).get('/api/v1/admin/users/invalide/analyses')).expect(422)
    expect(response.body.invalidParams[0].path).toBe('id')
    expect(users.findUserById).toHaveBeenCalledTimes(1)
    expect(analyses.findAnalysisEventsByUser).not.toHaveBeenCalled()
})

test('retourne 404 pour les analyses d’un utilisateur absent', async () => {
    users.findUserById.mockResolvedValueOnce({ id: adminId, role: 'admin', token_version: 1 }).mockResolvedValueOnce(null)
    await auth(request(app).get(`/api/v1/admin/users/${targetId}/analyses`)).expect(404)
    expect(analyses.findAnalysisEventsByUser).not.toHaveBeenCalled()
})

test('transmet le filtre de catégorie à la liste admin', async () => {
    resources.findCourses.mockResolvedValue([])
    const response = await auth(request(app).get('/api/v1/admin/courses?category=perspective')).expect(200)
    expect(response.body).toEqual({ courses: [] })
    expect(resources.findCourses).toHaveBeenCalledWith('perspective', true)
})

test('crée un cours après normalisation et applique les listes par défaut', async () => {
    resources.createCourse.mockResolvedValue({ id: targetId, ...course })
    const response = await auth(request(app).post('/api/v1/admin/courses')).send(course).expect(201)
    expect(response.body.course.id).toBe(targetId)
    expect(resources.createCourse).toHaveBeenCalledWith({
        ...course, title: 'Perspective', content: { ...course.content, objectives: [], commonMistakes: [] }
    })
})

test.each([
    { title: '' }, { category: 'inconnue' }, { order_index: 0 },
    { order_index: 1.5 }, { order_index: 2147483648 },
    { content: { level: 'Débutant' } }, { is_active: false }
])('refuse un cours invalide sans écriture : %j', async change => {
    const response = await auth(request(app).post('/api/v1/admin/courses')).send({ ...course, ...change }).expect(422)
    expect(response.body.invalidParams.length).toBeGreaterThan(0)
    expect(resources.createCourse).not.toHaveBeenCalled()
})

test('signale un ordre déjà utilisé dans la catégorie', async () => {
    resources.createCourse.mockRejectedValue({ code: '23505', constraint: 'resources_category_order_unique' })
    const response = await auth(request(app).post('/api/v1/admin/courses')).send(course).expect(409)
    expect(response.body.invalidParams[0].path).toBe('order_index')
})

test.each(['users', 'analyses', 'courses'])('masque une panne du modèle admin : %s', async kind => {
    const failure = new Error('secret de connexion')
    let req
    if (kind === 'users') {
        users.findUsers.mockRejectedValue(failure)
        req = request(app).get('/api/v1/admin/users')
    } else if (kind === 'analyses') {
        analyses.findAnalysisEventsByUser.mockRejectedValue(failure)
        req = request(app).get(`/api/v1/admin/users/${targetId}/analyses`)
    } else {
        resources.createCourse.mockRejectedValue(failure)
        req = request(app).post('/api/v1/admin/courses').send(course)
    }
    const response = await auth(req).expect(500)
    expect(response.body).toMatchObject({ statut: 500, invalidParams: [] })
    expect(JSON.stringify(response.body)).not.toContain('secret de connexion')
})

test('transmet uniquement les champs d’une modification partielle', async () => {
    resources.updateCourse.mockResolvedValue({ ...course, id: targetId, title: 'Nouveau titre' })
    await auth(request(app).patch(`/api/v1/admin/courses/${targetId}`)).send({ title: ' Nouveau titre ' }).expect(200)
    expect(resources.updateCourse).toHaveBeenCalledWith(targetId, { title: 'Nouveau titre' })
})

test.each([{}, { role: 'admin' }, { content: {} }, { content: { lesson: '' } }])('refuse une modification invalide : %j', async input => {
    await auth(request(app).patch(`/api/v1/admin/courses/${targetId}`)).send(input).expect(422)
    expect(resources.updateCourse).not.toHaveBeenCalled()
})

test('retire logiquement le cours et répond sans contenu', async () => {
    resources.retireCourse.mockResolvedValue({ id: targetId })
    const response = await auth(request(app).delete(`/api/v1/admin/courses/${targetId}`)).expect(204)
    expect(response.text).toBe('')
    expect(resources.retireCourse).toHaveBeenCalledWith(targetId)
})

test.each(['patch', 'delete'])('retourne 404 pour un cours absent : %s', async method => {
    const req = auth(request(app)[method](`/api/v1/admin/courses/${targetId}`))
    if (method === 'patch') req.send({ title: 'Titre' })
    await req.expect(404)
})

test('limite la page et ne publie pas les données privées du modèle', async () => {
    users.findUsers.mockResolvedValue(Array.from({ length: 3 }, (_, i) => ({ id: String(i) })))
    const response = await auth(request(app).get('/api/v1/admin/users?page=2&pageSize=2')).expect(200)
    expect(response.body).toMatchObject({ users: [{ id: '0' }, { id: '1' }], hasNext: true, page: 2, pageSize: 2 })
    expect(users.findUsers).toHaveBeenCalledWith(3, 2)
})

test.each(['page=0', 'page=1.5', 'pageSize=101', 'pageSize=invalide'])('refuse une pagination invalide : %s', async query => {
    await auth(request(app).get(`/api/v1/admin/users?${query}`)).expect(422)
    expect(users.findUsers).not.toHaveBeenCalled()
})
