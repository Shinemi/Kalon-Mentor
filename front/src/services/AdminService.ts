const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:3000/api/v1').replace(/\/$/, '')

export const checkAdminAccess = async (signal: AbortSignal): Promise<boolean> => {
    const token = sessionStorage.getItem('kalon-token')
    if (!token) return false

    const response = await fetch(`${API_URL}/admin/access`, {
        headers: { Authorization: `Bearer ${token}` },
        signal
    }).catch(() => {
        throw new Error('Impossible de joindre le serveur. Réessayez plus tard.')
    })

    if (response.status === 401) {
        sessionStorage.removeItem('kalon-token')
        return false
    }

    if (response.status === 403) {
        throw new Error('Accès réservé aux administrateurs.')
    }

    if (!response.ok) {
        throw new Error('Impossible de vérifier votre accès. Réessayez plus tard.')
    }

    return true
}

export type AdminUser = {
    id: string
    username: string
    email: string
    role: 'member' | 'admin'
    created_at: string
}

export type AdminUserPage = { users: AdminUser[]; page: number; pageSize: number; hasNext: boolean }

export const getAdminUsers = async (signal: AbortSignal, page = 1): Promise<AdminUserPage | null> => {
    const token = sessionStorage.getItem('kalon-token')
    if (!token) return null

    const response = await fetch(`${API_URL}/admin/users?page=${page}&pageSize=20`, {
        headers: { Authorization: `Bearer ${token}` },
        signal
    }).catch(() => {
        throw new Error('Impossible de joindre le serveur. Réessayez plus tard.')
    })

    if (response.status === 401) {
        sessionStorage.removeItem('kalon-token')
        return null
    }

    if (response.status === 403) {
        throw new Error('Accès réservé aux administrateurs.')
    }

    if (!response.ok) throw new Error('Impossible de charger les utilisateurs.')

    const data = await response.json().catch(() => null)
    if (!Array.isArray(data?.users)) throw new Error('La réponse du serveur est invalide.')

    return data
}

export type AdminAiStatus = {
    quotaAvailable: boolean
    quota: number | null
    message: string
    configured: boolean
    model: string
    checkedAt: string
    trackingSince: string | null
    usage: {
        daily: number; monthly: number; requests: number; failed: number; rateLimited: number;
        measured: number; inputTokens: number; outputTokens: number; totalTokens: number
    }
}

export const getAdminAiStatus = async (signal: AbortSignal): Promise<AdminAiStatus | null> => {
    const token = sessionStorage.getItem('kalon-token')
    if (!token) return null

    const response = await fetch(`${API_URL}/admin/ai/status`, {
        headers: { Authorization: `Bearer ${token}` },
        signal
    }).catch(() => {
        throw new Error('Impossible de joindre le serveur. Réessayez plus tard.')
    })

    if (response.status === 401) {
        sessionStorage.removeItem('kalon-token')
        return null
    }

    if (response.status === 403) {
        throw new Error('Accès réservé aux administrateurs.')
    }

    if (!response.ok) throw new Error('Impossible de charger les données IA.')

    const data = await response.json().catch(() => null)

    if (
        typeof data?.quotaAvailable !== 'boolean' ||
        typeof data?.message !== 'string' ||
        (data.quota !== null && typeof data.quota !== 'number') ||
        typeof data.configured !== 'boolean' ||
        typeof data.model !== 'string' ||
        typeof data.checkedAt !== 'string' || !Number.isFinite(Date.parse(data.checkedAt)) ||
        (data.trackingSince !== null && (typeof data.trackingSince !== 'string' || !Number.isFinite(Date.parse(data.trackingSince)))) ||
        ![data.usage?.daily, data.usage?.monthly, data.usage?.requests, data.usage?.failed, data.usage?.rateLimited,
            data.usage?.measured, data.usage?.inputTokens, data.usage?.outputTokens, data.usage?.totalTokens]
            .every(value => Number.isSafeInteger(value) && value >= 0)
    ) {
        throw new Error('La réponse du serveur est invalide.')
    }

    return data
}

export type UserAnalyses = {
    total: number
    dates: string[]
}

