import { TIPOS_CONSUMIBLES } from './utils'
import { getTipoLabel, normalizeTexto } from './bienesTipos'
import { formatearCodigoOC, limpiarCodigoOC } from './ordenCompra'

const ORDEN_SUBTIPOS = ['Tóner', 'Cartucho', 'Contenedor de Tóner (Residuo)']
const SUBTIPOS_CANONICOS = new Map(TIPOS_CONSUMIBLES.map(tipo => [normalizeTexto(tipo), tipo]))

const CAMPOS_BUSQUEDA_ITEM = [
    'tipo_equipo',
    'marca',
    'modelo',
    'color_toner',
    'serie',
    'lote',
    'ubicacion_almacen',
    'proveedor',
    'estado',
    'codigo_patrimonial',
    'codigo_ti'
]

const CAMPOS_BUSQUEDA_DETALLE = ['marca', 'modelo', 'color_toner']

export const normalizarSubtipo = (tipo) => {
    const valor = String(tipo ?? '').trim()
    if (!valor) return ''
    return SUBTIPOS_CANONICOS.get(normalizeTexto(valor)) || valor
}

export const formatearNombrePersona = (persona) => {
    if (!persona) return ''
    const apellidos = String(persona.apellidos ?? '').trim()
    const nombres = String(persona.nombres ?? '').trim()
    if (apellidos && nombres) return `${apellidos}, ${nombres}`
    return apellidos || nombres
}

export const normalizarNombreAsignado = (valor) => normalizeTexto(valor)
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()

export const getEstadoStock = ({ total = 0, disponibles = 0 } = {}) => {
    if (!total) return null
    if (disponibles <= 0) return { label: 'Sin stock', color: 'danger' }
    if (disponibles / total < 0.5) return { label: 'Bajo', color: 'warning' }
    return { label: 'Stock', color: 'success' }
}

export const derivarEstadoOC = (estadosFilas = []) => {
    const estados = estadosFilas.filter(Boolean)
    if (estados.length === 0) return null
    if (estados.every(estado => estado === 'Stock')) return { label: 'Stock', color: 'success' }
    if (estados.every(estado => estado === 'Sin stock')) return { label: 'Sin stock', color: 'danger' }
    return { label: 'Bajo', color: 'warning' }
}

const itemCoincideTermino = (item, term) => {
    if (!term) return true
    return CAMPOS_BUSQUEDA_ITEM.some(campo =>
        normalizeTexto(item?.[campo]).includes(term)
    )
}

const detalleCoincideTermino = (detalle, bienesDetalle, term) => {
    if (!term) return true
    const coincideDetalle = CAMPOS_BUSQUEDA_DETALLE.some(campo =>
        normalizeTexto(detalle?.[campo]).includes(term)
    )
    return coincideDetalle || bienesDetalle.some(bien => itemCoincideTermino(bien, term))
}

const cabeceraCoincideTermino = (compra, term) => {
    if (!term) return true
    const codigo = String(compra?.orden_compra ?? '').trim()
    const campos = [
        codigo,
        formatearCodigoOC(codigo),
        limpiarCodigoOC(codigo),
        compra?.proveedor,
        compra?.observaciones
    ]
    return campos.some(valor => normalizeTexto(valor).includes(term))
}

const contarBienesPorDetalle = (bienes = []) => {
    const counts = {}
    for (const bien of bienes) {
        const detalleId = bien?.compra_detalle_id
        if (!detalleId) continue
        if (!counts[detalleId]) {
            counts[detalleId] = {
                activos: 0,
                disponibles: 0,
                asignados: 0,
                agotados: 0,
                total: 0,
                subtipos: {}
            }
        }
        const count = counts[detalleId]
        if (bien.estado === 'Disponible' || bien.estado === 'Activo') {
            count.disponibles++
            count.activos++
        } else if (bien.estado === 'Asignado') {
            count.asignados++
        } else {
            count.agotados++
        }
        count.total++
        const subtipo = normalizarSubtipo(bien.tipo_equipo) || 'Tóner'
        count.subtipos[subtipo] = (count.subtipos[subtipo] || 0) + 1
    }
    return counts
}

const agruparBienesPorDetalle = (bienes = []) => {
    const mapa = new Map()
    for (const bien of bienes) {
        const detalleId = bien?.compra_detalle_id
        if (!detalleId) continue
        if (!mapa.has(detalleId)) mapa.set(detalleId, [])
        mapa.get(detalleId).push(bien)
    }
    return mapa
}

const agruparAsignadosPorDetalle = (asignaciones = []) => {
    const mapa = new Map()
    for (const asignacion of asignaciones) {
        const detalleId = asignacion?.detalle_id
        const nombre = asignacion?.nombre
        if (!detalleId || !nombre) continue
        if (!mapa.has(detalleId)) mapa.set(detalleId, new Set())
        mapa.get(detalleId).add(nombre)
    }
    return mapa
}

