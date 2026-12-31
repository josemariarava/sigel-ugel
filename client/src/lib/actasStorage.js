import { supabase } from './supabaseClient'

const BUCKET = 'actas'
const STORAGE_OBJECT_PREFIX = `/storage/v1/object/`
const supabaseOrigin = new URL(import.meta.env.VITE_SUPABASE_URL).origin
const LEGACY_PRODUCTION_ORIGIN = 'https://apbgcmwnhbagsjfuhnxr.supabase.co'

const decodeObjectPath = (path) => {
    try {
        return path.split('/').map(segment => decodeURIComponent(segment)).join('/')
    } catch {
        throw new Error('La ruta del acta contiene una codificación no válida.')
    }
}

const getStorageReference = (reference) => {
    if (typeof reference !== 'string' || !reference.trim()) {
        throw new Error('No hay una ruta de acta guardada.')
    }

    const value = reference.trim()
    if (!/^https?:\/\//i.test(value)) {
        return { path: decodeObjectPath(value.replace(/^\/+/, '')) }
    }

    let url
    try {
        url = new URL(value)
    } catch {
        throw new Error('La URL del acta no es válida.')
    }

    const marker = `${STORAGE_OBJECT_PREFIX}public/${BUCKET}/`
    const signedMarker = `${STORAGE_OBJECT_PREFIX}sign/${BUCKET}/`
    const markerIndex = url.pathname.indexOf(marker)
    const signedMarkerIndex = url.pathname.indexOf(signedMarker)
    const prefix = markerIndex >= 0 ? marker : signedMarker
    const index = markerIndex >= 0 ? markerIndex : signedMarkerIndex

    if (index < 0) {
        throw new Error('La URL guardada no pertenece al almacenamiento de actas.')
    }

    const path = decodeObjectPath(url.pathname.slice(index + prefix.length))
    return { path, url }
}

export async function resolveActaUrl(reference) {
    const storageReference = getStorageReference(reference)

    if (storageReference.url && storageReference.url.origin !== supabaseOrigin) {
        if (storageReference.url.origin === LEGACY_PRODUCTION_ORIGIN) {
            return storageReference.url.href
        }
        throw new Error('El acta apunta a un almacenamiento externo no reconocido.')
    }

    const { data, error } = await supabase.storage
        .from(BUCKET)
        .createSignedUrl(storageReference.path, 300)

    if (error) throw error
    if (!data?.signedUrl) throw new Error('Supabase no devolvió un enlace firmado para el acta.')
    return data.signedUrl
}

export async function openActaDocument(reference, existingPopup = null) {
    const popup = existingPopup || window.open('about:blank', '_blank')
    if (!popup) {
        throw new Error('Permite las ventanas emergentes para abrir el acta.')
    }

    popup.opener = null
    try {
        const url = await resolveActaUrl(reference)
        popup.location.replace(url)
    } catch (error) {
        popup.close()
        throw error
    }
}