export const getUserAnalyses = async (
    userId: string,
    signal: AbortSignal
): Promise<UserAnalyses | null> => {
    const token = sessionStorage.getItem('kalon-token')
    if (!token) return null

    const response = await fetch(`${API_URL}/admin/users/${encodeURIComponent(userId)}/analyses`, {
        headers: { Authorization: `Bearer ${token}` },
        signal
    }).catch(() => {
        throw new Error('Impossible de joindre le serveur. Réessayez plus tard.')
    })

    if (response.status === 401) {
        sessionStorage.removeItem('kalon-token')
        return null
    }

    const data = await response.json().catch(() => null)

    if (!response.ok) {
        throw new Error(data?.title || 'Impossible de charger les analyses.')
    }

    if (typeof data?.total !== 'number' || !Array.isArray(data?.dates)) {
        throw new Error('La réponse du serveur est invalide.')
    }

    return data
}

export type AdminCourse = {
    id: string
    title: string
    category: string
    order_index: number | null
    is_active?: boolean
    content?: {
        level?: string
        lesson?: string
        exercise?: string
        objectives?: string[]
        commonMistakes?: string[]
    }
}

export const getAdminCourses = async (signal: AbortSignal): Promise<AdminCourse[] | null> => {
    const token = sessionStorage.getItem('kalon-token')
    if (!token) return null

    const response = await fetch(`${API_URL}/admin/courses`, {
        headers: { Authorization: `Bearer ${token}` },
        signal
    }).catch(() => {
        throw new Error('Impossible de joindre le serveur. Réessayez plus tard.')
    })

    if (response.status === 401) {
        sessionStorage.removeItem('kalon-token')
        return null
    }

    if (response.status === 403) {
        throw new Error('Accès réservé aux administrateurs.')
    }

    if (!response.ok) throw new Error('Impossible de charger les cours.')

    const data = await response.json().catch(() => null)
    if (!Array.isArray(data?.courses)) throw new Error('La réponse du serveur est invalide.')

    return data.courses
}

export type NewCourse = {
    title: string
    category: string
    order_index: number
    content: {
        level: string
        lesson: string
        exercise: string
        objectives: string[]
        commonMistakes: string[]
    }
}

export const createAdminCourse = async (course: NewCourse): Promise<AdminCourse | null> => {
    const token = sessionStorage.getItem('kalon-token')
    if (!token) return null

    const response = await fetch(`${API_URL}/admin/courses`, {
        method: 'POST',
        headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json'
        },
        body: JSON.stringify(course)
    }).catch(() => {
        throw new Error('Impossible de joindre le serveur. Réessayez plus tard.')
    })

    if (response.status === 401) {
        sessionStorage.removeItem('kalon-token')
        return null
    }

    const data = await response.json().catch(() => null)

    if (!response.ok) {
        throw new Error(data?.invalidParams?.[0]?.message || data?.title || 'Impossible de créer le cours.')
    }

    if (typeof data?.course?.id !== 'string' || typeof data.course.title !== 'string') {
        throw new Error('La réponse du serveur est invalide.')
    }

    return data.course
}

export const updateAdminCourse = async (id: string, course: NewCourse): Promise<AdminCourse | null> => {
    const token = sessionStorage.getItem('kalon-token')
    if (!token) return null
    const response = await fetch(`${API_URL}/admin/courses/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(course)
    })
    if (response.status === 401) {
        sessionStorage.removeItem('kalon-token')
        return null
    }
    const data = await response.json().catch(() => null)
    if (!response.ok) throw new Error(data?.invalidParams?.[0]?.message || data?.title || 'Impossible de modifier le cours.')
    if (typeof data?.course?.id !== 'string') throw new Error('La réponse du serveur est invalide.')
    return data.course
}

export const retireAdminCourse = async (id: string): Promise<boolean> => {
    const token = sessionStorage.getItem('kalon-token')
    if (!token) return false
    const response = await fetch(`${API_URL}/admin/courses/${encodeURIComponent(id)}`, {
        method: 'DELETE', headers: { Authorization: `Bearer ${token}` }
    })
    if (response.status === 401) {
        sessionStorage.removeItem('kalon-token')
        return false
    }
    if (!response.ok) {
        const data = await response.json().catch(() => null)
        throw new Error(data?.title || 'Impossible de retirer le cours.')
    }
    return true
}