export const construirVistaConsumibles = ({
    compras = [],
    bienes = [],
    sinOC = [],
    asignaciones = [],
    searchTerm = '',
    subtipo = 'todos'
} = {}) => {
    const term = normalizeTexto(searchTerm)
    const filtroSubtipo = subtipo || 'todos'
    const bienesPorDetalle = agruparBienesPorDetalle(bienes)
    const tonerCountsByDetalle = contarBienesPorDetalle(bienes)
    const asignadosPorDetalle = agruparAsignadosPorDetalle(asignaciones)

    const detalleInfo = new Map()
    for (const compra of compras) {
        const cabeceraCoincide = cabeceraCoincideTermino(compra, term)
        for (const detalle of compra.detalles || []) {
            detalleInfo.set(detalle.id, {
                detalle,
                cabeceraCoincide
            })
        }
    }

    const conteoSubtipos = new Map()
    let totalCoinciden = 0

    for (const bien of bienes) {
        const detalleId = bien?.compra_detalle_id
        if (!detalleId) continue
        const info = detalleInfo.get(detalleId)
        if (!info) continue
        const bienesDetalle = bienesPorDetalle.get(detalleId) || []
        const coincide = info.cabeceraCoincide || detalleCoincideTermino(info.detalle, bienesDetalle, term)
        if (!coincide) continue
        const clave = normalizarSubtipo(bien.tipo_equipo) || 'Tóner'
        conteoSubtipos.set(clave, (conteoSubtipos.get(clave) || 0) + 1)
        totalCoinciden++
    }

    for (const item of sinOC || []) {
        if (!itemCoincideTermino(item, term)) continue
        const clave = normalizarSubtipo(item.tipo_equipo) || 'Tóner'
        conteoSubtipos.set(clave, (conteoSubtipos.get(clave) || 0) + 1)
        totalCoinciden++
    }

    const subtipos = [...ORDEN_SUBTIPOS]
    for (const clave of conteoSubtipos.keys()) {
        if (!subtipos.some(tipo => normalizeTexto(tipo) === normalizeTexto(clave))) {
            subtipos.push(clave)
        }
    }

    const chips = [
        { tipo: 'todos', label: 'Todos', count: totalCoinciden },
        ...subtipos.map(tipo => ({
            tipo,
            label: getTipoLabel(tipo) || tipo,
            count: conteoSubtipos.get(tipo) || 0
        }))
    ]

    const filtroSubtipoNorm = normalizeTexto(filtroSubtipo)

    const comprasFiltradas = []
    for (const compra of compras) {
        const cabeceraCoincide = cabeceraCoincideTermino(compra, term)
        const detallesOrigen = compra.detalles || []
        const detallesVisibles = detallesOrigen.filter(detalle => {
            const bienesDetalle = bienesPorDetalle.get(detalle.id) || []
            const subtiposDetalle = new Set(
                bienesDetalle.map(bien => normalizeTexto(normalizarSubtipo(bien.tipo_equipo) || 'Tóner'))
            )
            const coincideSubtipo = filtroSubtipo === 'todos' ||
                (subtiposDetalle.size > 0 && subtiposDetalle.has(filtroSubtipoNorm))
            if (!coincideSubtipo) return false
            if (!term) return true
            if (cabeceraCoincide) return true
            return detalleCoincideTermino(detalle, bienesDetalle, term)
        })

        const incluirCompra = detallesOrigen.length > 0
            ? detallesVisibles.length > 0
            : filtroSubtipo === 'todos' && cabeceraCoincide

        if (!incluirCompra) continue

        const resumen = detallesVisibles.map(detalle => (
            tonerCountsByDetalle[detalle.id] || { total: 0, disponibles: 0 }
        ))
        const totalUnidades = resumen.reduce((total, item) => total + (item.total || 0), 0)
        const totalDisponibles = resumen.reduce((total, item) => total + (item.disponibles ?? item.activos ?? 0), 0)
        const estadoOC = derivarEstadoOC(
            resumen
                .map(item => getEstadoStock(item)?.label)
                .filter(Boolean)
        )

        const nombresAsignados = new Set()
        for (const detalle of detallesVisibles) {
            for (const nombre of asignadosPorDetalle.get(detalle.id) || []) {
                nombresAsignados.add(nombre)
            }
        }
        const asignadosA = [...nombresAsignados].sort((a, b) => a.localeCompare(b, 'es'))

        comprasFiltradas.push({
            ...compra,
            detalles: detallesVisibles,
            compraOriginal: compra,
            totalUnidades,
            totalDisponibles,
            estadoOC,
            asignadosA
        })
    }

    const sinOCFiltrados = (sinOC || []).filter(item => {
        if (!itemCoincideTermino(item, term)) return false
        if (filtroSubtipo === 'todos') return true
        return normalizeTexto(normalizarSubtipo(item.tipo_equipo) || 'Tóner') === filtroSubtipoNorm
    })

    return {
        compras: comprasFiltradas,
        tonerCountsByDetalle,
        chips,
        sinOC: sinOCFiltrados,
        hayCompras: compras.length > 0
    }
}
