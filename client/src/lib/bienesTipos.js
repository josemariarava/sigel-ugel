import { TIPOS_CONSUMIBLES } from './utils'

export const TIPOS_POR_TAB = {
    cpu: ['CPU'],
    laptops: ['Laptop'],
    impresoras: ['Impresora', 'Multifuncional'],
    proyectores: ['Proyector'],
    escaneres: ['Escáner'],
    monitores: ['Monitor'],
    teclados: ['Teclado'],
    perifericos: ['Cámara', 'Webcam', 'Mouse', 'Parlantes', 'Diadema', 'Router', 'Switch'],
    estabilizadores: ['Estabilizador'],
    consumibles: TIPOS_CONSUMIBLES
}

export const TIPOS_OTROS = ['Desktop', 'Tablet', 'All-in-One', 'Otro']

export const TIPOS_CLASIFICADOS = Object.values(TIPOS_POR_TAB).flat()

export const CATEGORIAS = {
    computo: ['Laptop', 'Desktop', 'CPU', 'Tablet', 'All-in-One'],
    impresoras: ['Impresora', 'Multifuncional', 'Proyector', 'Escáner'],
    perifericos: ['Monitor', 'Teclado', 'Mouse', 'Parlantes', 'Diadema', 'Webcam', 'Cámara', 'Router', 'Switch'],
    estabilizadores: ['Estabilizador'],
    consumibles: TIPOS_CONSUMIBLES,
    otros: []
}

const TIPO_LABELS = {
    Laptop: 'Laptop',
    Desktop: 'Desktop',
    CPU: 'CPU',
    Tablet: 'Tablet',
    'All-in-One': 'All-in-One',
    Monitor: 'Monitor',
    Impresora: 'Impresora de escritorio',
    Multifuncional: 'Multifuncional',
    Proyector: 'Proyector',
    Escáner: 'Escáner',
    Cámara: 'Cámara fotográfica',
    Webcam: 'Cámara web',
    Teclado: 'Teclado',
    Mouse: 'Mouse',
    Parlantes: 'Parlantes',
    Diadema: 'Diadema',
    Router: 'Router',
    Switch: 'Switch',
    Estabilizador: 'Estabilizador',
    'Tóner': 'Tóner',
    'Contenedor de Tóner (Residuo)': 'Contenedor de Tóner (Residuo)',
    Cartucho: 'Cartucho',
    Otro: 'Otro'
}

const TAB_LABELS = {
    estaciones: 'Estaciones',
    equipos: 'Por OC',
    cpu: 'CPU',
    laptops: 'Laptops',
    impresoras: 'Impresoras',
    proyectores: 'Proyectores',
    escaneres: 'Escáneres',
    monitores: 'Monitores',
    teclados: 'Teclados',
    perifericos: 'Periféricos',
    estabilizadores: 'Estabilizadores',
    consumibles: 'Consumibles',
    otros: 'Otros'
}

const CHIP_LABELS = {
    Impresora: 'Impresoras de escritorio',
    Multifuncional: 'Multifuncionales',
    Cámara: 'Cámaras fotográficas',
    Webcam: 'Cámaras web',
    Mouse: 'Mouse',
    Parlantes: 'Parlantes',
    Diadema: 'Diademas',
    Router: 'Routers',
    Switch: 'Switches'
}

export const GRUPOS_TIPOS = [
    {
        label: 'Equipos de Cómputo',
        options: [
            { value: 'Laptop', label: 'Laptop' },
            { value: 'Desktop', label: 'Desktop' },
            { value: 'CPU', label: 'CPU' },
            { value: 'Tablet', label: 'Tablet' },
            { value: 'All-in-One', label: 'All-in-One' }
        ]
    },
    {
        label: 'Impresoras, Proyectores y Escáneres',
        options: [
            { value: 'Impresora', label: 'Impresora de escritorio' },
            { value: 'Multifuncional', label: 'Multifuncional' },
            { value: 'Proyector', label: 'Proyector' },
            { value: 'Escáner', label: 'Escáner' }
        ]
    },
    {
        label: 'Monitores y Periféricos',
        options: [
            { value: 'Monitor', label: 'Monitor' },
            { value: 'Teclado', label: 'Teclado' },
            { value: 'Cámara', label: 'Cámara fotográfica' },
            { value: 'Webcam', label: 'Cámara web' },
            { value: 'Mouse', label: 'Mouse' },
            { value: 'Parlantes', label: 'Parlantes' },
            { value: 'Diadema', label: 'Diadema' },
            { value: 'Router', label: 'Router' },
            { value: 'Switch', label: 'Switch' }
        ]
    },
    {
        label: 'Protección Eléctrica',
        options: [
            { value: 'Estabilizador', label: 'Estabilizador' }
        ]
    },
    {
        label: 'Consumibles',
        options: TIPOS_CONSUMIBLES.map(value => ({ value, label: getTipoLabel(value) }))
    },
    {
        label: 'Otros',
        options: [
            { value: 'Otro', label: 'Otro' }
        ]
    }
]

