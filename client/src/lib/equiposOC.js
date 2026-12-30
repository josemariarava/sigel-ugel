import { TIPOS_CONSUMIBLES } from './utils'
import { normalizeTexto } from './bienesTipos'

const CONSUMIBLES_NORMALIZADOS = new Set(TIPOS_CONSUMIBLES.map(normalizeTexto))

const ETIQUETAS_TIPO = {
    CPU: ['CPU', 'CPU'],
    Laptop: ['Laptop', 'Laptops'],
    Desktop: ['Desktop', 'Desktops'],
    Tablet: ['Tablet', 'Tablets'],
    'All-in-One': ['All-in-One', 'All-in-One'],
    Monitor: ['Monitor', 'Monitores'],
    Impresora: ['Impresora', 'Impresoras'],
    Multifuncional: ['Multifuncional', 'Multifuncionales'],
    Proyector: ['Proyector', 'Proyectores'],
    'Escáner': ['Escáner', 'Escáneres'],
    Teclado: ['Teclado', 'Teclados'],
    'Cámara': ['Cámara', 'Cámaras'],
    Webcam: ['Webcam', 'Webcams'],
    Mouse: ['Mouse', 'Mouse'],
    Parlantes: ['Parlante', 'Parlantes'],
    Diadema: ['Diadema', 'Diademas'],
    Router: ['Router', 'Routers'],
    Switch: ['Switch', 'Switches'],
    Estabilizador: ['Estabilizador', 'Estabilizadores'],
    Otro: ['Otro', 'Otros']
}

const ETIQUETAS_TIPO_NORMALIZADAS = Object.fromEntries(
    Object.entries(ETIQUETAS_TIPO).map(([tipo, etiquetas]) => [normalizeTexto(tipo), etiquetas])
)

const CAMPOS_BUSQUEDA_EQUIPO = [
    'tipo_equipo',
    'marca',
    'modelo',
    'codigo_patrimonial',
    'serie',
    'codigo_ti',
    'capacidad',
    'numero_salidas',
    'voltaje_proteccion'
]

export const normalizarCodigoOC = (codigo) => normalizeTexto(codigo).replace(/\s+/g, ' ')

export const esEquipoPatrimonial = (bien) => {
    const tipo = String(bien?.tipo_equipo ?? '').trim()
    if (!tipo) return false
    return !CONSUMIBLES_NORMALIZADOS.has(normalizeTexto(tipo))
}

export const getTipoResumenLabel = (tipo, count = 2) => {
    const etiquetas = ETIQUETAS_TIPO_NORMALIZADAS[normalizeTexto(tipo)]
    if (!etiquetas) return String(tipo ?? '').trim()
    return count === 1 ? etiquetas[0] : etiquetas[1]
}

export const resumirTiposEquipos = (equipos = []) => {
    const conteos = new Map()
    for (const equipo of equipos) {
        if (!esEquipoPatrimonial(equipo)) continue
        const tipo = String(equipo.tipo_equipo || '').trim()
        if (!tipo) continue
        conteos.set(tipo, (conteos.get(tipo) || 0) + 1)
    }
    return [...conteos.entries()]
        .map(([tipo, count]) => ({
            tipo,
            count,
            label: getTipoResumenLabel(tipo, count)
        }))
        .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'es'))
}

export const formatearResumenTipos = (resumen = []) =>
    resumen.map(({ count, label }) => `${count} ${label}`).join(' · ')

const ordenarEquipos = (equipos = []) => [...equipos].sort((a, b) => (
    String(a?.tipo_equipo || '').localeCompare(String(b?.tipo_equipo || ''), 'es') ||
    String(a?.marca || '').localeCompare(String(b?.marca || ''), 'es') ||
    String(a?.modelo || '').localeCompare(String(b?.modelo || ''), 'es') ||
    String(a?.serie || '').localeCompare(String(b?.serie || ''), 'es')
))

const coincideEquipoBusqueda = (equipo, termNorm) => {
    if (!termNorm) return true
    return CAMPOS_BUSQUEDA_EQUIPO.some(campo =>
        normalizeTexto(equipo?.[campo]).includes(termNorm)
    )
}

export const agruparEquiposPorOC = ({ compras = [], bienes = [], searchTerm = '' } = {}) => {
    const gruposMap = new Map()
    const detalleACodigo = new Map()

    for (const compra of compras || []) {
        const codigo = String(compra?.orden_compra ?? '').trim()
        const codigoNorm = normalizarCodigoOC(codigo)
        if (!codigoNorm) continue

        const detalles = (compra.detalles || []).filter(esEquipoPatrimonial)

        for (const detalle of compra.detalles || []) {
            if (detalle?.id) detalleACodigo.set(detalle.id, codigoNorm)
        }

        let grupo = gruposMap.get(codigoNorm)
        if (!grupo) {
            const compraConDetalles = { ...compra, detalles }
            grupo = {
                key: codigoNorm,
                codigo,
                compra: compraConDetalles,
                compras: [compraConDetalles],
                equipos: []
            }
            gruposMap.set(codigoNorm, grupo)
        } else {
            grupo.compras.push({ ...compra, detalles })
        }
    }

    const equipos = (bienes || []).filter(esEquipoPatrimonial)
    const sinOC = []

    for (const bien of equipos) {
        let codigoNorm = bien.compra_equipo_detalle_id
            ? detalleACodigo.get(bien.compra_equipo_detalle_id) || null
            : null
        if (!codigoNorm) {
            const porTexto = normalizarCodigoOC(bien.orden_compra)
            if (porTexto && gruposMap.has(porTexto)) codigoNorm = porTexto
        }

        const grupo = codigoNorm ? gruposMap.get(codigoNorm) : null
        if (grupo) {
            grupo.equipos.push(bien)
        } else {
            sinOC.push(bien)
        }
    }

    const termNorm = normalizeTexto(searchTerm)
    const equiposFiltradosSinOC = ordenarEquipos(
        termNorm ? sinOC.filter(equipo => coincideEquipoBusqueda(equipo, termNorm)) : sinOC
    )

    const grupos = [...gruposMap.values()]
        .map(grupo => {
            const equiposGrupo = ordenarEquipos(grupo.equipos)
            const resumenTipos = resumirTiposEquipos(equiposGrupo)
            return {
                ...grupo,
                equipos: equiposGrupo,
                total: equiposGrupo.length,
                resumenTipos,
                resumenTexto: formatearResumenTipos(resumenTipos)
            }
        })
        .filter(grupo => {
            if (!termNorm) return true
            const coincideCabecera = [
                grupo.codigo,
                ...grupo.compras.flatMap(compra => [compra.razon_social, compra.ruc, compra.proveedor])
            ].some(valor => normalizeTexto(valor).includes(termNorm))
            if (coincideCabecera) return true
            return grupo.equipos.some(equipo => coincideEquipoBusqueda(equipo, termNorm))
        })

    const resumenSinOC = resumirTiposEquipos(equiposFiltradosSinOC)

    return {
        grupos,
        sinOC: equiposFiltradosSinOC,
        resumenSinOC,
        resumenSinOCTexto: formatearResumenTipos(resumenSinOC)
    }
}
