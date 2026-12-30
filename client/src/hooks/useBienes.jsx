import { useEffect, useState, useMemo, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { handleApiError } from '../lib/errorHandler'
import { buildMostrarToast } from '../lib/toastUtils'
import { TIPOS_CONSUMIBLES } from '../lib/utils'
import { getCamposAplicables } from '../lib/bienesConfig'
import { agruparEquiposPorOC, esEquipoPatrimonial } from '../lib/equiposOC'
import { construirVistaConsumibles, formatearNombrePersona } from '../lib/consumiblesOC'
import { formatearCodigoOC } from '../lib/ordenCompra'
import {
    esTipoAsistido,
    esTipoComputo,
    normalizarDeteccionEquipo,
    normalizarDeteccionMonitor,
    tieneDatosDeteccion,
    esErrorPermisos,
    normalizarMac,
    formatearMac,
    CAMPOS_DETECCION,
    camposDetectadosEquipo,
    camposDetectadosMonitor,
    resumenEquipoDetectado
} from '../lib/agenteUtils'
import {
    TIPOS_POR_TAB,
    TIPOS_CLASIFICADOS,
    TIPOS_OTROS,
    CATEGORIAS as categorias,
    coincideBusquedaBien,
    cumpleFiltroOCBien,
    esVisibleEnVista,
    resolverContextoRegistro,
    getDestinoTipo,
    getTipoLabel
} from '../lib/bienesTipos'
import {
    Toast,
    ToastTitle,
    ToastBody,
    useToastController
} from '@fluentui/react-components'

const tiposPorTab = TIPOS_POR_TAB
const perifericosSinMonitor = TIPOS_POR_TAB.perifericos
const tiposClasificados = TIPOS_CLASIFICADOS

const emptyForm = {
    tipo_equipo: '',
    marca: '',
    modelo: '',
    marca_id: '',
    modelo_id: '',
    color: '',
    other: '',
    codigo_ti: null,
    codigo_patrimonial: '',
    serie: '',
    anio_compra: new Date().getFullYear(),
    orden_compra: '',
    condicion: 'Bueno',
    valor_compra: '',
    estado: '',
    color_toner: '',
    rendimiento: '',
    lote: '',
    fecha_vencimiento: '',
    proveedor: '',
    ubicacion_almacen: '',
    procesador: '',
    ram: '',
    almacenamiento: '',
    tipo_almacenamiento: '',
    sistema_operativo: '',
    direccion_mac: '',
    tamano_pantalla: '',
    capacidad: '',
    numero_salidas: '',
    voltaje_proteccion: ''
}

const safeParseFloat = (val) => (val !== '' && val != null ? parseFloat(val) : null)
const safeParseInt = (val) => (val !== '' && val != null ? parseInt(val) : null)
const parsearSeriesManuales = (valor) => String(valor || '')
    .split(/[\n,]+/)
    .map(s => s.trim())
    .filter(Boolean)
const generarSerieUnica = () => {
    const rnd = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID().slice(0, 8)
        : `${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`
    return `SIN-SERIE-${rnd}`
}
const determinarEstado = (tipoEquipo, condicion) => {
    if (TIPOS_CONSUMIBLES.includes(tipoEquipo)) return 'Disponible'
    if (condicion === 'Chatarra') return 'Dado de Baja'
    if (condicion === 'Malo') return 'Inactivo'
    return 'Activo'
}

const AGENTITO_URLS = ['http://localhost:5899', 'http://127.0.0.1:5899']

const cache = new Map()
const TTL = 5 * 60 * 1000
const TTL_CATALOGO = 30 * 60 * 1000

function getCached(key, ttl) {
    const entry = cache.get(key)
    if (!entry) return null
    if (Date.now() - entry.timestamp > ttl) {
        cache.delete(key)
        return null
    }
    return entry.data
}

function setCache(key, data) {
    cache.set(key, { data, timestamp: Date.now() })
}

function invalidarCacheBienes() {
    for (const key of cache.keys()) {
        if (key.startsWith('bienes_') || key === 'stats') cache.delete(key)
    }
}

const CONFLICTOS_VACIOS = { duros: [], blandos: [], asociacion: [] }

async function fetchAgentito(path, timeoutMs = 30000) {
    const controllers = []
    const intentos = AGENTITO_URLS.map(base => {
        const controller = new AbortController()
        controllers.push(controller)
        return new Promise((resolve, reject) => {
            const timeoutId = setTimeout(() => {
                controller.abort()
                reject(new Error('Timeout'))
            }, timeoutMs)
            fetch(base + path, { signal: controller.signal })
                .then(res => {
                    clearTimeout(timeoutId)
                    if (!res.ok) {
                        reject(new Error('Status ' + res.status))
                        return
                    }
                    resolve({ res, controller })
                })
                .catch(err => {
                    clearTimeout(timeoutId)
                    reject(err)
                })
        })
    })
    try {
        const ganador = await Promise.any(intentos)
        controllers.forEach(c => {
            if (c !== ganador.controller) {
                try { c.abort() } catch { /* ignorar */ }
            }
        })
        return ganador.res
    } catch {
        controllers.forEach(c => {
            try { c.abort() } catch { /* ignorar */ }
        })
        return null
    }
}

async function buscarConflictos(datos, excludeId) {
    const duros = []
    const blandos = []
    const asociacion = []
    const existentesVistos = new Map()

    const esConsumible = TIPOS_CONSUMIBLES.includes(datos.tipo_equipo)
    const serie = String(datos.serie || '').trim()
    const patrimonio = esConsumible ? '' : String(datos.codigo_patrimonial || '').trim()
    const codigoTi = esConsumible ? '' : String(datos.codigo_ti || '').trim()
    const macNormalizada = esConsumible ? '' : normalizarMac(datos.direccion_mac)
    const macValida = macNormalizada.length === 12

    const consultas = []
    consultas.push(
        serie && !/^SIN-SERIE-/i.test(serie)
            ? (() => {
                let q = supabase.from('bienes').select('*').eq('serie', serie)
                if (excludeId) q = q.neq('id', excludeId)
                return q
            })()
            : Promise.resolve({ data: [], error: null })
    )
    consultas.push(
        patrimonio
            ? (() => {
                let q = supabase.from('bienes').select('*').eq('codigo_patrimonial', patrimonio)
                if (excludeId) q = q.neq('id', excludeId)
                return q
            })()
            : Promise.resolve({ data: [], error: null })
    )
    consultas.push(
        macValida
            ? supabase.from('bienes').select('*').not('direccion_mac', 'is', null)
            : Promise.resolve({ data: [], error: null })
    )
    consultas.push(
        codigoTi
            ? (() => {
                let q = supabase.from('bienes').select('*').eq('codigo_ti', codigoTi)
                if (excludeId) q = q.neq('id', excludeId)
                return q
            })()
            : Promise.resolve({ data: [], error: null })
    )

    const [serieRes, patrimonioRes, macRes, codigoTiRes] = await Promise.all(consultas)
    if (serieRes.error) throw serieRes.error
    if (patrimonioRes.error) throw patrimonioRes.error
    if (macRes.error) throw macRes.error
    if (codigoTiRes.error) throw codigoTiRes.error

    const registrarExistente = (bien) => {
        if (bien && !existentesVistos.has(bien.id)) existentesVistos.set(bien.id, bien)
    }

    ;(serieRes.data || []).forEach(existente => {
        registrarExistente(existente)
        duros.push({
            campo: 'serie',
            etiqueta: 'Número de serie',
            valor: serie,
            mensaje: 'Ya existe un bien registrado con este número de serie.',
            existente
        })
    })

    ;(patrimonioRes.data || []).forEach(existente => {
        registrarExistente(existente)
        duros.push({
            campo: 'codigo_patrimonial',
            etiqueta: 'Código patrimonial',
            valor: patrimonio,
            mensaje: 'Ya existe un bien registrado con este código patrimonial.',
            existente
        })
    })

    ;(macRes.data || []).forEach(existente => {
        if (!macValida || normalizarMac(existente.direccion_mac) !== macNormalizada) return
        registrarExistente(existente)
        blandos.push({
            campo: 'direccion_mac',
            etiqueta: 'Dirección MAC',
            valor: String(datos.direccion_mac || '').trim(),
            mensaje: 'Otro bien ya tiene registrada esta dirección MAC. Puede ser la misma máquina con otro registro.',
            existente
        })
    })

    ;(codigoTiRes.data || []).forEach(existente => {
        registrarExistente(existente)
        if (existente.tipo_equipo === datos.tipo_equipo) {
            blandos.push({
                campo: 'codigo_ti',
                etiqueta: 'Código TI',
                valor: codigoTi,
                mensaje: `Ya existe un bien de tipo ${datos.tipo_equipo} en la estación ${codigoTi}.`,
                existente
            })
        } else {
            asociacion.push({
                codigoTi,
                existente,
                mensaje: `Se asociará a la estación ${codigoTi} (ya contiene ${existente.tipo_equipo}).`
            })
        }
    })

    return { duros, blandos, asociacion }
}

const useBienes = () => {
    const [bienes, setBienes] = useState([])
    const [loading, setLoading] = useState(true)
    const [searchTerm, setSearchTerm] = useState('')
    const [openDrawer, setOpenDrawer] = useState(false)
    const [editMode, setEditMode] = useState(false)
    const [selectedBien, setSelectedBien] = useState(null)
    const [activeTab, setActiveTab] = useState('estaciones')
    const [contextoRegistro, setContextoRegistro] = useState(null)

    const [marcas, setMarcas] = useState([])
    const [modelos, setModelos] = useState([])
    const [modelosFiltrados, setModelosFiltrados] = useState([])
    const [exportando, setExportando] = useState(false)

    const [comprasConsumibles, setComprasConsumibles] = useState([])
    const [bienesConsumibles, setBienesConsumibles] = useState([])
    const [tonersSinOCRaw, setTonersSinOCRaw] = useState([])
    const [asignacionesConsumibles, setAsignacionesConsumibles] = useState([])
    const [openDetalleDrawer, setOpenDetalleDrawer] = useState(false)
    const [openCompraDrawer, setOpenCompraDrawer] = useState(false)
    const [selectedCompra, setSelectedCompra] = useState(null)
    const [selectedCompraToners, setSelectedCompraToners] = useState([])
    const [prefillCompraId, setPrefillCompraId] = useState('')

    const [comprasEquipos, setComprasEquipos] = useState([])
    const [openDetalleEquipoDrawer, setOpenDetalleEquipoDrawer] = useState(false)
    const [openCompraEquipoDrawer, setOpenCompraEquipoDrawer] = useState(false)
    const [selectedCompraEquipo, setSelectedCompraEquipo] = useState(null)
    const [selectedCompraEquipos, setSelectedCompraEquipos] = useState([])
    const [prefillCompraEquipoId, setPrefillCompraEquipoId] = useState('')
    const [openImportarExcelDrawer, setOpenImportarExcelDrawer] = useState(false)
    const [deleteOCTarget, setDeleteOCTarget] = useState(null)
    const [ocBloqueoInfo, setOcBloqueoInfo] = useState(null)
    const [equiposBienes, setEquiposBienes] = useState([])
    const [filtroOC, setFiltroOC] = useState('todos')
    const [subFiltroTipo, setSubFiltroTipo] = useState('todos')
    const [vistaResetKey, setVistaResetKey] = useState(0)
    const [currentPage, setCurrentPage] = useState(1)
    const PAGE_SIZE = 25

    const [ambientes, setAmbientes] = useState([])

    const [formData, setFormData] = useState({ ...emptyForm })

    const { dispatchToast } = useToastController()
    const navigate = useNavigate()
    const submittingRef = useRef(false)
    const loadGenRef = useRef(0)
    const situacionGenRef = useRef(0)
    const agentePingRef = useRef(0)
    const agenteSolicitudRef = useRef(0)
    const conflictosInlineSeqRef = useRef(0)

    const [deleteTarget, setDeleteTarget] = useState(null)
    const [monitoresDetectados, setMonitoresDetectados] = useState([])
    const [monitorSeleccionadoIndex, setMonitorSeleccionadoIndex] = useState(null)
    const [agenteEstado, setAgenteEstado] = useState({ fase: 'idle', mensaje: '', advertencia: '' })
    const [agenteDisponible, setAgenteDisponible] = useState(null)
    const [deteccion, setDeteccion] = useState(null)
    const [conflictoDuplicado, setConflictoDuplicado] = useState(null)
    const [conflictosInline, setConflictosInline] = useState(CONFLICTOS_VACIOS)
    const [deteccionPendiente, setDeteccionPendiente] = useState(null)
    const [serieError, setSerieError] = useState('')
    const [situacionImpresoras, setSituacionImpresoras] = useState({})

    const camposEditados = useMemo(() => {
        if (!deteccion) return []
        const campos = deteccion.campos || CAMPOS_DETECCION.filter(campo =>
            String(deteccion.datos?.[campo] ?? '').trim() !== ''
        )
        return campos.filter(campo =>
            String(formData[campo] ?? '').trim() !== String(deteccion.datos?.[campo] ?? '').trim()
        )
    }, [deteccion, formData])
    const modoOrigen = !deteccion ? 'manual' : (camposEditados.length > 0 ? 'mixto' : 'agente')
    const camposDetectados = deteccion?.campos || []
    const metadatosOrigen = useMemo(() => ({
        modo: modoOrigen,
        detectadoEn: deteccion?.fecha || null,
        equipoDetectado: deteccion?.resumen || null,
        camposDetectados: deteccion?.campos || [],
        camposEditados
    }), [modoOrigen, deteccion, camposEditados])

    // Stats se calculan desde una query ligera (solo tipo_equipo, sin filtros)
    const [statsLight, setStatsLight] = useState([])
    const codigosEstacion = useMemo(() => [...new Set(
        statsLight
            .filter(b => b?.codigo_ti && esTipoComputo(b.tipo_equipo))
            .map(b => String(b.codigo_ti).trim())
            .filter(Boolean)
    )].sort((a, b) => a.localeCompare(b, 'es')), [statsLight])

    const getTiposParaTab = (tab) => {
        if (tab === 'otros') return null
        return tiposPorTab[tab] || []
    }

    useEffect(() => {
        cargarCatalogo()
        loadStats()
    }, [])

    const [debouncedSearch, setDebouncedSearch] = useState(searchTerm)

    useEffect(() => {
        const timer = setTimeout(() => setDebouncedSearch(searchTerm), 300)
        return () => clearTimeout(timer)
    }, [searchTerm])

    const agrupacionEquiposOC = useMemo(() => agruparEquiposPorOC({
        compras: comprasEquipos,
        bienes: equiposBienes,
        searchTerm: debouncedSearch
    }), [comprasEquipos, equiposBienes, debouncedSearch])

    const {
        grupos: equiposPorOC,
        sinOC: bienesSinOC,
        resumenSinOC
    } = agrupacionEquiposOC

    const vistaConsumibles = useMemo(() => construirVistaConsumibles({
        compras: comprasConsumibles,
        bienes: bienesConsumibles,
        sinOC: tonersSinOCRaw,
        asignaciones: asignacionesConsumibles,
        searchTerm: debouncedSearch,
        subtipo: subFiltroTipo
    }), [comprasConsumibles, bienesConsumibles, tonersSinOCRaw, asignacionesConsumibles, debouncedSearch, subFiltroTipo])

    const {
        compras: comprasAgrupadas,
        tonerCountsByDetalle,
        chips: chipsConsumibles,
        sinOC: tonersSinOC,
        hayCompras: hayComprasConsumibles
    } = vistaConsumibles

    useEffect(() => {
        if (!openDrawer || editMode || !esTipoAsistido(formData.tipo_equipo) || agenteEstado.fase !== 'idle') return
        const ahora = Date.now()
        if (agenteDisponible !== null && ahora - agentePingRef.current < 15000) return
        let cancelado = false
        fetchAgentito('/api/ping', 4000).then(res => {
            if (cancelado) return
            agentePingRef.current = Date.now()
            setAgenteDisponible(Boolean(res))
        })
        return () => { cancelado = true }
    }, [openDrawer, editMode, formData.tipo_equipo, agenteEstado.fase, agenteDisponible])

    useEffect(() => {
        const seq = ++conflictosInlineSeqRef.current
        if (!openDrawer || editMode) return
        const tieneIdentificadores = Boolean(
            String(formData.serie || '').trim() ||
            String(formData.codigo_patrimonial || '').trim() ||
            String(formData.codigo_ti || '').trim() ||
            normalizarMac(formData.direccion_mac).length === 12
        )
        const datosActuales = formData
        const timer = setTimeout(async () => {
            if (!tieneIdentificadores || !datosActuales.tipo_equipo) {
                if (seq === conflictosInlineSeqRef.current) setConflictosInline(CONFLICTOS_VACIOS)
                return
            }
            try {
                const resultado = await buscarConflictos(datosActuales, null)
                if (seq !== conflictosInlineSeqRef.current) return
                setConflictosInline(resultado)
            } catch (error) {
                console.warn('[useBienes] No se pudieron verificar duplicados inline:', error)
                if (seq === conflictosInlineSeqRef.current) setConflictosInline(CONFLICTOS_VACIOS)
            }
        }, tieneIdentificadores ? 500 : 0)
        return () => clearTimeout(timer)
    }, [openDrawer, editMode, formData])

    const busquedaActiva = activeTab === 'equipos' ? '' : debouncedSearch

    useEffect(() => {
        const gen = ++loadGenRef.current
        if (activeTab === 'consumibles') {
            setBienes([])
            cargarCompras(busquedaActiva, gen)
        } else if (activeTab === 'equipos') {
            setBienes([])
            cargarEquiposOC(gen)
        } else {
            cargarBienesPorCategoria(activeTab, false, gen)
        }
    }, [activeTab, busquedaActiva])

    const mostrarToast = buildMostrarToast(dispatchToast)

    const cargarSituacionImpresoras = async (items = []) => {
        const solicitud = ++situacionGenRef.current
        if (!items.length) {
            setSituacionImpresoras({})
            return
        }
        setSituacionImpresoras({})
        try {
            const ids = items.map(b => b.id)
            const idsConToner = items
                .filter(b => ['Impresora', 'Multifuncional'].includes(b.tipo_equipo))
                .map(b => b.id)

            const [asigRes, tonerRes] = await Promise.all([
                supabase
                    .from('asignaciones')
                    .select('bien_id, fecha_asignacion, numero_acta, persona:personas!fk_asignaciones_persona(*), ambiente:ambientes!fk_asignaciones_ambiente(*, piso:pisos(*))')
                    .in('bien_id', ids)
                    .eq('estado_asignacion', 'Activo')
                    .order('fecha_asignacion', { ascending: false }),
                idsConToner.length > 0
                    ? supabase
                        .from('asignacion_toners')
                        .select('impresora_id, fecha_asignacion, numero_acta, toner:bienes!asignacion_toners_toner_id_fkey(*)')
                        .in('impresora_id', idsConToner)
                        .eq('estado', 'Activo')
                        .order('fecha_asignacion', { ascending: false })
                    : Promise.resolve({ data: [], error: null })
            ])

            if (asigRes.error) console.warn('[useBienes] Error cargando asignaciones activas:', asigRes.error.message)
            if (tonerRes.error) console.warn('[useBienes] Error cargando tóners activos:', tonerRes.error.message)
            if (solicitud !== situacionGenRef.current) return

            const mapa = {}
            ids.forEach(id => { mapa[id] = { asignacion: null, toner: null } })
            ;(asigRes.data || []).forEach(a => {
                if (mapa[a.bien_id] && !mapa[a.bien_id].asignacion) mapa[a.bien_id].asignacion = a
            })
            ;(tonerRes.data || []).forEach(t => {
                if (mapa[t.impresora_id] && !mapa[t.impresora_id].toner) mapa[t.impresora_id].toner = t
            })
            setSituacionImpresoras(mapa)
        } catch (error) {
            console.warn('[useBienes] Error cargando situación de impresoras:', error)
            if (solicitud === situacionGenRef.current) setSituacionImpresoras({})
        }
    }

    const cargarBienesPorCategoria = async (tab, forceRefresh = false, gen) => {
        const cacheKey = `bienes_${tab}`
        if (!forceRefresh) {
            const cached = getCached(cacheKey, TTL)
            if (cached) {
                setBienes(cached)
                setLoading(false)
                if (tab === 'impresoras' || tab === 'estabilizadores') {
                    cargarSituacionImpresoras(cached)
                } else {
                    situacionGenRef.current++
                }
                return
            }
        }
        try {
            setLoading(true)
            let query = supabase
                .from('bienes')
                .select('*')

            const tipos = getTiposParaTab(tab)
            if (tipos) {
                if (tipos.length > 0) {
                    query = query.in('tipo_equipo', tipos)
                }
            } else {
                const listaTipos = tiposClasificados
                    .map(t => `"${String(t).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`)
                    .join(',')
                query = query.not('tipo_equipo', 'in', `(${listaTipos})`)
            }

            const { data, error } = await query.order('created_at', { ascending: false })

            if (error) throw error
            if (gen && gen !== loadGenRef.current) return
            setCache(cacheKey, data || [])
            setBienes(data || [])
            if (tab === 'impresoras' || tab === 'estabilizadores') {
                cargarSituacionImpresoras(data || [])
            } else {
                situacionGenRef.current++
            }
        } catch (error) {
            mostrarToast(handleApiError(error, 'cargar bienes'), 'error')
        } finally {
            setLoading(false)
        }
    }

    const cargarCatalogo = async (forceRefresh = false) => {
        const cacheKey = 'catalogo'
        if (!forceRefresh) {
            const cached = getCached(cacheKey, TTL_CATALOGO)
            if (cached) {
                setMarcas(cached.marcas)
                setModelos(cached.modelos)
                setAmbientes(cached.ambientes)
                return
            }
        }
        try {
            const [marcasRes, modelosRes, ambientesRes] = await Promise.all([
                supabase.from('marcas').select('*').order('nombre'),
                supabase.from('modelos').select('*').order('nombre'),
                supabase.from('ambientes').select('*').order('nombre')
            ])
            if (marcasRes.error) throw marcasRes.error
            if (modelosRes.error) throw modelosRes.error
            setCache(cacheKey, {
                marcas: marcasRes.data || [],
                modelos: modelosRes.data || [],
                ambientes: ambientesRes.data || []
            })
            setMarcas(marcasRes.data || [])
            setModelos(modelosRes.data || [])
            setAmbientes(ambientesRes.data || [])
        } catch (error) {
            console.error('Error al cargar catálogo:', error.message)
            mostrarToast(handleApiError(error, 'cargar catálogo'), 'error')
        }
    }

    const loadStats = async (forceRefresh = false) => {
        if (forceRefresh) invalidarCacheBienes()
        const cacheKey = 'stats'
        if (!forceRefresh) {
            const cached = getCached(cacheKey, TTL)
            if (cached) {
                setStatsLight(cached)
                return
            }
        }
        try {
            const { data } = await supabase
                .from('bienes')
                .select('tipo_equipo, estado, codigo_ti')
            setCache(cacheKey, data || [])
            setStatsLight(data || [])
        } catch (error) {
            console.error('Error al cargar estadísticas:', error.message)
            mostrarToast(handleApiError(error, 'cargar estadísticas'), 'error')
        }
    }

    const cargarCompras = async (term = '', gen) => {
        void term
        try {
            const [comprasRes, bienesConsumiblesRes, tonersSinOCRes, asignacionesRes] = await Promise.all([
                supabase
                    .from('compras_toners')
                    .select('*, detalles:compra_detalles(*)')
                    .order('fecha_compra', { ascending: false }),
                supabase
                    .from('bienes')
                    .select('id, compra_detalle_id, tipo_equipo, estado, marca, modelo, color_toner, serie, lote, ubicacion_almacen, proveedor, fecha_vencimiento, codigo_patrimonial, codigo_ti')
                    .in('tipo_equipo', TIPOS_CONSUMIBLES)
                    .not('compra_detalle_id', 'is', null),
                supabase
                    .from('bienes')
                    .select('*')
                    .in('tipo_equipo', TIPOS_CONSUMIBLES)
                    .is('compra_detalle_id', null)
                    .order('created_at', { ascending: false }),
                supabase
                    .from('asignacion_toners')
                    .select('toner_id, persona:personas!asignacion_toners_persona_id_fkey(nombres, apellidos), toner:bienes!asignacion_toners_toner_id_fkey(id, compra_detalle_id)')
                    .eq('estado', 'Activo')
            ])
            if (comprasRes.error) throw comprasRes.error
            if (bienesConsumiblesRes.error) throw bienesConsumiblesRes.error
            if (tonersSinOCRes.error) throw tonersSinOCRes.error
            if (asignacionesRes.error) throw asignacionesRes.error
            if (gen && gen !== loadGenRef.current) return
            setComprasConsumibles(comprasRes.data || [])
            setBienesConsumibles(bienesConsumiblesRes.data || [])
            setTonersSinOCRaw(tonersSinOCRes.data || [])
            setAsignacionesConsumibles((asignacionesRes.data || [])
                .map(asignacion => ({
                    toner_id: asignacion.toner_id,
                    detalle_id: asignacion.toner?.compra_detalle_id || null,
                    nombre: formatearNombrePersona(asignacion.persona)
                }))
                .filter(asignacion => asignacion.detalle_id && asignacion.nombre))
        } catch (error) {
            console.error('Error al cargar compras:', error.message)
            mostrarToast(handleApiError(error, 'cargar compras'), 'error')
        }
    }

    const handleAddMoreToCompra = (compra) => {
        setPrefillCompraId(compra?.id || '')
        setOpenDetalleDrawer(false)
        setOpenCompraDrawer(true)
    }

    const loadDetalleCompra = async (compra) => {
        if (!compra) return
        try {
            const { data, error } = await supabase
                .from('compra_detalles')
                .select('*, toners:bienes(*)')
                .eq('compra_id', compra.id)
            if (error) throw error
            setSelectedCompraToners(data || [])
        } catch (error) {
            console.error('Error al cargar tóneres:', error.message)
            mostrarToast(handleApiError(error, 'cargar tóneres'), 'error')
        }
    }

    const handleCompraClick = async (compra) => {
        setSelectedCompra(compra)
        await loadDetalleCompra(compra)
        setOpenDetalleDrawer(true)
    }

    const handleBatchUpdate = async () => {
        try {
            let compraActualizada = selectedCompra
            if (selectedCompra?.id) {
                const { data } = await supabase
                    .from('compras_toners')
                    .select('*, detalles:compra_detalles(*)')
                    .eq('id', selectedCompra.id)
                    .single()
                if (data) {
                    setSelectedCompra(data)
                    compraActualizada = data
                }
            }
            await Promise.all([
                cargarCompras(),
                loadDetalleCompra(compraActualizada)
            ])
        } catch (error) {
            console.error('Error al actualizar lote:', error.message)
            mostrarToast(handleApiError(error, 'actualizar lote'), 'error')
        }
    }

    const cargarEquiposOC = async (gen) => {
        try {
            let bienesQuery = supabase
                .from('bienes')
                .select('*')
                .not('tipo_equipo', 'is', null)
            TIPOS_CONSUMIBLES.forEach(tipo => {
                bienesQuery = bienesQuery.neq('tipo_equipo', tipo)
            })
            bienesQuery = bienesQuery.order('tipo_equipo', { ascending: true })

            const [bienesRes, comprasRes] = await Promise.all([
                bienesQuery,
                supabase
                    .from('compras_equipos')
                    .select('*, detalles:compras_equipos_detalles(*)')
                    .order('fecha_compra', { ascending: false })
            ])
            if (bienesRes.error) throw bienesRes.error
            if (comprasRes.error) throw comprasRes.error
            if (gen && gen !== loadGenRef.current) return
            setEquiposBienes((bienesRes.data || []).filter(esEquipoPatrimonial))
            setComprasEquipos((comprasRes.data || []).map(compra => ({
                ...compra,
                detalles: (compra.detalles || []).filter(esEquipoPatrimonial)
            })))
        } catch (error) {
            console.error('Error al cargar equipos por O/C:', error.message)
            mostrarToast(handleApiError(error, 'cargar equipos por O/C'), 'error')
        }
    }

    const handleAddMoreToCompraEquipo = (compra) => {
        setPrefillCompraEquipoId(compra?.id || '')
        setOpenDetalleEquipoDrawer(false)
        setOpenCompraEquipoDrawer(true)
    }

    const loadDetalleCompraEquipo = async (compra) => {
        if (!compra) return
        try {
            const { data, error } = await supabase
                .from('compras_equipos_detalles')
                .select('*, equipos:bienes!compra_equipo_detalle_id(*)')
                .eq('compra_id', compra.id)
            if (error) throw error
            const detalles = (data || [])
                .filter(esEquipoPatrimonial)
                .map(detalle => ({
                    ...detalle,
                    equipos: (detalle.equipos || []).filter(esEquipoPatrimonial)
                }))
            setSelectedCompraEquipos(detalles)
        } catch (error) {
            console.error('Error al cargar equipos:', error.message)
            mostrarToast(handleApiError(error, 'cargar equipos'), 'error')
        }
    }

    const handleCompraEquipoClick = async (compra) => {
        setSelectedCompraEquipo(compra)
        await loadDetalleCompraEquipo(compra)
        setOpenDetalleEquipoDrawer(true)
    }

    const handleBatchUpdateEquipo = async () => {
        try {
            let compraActualizada = selectedCompraEquipo
            if (selectedCompraEquipo?.id) {
                const { data } = await supabase
                    .from('compras_equipos')
                    .select('*, detalles:compras_equipos_detalles(*)')
                    .eq('id', selectedCompraEquipo.id)
                    .single()
                if (data) {
                    setSelectedCompraEquipo(data)
                    compraActualizada = data
                }
            }
            await Promise.all([
                cargarEquiposOC(),
                loadDetalleCompraEquipo(compraActualizada)
            ])
        } catch (error) {
            console.error('Error al actualizar lote de equipos:', error.message)
            mostrarToast(handleApiError(error, 'actualizar lote de equipos'), 'error')
        }
    }

    const handleRegistrarCompraEquipo = async ({ compraForm, detalles, compraMode, selectedExistingCompra }) => {
        const ordenCompra = String(compraForm.orden_compra || '').trim()
        if (compraMode === 'existente' && !selectedExistingCompra) {
            mostrarToast('Selecciona una orden de compra existente', 'error')
            throw new Error('Validation failed')
        }
        if (!ordenCompra) {
            mostrarToast('La orden de compra es obligatoria', 'error')
            throw new Error('Validation failed')
        }
        if (!Array.isArray(detalles) || detalles.length === 0) {
            mostrarToast('Agrega al menos un equipo', 'error')
            throw new Error('Validation failed')
        }

        const tiposComputo = ['Laptop', 'Desktop', 'CPU', 'All-in-One', 'Tablet']
        const tiposConMac = [...tiposComputo, 'Router', 'Switch']
        const seriesVistas = new Set()
        const patrimonialesVistos = new Set()
        const detallesNormalizados = []

        for (const detalle of detalles) {
            const tipo = String(detalle.tipo_equipo || '').trim()
            const serie = String(detalle.serie || '').trim()
            const etiqueta = String(detalle.modelo || detalle.marca || serie || 'un equipo').trim()

            if (!tipo) {
                mostrarToast('Todos los equipos deben tener tipo de equipo', 'error')
                throw new Error('Validation failed')
            }
            if (!serie) {
                mostrarToast('Todos los equipos deben tener número de serie', 'error')
                throw new Error('Validation failed')
            }
            const serieKey = serie.toLowerCase()
            if (seriesVistas.has(serieKey)) {
                mostrarToast(`Serie duplicada en el formulario: "${serie}".`, 'error')
                throw new Error('Validation failed')
            }
            seriesVistas.add(serieKey)

            const codigoPatrimonial = String(detalle.codigo_patrimonial || '').trim()
            if (codigoPatrimonial) {
                const cpKey = codigoPatrimonial.toLowerCase()
                if (patrimonialesVistos.has(cpKey)) {
                    mostrarToast(`Código patrimonial duplicado en el formulario: "${codigoPatrimonial}".`, 'error')
                    throw new Error('Validation failed')
                }
                patrimonialesVistos.add(cpKey)
            }

            const costoRaw = String(detalle.costo_unitario ?? '').trim()
            if (costoRaw !== '') {
                const costo = Number(costoRaw)
                if (!Number.isFinite(costo) || costo < 0) {
                    mostrarToast(`El costo unitario de ${etiqueta} debe ser mayor o igual a 0`, 'error')
                    throw new Error('Validation failed')
                }
            }

            const esComputo = tiposComputo.includes(tipo)
            const usaMac = tiposConMac.includes(tipo)
            const esMonitor = tipo === 'Monitor'
            const esEstabilizador = tipo === 'Estabilizador'
            const marca = String(detalle.marca || '').trim()
            const modelo = String(detalle.modelo || '').trim()
            const macRaw = String(detalle.direccion_mac || '').trim()
            const salidasRaw = String(detalle.numero_salidas ?? '').trim()
            let numeroSalidas = null
            if (esEstabilizador && salidasRaw !== '') {
                const salidas = Number(salidasRaw)
                if (!Number.isInteger(salidas) || salidas < 0) {
                    mostrarToast(`El número de salidas de ${etiqueta} debe ser un entero mayor o igual a 0`, 'error')
                    throw new Error('Validation failed')
                }
                numeroSalidas = salidas
            }

            detallesNormalizados.push({
                tipo_equipo: tipo,
                marca_id: detalle.marca_id || null,
                modelo_id: detalle.modelo_id || null,
                marca: marca || null,
                modelo: modelo || null,
                serie,
                codigo_patrimonial: codigoPatrimonial || null,
                costo_unitario: costoRaw === '' ? null : Number(costoRaw),
                procesador: esComputo ? (String(detalle.procesador || '').trim() || null) : null,
                ram: esComputo ? (String(detalle.ram || '').trim() || null) : null,
                almacenamiento: esComputo ? (String(detalle.almacenamiento || '').trim() || null) : null,
                tipo_almacenamiento: esComputo ? (String(detalle.tipo_almacenamiento || '').trim() || null) : null,
                sistema_operativo: esComputo ? (String(detalle.sistema_operativo || '').trim() || null) : null,
                tamano_pantalla: esMonitor ? (String(detalle.tamano_pantalla || '').trim() || null) : null,
                direccion_mac: usaMac && macRaw ? formatearMac(macRaw) : null,
                capacidad: esEstabilizador ? (String(detalle.capacidad || '').trim() || null) : null,
                numero_salidas: numeroSalidas,
                voltaje_proteccion: esEstabilizador ? (String(detalle.voltaje_proteccion || '').trim() || null) : null,
                condicion: detalle.condicion || 'Bueno',
                other: String(detalle.other || '').trim() || null,
                ubicacion: String(detalle.ubicacion || '').trim() || null
            })
        }

        const seriesList = detallesNormalizados.map(d => d.serie)
        const codigosList = detallesNormalizados.map(d => d.codigo_patrimonial).filter(Boolean)

        try {
            setLoading(true)

            const { data: seriesExistentes, error: errSeries } = await supabase
                .from('bienes')
                .select('serie')
                .in('serie', seriesList)
            if (errSeries) throw errSeries
            if (seriesExistentes && seriesExistentes.length > 0) {
                mostrarToast(`La serie "${seriesExistentes[0].serie}" ya existe en la base de datos.`, 'error')
                throw new Error('Validation failed')
            }

            if (codigosList.length > 0) {
                const { data: codigosExistentes, error: errCodigos } = await supabase
                    .from('bienes')
                    .select('codigo_patrimonial')
                    .in('codigo_patrimonial', codigosList)
                if (errCodigos) throw errCodigos
                if (codigosExistentes && codigosExistentes.length > 0) {
                    mostrarToast(`El código patrimonial "${codigosExistentes[0].codigo_patrimonial}" ya existe en la base de datos.`, 'error')
                    throw new Error('Validation failed')
                }
            }

            let compra
            if (compraMode === 'existente' && selectedExistingCompra) {
                const { data: existing, error: errExisting } = await supabase
                    .from('compras_equipos')
                    .select('*')
                    .eq('id', selectedExistingCompra)
                    .single()
                if (errExisting) throw errExisting
                compra = existing
            } else {
                const { data: newCompra, error: errCompra } = await supabase
                    .from('compras_equipos')
                    .insert([{
                        orden_compra: ordenCompra,
                        razon_social: String(compraForm.razon_social || '').trim() || null,
                        ruc: String(compraForm.ruc || '').trim() || null,
                        direccion: String(compraForm.direccion || '').trim() || null,
                        mes_calendario: String(compraForm.mes_calendario || '').trim() || null,
                        fecha_compra: compraForm.fecha_compra || null,
                        observaciones: String(compraForm.observaciones || '').trim() || null
                    }])
                    .select()
                    .single()
                if (errCompra) throw errCompra
                compra = newCompra
            }

            const ordenCompraFinal = compra.orden_compra || ordenCompra
            const observacionCompra = String(compraForm.observaciones || '').trim() || null
            let totalCreados = 0

            for (const detalle of detallesNormalizados) {
                const { data: detalleCreado, error: errDet } = await supabase
                    .from('compras_equipos_detalles')
                    .insert([{
                        compra_id: compra.id,
                        tipo_equipo: detalle.tipo_equipo,
                        marca_id: detalle.marca_id,
                        modelo_id: detalle.modelo_id,
                        marca: detalle.marca,
                        modelo: detalle.modelo,
                        serie: detalle.serie,
                        codigo_patrimonial: detalle.codigo_patrimonial,
                        cantidad_pedida: 1,
                        cantidad_recibida: 1,
                        costo_unitario: detalle.costo_unitario,
                        procesador: detalle.procesador,
                        ram: detalle.ram,
                        almacenamiento: detalle.almacenamiento,
                        tipo_almacenamiento: detalle.tipo_almacenamiento,
                        sistema_operativo: detalle.sistema_operativo,
                        tamano_pantalla: detalle.tamano_pantalla,
                        direccion_mac: detalle.direccion_mac,
                        capacidad: detalle.capacidad,
                        numero_salidas: detalle.numero_salidas,
                        voltaje_proteccion: detalle.voltaje_proteccion,
                        condicion: detalle.condicion,
                        other: detalle.other
                    }])
                    .select()
                    .single()

                if (errDet) throw errDet

                const detalleId = detalleCreado.id
                const estado = determinarEstado(detalle.tipo_equipo, detalle.condicion)
                const { error: errBien } = await supabase
                    .from('bienes')
                    .insert([{
                        tipo_equipo: detalle.tipo_equipo,
                        marca_id: detalle.marca_id,
                        modelo_id: detalle.modelo_id,
                        marca: detalle.marca,
                        modelo: detalle.modelo,
                        serie: detalle.serie,
                        codigo_patrimonial: detalle.codigo_patrimonial,
                        orden_compra: ordenCompraFinal,
                        compra_equipo_detalle_id: detalleId,
                        estado,
                        condicion: detalle.condicion,
                        valor_compra: detalle.costo_unitario,
                        procesador: detalle.procesador,
                        ram: detalle.ram,
                        almacenamiento: detalle.almacenamiento,
                        tipo_almacenamiento: detalle.tipo_almacenamiento,
                        sistema_operativo: detalle.sistema_operativo,
                        tamano_pantalla: detalle.tamano_pantalla,
                        direccion_mac: detalle.direccion_mac,
                        capacidad: detalle.capacidad,
                        numero_salidas: detalle.numero_salidas,
                        voltaje_proteccion: detalle.voltaje_proteccion,
                        ubicacion_almacen: detalle.ubicacion,
                        other: detalle.other || observacionCompra || null
                    }])

                if (errBien) {
                    await supabase.from('compras_equipos_detalles').delete().eq('id', detalleId)
                    throw errBien
                }
                totalCreados++
            }

            mostrarToast(`✅ ${totalCreados} equipo(s) agregados a ${formatearCodigoOC(ordenCompraFinal)}`)
            loadStats(true).catch(err => console.warn('[useBienes]', err))
            cargarBienesPorCategoria(activeTab, true).catch(err => console.warn('[useBienes]', err))
            cargarEquiposOC().catch(err => console.warn('[useBienes]', err))
        } catch (error) {
            if (error.message === 'Validation failed') throw error
            mostrarToast(handleApiError(error, 'registrar compra de equipos'), 'error')
            throw error
        } finally {
            setLoading(false)
        }
    }

    const handleImportarExcelBienes = async (rows) => {
        let totalCreados = 0
        let conOC = 0
        let sinOC = 0
        let codigosDuplicados = 0
        const errors = []

        // Deduplicar codigos patrimoniales y series contra BD
        const codigosUsados = new Set()
        const { data: seriesExistentes } = await supabase
            .from('bienes')
            .select('serie')
            .not('serie', 'is', null)
        const seriesEnBD = new Set((seriesExistentes || []).map(s => s.serie.toLowerCase()))
        const { data: codigosExistentes } = await supabase
            .from('bienes')
            .select('codigo_patrimonial')
            .not('codigo_patrimonial', 'is', null)
        const existentes = new Set((codigosExistentes || []).map(c => c.codigo_patrimonial))
        for (const row of rows) {
            const cp = String(row.codigo_patrimonial || '').trim()
            if (cp) {
                if (codigosUsados.has(cp) || existentes.has(cp)) {
                    row.codigo_patrimonial = ''
                    codigosDuplicados++
                } else {
                    codigosUsados.add(cp)
                }
            }
        }

        // Verificar series contra BD y dentro del Excel
        const seriesEnImport = new Set()
        for (const row of rows) {
            const s = String(row.serie || '').trim().toLowerCase()
            if (s) {
                if (seriesEnBD.has(s) || seriesEnImport.has(s)) {
                    errors.push(`Serie ${row.serie}: ya existe en la base de datos`)
                    row._skip = true
                } else {
                    seriesEnImport.add(s)
                }
            }
        }

        const grouped = {}
        for (const row of rows) {
            const oc = String(row.orden_compra || '').trim()
            if (!grouped[oc]) grouped[oc] = []
            grouped[oc].push(row)
        }

        for (const [oc, grupo] of Object.entries(grouped)) {
            if (oc) {
                let compra
                const { data: existing } = await supabase
                    .from('compras_equipos')
                    .select('id')
                    .eq('orden_compra', oc)
                    .maybeSingle()
                if (existing) {
                    compra = existing
                    // Limpiar detalles huérfanos de intentos anteriores (sin bien asociado)
                    const { data: dets } = await supabase
                        .from('compras_equipos_detalles')
                        .select('id')
                        .eq('compra_id', compra.id)
                    if (dets && dets.length > 0) {
                        const detIds = dets.map(d => d.id)
                        const { data: bienesConDet } = await supabase
                            .from('bienes')
                            .select('compra_equipo_detalle_id')
                            .in('compra_equipo_detalle_id', detIds)
                        const idsConBien = new Set((bienesConDet || []).map(b => b.compra_equipo_detalle_id))
                        const idsHuérfanos = detIds.filter(id => !idsConBien.has(id))
                        if (idsHuérfanos.length > 0) {
                            await supabase
                                .from('compras_equipos_detalles')
                                .delete()
                                .in('id', idsHuérfanos)
                        }
                    }
                } else {
                    const first = grupo[0]
                    const { data: newCompra, error: errCompra } = await supabase
                        .from('compras_equipos')
                        .insert([{
                            orden_compra: oc,
                            razon_social: String(first.razon_social || '').trim() || null,
                            ruc: String(first.ruc || '').trim() || null,
                            direccion: String(first.direccion || '').trim() || null,
                            mes_calendario: String(first.mes_calendario || '').trim() || null,
                            fecha_compra: first.fecha_compra || null,
                            observaciones: first.other || null
                        }])
                        .select()
                        .single()
                    if (errCompra) { errors.push(`OC ${oc}: ${errCompra.message}`); continue }
                    compra = newCompra
                }

                for (const row of grupo) {
                    if (row._skip) continue
                    try {
                        const tipoEquipo = String(row.tipo_equipo || 'Otro').trim()
                        let marcaId = null
                        let modeloId = null
                        const marcaStr = String(row.marca || '').trim()
                        if (marcaStr) marcaId = await findOrCreateMarca(marcaStr)
                        const modeloStr = String(row.modelo || '').trim()
                        if (modeloStr && marcaId) modeloId = await findOrCreateModelo(modeloStr, marcaId)

                        const serieValue = String(row.serie || '').trim() || generarSerieUnica()

                        const { data: detalle, error: errDet } = await supabase
                            .from('compras_equipos_detalles')
                            .insert([{
                                compra_id: compra.id,
                                tipo_equipo: tipoEquipo,
                                marca_id: marcaId,
                                modelo_id: modeloId,
                                marca: marcaStr,
                                modelo: modeloStr,
                                serie: serieValue,
                                codigo_patrimonial: String(row.codigo_patrimonial || '').trim() || null,
                                codigo_ti: String(row.codigo_ti || '').trim() || null,
                                cantidad_recibida: 1,
                                costo_unitario: safeParseFloat(row.costo_unitario),
                                procesador: String(row.procesador || '').trim() || null,
                                ram: String(row.ram || '').trim() || null,
                                almacenamiento: String(row.almacenamiento || '').trim() || null,
                                tipo_almacenamiento: String(row.tipo_almacenamiento || '').trim() || null,
                                sistema_operativo: String(row.sistema_operativo || '').trim() || null,
                                tamano_pantalla: String(row.tamano_pantalla || '').trim() || null,
                                direccion_mac: String(row.direccion_mac || '').trim() || null,
                                capacidad: String(row.capacidad || '').trim() || null,
                                numero_salidas: safeParseInt(row.numero_salidas),
                                voltaje_proteccion: String(row.voltaje_proteccion || '').trim() || null,
                                condicion: String(row.condicion || 'Bueno').trim(),
                                other: String(row.other || '').trim() || null
                            }])
                            .select()
                            .single()
                        if (errDet) { errors.push(`Serie ${row.serie}: ${errDet.message}`); continue }

                        const estado = determinarEstado(tipoEquipo, row.condicion)
                        const { error: errBien } = await supabase
                            .from('bienes')
                            .insert([{
                                tipo_equipo: tipoEquipo,
                                marca_id: marcaId,
                                modelo_id: modeloId,
                                marca: marcaStr,
                                modelo: modeloStr,
                                serie: serieValue,
                                codigo_patrimonial: String(row.codigo_patrimonial || '').trim() || null,
                                codigo_ti: String(row.codigo_ti || '').trim() || null,
                                orden_compra: oc,
                                compra_equipo_detalle_id: detalle.id,
                                estado,
                                condicion: String(row.condicion || 'Bueno').trim(),
                                valor_compra: safeParseFloat(row.valor_compra ?? row.costo_unitario),
                                color: String(row.color || '').trim() || null,
                                anio_compra: safeParseInt(row.anio_compra),
                                color_toner: String(row.color_toner || '').trim() || null,
                                rendimiento: safeParseInt(row.rendimiento),
                                lote: String(row.lote || '').trim() || null,
                                fecha_vencimiento: row.fecha_vencimiento || null,
                                proveedor: String(row.proveedor || row.razon_social || '').trim() || null,
                                ubicacion_almacen: String(row.ubicacion_almacen || '').trim() || null,
                                procesador: String(row.procesador || '').trim() || null,
                                ram: String(row.ram || '').trim() || null,
                                almacenamiento: String(row.almacenamiento || '').trim() || null,
                                tipo_almacenamiento: String(row.tipo_almacenamiento || '').trim() || null,
                                sistema_operativo: String(row.sistema_operativo || '').trim() || null,
                                tamano_pantalla: String(row.tamano_pantalla || '').trim() || null,
                                direccion_mac: String(row.direccion_mac || '').trim() || null,
                                capacidad: String(row.capacidad || '').trim() || null,
                                numero_salidas: safeParseInt(row.numero_salidas),
                                voltaje_proteccion: String(row.voltaje_proteccion || '').trim() || null,
                                other: String(row.other || '').trim() || null
                            }])
                        if (errBien) {
                            await supabase.from('compras_equipos_detalles').delete().eq('id', detalle.id)
                            errors.push(`Bien ${row.serie}: ${errBien.message}`)
                            continue
                        }
                        totalCreados++
                        conOC++
                    } catch (e) {
                        errors.push(`${row.serie || '?'}: ${e.message}`)
                    }
                }
            } else {
                for (const row of grupo) {
                    if (row._skip) continue
                    try {
                        const tipoEquipo = String(row.tipo_equipo || 'Otro').trim()
                        let marcaId = null
                        let modeloId = null
                        const marcaStr = String(row.marca || '').trim()
                        if (marcaStr) marcaId = await findOrCreateMarca(marcaStr)
                        const modeloStr = String(row.modelo || '').trim()
                        if (modeloStr && marcaId) modeloId = await findOrCreateModelo(modeloStr, marcaId)

                        const estado = determinarEstado(tipoEquipo, row.condicion)
                        const { error: errBien } = await supabase
                            .from('bienes')
                            .insert([{
                                tipo_equipo: tipoEquipo,
                                marca_id: marcaId,
                                modelo_id: modeloId,
                                marca: marcaStr,
                                modelo: modeloStr,
                                serie: String(row.serie || '').trim() || generarSerieUnica(),
                                codigo_patrimonial: String(row.codigo_patrimonial || '').trim() || null,
                                codigo_ti: String(row.codigo_ti || '').trim() || null,
                                estado,
                                condicion: String(row.condicion || 'Bueno').trim(),
                                valor_compra: safeParseFloat(row.valor_compra ?? row.costo_unitario),
                                color: String(row.color || '').trim() || null,
                                anio_compra: safeParseInt(row.anio_compra),
                                color_toner: String(row.color_toner || '').trim() || null,
                                rendimiento: safeParseInt(row.rendimiento),
                                lote: String(row.lote || '').trim() || null,
                                fecha_vencimiento: row.fecha_vencimiento || null,
                                proveedor: String(row.proveedor || row.razon_social || '').trim() || null,
                                ubicacion_almacen: String(row.ubicacion_almacen || '').trim() || null,
                                procesador: String(row.procesador || '').trim() || null,
                                ram: String(row.ram || '').trim() || null,
                                almacenamiento: String(row.almacenamiento || '').trim() || null,
                                tipo_almacenamiento: String(row.tipo_almacenamiento || '').trim() || null,
                                sistema_operativo: String(row.sistema_operativo || '').trim() || null,
                                tamano_pantalla: String(row.tamano_pantalla || '').trim() || null,
                                direccion_mac: String(row.direccion_mac || '').trim() || null,
                                capacidad: String(row.capacidad || '').trim() || null,
                                numero_salidas: safeParseInt(row.numero_salidas),
                                voltaje_proteccion: String(row.voltaje_proteccion || '').trim() || null,
                                other: String(row.other || '').trim() || null
                            }])
                        if (errBien) { errors.push(`Bien ${row.serie}: ${errBien.message}`); continue }
                        totalCreados++
                        sinOC++
                    } catch (e) {
                        errors.push(`${row.serie || '?'}: ${e.message}`)
                    }
                }
            }
        }

        loadStats(true).catch(err => console.warn('[useBienes]', err))
        cargarBienesPorCategoria(activeTab, true).catch(err => console.warn('[useBienes]', err))
        if (activeTab === 'equipos') {
            cargarEquiposOC().catch(err => console.warn('[useBienes]', err))
        }

        return { success: errors.length === 0, count: totalCreados, conOC, sinOC, codigosDuplicados, errors }
    }

    const handleRegistrarCompra = async ({ compraForm, detalles, compraMode, selectedExistingCompra }) => {
        if (submittingRef.current) return

        const ordenCompra = String(compraForm.orden_compra || '').trim()
        if (compraMode === 'existente' && !selectedExistingCompra) {
            mostrarToast('Selecciona una orden de compra existente', 'error')
            throw new Error('Validation failed')
        }
        if (!ordenCompra) {
            mostrarToast('La orden de compra es obligatoria', 'error')
            throw new Error('Validation failed')
        }
        if (detalles.length === 0) {
            mostrarToast('Agrega al menos un modelo', 'error')
            throw new Error('Validation failed')
        }

        for (const detalle of detalles) {
            const marca = String(detalle.marca || '').trim()
            const modelo = String(detalle.modelo || '').trim()
            const pedida = Number(detalle.cantidad_pedida)
            const recibida = Number(detalle.cantidad_recibida)
            const etiqueta = modelo || marca || 'un modelo'

            if (!marca || !modelo) {
                mostrarToast(`Completa la marca y el modelo de ${etiqueta}`, 'error')
                throw new Error('Validation failed')
            }
            if (!Number.isInteger(pedida) || pedida < 1) {
                mostrarToast(`La Cant. Pedida de ${etiqueta} debe ser un entero mayor o igual a 1`, 'error')
                throw new Error('Validation failed')
            }
            if (!Number.isInteger(recibida) || recibida < 0) {
                mostrarToast(`La Cant. Recibida de ${etiqueta} debe ser un entero mayor o igual a 0`, 'error')
                throw new Error('Validation failed')
            }
            const costoRaw = String(detalle.costo_unitario ?? '').trim()
            if (costoRaw !== '') {
                const costo = Number(costoRaw)
                if (!Number.isFinite(costo) || costo < 0) {
                    mostrarToast(`El costo unitario de ${etiqueta} debe ser mayor o igual a 0`, 'error')
                    throw new Error('Validation failed')
                }
            }
        }

        const detallesConRecibido = detalles
            .map(detalle => {
                const recibido = Number(detalle.cantidad_recibida)
                const manuales = parsearSeriesManuales(detalle.series_manual)
                return { detalle, recibido, manuales }
            })
            .filter(item => item.recibido > 0)

        if (detallesConRecibido.length === 0) {
            mostrarToast('Agrega al menos un modelo con cantidad recibida mayor a 0', 'error')
            throw new Error('Validation failed')
        }

        const seriesGlobales = new Set()
        for (const item of detallesConRecibido) {
            const etiqueta = String(item.detalle.modelo || item.detalle.marca || 'un modelo').trim()
            if (item.manuales.length > 0) {
                if (item.manuales.length !== item.recibido) {
                    const detalleError = item.manuales.length < item.recibido
                        ? `Faltan ${item.recibido - item.manuales.length} series para ${item.recibido} unidades recibidas`
                        : `La cantidad de series manuales (${item.manuales.length}) supera la Cant. Recibida (${item.recibido})`
                    mostrarToast(`${detalleError} de ${etiqueta}.`, 'error')
                    throw new Error('Validation failed')
                }
                const setLocal = new Set(item.manuales)
                if (setLocal.size !== item.manuales.length) {
                    mostrarToast(`Hay series duplicadas en ${etiqueta}.`, 'error')
                    throw new Error('Validation failed')
                }
                for (const serie of item.manuales) {
                    if (seriesGlobales.has(serie)) {
                        mostrarToast(`Serie duplicada en el formulario: "${serie}".`, 'error')
                        throw new Error('Validation failed')
                    }
                    seriesGlobales.add(serie)
                }
            }
        }

        submittingRef.current = true

        let compra = null
        let wasExisting = false
        let totalCreados = 0

        try {
            setLoading(true)
            if (compraMode === 'existente' && selectedExistingCompra) {
                const { data: existing } = await supabase
                    .from('compras_toners')
                    .select('*')
                    .eq('id', selectedExistingCompra)
                    .single()
                compra = existing
                wasExisting = true
            } else {
                const { data: existingByOC } = await supabase
                    .from('compras_toners')
                    .select('*')
                    .eq('orden_compra', ordenCompra)
                    .limit(1)
                    .maybeSingle()

                if (existingByOC) {
                    compra = existingByOC
                    wasExisting = true
                    mostrarToast(`Se reutilizó la orden de compra existente: ${formatearCodigoOC(ordenCompra)}`, 'info')
                } else {
                    const { data: newCompra, error: errCompra } = await supabase
                        .from('compras_toners')
                        .insert([{
                            orden_compra: ordenCompra,
                            proveedor: String(compraForm.proveedor || '').trim() || null,
                            fecha_compra: compraForm.fecha_compra || null,
                            observaciones: String(compraForm.observaciones || '').trim() || null
                        }])
                        .select()
                        .single()
                    if (errCompra) throw errCompra
                    compra = newCompra
                }
            }

            let globalSerieCounter = 0
            for (const { detalle, recibido, manuales: seriesInput } of detallesConRecibido) {
                const esContenedor = detalle.tipo_equipo === 'Contenedor de Tóner (Residuo)'
                const marca = String(detalle.marca || '').trim()
                const modelo = String(detalle.modelo || '').trim()
                const colorToner = esContenedor ? null : (String(detalle.color_toner || '').trim() || null)
                const rendimiento = esContenedor ? null : safeParseInt(detalle.rendimiento)
                const lote = null
                const fechaVencimiento = null
                const ubicacion = String(detalle.ubicacion || '').trim() || null
                const costoUnitario = safeParseFloat(detalle.costo_unitario)
                const proveedor = String(compraForm.proveedor || '').trim() || null
                const usarManuales = seriesInput.length > 0

                const { data: detalleCreado, error: errDet } = await supabase
                    .from('compra_detalles')
                    .insert([{
                        compra_id: compra.id,
                        marca_id: detalle.marca_id || null,
                        modelo_id: detalle.modelo_id || null,
                        marca,
                        modelo,
                        color_toner: colorToner,
                        cantidad_pedida: Number(detalle.cantidad_pedida),
                        cantidad_recibida: recibido,
                        costo_unitario: costoUnitario,
                        lote,
                        rendimiento,
                        fecha_vencimiento: fechaVencimiento
                    }])
                    .select()
                    .single()

                if (errDet) throw errDet

                const detalleId = detalleCreado.id
                const bienesData = []
                const now = Date.now()
                const totalSeries = recibido

                const seriesEnBatch = new Set()
                for (let i = 0; i < totalSeries; i++) {
                    globalSerieCounter++
                    const numSerie = String(globalSerieCounter).padStart(3, '0')
                    const serieAuto = `${ordenCompra.replace(/[/\s]/g, '-')}-${numSerie}-${now}`
                    const serie = usarManuales ? seriesInput[i] : serieAuto

                    if (seriesEnBatch.has(serie)) {
                        await supabase.from('compra_detalles').delete().eq('id', detalleId)
                        throw new Error(`Serie duplicada en el formulario: "${serie}". Elimina las series duplicadas y vuelve a intentar.`)
                    }
                    seriesEnBatch.add(serie)

                    bienesData.push({
                        tipo_equipo: detalle.tipo_equipo || 'Tóner',
                        marca_id: detalle.marca_id || null,
                        modelo_id: detalle.modelo_id || null,
                        marca,
                        modelo,
                        color_toner: colorToner,
                        serie,
                        lote,
                        rendimiento,
                        orden_compra: ordenCompra,
                        proveedor,
                        compra_detalle_id: detalleId,
                        estado: 'Disponible',
                        condicion: 'Bueno',
                        valor_compra: costoUnitario,
                        ubicacion_almacen: ubicacion,
                        fecha_vencimiento: fechaVencimiento,
                        other: compraForm.observaciones || ''
                    })
                }

                const seriesValues = bienesData.map(b => b.serie)
                const { data: existentes } = await supabase
                    .from('bienes')
                    .select('serie')
                    .in('serie', seriesValues)

                if (existentes && existentes.length > 0) {
                    const duplicadas = existentes.map(e => e.serie)
                    await supabase.from('compra_detalles').delete().eq('id', detalleId)
                    throw new Error(`Serie(s) ya registrada(s) en el sistema: ${duplicadas.join(', ')}. Verifica las series e intenta de nuevo.`)
                }

                const { error: errBienes } = await supabase
                    .from('bienes')
                    .insert(bienesData)

                if (errBienes) {
                    await supabase.from('compra_detalles').delete().eq('id', detalleId)
                    throw errBienes
                }
                totalCreados += totalSeries
            }

            if (totalCreados === 0 && !wasExisting) {
                await supabase.from('compras_toners').delete().eq('id', compra.id)
            }

            mostrarToast(`✅ ${totalCreados} consumible(s) agregados a ${formatearCodigoOC(ordenCompra)}`)
            loadStats(true).catch(err => console.warn('[useBienes]', err))
            cargarBienesPorCategoria(activeTab, true).catch(err => console.warn('[useBienes]', err))
            cargarCompras(searchTerm).catch(err => console.warn('[useBienes]', err))
        } catch (error) {
            if (error.message === 'Validation failed') throw error
            if (totalCreados === 0 && !wasExisting && compra?.id) {
                await supabase.from('compras_toners').delete().eq('id', compra.id)
            }
            mostrarToast(handleApiError(error, 'registrar compra'), 'error')
            throw error
        } finally {
            submittingRef.current = false
            setLoading(false)
        }
    }

    const handleInputChange = (e) => {
        const { name, value } = e.target
        const tipoCambiado = name === 'tipo_equipo' && value !== formData.tipo_equipo
        setFormData(prev => {
            const next = { ...prev, [name]: value }
            if (name === 'tipo_equipo' && prev.tipo_equipo !== value) {
                const esTonerNuevo = TIPOS_CONSUMIBLES.includes(value)
                const esTonerPrevio = TIPOS_CONSUMIBLES.includes(prev.tipo_equipo)
                const aplicables = getCamposAplicables(value)
                Object.keys(next).forEach(k => {
                    if (!aplicables.has(k)) {
                        next[k] = ''
                    }
                })
                if (esTonerNuevo && !esTonerPrevio) {
                    ;['codigo_patrimonial', 'codigo_ti', 'anio_compra', 'orden_compra', 'valor_compra'].forEach(k => {
                        next[k] = ''
                    })
                }
                next.tipo_equipo = value
                if (esTonerNuevo) {
                    next.condicion = 'Bueno'
                    next.estado = 'Disponible'
                } else if (esTonerPrevio || !next.estado) {
                    next.estado = 'Activo'
                }
            }
            if (name === 'marca_id') {
                const marca = marcas.find(m => String(m.id) === value)
                next.marca = marca?.nombre || (next.marca || '')
                next.modelo_id = ''
                next.modelo = ''
            }
            if (name === 'modelo_id') {
                const modelo = modelos.find(m => String(m.id) === value)
                next.modelo = modelo?.nombre || (next.modelo || '')
            }
            if (name === 'marca') {
                const clean = String(value).trim()
                const match = marcas.find(m => m.nombre.toLowerCase() === clean.toLowerCase())
                const prevClean = String(prev.marca || '').trim()
                const marcaCambio = clean.toLowerCase() !== prevClean.toLowerCase()
                if (match) {
                    next.marca_id = String(match.id)
                    if (marcaCambio) {
                        next.modelo_id = ''
                        next.modelo = ''
                    }
                } else if (marcaCambio) {
                    next.marca_id = ''
                    next.modelo_id = ''
                    next.modelo = ''
                }
            }
            if (name === 'modelo') {
                const clean = String(value).trim()
                const match = modelos.find(m => String(m.marca_id) === String(prev.marca_id) && m.nombre.toLowerCase() === clean.toLowerCase())
                if (match) {
                    next.modelo_id = String(match.id)
                } else {
                    next.modelo_id = ''
                }
            }
            if (name === 'condicion' && !TIPOS_CONSUMIBLES.includes(prev.tipo_equipo)) {
                if (value === 'Malo' && prev.estado !== 'Inactivo') {
                    next.estado = 'Inactivo'
                } else if (value === 'Chatarra') {
                    next.estado = 'Dado de Baja'
                }
            }
            return next
        })
        if (name === 'marca_id') {
            const filtrados = modelos.filter(m => String(m.marca_id) === value)
            setModelosFiltrados(filtrados)
        }
        if (name === 'marca') {
            const clean = String(value).trim()
            const match = marcas.find(m => m.nombre.toLowerCase() === clean.toLowerCase())
            if (match) {
                const filtrados = modelos.filter(m => m.marca_id === match.id)
                setModelosFiltrados(filtrados)
            } else {
                setModelosFiltrados([])
            }
        }

        if (tipoCambiado) {
            agenteSolicitudRef.current += 1
            setConflictoDuplicado(null)
            setConflictosInline(CONFLICTOS_VACIOS)
            const deteccionCompatible = Boolean(deteccion) && (
                (deteccion.origen === 'equipo' && esTipoComputo(value)) ||
                (deteccion.origen === 'monitor' && value === 'Monitor')
            )
            if (!deteccionCompatible) {
                setMonitoresDetectados([])
                setMonitorSeleccionadoIndex(null)
                setDeteccion(null)
                setAgenteEstado({ fase: 'idle', mensaje: '', advertencia: '' })
            }
        }
    }

    const aplicarDatosEquipo = (datos) => {
        const marcaDetectada = String(datos.marca || '').trim()
        const modeloDetectado = String(datos.modelo || '').trim()
        const match = marcaDetectada ? marcas.find(m => m.nombre.toLowerCase() === marcaDetectada.toLowerCase()) : null
        const marcaId = match ? match.id : ''
        let modeloId = ''
        if (match && modeloDetectado) {
            const modeloMatch = modelos.find(
                m => m.marca_id === match.id && m.nombre.toLowerCase() === modeloDetectado.toLowerCase()
            )
            if (modeloMatch) modeloId = modeloMatch.id
        }

        setFormData(prev => {
            const next = { ...prev }
            const asignar = (campo, valor) => {
                if (String(valor ?? '').trim()) next[campo] = valor
            }
            if (marcaDetectada) {
                const marcaCambio = marcaDetectada.toLowerCase() !== String(prev.marca || '').trim().toLowerCase()
                next.marca = marcaDetectada
                next.marca_id = marcaId
                if (marcaCambio && !modeloDetectado) {
                    next.modelo = ''
                    next.modelo_id = ''
                }
            }
            if (modeloDetectado) {
                next.modelo = modeloDetectado
                next.modelo_id = modeloId
            }
            asignar('serie', datos.serie)
            asignar('procesador', datos.procesador)
            asignar('ram', datos.ram)
            asignar('almacenamiento', datos.almacenamiento)
            asignar('tipo_almacenamiento', datos.tipo_almacenamiento)
            asignar('sistema_operativo', datos.sistema_operativo)
            asignar('direccion_mac', datos.direccion_mac)
            return next
        })
        if (marcaDetectada) {
            setModelosFiltrados(match ? modelos.filter(m => m.marca_id === match.id) : [])
        }
    }

    const aplicarDatosMonitor = (datos) => {
        const marcaDetectada = String(datos.marca || '').trim()
        const modeloDetectado = String(datos.modelo || '').trim()
        const match = marcaDetectada ? marcas.find(m => m.nombre.toLowerCase() === marcaDetectada.toLowerCase()) : null
        const marcaId = match ? match.id : ''
        let modeloId = ''
        if (match && modeloDetectado) {
            const modeloMatch = modelos.find(
                m => m.marca_id === match.id && m.nombre.toLowerCase() === modeloDetectado.toLowerCase()
            )
            if (modeloMatch) modeloId = modeloMatch.id
        }

        setFormData(prev => {
            const next = { ...prev }
            if (marcaDetectada) {
                const marcaCambio = marcaDetectada.toLowerCase() !== String(prev.marca || '').trim().toLowerCase()
                next.marca = marcaDetectada
                next.marca_id = marcaId
                if (marcaCambio && !modeloDetectado) {
                    next.modelo = ''
                    next.modelo_id = ''
                }
            }
            if (modeloDetectado) {
                next.modelo = modeloDetectado
                next.modelo_id = modeloId
            }
            if (String(datos.serie ?? '').trim()) next.serie = datos.serie
            if (String(datos.tamano_pantalla ?? '').trim()) next.tamano_pantalla = datos.tamano_pantalla
            return next
        })
        if (marcaDetectada) {
            setModelosFiltrados(match ? modelos.filter(m => m.marca_id === match.id) : [])
        }
    }

    const procesarDeteccionEquipo = (raw) => {
        const errores = Array.isArray(raw?.errores) ? raw.errores.filter(Boolean) : []
        const permisos = raw?.permisos !== false && !errores.some(esErrorPermisos)
        const datos = normalizarDeteccionEquipo(raw)

        if (!tieneDatosDeteccion(datos)) {
            if (!permisos) {
                setAgenteEstado({
                    fase: 'permission',
                    mensaje: 'El agente no tiene permisos suficientes para leer los datos del equipo. Ejecuta agentito.exe como Administrador o usa el registro manual.',
                    advertencia: ''
                })
                return
            }
            if (raw?.ok === false) {
                setAgenteEstado({
                    fase: 'error',
                    mensaje: raw?.error
                        ? `El agente reportó un error: ${raw.error}`
                        : 'El agente no pudo obtener los datos del equipo. Puedes reintentar o continuar manualmente.',
                    advertencia: ''
                })
                return
            }
            setAgenteEstado({
                fase: 'empty',
                mensaje: 'El agente se conectó, pero no detectó datos del equipo. Puedes completarlos manualmente.',
                advertencia: ''
            })
            return
        }

        aplicarDatosEquipo(datos)
        setDeteccion({
            origen: 'equipo',
            datos,
            campos: camposDetectadosEquipo(datos),
            resumen: resumenEquipoDetectado(datos, 'equipo'),
            fecha: new Date().toISOString()
        })
        setAgenteDisponible(true)
        setAgenteEstado({
            fase: 'success',
            mensaje: 'Datos del equipo obtenidos con el agente.',
            advertencia: !permisos
                ? 'Algunos datos no se pudieron leer por permisos insuficientes.'
                : (raw?.ok === false && errores.length ? `Algunos datos no se pudieron leer: ${errores[0]}` : '')
        })
    }

    const procesarDeteccionMonitores = (raw) => {
        const esArreglo = Array.isArray(raw)
        const errores = esArreglo ? [] : (Array.isArray(raw?.errores) ? raw.errores.filter(Boolean) : [])
        const permisos = esArreglo ? true : (raw?.permisos !== false && !errores.some(esErrorPermisos))
        const listaRaw = esArreglo ? raw : (Array.isArray(raw?.monitores) ? raw.monitores : [])
        const monitores = listaRaw.map(normalizarDeteccionMonitor).filter(tieneDatosDeteccion)

        if (monitores.length === 0) {
            if (!permisos) {
                setAgenteEstado({
                    fase: 'permission',
                    mensaje: 'El agente no tiene permisos suficientes para consultar los monitores. Ejecuta agentito.exe como Administrador o usa el registro manual.',
                    advertencia: ''
                })
                return
            }
            if (!esArreglo && raw?.ok === false) {
                setAgenteEstado({
                    fase: 'error',
                    mensaje: raw?.error
                        ? `El agente reportó un error: ${raw.error}`
                        : 'El agente no pudo consultar los monitores conectados.',
                    advertencia: ''
                })
                return
            }
            setAgenteEstado({
                fase: 'empty',
                mensaje: 'No se detectaron monitores conectados. Verifica que estén encendidos y conectados, o completa el registro manual.',
                advertencia: ''
            })
            return
        }

        setMonitoresDetectados(monitores)
        setMonitorSeleccionadoIndex(0)
        aplicarDatosMonitor(monitores[0])
        setDeteccion({
            origen: 'monitor',
            datos: monitores[0],
            campos: camposDetectadosMonitor(monitores[0]),
            resumen: resumenEquipoDetectado(monitores[0], 'monitor'),
            fecha: new Date().toISOString(),
            indice: 0,
            total: monitores.length
        })
        setAgenteDisponible(true)
        setAgenteEstado({
            fase: 'success',
            mensaje: monitores.length > 1
                ? `Se detectaron ${monitores.length} monitores. Selecciona cuál registrar.`
                : 'Monitor detectado con el agente.',
            advertencia: !permisos
                ? 'Algunos datos no se pudieron leer por permisos insuficientes.'
                : (!esArreglo && raw?.ok === false && errores.length ? `Algunos datos no se pudieron leer: ${errores[0]}` : '')
        })
    }

    const obtenerDatosConAgente = async () => {
        const tipo = formData.tipo_equipo
        if (!esTipoAsistido(tipo)) return
        const solicitud = ++agenteSolicitudRef.current

        setConflictoDuplicado(null)
        setAgenteEstado({ fase: 'checking', mensaje: 'Comprobando conexión con el agente...', advertencia: '' })

        const ping = await fetchAgentito('/api/ping', 4000)
        if (solicitud !== agenteSolicitudRef.current) return
        if (!ping) {
            setAgenteDisponible(false)
            setAgenteEstado({
                fase: 'unavailable',
                mensaje: 'No se pudo conectar con el agente. Verifica que agentito.exe esté ejecutándose en este equipo o continúa con el registro manual.',
                advertencia: ''
            })
            return
        }
        setAgenteDisponible(true)

        setAgenteEstado({
            fase: 'loading',
            mensaje: tipo === 'Monitor'
                ? 'Buscando monitores conectados...'
                : 'Obteniendo datos técnicos del equipo...',
            advertencia: ''
        })

        try {
            const endpoint = tipo === 'Monitor' ? '/api/monitor' : '/api/info'
            const res = await fetchAgentito(endpoint, 30000)
            if (solicitud !== agenteSolicitudRef.current) return
            if (!res) {
                setAgenteEstado({
                    fase: 'unavailable',
                    mensaje: 'El agente no respondió a tiempo. Puedes reintentar o continuar con el registro manual.',
                    advertencia: ''
                })
                return
            }
            let raw
            try {
                raw = await res.json()
            } catch {
                if (solicitud !== agenteSolicitudRef.current) return
                setAgenteEstado({
                    fase: 'error',
                    mensaje: 'El agente respondió con datos inválidos. Intenta nuevamente o usa el registro manual.',
                    advertencia: ''
                })
                return
            }
            if (solicitud !== agenteSolicitudRef.current) return
            if (tipo === 'Monitor') {
                procesarDeteccionMonitores(raw)
            } else {
                procesarDeteccionEquipo(raw)
            }
        } catch (error) {
            if (solicitud !== agenteSolicitudRef.current) return
            console.warn('[useBienes] Error consultando agente:', error)
            setAgenteEstado({
                fase: 'error',
                mensaje: 'Ocurrió un error al consultar el agente. Puedes reintentar o continuar manualmente.',
                advertencia: ''
            })
        }
    }

    const seleccionarMonitor = (index) => {
        const monitor = monitoresDetectados[index]
        if (!monitor) return
        setMonitorSeleccionadoIndex(index)
        aplicarDatosMonitor(monitor)
        setDeteccion({
            origen: 'monitor',
            datos: monitor,
            campos: camposDetectadosMonitor(monitor),
            resumen: resumenEquipoDetectado(monitor, 'monitor'),
            fecha: new Date().toISOString(),
            indice: index,
            total: monitoresDetectados.length
        })
    }

    const aplicarDeteccionPendiente = () => {
        if (!deteccionPendiente) return
        const datos = deteccionPendiente.datos || {}
        if (deteccionPendiente.origen === 'monitor') {
            aplicarDatosMonitor(datos)
        } else {
            aplicarDatosEquipo(datos)
        }
        setDeteccion({
            ...deteccionPendiente,
            campos: deteccionPendiente.campos || (deteccionPendiente.origen === 'monitor'
                ? camposDetectadosMonitor(datos)
                : camposDetectadosEquipo(datos)),
            resumen: deteccionPendiente.resumen || resumenEquipoDetectado(datos, deteccionPendiente.origen),
            fecha: deteccionPendiente.fecha || new Date().toISOString()
        })
        setDeteccionPendiente(null)
        mostrarToast('Datos detectados aplicados. Revisa y guarda los cambios.', 'success')
    }

    const limpiarDeteccion = () => {
        agenteSolicitudRef.current += 1
        setMonitoresDetectados([])
        setMonitorSeleccionadoIndex(null)
        setAgenteEstado({ fase: 'idle', mensaje: '', advertencia: '' })
        setDeteccion(null)
        setConflictoDuplicado(null)
    }

    function normalizeName(str) {
      if (!str) return ''
      const cleaned = str.trim().replace(/\s+/g, ' ')
      if (!cleaned) return ''
      if (cleaned === cleaned.toLowerCase()) {
        return cleaned.charAt(0).toUpperCase() + cleaned.slice(1)
      }
      return cleaned
    }

    async function findOrCreateMarca(name) {
      if (!name) return null
      const normalized = normalizeName(name)
      if (!normalized) return null

      const existing = marcas.find(m => m.nombre.toLowerCase() === normalized.toLowerCase())
      if (existing) return existing.id

      const { data: existingDb } = await supabase
        .from('marcas')
        .select('id')
        .ilike('nombre', normalized)
        .maybeSingle()
      if (existingDb) return existingDb.id

      const { data: created, error } = await supabase
        .from('marcas')
        .insert([{ nombre: normalized }])
        .select()
        .single()

      if (error) {
        if (error.code === '23505') {
          const { data: retry } = await supabase
            .from('marcas')
            .select('id')
            .ilike('nombre', normalized)
            .single()
          return retry?.id || null
        }
        throw error
      }

      setMarcas(prev => [...prev, created].sort((a, b) => a.nombre.localeCompare(b.nombre)))
      return created.id
    }

    async function findOrCreateModelo(name, marcaId) {
      if (!name || !marcaId) return null
      const normalized = normalizeName(name)
      if (!normalized) return null

      const existing = modelos.find(m => m.nombre.toLowerCase() === normalized.toLowerCase() && String(m.marca_id) === String(marcaId))
      if (existing) return existing.id

      const { data: existingDb } = await supabase
        .from('modelos')
        .select('id')
        .eq('marca_id', marcaId)
        .ilike('nombre', normalized)
        .maybeSingle()
      if (existingDb) return existingDb.id

      const { data: created, error } = await supabase
        .from('modelos')
        .insert([{ nombre: normalized, marca_id: marcaId }])
        .select()
        .single()

      if (error) {
        if (error.code === '23505') {
          const { data: retry } = await supabase
            .from('modelos')
            .select('id')
            .eq('marca_id', marcaId)
            .ilike('nombre', normalized)
            .single()
          return retry?.id || null
        }
        throw error
      }

      setModelos(prev => [...prev, created].sort((a, b) => a.nombre.localeCompare(b.nombre)))
      return created.id
    }

    const handleSerieBlur = async (e) => {
        const value = e.target.value?.trim()
        if (!value) { setSerieError(''); return }

        // Si estamos editando y la serie no cambió, no validar
        if (editMode && selectedBien?.serie === value) {
            setSerieError('')
            return
        }

        if (/^SIN-SERIE-/i.test(value)) {
            setSerieError('Este patrón está reservado para auto-generación. Deje el campo vacío.')
            return
        }

        try {
            let query = supabase.from('bienes').select('id', { count: 'exact', head: true }).eq('serie', value)
            if (editMode && selectedBien?.id) query = query.neq('id', selectedBien.id)
            const { count } = await query
            setSerieError(count > 0 ? 'Este número de serie ya existe en otro bien' : '')
        } catch { setSerieError('Error al validar la serie') }
    }

    const verEnSuPestana = (destino) => {
        if (!destino) return
        const gen = ++loadGenRef.current
        setActiveTab(destino.tab)
        setSubFiltroTipo(destino.chip || 'todos')
        setSearchTerm('')
        setDebouncedSearch('')
        setFiltroOC('todos')
        setCurrentPage(1)
        setVistaResetKey(k => k + 1)
        cache.delete(`bienes_${destino.tab}`)

        if (destino.tab === 'consumibles') {
            setBienes([])
            cargarCompras('', gen).catch(err => console.warn('[useBienes]', err))
        } else if (destino.tab === 'equipos') {
            setBienes([])
            cargarEquiposOC(gen).catch(err => console.warn('[useBienes]', err))
        } else {
            cargarBienesPorCategoria(destino.tab, true, gen).catch(err => console.warn('[useBienes]', err))
        }
        loadStats(true).catch(err => console.warn('[useBienes]', err))
    }

    const limpiarEstadoAgente = () => {
        agenteSolicitudRef.current += 1
        setMonitoresDetectados([])
        setMonitorSeleccionadoIndex(null)
        setAgenteEstado({ fase: 'idle', mensaje: '', advertencia: '' })
        setAgenteDisponible(null)
        setDeteccion(null)
        setConflictoDuplicado(null)
        setConflictosInline(CONFLICTOS_VACIOS)
        setDeteccionPendiente(null)
    }

    const abrirNuevoBien = () => {
        const contexto = resolverContextoRegistro(activeTab, subFiltroTipo)
        const tipoInicial = contexto.tipoInicial || ''
        const base = { ...emptyForm, tipo_equipo: tipoInicial }

        if (tipoInicial) {
            const esConsumible = TIPOS_CONSUMIBLES.includes(tipoInicial)
            base.estado = esConsumible ? 'Disponible' : 'Activo'
            if (esConsumible) {
                base.condicion = 'Bueno'
                base.anio_compra = null
                base.codigo_patrimonial = ''
                base.codigo_ti = null
                base.orden_compra = ''
                base.valor_compra = ''
            }
        } else if (contexto.grupo === 'consumibles') {
            base.codigo_patrimonial = ''
            base.codigo_ti = null
            base.anio_compra = null
            base.orden_compra = ''
            base.valor_compra = ''
        }

        setEditMode(false)
        setSelectedBien(null)
        setModelosFiltrados([])
        limpiarEstadoAgente()
        setSerieError('')
        setContextoRegistro(contexto)
        setFormData(base)
        setOpenDrawer(true)
    }

    const abrirNuevoBienEstacion = (codigoTi, tipo = 'Monitor') => {
        const codigo = String(codigoTi || '').trim()
        const tipoValido = tipo === 'Estabilizador' ? 'Estabilizador' : 'Monitor'
        if (!codigo) return
        const contexto = {
            modo: 'estacion',
            grupo: 'estaciones',
            grupoLabel: tipoValido,
            tipoInicial: tipoValido,
            subtipos: [],
            codigoTi: codigo
        }
        const base = {
            ...emptyForm,
            tipo_equipo: tipoValido,
            codigo_ti: codigo,
            estado: 'Activo',
            condicion: 'Bueno'
        }

        setEditMode(false)
        setSelectedBien(null)
        setModelosFiltrados([])
        limpiarEstadoAgente()
        setSerieError('')
        setContextoRegistro(contexto)
        setFormData(base)
        setOpenDrawer(true)
    }

    const abrirNuevoMonitorEstacion = (codigoTi) => abrirNuevoBienEstacion(codigoTi, 'Monitor')
    const abrirNuevoEstabilizadorEstacion = (codigoTi) => abrirNuevoBienEstacion(codigoTi, 'Estabilizador')

    const handleSubmit = async (opciones = {}) => {
        if (submittingRef.current) return
        if (!formData.tipo_equipo) {
            mostrarToast('El tipo de equipo es obligatorio', 'error')
            return
        }

        const esConsumible = TIPOS_CONSUMIBLES.includes(formData.tipo_equipo)
        const esContenedorResiduo = formData.tipo_equipo === 'Contenedor de Tóner (Residuo)'
        if (esConsumible) {
            if (!String(formData.marca || '').trim()) {
                mostrarToast('La marca es obligatoria para consumibles', 'error')
                return
            }
            if (!String(formData.modelo || '').trim()) {
                mostrarToast('El modelo es obligatorio para consumibles', 'error')
                return
            }
        }

        submittingRef.current = true
        try {
            const serieIngresada = String(formData.serie || '').trim()
            if (/^SIN-SERIE-/i.test(serieIngresada)) {
                mostrarToast('El patrón "SIN-SERIE-*" está reservado para auto-generación. Deje el campo vacío.', 'error')
                return
            }

            const conflictos = await buscarConflictos(formData, editMode ? selectedBien?.id : null)
            if (conflictos.duros.length > 0) {
                setConflictoDuplicado({ ...conflictos, esEdicion: editMode })
                return
            }
            if (conflictos.blandos.length > 0 && !opciones.forzarBlandos) {
                setConflictoDuplicado({ ...conflictos, esEdicion: editMode })
                return
            }

            let marcaId = formData.marca_id
            if (formData.marca && (!marcaId || !marcas.some(m => String(m.id) === marcaId))) {
                marcaId = await findOrCreateMarca(formData.marca)
            }

            let modeloId = formData.modelo_id
            if (formData.modelo && marcaId && (!modeloId || !modelos.some(m => String(m.id) === modeloId))) {
                modeloId = await findOrCreateModelo(formData.modelo, marcaId)
            }

            let serie = formData.serie?.trim()
            if (!serie) {
                serie = generarSerieUnica()
                setFormData(prev => ({ ...prev, serie }))
                mostrarToast(`Serie auto-generada: ${serie}`, 'success')
            }

            const safeFields = [
                'tipo_equipo', 'marca', 'modelo', 'marca_id', 'modelo_id',
                'serie', 'codigo_patrimonial', 'codigo_ti', 'anio_compra',
                'orden_compra', 'condicion', 'valor_compra', 'estado',
                'color_toner', 'color', 'rendimiento', 'lote',
                'fecha_vencimiento', 'proveedor', 'ubicacion_almacen', 'other',
                'procesador', 'ram', 'almacenamiento', 'tipo_almacenamiento',
                'sistema_operativo', 'direccion_mac', 'tamano_pantalla',
                'capacidad', 'numero_salidas', 'voltaje_proteccion'
            ]
            const sanitized = {}
            safeFields.forEach(k => {
                const val = formData[k]
                if (k === 'marca_id' || k === 'modelo_id') {
                    sanitized[k] = val || null
                } else {
                    sanitized[k] = val
                }
            })
            sanitized.marca_id = marcaId
            sanitized.modelo_id = modeloId
            sanitized.serie = String(serie || '').trim().slice(0, 50)
            if (typeof sanitized.marca === 'string') sanitized.marca = sanitized.marca.trim().slice(0, 50)
            if (typeof sanitized.modelo === 'string') sanitized.modelo = sanitized.modelo.trim().slice(0, 50)
            if (typeof sanitized.color === 'string') sanitized.color = sanitized.color.trim().slice(0, 30)
            if (typeof sanitized.color_toner === 'string') sanitized.color_toner = sanitized.color_toner.trim().slice(0, 50)
            if (typeof sanitized.codigo_patrimonial === 'string') sanitized.codigo_patrimonial = sanitized.codigo_patrimonial.trim().slice(0, 20)
            if (typeof sanitized.codigo_ti === 'string') sanitized.codigo_ti = sanitized.codigo_ti.trim().slice(0, 50)
            if (typeof sanitized.capacidad === 'string') sanitized.capacidad = sanitized.capacidad.trim().slice(0, 50)
            if (typeof sanitized.voltaje_proteccion === 'string') sanitized.voltaje_proteccion = sanitized.voltaje_proteccion.trim().slice(0, 100)
            if (typeof sanitized.direccion_mac === 'string' && sanitized.direccion_mac.trim()) {
                sanitized.direccion_mac = formatearMac(sanitized.direccion_mac)
            }
            const nullableFields = ['fecha_vencimiento', 'valor_compra', 'rendimiento', 'anio_compra', 'codigo_ti', 'color', 'codigo_patrimonial',
                'color_toner', 'procesador', 'ram', 'almacenamiento', 'tipo_almacenamiento', 'sistema_operativo', 'direccion_mac', 'tamano_pantalla',
                'capacidad', 'numero_salidas', 'voltaje_proteccion',
                'ubicacion_almacen', 'proveedor', 'lote', 'other']
            nullableFields.forEach(f => {
                if (sanitized[f] === '') sanitized[f] = null
            })
            sanitized.valor_compra = safeParseFloat(formData.valor_compra)
            sanitized.anio_compra = safeParseInt(formData.anio_compra)
            sanitized.rendimiento = safeParseInt(formData.rendimiento)
            const salidasRaw = String(formData.numero_salidas ?? '').trim()
            if (salidasRaw === '') {
                sanitized.numero_salidas = null
            } else {
                const salidas = Number(salidasRaw)
                sanitized.numero_salidas = Number.isInteger(salidas) && salidas >= 0 ? salidas : null
            }

            if (esConsumible) {
                if (!editMode) {
                    sanitized.color = null
                    sanitized.codigo_patrimonial = null
                    sanitized.codigo_ti = null
                    sanitized.anio_compra = null
                    sanitized.orden_compra = null
                    sanitized.valor_compra = null
                    sanitized.lote = null
                    sanitized.fecha_vencimiento = null
                    sanitized.proveedor = null
                }
                if (esContenedorResiduo) {
                    sanitized.color_toner = null
                    sanitized.rendimiento = null
                    sanitized.lote = null
                    sanitized.fecha_vencimiento = null
                }
            }

            if (!sanitized.estado) {
                sanitized.estado = determinarEstado(sanitized.tipo_equipo, sanitized.condicion)
            } else if (!TIPOS_CONSUMIBLES.includes(sanitized.tipo_equipo)) {
                if (sanitized.condicion === 'Malo' && sanitized.estado !== 'Inactivo') {
                    sanitized.estado = 'Inactivo'
                } else if (sanitized.condicion === 'Chatarra') {
                    sanitized.estado = 'Dado de Baja'
                }
            }

            if (editMode) {
                if (!selectedBien?.id) {
                    mostrarToast('Error: bien no encontrado para editar', 'error')
                    return
                }

                const estadoFinal = sanitized.condicion === 'Chatarra' ? 'Dado de Baja'
                    : sanitized.condicion === 'Malo' && sanitized.estado === 'Activo' ? 'Inactivo'
                    : sanitized.estado

                if (estadoFinal === 'Dado de Baja' || estadoFinal === 'Inactivo') {
                    const { data: asignacionActiva } = await supabase
                        .from('asignaciones')
                        .select('id')
                        .eq('bien_id', selectedBien.id)
                        .eq('estado_asignacion', 'Activo')
                        .limit(1)

                    let tonerActivo = null
                    if (['Impresora', 'Multifuncional'].includes(selectedBien.tipo_equipo)) {
                        const res = await supabase
                            .from('asignacion_toners')
                            .select('id')
                            .eq('impresora_id', selectedBien.id)
                            .eq('estado', 'Activo')
                            .limit(1)
                        tonerActivo = res.data
                    }

                    if (asignacionActiva?.length > 0 || tonerActivo?.length > 0) {
                        const msg = tonerActivo?.length > 0
                            ? '⚠️ Esta impresora tiene una asignación de tóner activa. Debe finalizarla desde Gestión de Toners primero.'
                            : '⚠️ Este bien tiene una asignación activa. Debe realizar la devolución o baja desde Asignaciones primero.'
                        mostrarToast(msg, 'error')
                        submittingRef.current = false
                        return
                    }
                }

                const { error } = await supabase
                    .from('bienes')
                    .update(sanitized)
                    .eq('id', selectedBien.id)

                if (error) throw error
                mostrarToast(
                    `Bien existente actualizado correctamente${opciones.forzarBlandos ? ' (duplicado confirmado)' : ''}`,
                    'success',
                    {
                        actionLabel: 'Ir a Asignaciones',
                        onAction: () => navigate('/asignaciones')
                    }
                )

                if (selectedBien?.estado !== sanitized.estado) {
                    const { data: tipoMov } = await supabase
                        .from('tipos_movimiento')
                        .select('id')
                        .ilike('nombre', 'Cambio de Estado')
                        .maybeSingle()
                    const tipoMovId = tipoMov?.id
                    if (tipoMovId) {
                        await supabase.from('historial_movimientos').insert([{
                            bien_id: selectedBien.id,
                            tipo_movimiento_id: tipoMovId,
                            fecha_movimiento: new Date().toISOString().split('T')[0],
                            observaciones: `Estado cambiado de "${selectedBien.estado}" a "${sanitized.estado}" manualmente desde Bienes`
                        }]).catch(err => console.warn('[useBienes] Error registrando historial:', err))
                    } else {
                        console.warn('[useBienes] No se encontró tipo_movimiento "Cambio de Estado" — historial omitido')
                    }
                }
            } else {
                const { error } = await supabase
                    .from('bienes')
                    .insert([sanitized])

                if (error) throw error

                const destino = getDestinoTipo(sanitized.tipo_equipo)
                const visible = esVisibleEnVista(sanitized, {
                    activeTab,
                    subFiltroTipo,
                    searchTerm,
                    filtroOC,
                    currentPage,
                    codigosEstacion
                })
                const esContextoEstacion = contextoRegistro?.modo === 'estacion' && contextoRegistro?.codigoTi
                const estacionDestino = String(sanitized.codigo_ti || '').trim()
                const monitorVinculado = sanitized.tipo_equipo === 'Monitor' && Boolean(estacionDestino)
                const etiquetaEstacion = esContextoEstacion
                    ? contextoRegistro.codigoTi
                    : (monitorVinculado ? estacionDestino : '')
                const sufijoDuplicado = opciones.forzarBlandos ? ' (duplicado confirmado)' : ''
                const etiquetaTipoAgregado = getTipoLabel(sanitized.tipo_equipo) || 'Bien'

                if (!visible && destino) {
                    mostrarToast(
                        `${etiquetaEstacion ? `${etiquetaTipoAgregado} agregado a la estación` : 'Bien registrado'}${etiquetaEstacion ? ` ${etiquetaEstacion}` : ''}${sufijoDuplicado}. La vista actual lo oculta; puedes abrirlo en ${destino.destinoLabel}.`,
                        'success',
                        {
                            actionLabel: 'Ver en su pestaña',
                            onAction: () => verEnSuPestana(destino)
                        }
                    )
                } else {
                    mostrarToast(
                        etiquetaEstacion
                            ? `${etiquetaTipoAgregado} agregado a la estación ${etiquetaEstacion}${sufijoDuplicado}`
                            : `Bien registrado correctamente${sufijoDuplicado}`,
                        'success',
                        {
                            actionLabel: 'Ir a Asignaciones',
                            onAction: () => navigate('/asignaciones')
                        }
                    )
                }
            }

            setOpenDrawer(false)
            resetForm()
            const gen = ++loadGenRef.current
            cargarCatalogo(true).catch(err => console.warn('[useBienes]', err))
            loadStats(true).catch(err => console.warn('[useBienes]', err))
            cargarBienesPorCategoria(activeTab, true, gen).catch(err => console.warn('[useBienes]', err))
            if (activeTab === 'consumibles') {
                cargarCompras(debouncedSearch, gen).catch(err => console.warn('[useBienes]', err))
            } else if (activeTab === 'equipos') {
                cargarEquiposOC(gen).catch(err => console.warn('[useBienes]', err))
            }
        } catch (error) {
            const esDuplicado = error?.code === '23505' || /duplicate key|already exists/i.test(String(error?.message || ''))
            if (esDuplicado && !editMode) {
                try {
                    const conflictos = await buscarConflictos(formData, null)
                    if (conflictos.duros.length > 0) {
                        setConflictoDuplicado({ ...conflictos, esEdicion: false })
                        return
                    }
                } catch (buscarError) {
                    console.warn('[useBienes] No se pudo identificar el duplicado:', buscarError)
                }
            }
            mostrarToast(handleApiError(error, 'guardar bien'), 'error')
        } finally {
            submittingRef.current = false
        }
    }

    const handleEdit = async (bien, opciones = {}) => {
        agenteSolicitudRef.current += 1
        setEditMode(true)
        setContextoRegistro(null)
        setSelectedBien(bien)
        setMonitoresDetectados([])
        setMonitorSeleccionadoIndex(null)
        setAgenteEstado({ fase: 'idle', mensaje: '', advertencia: '' })
        setDeteccion(null)
        setConflictoDuplicado(null)
        setConflictosInline(CONFLICTOS_VACIOS)
        setDeteccionPendiente(opciones.deteccionPendiente || null)

        let resolvedMarcaId = bien.marca_id || ''
        let resolvedModeloId = bien.modelo_id || ''

        if (!resolvedMarcaId && bien.marca) {
            const match = marcas.find(m => m.nombre.toLowerCase() === bien.marca.toLowerCase())
            if (match) {
                resolvedMarcaId = String(match.id)
            }
        }

        if (!resolvedMarcaId && bien.marca) {
            try {
                const newId = await findOrCreateMarca(bien.marca)
                if (newId) resolvedMarcaId = String(newId)
            } catch (e) {
                console.warn('[handleEdit] Error creando marca:', e)
            }
        }

        if (resolvedMarcaId && !resolvedModeloId && bien.modelo) {
            const modeloMatch = modelos.find(
                m => String(m.marca_id) === resolvedMarcaId && m.nombre.toLowerCase() === bien.modelo.toLowerCase()
            )
            if (modeloMatch) {
                resolvedModeloId = String(modeloMatch.id)
            }
        }

        if (resolvedMarcaId && !resolvedModeloId && bien.modelo) {
            try {
                const newId = await findOrCreateModelo(bien.modelo, resolvedMarcaId)
                if (newId) resolvedModeloId = String(newId)
            } catch (e) {
                console.warn('[handleEdit] Error creando modelo:', e)
            }
        }

        const esConsumibleEdit = TIPOS_CONSUMIBLES.includes(bien.tipo_equipo)
        setFormData({
            tipo_equipo: bien.tipo_equipo || '',
            marca: bien.marca || '',
            modelo: bien.modelo || '',
            marca_id: resolvedMarcaId,
            modelo_id: resolvedModeloId,
            color: bien.color || '',
            other: bien.other || '',
            codigo_ti: bien.codigo_ti || '',
            codigo_patrimonial: bien.codigo_patrimonial || '',
            serie: bien.serie || '',
            anio_compra: bien.anio_compra ?? (esConsumibleEdit ? '' : new Date().getFullYear()),
            orden_compra: bien.orden_compra ?? '',
            condicion: bien.condicion ?? 'Bueno',
            valor_compra: bien.valor_compra ?? '',
            estado: bien.estado ?? (esConsumibleEdit ? 'Disponible' : 'Activo'),
            color_toner: bien.color_toner ?? '',
            rendimiento: bien.rendimiento ?? '',
            lote: bien.lote || '',
            fecha_vencimiento: bien.fecha_vencimiento || '',
            proveedor: bien.proveedor || '',
            ubicacion_almacen: bien.ubicacion_almacen || '',
            procesador: bien.procesador || '',
            ram: bien.ram || '',
            almacenamiento: bien.almacenamiento || '',
            tipo_almacenamiento: bien.tipo_almacenamiento || '',
            sistema_operativo: bien.sistema_operativo || '',
            direccion_mac: bien.direccion_mac || '',
            tamano_pantalla: bien.tamano_pantalla || '',
            capacidad: bien.capacidad || '',
            numero_salidas: bien.numero_salidas ?? '',
            voltaje_proteccion: bien.voltaje_proteccion || ''
        })
        if (resolvedMarcaId) {
            const filtrados = modelos.filter(m => String(m.marca_id) === resolvedMarcaId)
            setModelosFiltrados(filtrados)
        }
        setOpenDrawer(true)
    }

    const cerrarConflictoDuplicado = () => {
        setConflictoDuplicado(null)
    }

    const continuarConDuplicado = () => {
        setConflictoDuplicado(null)
        handleSubmit({ forzarBlandos: true })
    }

    const actualizarExistente = async (existente) => {
        if (!existente) return
        const pendiente = deteccion ? { ...deteccion } : null
        setConflictoDuplicado(null)
        await handleEdit(existente, { deteccionPendiente: pendiente })
    }

    const handleDelete = (bien) => {
        setDeleteTarget(bien)
    }

    const confirmDelete = async () => {
        if (!deleteTarget) return
        try {
            const [asigCount, tonerCount] = await Promise.all([
                supabase
                    .from('asignaciones')
                    .select('id', { count: 'exact', head: true })
                    .eq('bien_id', deleteTarget.id)
                    .limit(1),
                supabase
                    .from('asignacion_toners')
                    .select('id', { count: 'exact', head: true })
                    .eq('toner_id', deleteTarget.id)
                    .limit(1)
            ])

            if ((asigCount.count || 0) > 0) {
                mostrarToast('No se puede eliminar porque el bien tiene asignaciones registradas', 'error')
                return
            }
            if ((tonerCount.count || 0) > 0) {
                mostrarToast('No se puede eliminar porque el tóner tiene asignaciones registradas', 'error')
                return
            }

            const { error } = await supabase
                .from('bienes')
                .delete()
                .eq('id', deleteTarget.id)

            if (error) throw error
            mostrarToast('Bien eliminado correctamente')
            loadStats(true).catch(err => console.warn('[useBienes]', err))
            cargarBienesPorCategoria(activeTab, true).catch(err => console.warn('[useBienes]', err))
            if (activeTab === 'consumibles') {
                cargarCompras(debouncedSearch).catch(err => console.warn('[useBienes]', err))
            } else if (activeTab === 'equipos') {
                cargarEquiposOC().catch(err => console.warn('[useBienes]', err))
            }
        } catch (error) {
            mostrarToast(handleApiError(error, 'eliminar bien'), 'error')
        } finally {
            setDeleteTarget(null)
        }
    }

    const handleEliminarOC = (compra, tipo) => {
        setDeleteOCTarget({ compra, tipo })
    }

    const confirmEliminarOC = async () => {
        if (!deleteOCTarget) return
        const { compra, tipo } = deleteOCTarget
        try {
            let detalleIds
            let deleteTable

            if (tipo === 'toners') {
                const { data: detalles } = await supabase
                    .from('compra_detalles')
                    .select('id')
                    .eq('compra_id', compra.id)
                detalleIds = (detalles || []).map(d => d.id)
                deleteTable = 'compras_toners'
            } else {
                const { data: detalles } = await supabase
                    .from('compras_equipos_detalles')
                    .select('id')
                    .eq('compra_id', compra.id)
                detalleIds = (detalles || []).map(d => d.id)
                deleteTable = 'compras_equipos'
            }

            const bienKey = tipo === 'toners' ? 'compra_detalle_id' : 'compra_equipo_detalle_id'
            const { data: bienesData } = await supabase
                .from('bienes')
                .select('id, tipo_equipo, marca, modelo, serie, estado')
                .in(bienKey, detalleIds.length > 0 ? detalleIds : [null])

            const bienes = bienesData || []
            const bienIds = bienes.map(b => b.id)

            if (bienIds.length > 0) {
                const [asigCount, tonerAsigCount] = await Promise.all([
                    supabase
                        .from('asignaciones')
                        .select('id', { count: 'exact', head: true })
                        .in('bien_id', bienIds)
                        .eq('estado_asignacion', 'Activo'),
                    supabase
                        .from('asignacion_toners')
                        .select('id', { count: 'exact', head: true })
                        .in('toner_id', bienIds)
                        .eq('estado', 'Activo')
                ])

                if ((asigCount.count || 0) > 0 || (tonerAsigCount.count || 0) > 0) {
                    const { data: asigDetail } = await supabase
                        .from('asignaciones')
                        .select('*, persona:personas(*)')
                        .in('bien_id', bienIds)
                        .eq('estado_asignacion', 'Activo')

                    const { data: tonerDetail } = await supabase
                        .from('asignacion_toners')
                        .select('*, persona:personas(*)')
                        .in('toner_id', bienIds)
                        .eq('estado', 'Activo')

                    setOcBloqueoInfo({
                        compra, tipo,
                        items: [
                            ...(asigDetail || []).map(a => ({
                                tipo: a.persona ? `${a.persona.apellidos}, ${a.persona.nombres}` : 'Persona',
                                descripcion: `Acta: ${a.numero_acta || '—'}`,
                                estado: 'Activo'
                            })),
                            ...(tonerDetail || []).map(a => ({
                                tipo: a.persona ? `${a.persona.apellidos}, ${a.persona.nombres}` : 'Persona',
                                descripcion: `Acta: ${a.numero_acta || '—'} · Tóner`,
                                estado: 'Activo'
                            }))
                        ]
                    })
                    setDeleteOCTarget(null)
                    return
                }
            }

            if (tipo === 'equipos' && bienIds.length > 0) {
                const { error: errorLimpiarOC } = await supabase
                    .from('bienes')
                    .update({ orden_compra: null })
                    .in('id', bienIds)
                if (errorLimpiarOC) throw errorLimpiarOC
            }

            const { error } = await supabase
                .from(deleteTable)
                .delete()
                .eq('id', compra.id)

            if (error) throw error
            mostrarToast('Orden de compra eliminada correctamente')

            loadStats(true).catch(err => console.warn('[useBienes]', err))
            cargarBienesPorCategoria(activeTab, true).catch(err => console.warn('[useBienes]', err))
            if (tipo === 'toners') {
                cargarCompras(debouncedSearch).catch(err => console.warn('[useBienes]', err))
            } else {
                cargarEquiposOC().catch(err => console.warn('[useBienes]', err))
            }
        } catch (error) {
            mostrarToast(handleApiError(error, 'eliminar orden de compra'), 'error')
        } finally {
            setDeleteOCTarget(null)
        }
    }

    const resetForm = () => {
        agenteSolicitudRef.current += 1
        setEditMode(false)
        setSelectedBien(null)
        setContextoRegistro(null)
        setModelosFiltrados([])
        setMonitoresDetectados([])
        setMonitorSeleccionadoIndex(null)
        setAgenteEstado({ fase: 'idle', mensaje: '', advertencia: '' })
        setAgenteDisponible(null)
        setDeteccion(null)
        setConflictoDuplicado(null)
        setConflictosInline(CONFLICTOS_VACIOS)
        setDeteccionPendiente(null)
        setSerieError('')
        setFormData({ ...emptyForm })
    }

    const filteredBienes = bienes.filter(bien => {
        if (!bien) return false
        if (!coincideBusquedaBien(bien, searchTerm)) return false

        if (activeTab === 'estaciones') {
            return true
        } else if (tiposPorTab[activeTab]) {
            if (!tiposPorTab[activeTab].includes(bien.tipo_equipo)) return false
            if ((activeTab === 'impresoras' || activeTab === 'perifericos') && subFiltroTipo !== 'todos') {
                return bien.tipo_equipo === subFiltroTipo
            }
            return true
        } else if (activeTab === 'otros') {
            if (!Boolean(bien.tipo_equipo) || tiposClasificados.includes(bien.tipo_equipo)) return false
            if (subFiltroTipo !== 'todos') return bien.tipo_equipo === subFiltroTipo
            return true
        }

        return true
    }).filter(bien => cumpleFiltroOCBien(bien, filtroOC))

    useEffect(() => {
        setCurrentPage(1)
    }, [searchTerm, activeTab, filtroOC, subFiltroTipo])

    const totalPages = Math.max(1, Math.ceil(filteredBienes.length / PAGE_SIZE))

    useEffect(() => {
        if (currentPage > totalPages) setCurrentPage(totalPages)
    }, [filteredBienes.length])

    const paginatedData = useMemo(() => {
        const start = (currentPage - 1) * PAGE_SIZE
        return filteredBienes.slice(start, start + PAGE_SIZE)
    }, [filteredBienes, currentPage])

    const contarTipos = (tipos) => statsLight.filter(b => tipos.includes(b.tipo_equipo)).length

    const stats = {
        total: statsLight.length,
        computo: contarTipos(categorias.computo),
        cpu: contarTipos(tiposPorTab.cpu),
        laptops: contarTipos(tiposPorTab.laptops),
        impresoras: contarTipos(tiposPorTab.impresoras),
        proyectores: contarTipos(tiposPorTab.proyectores),
        monitores: contarTipos(tiposPorTab.monitores),
        teclados: contarTipos(tiposPorTab.teclados),
        perifericos: contarTipos(perifericosSinMonitor),
        escaneres: contarTipos(tiposPorTab.escaneres),
        consumibles: contarTipos(categorias.consumibles),
        otros: statsLight.filter(b => !tiposClasificados.includes(b.tipo_equipo) && Boolean(b.tipo_equipo)).length,
        estabilizadores: contarTipos(tiposPorTab.estabilizadores),
        perifericosDetalle: Object.fromEntries(perifericosSinMonitor.map(tipo => [tipo, contarTipos([tipo])])),
        impresorasDetalle: Object.fromEntries(tiposPorTab.impresoras.map(tipo => [tipo, contarTipos([tipo])])),
        otrosDetalle: Object.fromEntries(TIPOS_OTROS.map(tipo => [tipo, contarTipos([tipo])])),
        activos: statsLight.filter(b => b.estado === 'Activo' || b.estado === 'Disponible').length
    }

    const exportarAExcel = async () => {
        try {
            setExportando(true)
            const { utils, writeFile } = await import('xlsx')
            const datosExportar = filteredBienes.map(bien => ({
                'Tipo de Equipo': bien.tipo_equipo || '',
                'Marca': bien.marca || '',
                'Modelo': bien.modelo || '',
                'Código Patrimonial': bien.codigo_patrimonial || '',
                'Código TI': bien.codigo_ti || '',
                'Serie': bien.serie || '',
                'Condición': bien.condicion || '',
                'Estado': bien.estado || '',
                'Año Compra': bien.anio_compra || '',
                'Valor Compra': bien.valor_compra || '',
                'Orden Compra': bien.orden_compra || '',
                'Color': bien.color || '',
                'Procesador': bien.procesador || '',
                'RAM': bien.ram || '',
                'Almacenamiento': bien.almacenamiento || '',
                'Tipo Almacenamiento': bien.tipo_almacenamiento || '',
                'Sistema Operativo': bien.sistema_operativo || '',
                'Dirección MAC': bien.direccion_mac || '',
                'Tamaño Pantalla': bien.tamano_pantalla || '',
                'Capacidad': bien.capacidad || '',
                'Número de Salidas': bien.numero_salidas ?? '',
                'Voltaje/Protección': bien.voltaje_proteccion || '',
                'Color Tóner': bien.color_toner || '',
                'Rendimiento': bien.rendimiento || '',
                'Lote': bien.lote || '',
                'Fecha Vencimiento': bien.fecha_vencimiento || '',
                'Proveedor': bien.proveedor || '',
                'Ubicación Almacén': bien.ubicacion_almacen || '',
                'Observaciones': bien.other || ''
            }))

            const ws = utils.json_to_sheet(datosExportar)
            ws['!cols'] = [
                { wch: 18 }, { wch: 14 }, { wch: 18 }, { wch: 20 },
                { wch: 14 }, { wch: 16 }, { wch: 12 }, { wch: 14 },
                { wch: 12 }, { wch: 14 }, { wch: 16 }, { wch: 12 },
                { wch: 22 }, { wch: 12 }, { wch: 16 }, { wch: 18 },
                { wch: 22 }, { wch: 20 }, { wch: 14 }, { wch: 14 },
                { wch: 14 }, { wch: 18 }, { wch: 14 }, { wch: 14 },
                { wch: 18 }, { wch: 14 }, { wch: 14 }, { wch: 18 },
                { wch: 18 }, { wch: 20 }, { wch: 20 }, { wch: 30 }
            ]

            const wb = utils.book_new()
            utils.book_append_sheet(wb, ws, 'Bienes')
            writeFile(wb, `bienes_${new Date().toISOString().split('T')[0]}.xlsx`)

            mostrarToast('Exportación completada ✅', 'success')
        } catch (error) {
            mostrarToast(handleApiError(error, 'exportar datos'), 'error')
        } finally {
            setExportando(false)
        }
    }

    return {
        bienes, loading, searchTerm, setSearchTerm,
        openDrawer, setOpenDrawer,
        editMode, selectedBien,
        contextoRegistro, abrirNuevoBien, abrirNuevoMonitorEstacion,
        abrirNuevoBienEstacion, abrirNuevoEstabilizadorEstacion,
        codigosEstacion,
        activeTab, setActiveTab,
        marcas, modelos, modelosFiltrados,
        comprasAgrupadas, openDetalleDrawer, setOpenDetalleDrawer,
        openCompraDrawer, setOpenCompraDrawer,
        selectedCompra, setSelectedCompra,
        selectedCompraToners, setSelectedCompraToners,
        prefillCompraId, setPrefillCompraId,
        ambientes,
        formData, setFormData,
        tonerCountsByDetalle, tonersSinOC, chipsConsumibles, hayComprasConsumibles, categorias,
        filteredBienes, paginatedData, stats, filtroOC, setFiltroOC,
        subFiltroTipo, setSubFiltroTipo,
        vistaResetKey,
        currentPage, setCurrentPage, totalPages, PAGE_SIZE,
        cargarBienes: cargarBienesPorCategoria, cargarCompras, cargarEquiposOC, cargarCatalogo, loadStats,
        handleAddMoreToCompra, handleCompraClick, handleBatchUpdate,
        handleRegistrarCompra,
        comprasEquipos,
        openDetalleEquipoDrawer, setOpenDetalleEquipoDrawer,
        openCompraEquipoDrawer, setOpenCompraEquipoDrawer,
        selectedCompraEquipo, setSelectedCompraEquipo,
        selectedCompraEquipos, setSelectedCompraEquipos,
        prefillCompraEquipoId, setPrefillCompraEquipoId,
        openImportarExcelDrawer, setOpenImportarExcelDrawer,
        bienesSinOC, equiposPorOC, resumenSinOC, debouncedSearch,
        handleCompraEquipoClick, handleAddMoreToCompraEquipo, handleBatchUpdateEquipo,
        handleRegistrarCompraEquipo,
        handleImportarExcelBienes,
        handleInputChange, handleSubmit, handleEdit, handleDelete, confirmDelete,
        deleteTarget, setDeleteTarget,
        handleEliminarOC, confirmEliminarOC,
        deleteOCTarget, setDeleteOCTarget,
        ocBloqueoInfo, setOcBloqueoInfo,
        agenteEstado, agenteDisponible, obtenerDatosConAgente, limpiarDeteccion,
        deteccion,
        monitoresDetectados, monitorSeleccionadoIndex, seleccionarMonitor,
        conflictoDuplicado, cerrarConflictoDuplicado, continuarConDuplicado, actualizarExistente,
        conflictosInline,
        modoOrigen, camposEditados, camposDetectados, metadatosOrigen,
        deteccionPendiente, aplicarDeteccionPendiente,
        resetForm,
        exportando, exportarAExcel,
        mostrarToast,
        handleSerieBlur, serieError, setSerieError,
        situacionImpresoras
    }
}

export default useBienes