export const normalizeTexto = (value) => String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()

export function getTipoLabel(tipo) {
    return TIPO_LABELS[tipo] || tipo || ''
}

export function getTabLabel(tab) {
    return TAB_LABELS[tab] || tab
}

export function getChipLabel(tipo) {
    return CHIP_LABELS[tipo] || getTipoLabel(tipo)
}

export function getCategoriaRegistro(tipo) {
    if (TIPOS_POR_TAB.perifericos.includes(tipo)) return 'Periférico'
    if (TIPOS_CONSUMIBLES.includes(tipo)) return 'Consumible'
    return ''
}

export function getRegistroLabel(tipo, grupoLabel = '') {
    if (!tipo) {
        if (grupoLabel === 'Otros') return 'Registrando bien de Otros'
        return grupoLabel ? `Registrando ${grupoLabel}` : 'Registrando nuevo bien'
    }
    const label = getTipoLabel(tipo)
    const categoria = getCategoriaRegistro(tipo)
    return categoria ? `Registrando ${categoria} · ${label}` : `Registrando ${label}`
}

export function getDestinoLabel(tipo) {
    if (!tipo) return ''
    if (TIPOS_POR_TAB.impresoras.includes(tipo)) return `Impresoras › ${getChipLabel(tipo)}`
    if (TIPOS_POR_TAB.perifericos.includes(tipo)) return `Periféricos › ${getChipLabel(tipo)}`
    if (TIPOS_CONSUMIBLES.includes(tipo)) return 'Consumibles'
    if (TIPOS_POR_TAB.escaneres.includes(tipo)) return 'Escáneres'
    if (TIPOS_POR_TAB.cpu.includes(tipo)) return 'CPU'
    if (TIPOS_POR_TAB.laptops.includes(tipo)) return 'Laptops'
    if (TIPOS_POR_TAB.proyectores.includes(tipo)) return 'Proyectores'
    if (TIPOS_POR_TAB.monitores.includes(tipo)) return 'Monitores'
    if (TIPOS_POR_TAB.teclados.includes(tipo)) return 'Teclados'
    if (TIPOS_POR_TAB.estabilizadores.includes(tipo)) return 'Estabilizadores'
    if (TIPOS_OTROS.includes(tipo)) return `Otros › ${getChipLabel(tipo)}`
    return 'Otros'
}

export function getDestinoTipo(tipo) {
    if (!tipo) return null
    for (const [tab, tipos] of Object.entries(TIPOS_POR_TAB)) {
        if (!tipos.includes(tipo)) continue
        const conChip = tab === 'impresoras' || tab === 'perifericos'
        return {
            tab,
            chip: conChip ? tipo : 'todos',
            tabLabel: getTabLabel(tab),
            chipLabel: conChip ? getChipLabel(tipo) : '',
            destinoLabel: getDestinoLabel(tipo)
        }
    }
    if (TIPOS_OTROS.includes(tipo)) {
        return {
            tab: 'otros',
            chip: tipo,
            tabLabel: getTabLabel('otros'),
            chipLabel: getChipLabel(tipo),
            destinoLabel: getDestinoLabel(tipo)
        }
    }
    return {
        tab: 'otros',
        chip: 'todos',
        tabLabel: getTabLabel('otros'),
        chipLabel: '',
        destinoLabel: getDestinoLabel(tipo)
    }
}

export function resolverContextoRegistro(activeTab, subFiltroTipo = 'todos') {
    if (activeTab === 'impresoras') {
        const subtipos = TIPOS_POR_TAB.impresoras.map(value => ({ value, label: getTipoLabel(value) }))
        if (subFiltroTipo !== 'todos' && TIPOS_POR_TAB.impresoras.includes(subFiltroTipo)) {
            return { modo: 'tipo', grupo: 'impresoras', grupoLabel: 'Impresora', tipoInicial: subFiltroTipo, subtipos }
        }
        return { modo: 'grupo', grupo: 'impresoras', grupoLabel: 'Impresora', tipoInicial: '', subtipos }
    }

    if (activeTab === 'perifericos') {
        const subtipos = TIPOS_POR_TAB.perifericos.map(value => ({ value, label: getTipoLabel(value) }))
        if (subFiltroTipo !== 'todos' && TIPOS_POR_TAB.perifericos.includes(subFiltroTipo)) {
            return { modo: 'tipo', grupo: 'perifericos', grupoLabel: 'Periférico', tipoInicial: subFiltroTipo, subtipos }
        }
        return { modo: 'grupo', grupo: 'perifericos', grupoLabel: 'Periférico', tipoInicial: '', subtipos }
    }

    if (activeTab === 'consumibles') {
        const subtipos = TIPOS_CONSUMIBLES.map(value => ({ value, label: getTipoLabel(value) }))
        const tipoInicial = TIPOS_CONSUMIBLES.includes(subFiltroTipo) ? subFiltroTipo : 'Tóner'
        return { modo: 'grupo', grupo: 'consumibles', grupoLabel: 'Consumible', tipoInicial, subtipos }
    }

    if (activeTab === 'otros') {
        const subtipos = TIPOS_OTROS.map(value => ({ value, label: getTipoLabel(value) }))
        if (subFiltroTipo !== 'todos' && TIPOS_OTROS.includes(subFiltroTipo)) {
            return { modo: 'tipo', grupo: 'otros', grupoLabel: 'Otros', tipoInicial: subFiltroTipo, subtipos }
        }
        return { modo: 'grupo', grupo: 'otros', grupoLabel: 'Otros', tipoInicial: '', subtipos }
    }

    if (TIPOS_POR_TAB[activeTab]?.length === 1) {
        const tipo = TIPOS_POR_TAB[activeTab][0]
        return {
            modo: 'tipo',
            grupo: activeTab,
            grupoLabel: getTabLabel(activeTab),
            tipoInicial: tipo,
            subtipos: []
        }
    }

    return { modo: 'generico', grupo: null, grupoLabel: '', tipoInicial: '', subtipos: [] }
}

export function coincideBusquedaBien(bien, searchTerm) {
    const term = String(searchTerm || '').trim().toLowerCase()
    if (!term) return true
    return [
        bien?.tipo_equipo,
        bien?.marca,
        bien?.modelo,
        bien?.codigo_patrimonial,
        bien?.serie,
        bien?.codigo_ti,
        bien?.capacidad,
        bien?.numero_salidas,
        bien?.voltaje_proteccion
    ].some(valor => String(valor ?? '').toLowerCase().includes(term))
}

export function cumpleFiltroOCBien(bien, filtroOC) {
    if (!filtroOC || filtroOC === 'todos') return true
    const tieneOC = !!(
        bien?.compra_equipo_detalle_id ||
        bien?.compra_detalle_id ||
        (bien?.orden_compra && String(bien.orden_compra).trim())
    )
    return filtroOC === 'conOC' ? tieneOC : !tieneOC
}

export function esVisibleEnVista(bien, {
    activeTab,
    subFiltroTipo = 'todos',
    searchTerm = '',
    filtroOC = 'todos',
    currentPage = 1,
    codigosEstacion = []
} = {}) {
    const tipo = bien?.tipo_equipo || ''
    if (!tipo) return false
    if (!coincideBusquedaBien(bien, searchTerm)) return false

    if (activeTab === 'estaciones') {
        const codigo = String(bien?.codigo_ti || '').trim()
        const enEstacion = Boolean(codigo && codigosEstacion.includes(codigo))
        return (CATEGORIAS.computo.includes(tipo) || enEstacion) && cumpleFiltroOCBien(bien, filtroOC)
    }

    if (activeTab === 'equipos') {
        return true
    }

    if (activeTab === 'consumibles') {
        return TIPOS_CONSUMIBLES.includes(tipo)
    }

    if (activeTab === 'otros') {
        if (TIPOS_CLASIFICADOS.includes(tipo)) return false
        if (subFiltroTipo !== 'todos' && tipo !== subFiltroTipo) return false
        return cumpleFiltroOCBien(bien, filtroOC) && currentPage <= 1
    }

    if (TIPOS_POR_TAB[activeTab]) {
        if (!TIPOS_POR_TAB[activeTab].includes(tipo)) return false
        if ((activeTab === 'impresoras' || activeTab === 'perifericos') && subFiltroTipo !== 'todos') {
            if (tipo !== subFiltroTipo) return false
        }
        return cumpleFiltroOCBien(bien, filtroOC) && currentPage <= 1
    }

    return false
}
