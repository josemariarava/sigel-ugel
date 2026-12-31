import { useEffect, useMemo, useState, useRef } from 'react'
import { supabase } from '../lib/supabaseClient'
import { handleApiError } from '../lib/errorHandler'
import { buildMostrarToast } from '../lib/toastUtils'
import { openActaDocument } from '../lib/actasStorage'
import {
    createActaCargoPdf,
    createActaAsignacionPdf,
    createActaDevolucionPdf,
    createRelacionBienesPdf
} from '../lib/pdfGenerator'
import { getEstadoColorAsignacion, TIPOS_CONSUMIBLES } from '../lib/utils'
import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'

const ESTADOS = {
    ASIGNACION: {
        ACTIVO: 'Activo',
        TRASLADADO: 'Trasladado',
        DEVUELTO: 'Devuelto',
        BAJA: 'Baja'
    },
    BIEN: {
        ACTIVO: 'Activo',
        ASIGNADO: 'Asignado',
        DISPONIBLE: 'Disponible',
        DADO_BAJA: 'Dado de Baja',
        AGOTADO: 'Agotado'
    }
}

const normalizar = (valor) => String(valor ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')

export function useAsignaciones(dispatchToast) {
    const [activeTab, setActiveTab] = useState('lista')
    const [distribucionVista, setDistribucionVista] = useState('piso')

    const [asignaciones, setAsignaciones] = useState([])
    const [bienes, setBienes] = useState([])
    const [personas, setPersonas] = useState([])
    const [areas, setAreas] = useState([])
    const [pisos, setPisos] = useState([])
    const [todosLosAmbientes, setTodosLosAmbientes] = useState([])
    const [ambientesFiltrados, setAmbientesFiltrados] = useState([])
    const [loading, setLoading] = useState(true)
    const [searchTerm, setSearchTerm] = useState('')
    const [openModal, setOpenModal] = useState(false)
    const [editMode, setEditMode] = useState(false)
    const [selectedAsignacion, setSelectedAsignacion] = useState(null)
    const [selectedPiso, setSelectedPiso] = useState('')
    const [searchTermBien, setSearchTermBien] = useState('')
    const [showBienDropdown, setShowBienDropdown] = useState(false)

    const [openTrasladoModal, setOpenTrasladoModal] = useState(false)
    const [openHistorialModal, setOpenHistorialModal] = useState(false)
    const [historialMovimientos, setHistorialMovimientos] = useState([])
    const [loadingHistorial, setLoadingHistorial] = useState(false)
    const [historialBienInfo, setHistorialBienInfo] = useState(null)

    const [openDetalleModal, setOpenDetalleModal] = useState(false)
    const [selectedPersonaDetalle, setSelectedPersonaDetalle] = useState(null)
    const [bienesPorPersona, setBienesPorPersona] = useState([])
    const [selectedRelacionIds, setSelectedRelacionIds] = useState([])
    const [asignacionesToners, setAsignacionesToners] = useState([])

    const [infoResponsable, setInfoResponsable] = useState(null)
    const [infoAmbiente, setInfoAmbiente] = useState(null)
    const [infoNuevoResponsable, setInfoNuevoResponsable] = useState(null)
    const [infoNuevoAmbiente, setInfoNuevoAmbiente] = useState(null)

    const [trasladoData, setTrasladoData] = useState({
        tipo: 'traslado',
        persona_destino_id: '',
        ambiente_destino_id: '',
        motivo: '',
        motivo_especifico: '',
        documento_referencia: '',
        usuario_efectivo: '',
        fecha: new Date().toISOString().split('T')[0],
        observaciones: '',
        persona_origen_id: ''
    })

    const [formData, setFormData] = useState({
        bien_id: '',
        bien_ids: [],
        persona_id: '',
        ambiente_id: '',
        fecha_asignacion: new Date().toISOString().split('T')[0],
        documento_referencia: '',
        persona_origen_id: '',
        usuario_efectivo: '',
        motivo: '',
        observaciones: '',
        ubicacion_detalle: '',
        estado_asignacion: ESTADOS.ASIGNACION.ACTIVO
    })

    const almacenGeneral = useMemo(() =>
        todosLosAmbientes?.find(a => a.nombre === 'Almacén General' || a.tipo === 'Almacén'),
        [todosLosAmbientes]
    )

    const estadisticas = useMemo(() => {
        return {
            totalAsignaciones: asignaciones.length,
            activos: asignaciones.filter(a => a.estado_asignacion === ESTADOS.ASIGNACION.ACTIVO).length,
            trasladados: asignaciones.filter(a => a.estado_asignacion === ESTADOS.ASIGNACION.TRASLADADO).length,
            devueltos: asignaciones.filter(a => a.estado_asignacion === ESTADOS.ASIGNACION.DEVUELTO).length,
            baja: asignaciones.filter(a => a.estado_asignacion === ESTADOS.ASIGNACION.BAJA).length,
            enAlmacen: asignaciones.filter(a =>
                a.ambiente_id === almacenGeneral?.id && a.estado_asignacion === ESTADOS.ASIGNACION.DEVUELTO
            ).length
        }
    }, [asignaciones, todosLosAmbientes])

    const [filtros, setFiltros] = useState({
        fechaInicio: '',
        fechaFin: '',
        tipoBien: '',
        estadoFiltro: ''
    })

    const [openReporteModal, setOpenReporteModal] = useState(false)
    const [reporteData, setReporteData] = useState([])
    const [fechasReporte, setFechasReporte] = useState({
        inicio: new Date(new Date().getFullYear(), 0, 1).toISOString().split('T')[0],
        fin: new Date().toISOString().split('T')[0]
    })

    const [exportando, setExportando] = useState(false)
    const [deleteTarget, setDeleteTarget] = useState(null)
    const [submitting, setSubmitting] = useState(false)
    const submittingRef = useRef(false)
    const autoPopulatedRef = useRef(false)
    const [tiposMovimiento, setTiposMovimiento] = useState([])
    const [currentPage, setCurrentPage] = useState(1)
    const PAGE_SIZE = 25

    const s = normalizar(searchTerm).trim()
    const filteredAsignaciones = !s ? asignaciones : asignaciones.filter(asig => {
        const coincide = (valor) => normalizar(valor).includes(s)
        return (
            coincide(asig.bien?.tipo_equipo) ||
            coincide(asig.bien?.marca) ||
            coincide(asig.bien?.modelo) ||
            coincide(asig.bien?.serie) ||
            coincide(asig.bien?.codigo_patrimonial) ||
            coincide(asig.numero_acta) ||
            coincide(asig.persona?.nombres) ||
            coincide(asig.persona?.apellidos) ||
            coincide(`${asig.persona?.nombres ?? ''} ${asig.persona?.apellidos ?? ''}`) ||
            coincide(`${asig.persona?.apellidos ?? ''} ${asig.persona?.nombres ?? ''}`) ||
            coincide(asig.persona?.dni) ||
            coincide(asig.ambiente?.nombre)
        )
    })

    const handleSearchChange = (value) => {
        setSearchTerm(value)
        setCurrentPage(1)
    }

    const aplicarFiltrosAvanzados = (asignacion) => {
        let coincide = true
        if (filtros.fechaInicio && asignacion.fecha_asignacion < filtros.fechaInicio) coincide = false
        if (filtros.fechaFin && asignacion.fecha_asignacion > filtros.fechaFin) coincide = false
        if (filtros.tipoBien && asignacion.bien?.tipo_equipo !== filtros.tipoBien) coincide = false
        if (filtros.estadoFiltro && asignacion.estado_asignacion !== filtros.estadoFiltro) coincide = false
        return coincide
    }

    const asignacionesFiltradasAvanzado = filteredAsignaciones.filter(aplicarFiltrosAvanzados)

    const totalPages = Math.max(1, Math.ceil(asignacionesFiltradasAvanzado.length / PAGE_SIZE))
    const paginatedData = useMemo(() => {
        const start = (currentPage - 1) * PAGE_SIZE
        return asignacionesFiltradasAvanzado.slice(start, start + PAGE_SIZE)
    }, [asignacionesFiltradasAvanzado, currentPage])

    useEffect(() => {
        if (currentPage > totalPages) setCurrentPage(totalPages)
    }, [asignacionesFiltradasAvanzado.length])

    useEffect(() => {
        setCurrentPage(1)
    }, [filtros])

    const tipoMovimientoId = (nombre) => tiposMovimiento.find(t => t.nombre === nombre)?.id || null

    const bienesDisponibles = bienes.filter(bien =>
        bien.condicion !== 'Chatarra' &&
        !asignaciones.some(asig =>
            asig.bien_id === bien.id && asig.estado_asignacion === ESTADOS.ASIGNACION.ACTIVO
        )
    )

    const bienesFiltrados = (editMode ? bienes : bienesDisponibles).filter(bien =>
        bien.tipo_equipo?.toLowerCase().includes(searchTermBien.toLowerCase()) ||
        bien.marca?.toLowerCase().includes(searchTermBien.toLowerCase()) ||
        bien.modelo?.toLowerCase().includes(searchTermBien.toLowerCase()) ||
        bien.codigo_patrimonial?.toLowerCase().includes(searchTermBien.toLowerCase()) ||
        bien.serie?.toLowerCase().includes(searchTermBien.toLowerCase())
    )

    useEffect(() => {
        cargarDatos()
    }, [])

    useEffect(() => {
        if (selectedPiso) {
            const filtrados = todosLosAmbientes.filter(amb => amb.piso_id === selectedPiso)
            setAmbientesFiltrados(filtrados)
        } else {
            setAmbientesFiltrados([])
        }
    }, [selectedPiso, todosLosAmbientes])

    useEffect(() => {
        if (todosLosAmbientes.length > 0 && !almacenGeneral) {
            mostrarToast('⚠️ No se encontró "Almacén General" en el sistema. Las devoluciones fallarán. Cree un ambiente con nombre "Almacén General" en algún piso.', 'warning')
        }
    }, [todosLosAmbientes, almacenGeneral])

    useEffect(() => {
        if (!openModal || editMode) {
            autoPopulatedRef.current = false
            return
        }
        if (autoPopulatedRef.current || personas.length === 0) return
        autoPopulatedRef.current = true

        supabase.auth.getSession().then(({ data }) => {
            const email = data?.session?.user?.email
            if (!email) return
            const match = personas.find(p => p.email?.toLowerCase() === email.toLowerCase())
            if (match) {
                setFormData(prev => prev.persona_origen_id ? prev : { ...prev, persona_origen_id: match.id })
            }
        })
    }, [openModal, editMode, personas])

    const trasladoAutoPopulatedRef = useRef(false)
    useEffect(() => {
        if (!openTrasladoModal) {
            trasladoAutoPopulatedRef.current = false
            return
        }
        if (trasladoAutoPopulatedRef.current || personas.length === 0 || trasladoData.persona_origen_id) return
        trasladoAutoPopulatedRef.current = true

        supabase.auth.getSession().then(({ data }) => {
            const email = data?.session?.user?.email
            if (!email) return
            const match = personas.find(p => p.email?.toLowerCase() === email.toLowerCase())
            if (match) {
                setTrasladoData(prev => ({ ...prev, persona_origen_id: match.id }))
            }
        })
    }, [openTrasladoModal, personas, trasladoData.persona_origen_id])

    const cargarDatos = async () => {
        try {
            setLoading(true)
            const results = await Promise.allSettled([
                supabase.from('asignaciones').select(`*, bien:bienes!fk_asignaciones_bien(*), persona:personas!fk_asignaciones_persona(*), persona_origen:personas!asignaciones_persona_origen_id_fkey(*), ambiente:ambientes!fk_asignaciones_ambiente(*, piso:pisos(*))`).order('fecha_asignacion', { ascending: false }),
                supabase.from('personas').select('*, area:areas(*)').order('apellidos'),
                supabase.from('pisos').select('*').order('numero'),
                supabase.from('ambientes').select('*, piso:pisos(*), area:areas(*)').order('nombre'),
                supabase.from('areas').select('*').order('nombre'),
                supabase.from('tipos_movimiento').select('*'),
                supabase.from('asignacion_toners').select('*, toner:bienes!asignacion_toners_toner_id_fkey(*), persona:personas!asignacion_toners_persona_id_fkey(*), ambiente:ambientes!asignacion_toners_ambiente_id_fkey(*)').eq('estado', 'Activo'),
            ])

            const extraer = (r) => r.status === 'fulfilled' ? (r.value.data || []) : []

            setAsignaciones(extraer(results[0]))
            setPersonas(extraer(results[1]))
            setPisos(extraer(results[2]))
            setTodosLosAmbientes(extraer(results[3]))
            setAreas(extraer(results[4]))
            setTiposMovimiento(extraer(results[5]))
            setAsignacionesToners(extraer(results[6]))

            const fallos = results.filter(r => r.status === 'rejected')
            if (fallos.length > 0) {
                console.error(`${fallos.length} consulta(s) fallaron al cargar datos`)
            }
        } finally {
            setLoading(false)
        }
    }

    const cargarBienesActivos = async () => {
        try {
            const { data, error } = await supabase
                .from('bienes')
                .select('*')
                .in('estado', [ESTADOS.BIEN.ACTIVO, ESTADOS.BIEN.ASIGNADO, ESTADOS.BIEN.DISPONIBLE])
                .order('tipo_equipo')
            if (error) throw error
            const consumibles = [...TIPOS_CONSUMIBLES, 'Cinta', 'Batería', 'Cargador']
            setBienes((data || []).filter(b => !consumibles.includes(b.tipo_equipo)))
        } catch (error) {
            mostrarToast(handleApiError(error, 'cargar bienes'), 'error')
        }
    }

    const mostrarToast = buildMostrarToast(dispatchToast)

    const verBienesPorPersona = (personaId, personaNombre, personaApellidos) => {
        const bienesAsignados = asignaciones.filter(asig =>
            asig.persona_id === personaId &&
            asig.estado_asignacion === ESTADOS.ASIGNACION.ACTIVO
        )
        setBienesPorPersona(bienesAsignados)
        setSelectedRelacionIds([])
        setSelectedPersonaDetalle({
            id: personaId,
            nombre: `${personaNombre} ${personaApellidos}`,
            esUbicacion: false,
            personaData: personas.find(p => p.id === personaId)
        })
        setOpenDetalleModal(true)
    }

    const toggleRelacionBien = asignacionId => {
        setSelectedRelacionIds(prev => prev.includes(asignacionId)
            ? prev.filter(id => id !== asignacionId)
            : [...prev, asignacionId]
        )
    }

    const verBienesPorUbicacion = (ambienteId) => {
        const ambienteSeleccionado = todosLosAmbientes.find(a => a.id === ambienteId)
        const bienesEnUbicacion = asignaciones.filter(asig =>
            asig.ambiente_id === ambienteId &&
            asig.estado_asignacion === ESTADOS.ASIGNACION.ACTIVO
        )
        const tonersEnUbicacion = asignacionesToners
            .filter(asig => asig.ambiente_id === ambienteId)
            .map(asig => ({ ...asig, _esToner: true }))
        setBienesPorPersona([...bienesEnUbicacion, ...tonersEnUbicacion])
        setSelectedRelacionIds([])
        setSelectedPersonaDetalle({
            id: ambienteId,
            nombre: ambienteSeleccionado?.nombre || 'Ambiente',
            esUbicacion: true,
            ambienteData: ambienteSeleccionado
        })
        setOpenDetalleModal(true)
    }

    const handlePersonaChange = (e) => {
        const personaId = e.target.value
        const personaSeleccionada = personas.find(p => p.id === personaId)
        setFormData({ ...formData, persona_id: personaId })

        if (personaSeleccionada) {
            setInfoResponsable({
                nombres: `${personaSeleccionada.nombres} ${personaSeleccionada.apellidos}`,
                dni: personaSeleccionada.dni,
                cargo: personaSeleccionada.cargo || 'No especificado',
                email: personaSeleccionada.email || 'No registrado',
                telefono: personaSeleccionada.telefono || 'No registrado'
            })
        } else {
            setInfoResponsable(null)
        }
    }

    const handleAmbienteChange = (e) => {
        const ambienteId = e.target.value
        const ambienteSeleccionado = todosLosAmbientes.find(a => a.id === ambienteId)
        setFormData({ ...formData, ambiente_id: ambienteId })

        if (ambienteSeleccionado) {
            const cantidadBienes = asignaciones.filter(a => a.ambiente_id === ambienteId && a.estado_asignacion === ESTADOS.ASIGNACION.ACTIVO).length
            setInfoAmbiente({
                nombre: ambienteSeleccionado.nombre,
                codigo: ambienteSeleccionado.codigo,
                piso: ambienteSeleccionado.piso?.nombre || `Piso ${ambienteSeleccionado.piso?.numero}`,
                tipo: ambienteSeleccionado.tipo || 'Oficina',
                area: ambienteSeleccionado.area?.nombre || null,
                bienesOcupados: cantidadBienes
            })
        } else {
            setInfoAmbiente(null)
        }
    }

    const handleNuevoResponsableChange = (e) => {
        const personaId = e.target.value
        const personaSeleccionada = personas.find(p => p.id === personaId)
        setTrasladoData({ ...trasladoData, persona_destino_id: personaId })

        if (personaSeleccionada) {
            setInfoNuevoResponsable({
                nombres: `${personaSeleccionada.nombres} ${personaSeleccionada.apellidos}`,
                dni: personaSeleccionada.dni,
                cargo: personaSeleccionada.cargo || 'No especificado'
            })
        } else {
            setInfoNuevoResponsable(null)
        }
    }

    const handleNuevoAmbienteChange = (e) => {
        const ambienteId = e.target.value
        const ambienteSeleccionado = todosLosAmbientes.find(a => a.id === ambienteId)
        setTrasladoData({ ...trasladoData, ambiente_destino_id: ambienteId })

        if (ambienteSeleccionado) {
            setInfoNuevoAmbiente({
                nombre: ambienteSeleccionado.nombre,
                codigo: ambienteSeleccionado.codigo,
                piso: ambienteSeleccionado.piso?.nombre || `Piso ${ambienteSeleccionado.piso?.numero}`
            })
        } else {
            setInfoNuevoAmbiente(null)
        }
    }

    const generarActaCargo = async (personaId, personaNombre, personaApellidos, personaData) => {
        try {
            setExportando(true)

            const bienesPersona = asignaciones.filter(asig =>
                asig.persona_id === personaId &&
                asig.estado_asignacion === ESTADOS.ASIGNACION.ACTIVO
            )

            if (bienesPersona.length === 0) {
                mostrarToast('Esta persona no tiene bienes asignados activos', 'error')
                return
            }

            const doc = createActaCargoPdf({ personaNombre, personaApellidos, personaData, bienesPersona })

            doc.save(`cargo_${personaApellidos}_${new Date().toISOString().split('T')[0]}.pdf`)

            mostrarToast('Acta de cargo generada correctamente 📄', 'success')
        } catch (error) {
            mostrarToast(handleApiError(error, 'generar acta'), 'error')
        } finally {
            setExportando(false)
        }
    }

    const generarRelacionBienes = async () => {
        try {
            setExportando(true)
            const bienesSeleccionados = bienesPorPersona.filter(asignacion =>
                !asignacion._esToner &&
                selectedRelacionIds.includes(asignacion.id) &&
                asignacion.estado_asignacion === ESTADOS.ASIGNACION.ACTIVO
            )

            if (bienesSeleccionados.length === 0) {
                mostrarToast('Seleccione al menos un bien activo para generar la relación', 'error')
                return
            }

            const personaData = selectedPersonaDetalle?.personaData ||
                personas.find(persona => persona.id === selectedPersonaDetalle?.id)
            const doc = createRelacionBienesPdf({ personaData, bienesSeleccionados })
            const personaApellidos = personaData?.apellidos || 'responsable'
            doc.save(`Relacion_Bienes_${personaApellidos}_${new Date().toISOString().split('T')[0]}.pdf`)
            mostrarToast('Relación informativa de bienes seleccionados generada correctamente 📄', 'success')
        } catch (error) {
            mostrarToast(handleApiError(error, 'generar relación de bienes'), 'error')
        } finally {
            setExportando(false)
        }
    }

    const generarDocumentoActaAsignacion = async (asignacion, incluirLote) => {
        try {
            setExportando(true)
            let asignacionActual = asignacion
            let actaId = asignacion.acta_id

            if (asignacion.id) {
                const { data: fresh, error: freshError } = await supabase
                    .from('asignaciones')
                    .select('fecha_asignacion,acta_id,numero_acta,persona_id,persona_origen_id,usuario_efectivo')
                    .eq('id', asignacion.id)
                    .single()
                if (freshError) throw freshError
                asignacionActual = { ...asignacion, ...fresh }
                actaId = fresh.acta_id || actaId
            }

            let acta = null
            if (actaId) {
                const { data, error } = await supabase
                    .from('actas_asignacion')
                    .select('*, items:actas_asignacion_detalle(*)')
                    .eq('id', actaId)
                    .single()
                if (error) throw error
                acta = data
            }

            const detallesActa = Array.isArray(acta?.items)
                ? [...acta.items].sort((a, b) => String(a.bien_id || '').localeCompare(String(b.bien_id || '')))
                : []
            const detalleIndex = detallesActa.findIndex(item =>
                item.asignacion_id === asignacionActual.id ||
                (!item.asignacion_id && item.bien_id === asignacionActual.bien_id)
            )
            const detalleSeleccionado = detalleIndex >= 0 ? detallesActa[detalleIndex] : null
            const detalleFallback = {
                asignacion_id: asignacionActual.id,
                bien_id: asignacionActual.bien_id,
                bien_snapshot: asignacionActual.bien || {},
                asignacion_snapshot: {
                    ...asignacionActual,
                    usuario_efectivo: asignacionActual.usuario_efectivo || '',
                    ambiente_nombre: asignacionActual.ambiente?.nombre,
                    piso_nombre: asignacionActual.ambiente?.piso?.nombre
                }
            }
            const imprimirActaIndividualDeLote = !incluirLote && detallesActa.length > 1
            const actaParaPdf = acta
                ? {
                    ...acta,
                    items: incluirLote
                        ? detallesActa
                        : [detalleSeleccionado || detalleFallback],
                    ...(!incluirLote && detallesActa.length > 1 ? {
                        detalle_bien_label: `Copia individual: bien ${detalleIndex >= 0 ? detalleIndex + 1 : 1} de ${detallesActa.length} del acta ${acta.numero_acta}`
                    } : {})
                }
                : null

            let personaData = acta?.persona_snapshot || asignacionActual.persona
            if ((!personaData || !personaData.nombres) && asignacionActual.persona_id) {
                const { data, error } = await supabase
                    .from('personas')
                    .select('*')
                    .eq('id', asignacionActual.persona_id)
                    .single()
                if (error) throw error
                personaData = data
            }

            let personaOrigenData = acta?.persona_origen_snapshot || asignacionActual.persona_origen
            if ((!personaOrigenData || !personaOrigenData.nombres) && asignacionActual.persona_origen_id) {
                const { data, error } = await supabase
                    .from('personas')
                    .select('*')
                    .eq('id', asignacionActual.persona_origen_id)
                    .single()
                if (error) throw error
                personaOrigenData = data
            }

            const hoy = new Date()
            const fechaEmision = acta?.fecha_emision || [
                hoy.getFullYear(),
                String(hoy.getMonth() + 1).padStart(2, '0'),
                String(hoy.getDate()).padStart(2, '0')
            ].join('-')
            const doc = await createActaAsignacionPdf({
                asignacion: asignacionActual,
                acta: actaParaPdf ? { ...actaParaPdf, fecha_emision: fechaEmision } : null,
                personaAsignada: personaData,
                personaOrigenFetch: personaOrigenData
            })

            const numeroActa = acta?.numero_acta || asignacionActual.numero_acta || 'NUEVA'
            const actualizarActaOriginal = actaId && !imprimirActaIndividualDeLote
            if (actualizarActaOriginal && !acta?.fecha_emision) {
                const { error } = await supabase
                    .from('actas_asignacion')
                    .update({ fecha_emision: fechaEmision })
                    .eq('id', actaId)
                if (error) throw error
                acta = { ...acta, fecha_emision: fechaEmision }
            }
            const nombreArchivo = imprimirActaIndividualDeLote
                ? `Acta_Equipo_${numeroActa}_Bien_${detalleIndex >= 0 ? detalleIndex + 1 : 'individual'}.pdf`
                : `Acta_Equipo_${numeroActa}.pdf`
            doc.save(nombreArchivo)

            let storageError = null
            if (!imprimirActaIndividualDeLote) {
                try {
                    const blob = doc.output('blob')
                    const fileName = `actas/equipos/Acta_Equipo_${numeroActa}.pdf`

                    const { error: uploadError } = await supabase.storage
                        .from('actas')
                        .upload(fileName, blob, { contentType: 'application/pdf', upsert: true })

                    if (uploadError) throw uploadError
                    if (actaId) {
                        const { error: actaUpdateError } = await supabase
                            .from('actas_asignacion')
                            .update({ acta_url: fileName })
                            .eq('id', actaId)
                        if (actaUpdateError) throw actaUpdateError
                        const { error: assignmentsUpdateError } = await supabase
                            .from('asignaciones')
                            .update({ acta_url: fileName })
                            .eq('acta_id', actaId)
                        if (assignmentsUpdateError) throw assignmentsUpdateError
                        setAsignaciones(prev => prev.map(row =>
                            row.acta_id === actaId ? { ...row, acta_url: fileName } : row
                        ))
                    } else {
                        const { error: updateError } = await supabase
                            .from('asignaciones')
                            .update({ acta_url: fileName })
                            .eq('id', asignacionActual.id)
                        if (updateError) throw updateError
                        setAsignaciones(prev => prev.map(row =>
                            row.id === asignacionActual.id ? { ...row, acta_url: fileName } : row
                        ))
                    }
                } catch (error) {
                    storageError = error
                    console.warn('No se pudo subir el acta al storage:', storageError)
                }
            }

            if (storageError) {
                mostrarToast(`Acta descargada, pero no se pudo guardar en Supabase: ${storageError.message}`, 'warning')
            } else if (imprimirActaIndividualDeLote) {
                mostrarToast(`Acta individual del bien descargada (acta ${numeroActa}) 📄`, 'success')
            } else {
                mostrarToast(incluirLote
                    ? `Acta completa del lote ${numeroActa} generada correctamente 📄`
                    : 'Acta del bien generada correctamente 📄', 'success')
            }
        } catch (error) {
            mostrarToast(handleApiError(error, 'generar acta'), 'error')
        } finally {
            setExportando(false)
        }
    }

    const generarActaAsignacion = asignacion => generarDocumentoActaAsignacion(asignacion, false)
    const generarActaLote = asignacion => generarDocumentoActaAsignacion(asignacion, true)

    const generarActaDevolucion = async (asignacion, motivoDevolucion, fechaDevolucion) => {
        try {
            setExportando(true)

            const { data: fresh, error: freshError } = await supabase
                .from('asignaciones')
                .select('fecha_actualizacion,fecha_asignacion,numero_acta_devolucion,acta_url_devolucion')
                .eq('id', asignacion.id)
                .single()
            if (freshError) throw freshError

            const fechaFinal = fechaDevolucion || fresh.fecha_actualizacion || fresh.fecha_asignacion || asignacion.fecha_asignacion
            let numeroActaDevolucion = fresh.numero_acta_devolucion
                || asignacion.numero_acta_devolucion
                || ((fresh.acta_url_devolucion || asignacion.acta_url_devolucion) ? asignacion.numero_acta : null)

            if (!numeroActaDevolucion) {
                const anio = Number(fechaFinal?.slice(0, 4)) || new Date().getFullYear()
                const { data: nextNum, error: actaError } = await supabase.rpc('siguiente_acta', { p_anio: anio })
                if (actaError) throw actaError
                numeroActaDevolucion = `${String(nextNum).padStart(4, '0')}-${anio}`
            }

            const { error: saveNumberError } = await supabase
                .from('asignaciones')
                .update({ numero_acta_devolucion: numeroActaDevolucion })
                .eq('id', asignacion.id)
            if (saveNumberError) throw saveNumberError

            let personaDevuelve = asignacion.persona

            if (!personaDevuelve) {
                const tipoDevId = tipoMovimientoId('Devolución')
                if (tipoDevId) {
                    const { data: historial } = await supabase
                        .from('historial_movimientos')
                        .select('persona_origen:personas!historial_movimientos_persona_origen_id_fkey(*)')
                        .eq('bien_id', asignacion.bien_id)
                        .eq('tipo_movimiento_id', tipoDevId)
                        .order('fecha_movimiento', { ascending: false })
                        .limit(1)
                        .single()
                    personaDevuelve = historial?.persona_origen || null
                }
            }

            const doc = await createActaDevolucionPdf({
                asignacion: { ...asignacion, numero_acta_devolucion: numeroActaDevolucion },
                personaDevuelve,
                motivoDevolucion: motivoDevolucion || asignacion.motivo || '',
                fechaDevolucion: fechaFinal
            })

            doc.save(`Acta_Devolucion_${numeroActaDevolucion}.pdf`)

            let storageError = null
            try {
                const blob = doc.output('blob')
                const fileName = `actas/devoluciones/Acta_Devolucion_${numeroActaDevolucion}.pdf`

                const { error: uploadError } = await supabase.storage
                    .from('actas')
                    .upload(fileName, blob, { contentType: 'application/pdf', upsert: true })

                if (uploadError) throw uploadError
                const { error: updateError } = await supabase
                    .from('asignaciones')
                    .update({
                        acta_url_devolucion: fileName,
                        numero_acta_devolucion: numeroActaDevolucion
                    })
                    .eq('id', asignacion.id)
                if (updateError) throw updateError

                setAsignaciones(prev => prev.map(a =>
                    a.id === asignacion.id
                        ? { ...a, acta_url_devolucion: fileName, numero_acta_devolucion: numeroActaDevolucion }
                        : a
                ))
            } catch (error) {
                storageError = error
                console.warn('No se pudo subir el acta de devolución al storage:', storageError)
            }

            if (storageError) {
                mostrarToast(`Acta descargada, pero no se pudo guardar en Supabase: ${storageError.message}`, 'warning')
            } else {
                mostrarToast('Acta de devolución generada correctamente 📄', 'success')
            }
        } catch (error) {
            mostrarToast(handleApiError(error, 'generar acta de devolución'), 'error')
        } finally {
            setExportando(false)
        }
    }

    const abrirActa = async (reference) => {
        try {
            await openActaDocument(reference)
        } catch (error) {
            mostrarToast(handleApiError(error, 'abrir acta'), 'error')
        }
    }

    const regenerarActaDevolucion = async () => {
        if (!selectedAsignacion) return false
        const motivoFinal = formData.motivo === 'Otro' ? formData.motivo_especifico : (formData.motivo || selectedAsignacion.motivo)
        await generarActaDevolucion(selectedAsignacion, motivoFinal, formData.fecha_asignacion)
        return true
    }

    const exportarAExcel = async () => {
        try {
            setExportando(true)
            const { utils, writeFile } = await import('xlsx')
            const datosExportar = asignacionesFiltradasAvanzado.map(asig => ({
                'N° Acta': asig.numero_acta || '',
                'Tipo de Bien': asig.bien?.tipo_equipo,
                'Marca': asig.bien?.marca || '',
                'Modelo': asig.bien?.modelo || '',
                'Código Patrimonial': asig.bien?.codigo_patrimonial || '',
                'Serie': asig.bien?.serie || '',
                'Responsable': `${asig.persona?.apellidos} ${asig.persona?.nombres}`,
                'DNI': asig.persona?.dni || '',
                'Cargo': asig.persona?.cargo || '',
                'Asignado por': `${asig.persona_origen?.apellidos || ''} ${asig.persona_origen?.nombres || ''}`.trim(),
                'Motivo': asig.motivo || '',
                'Ubicación': `${asig.ambiente?.nombre || ''} (Piso ${asig.ambiente?.piso?.numero || ''})`,
                'Fecha Asignación': asig.fecha_asignacion,
                'Estado': asig.estado_asignacion,
                'Documento Ref.': asig.documento_referencia || '',
                'Observaciones': asig.observaciones || ''
            }))

            const ws = utils.json_to_sheet(datosExportar)
            ws['!cols'] = [
                { wch: 14 }, { wch: 18 }, { wch: 15 }, { wch: 15 }, { wch: 20 },
                { wch: 15 }, { wch: 30 }, { wch: 12 }, { wch: 20 },
                { wch: 30 }, { wch: 18 },
                { wch: 28 }, { wch: 16 }, { wch: 14 },
                { wch: 18 }, { wch: 30 }
            ]

            const wb = utils.book_new()
            utils.book_append_sheet(wb, ws, 'Asignaciones')
            writeFile(wb, `asignaciones_${new Date().toISOString().split('T')[0]}.xlsx`)

            mostrarToast('Exportación completada ✅', 'success')
        } catch (error) {
            mostrarToast(handleApiError(error, 'exportar datos'), 'error')
        } finally {
            setExportando(false)
        }
    }

    const exportarAPdf = async () => {
        try {
            setExportando(true)

            const doc = new jsPDF({
                orientation: 'landscape',
                unit: 'mm',
                format: 'a4'
            })

            const fechaActual = new Date().toLocaleDateString('es-PE', {
                year: 'numeric', month: 'long', day: 'numeric'
            })

            const columnas = [
                { header: 'N° Acta', dataKey: 'acta' },
                { header: 'Tipo de Bien', dataKey: 'tipo' },
                { header: 'Código Pat.', dataKey: 'codigo' },
                { header: 'Marca/Modelo', dataKey: 'modelo' },
                { header: 'Responsable', dataKey: 'responsable' },
                { header: 'Asignado por', dataKey: 'asignadoPor' },
                { header: 'Motivo', dataKey: 'motivo' },
                { header: 'Ubicación', dataKey: 'ubicacion' },
                { header: 'Fecha', dataKey: 'fecha' },
                { header: 'Estado', dataKey: 'estado' },
                { header: 'Doc. Ref.', dataKey: 'docRef' }
            ]

            const filas = asignacionesFiltradasAvanzado.map(asig => ({
                acta: asig.numero_acta || '',
                tipo: asig.bien?.tipo_equipo || '',
                codigo: asig.bien?.codigo_patrimonial || '',
                modelo: `${asig.bien?.marca || 'S/M'} ${asig.bien?.modelo || 'S/M'}`,
                responsable: asig.persona ? `${asig.persona.apellidos}, ${asig.persona.nombres}` : 'No asignado',
                asignadoPor: `${asig.persona_origen?.apellidos || ''} ${asig.persona_origen?.nombres || ''}`.trim(),
                motivo: asig.motivo || '',
                ubicacion: `${asig.ambiente?.nombre || 'Almacén General'} (Piso ${asig.ambiente?.piso?.numero ?? '0'})`,
                fecha: asig.fecha_asignacion || '',
                estado: asig.estado_asignacion || '',
                docRef: asig.documento_referencia || ''
            }))

            autoTable(doc, {
                columns: columnas,
                body: filas,
                startY: 28,
                theme: 'striped',
                styles: {
                    font: 'Helvetica',
                    fontSize: 9,
                    cellPadding: 4,
                },
                headStyles: {
                    fillColor: [0, 120, 212],
                    textColor: [255, 255, 255],
                    fontSize: 9,
                    fontStyle: 'bold'
                },
                didDrawPage: (data) => {
                    doc.setFillColor(0, 120, 212)
                    doc.rect(0, 0, doc.internal.pageSize.width, 3, 'F')
                    doc.setFont('Helvetica', 'bold')
                    doc.setFontSize(16)
                    doc.setTextColor(32, 31, 30)
                    doc.text('Reporte de Asignaciones Patrimoniales', 14, 15)
                    doc.setFont('Helvetica', 'normal')
                    doc.setFontSize(9)
                    doc.setTextColor(96, 94, 92)
                    doc.text(`Generado: ${fechaActual}`, 14, 21)
                }
            })

            doc.save(`reporte_asignaciones_${new Date().toISOString().split('T')[0]}.pdf`)
            mostrarToast('PDF generado correctamente 📄', 'success')
        } catch (error) {
            mostrarToast(handleApiError(error, 'generar PDF'), 'error')
        } finally {
            setExportando(false)
        }
    }

    const generarReportePorPeriodo = async () => {
        try {
            const { data, error } = await supabase
                .from('historial_movimientos')
                .select(`
                    *,
                    bien:bienes(tipo_equipo, codigo_patrimonial),
                    tipo_movimiento:tipos_movimiento(nombre),
                    persona_origen:personas!historial_movimientos_persona_origen_id_fkey(nombres, apellidos),
                    persona_destino:personas!historial_movimientos_persona_destino_id_fkey(nombres, apellidos)
                `)
                .gte('fecha_movimiento', fechasReporte.inicio)
                .lte('fecha_movimiento', fechasReporte.fin)
                .order('fecha_movimiento', { ascending: false })

            if (error) throw error
            setReporteData(data || [])
            setOpenReporteModal(true)
        } catch (error) {
            mostrarToast(handleApiError(error, 'generar reporte'), 'error')
        }
    }

    const verificarBienesSinMovimiento = () => {
        const tresMesesAtras = new Date()
        tresMesesAtras.setMonth(tresMesesAtras.getMonth() - 3)

        const bienesInactivos = asignaciones.filter(asig =>
            asig.estado_asignacion === ESTADOS.ASIGNACION.ACTIVO &&
            new Date(asig.fecha_actualizacion || asig.fecha_asignacion) < tresMesesAtras
        )

        if (bienesInactivos.length > 0) {
            mostrarToast(`📢 ${bienesInactivos.length} bienes sin movimiento en los últimos 3 meses`, 'info')
        } else {
            mostrarToast('✅ Todos los bienes tienen movimiento reciente', 'success')
        }
    }

    const cargarHistorialMovimientos = async (bienId, bienInfo) => {
        try {
            setLoadingHistorial(true)
            setHistorialBienInfo(bienInfo)
            const { data, error } = await supabase
                .from('historial_movimientos')
                .select(`
                    *,
                    tipo_movimiento:tipos_movimiento(*),
                    persona_origen:personas!historial_movimientos_persona_origen_id_fkey(nombres, apellidos),
                    persona_destino:personas!historial_movimientos_persona_destino_id_fkey(nombres, apellidos),
                    ambiente_origen:ambientes!historial_movimientos_ambiente_origen_id_fkey(nombre, area_id),
                    ambiente_destino:ambientes!historial_movimientos_ambiente_destino_id_fkey(nombre, area_id)
                `)
                .eq('bien_id', bienId)
                .order('fecha_movimiento', { ascending: true })

            if (error) throw error
            setHistorialMovimientos(data || [])
        } catch (error) {
            mostrarToast(handleApiError(error, 'cargar historial'), 'error')
        } finally {
            setLoadingHistorial(false)
        }
    }

    const registrarMovimiento = async (movimiento) => {
        try {
            const { data: existing } = await supabase
                .from('historial_movimientos')
                .select('id')
                .eq('bien_id', movimiento.bien_id)
                .eq('tipo_movimiento_id', movimiento.tipo_movimiento_id)
                .eq('fecha_movimiento', movimiento.fecha_movimiento)
                .eq('persona_destino_id', movimiento.persona_destino_id)
                .limit(1)

            if (existing && existing.length > 0) {
                console.log('[registrar movimiento] Duplicado omitido:', movimiento.bien_id, movimiento.tipo_movimiento_id)
                return true
            }

            const { error } = await supabase
                .from('historial_movimientos')
                .insert([movimiento])
            if (error) throw error
            return true
        } catch (error) {
            console.error('[registrar movimiento] Error:', error)
            return false
        }
    }

    const handleTraslado = async () => {
        if (submittingRef.current) return
        if (!trasladoData.persona_destino_id && trasladoData.tipo === 'traslado') {
            mostrarToast('Seleccione el nuevo responsable', 'error')
            return
        }
        if (!trasladoData.ambiente_destino_id && trasladoData.tipo !== 'baja' && trasladoData.tipo !== 'devolucion') {
            mostrarToast('Seleccione la nueva ubicación', 'error')
            return
        }

        submittingRef.current = true
        setSubmitting(true)
        try {
            const asignacionActual = selectedAsignacion
            const tipo = trasladoData.tipo
            const motivoFinal = trasladoData.motivo === 'Otro'
                ? trasladoData.motivo_especifico
                : trasladoData.motivo

            const tipoMovId = tipoMovimientoId(getTipoMovNombre(tipo))
            const almacen = getAlmacenGeneral()

            let usuarioRegistroNombre = null
            const { data: { session } } = await supabase.auth.getSession()
            if (session?.user?.email) {
                const match = personas.find(p => p.email?.toLowerCase() === session.user.email.toLowerCase())
                if (match) {
                    usuarioRegistroNombre = `${match.nombres} ${match.apellidos}`
                }
            }

            if (tipo === 'traslado') {
                const anio = Number(trasladoData.fecha?.slice(0, 4)) || new Date().getFullYear()
                const { data: nextNum, error: actaError } = await supabase.rpc('siguiente_acta', { p_anio: anio })
                if (actaError) throw actaError
                const numeroActa = `${String(nextNum).padStart(4, '0')}-${anio}`

                const { error: updateOldError } = await supabase
                    .from('asignaciones')
                    .update({
                        estado_asignacion: ESTADOS.ASIGNACION.TRASLADADO,
                        fecha_actualizacion: trasladoData.fecha
                    })
                    .eq('id', asignacionActual.id)
                if (updateOldError) throw updateOldError

                const { error: insertError } = await supabase
                    .from('asignaciones')
                    .insert({
                        bien_id: asignacionActual.bien_id,
                        persona_id: trasladoData.persona_destino_id,
                        ambiente_id: trasladoData.ambiente_destino_id,
                        estado_asignacion: ESTADOS.ASIGNACION.ACTIVO,
                        fecha_asignacion: trasladoData.fecha,
                        fecha_actualizacion: trasladoData.fecha,
                        persona_origen_id: trasladoData.persona_origen_id || asignacionActual.persona_id,
                        motivo: motivoFinal,
                        observaciones: trasladoData.observaciones || `Transferido desde ${asignacionActual.persona?.nombres || ''} ${asignacionActual.persona?.apellidos || ''}`,
                        documento_referencia: trasladoData.documento_referencia || null,
                        usuario_efectivo: trasladoData.usuario_efectivo.trim() || null,
                        numero_acta: numeroActa,
                        acta_origen_id: asignacionActual.acta_id || asignacionActual.acta_origen_id || null,
                        numero_acta_origen: asignacionActual.numero_acta || asignacionActual.numero_acta_origen || null
                    })
                    .select()
                    .single()
                if (insertError) {
                    await supabase
                        .from('asignaciones')
                        .update({
                            estado_asignacion: ESTADOS.ASIGNACION.ACTIVO,
                            fecha_actualizacion: trasladoData.fecha
                        })
                        .eq('id', asignacionActual.id)
                    throw insertError
                }
            } else {
                const updateData = buildUpdateAsignacion(tipo, asignacionActual, almacen)
                const { error: updateError } = await supabase
                    .from('asignaciones')
                    .update(updateData)
                    .eq('id', asignacionActual.id)
                if (updateError) throw updateError
            }

            const movOk = await registrarMovimiento(
                getMovimiento(tipo, asignacionActual, tipoMovId, motivoFinal, usuarioRegistroNombre)
            )

            if (tipo === 'devolucion') {
                await generarActaDevolucion(asignacionActual, motivoFinal, trasladoData.fecha)
            }

            const mensajeBase = tipo === 'traslado' ? '✅ Bien trasladado exitosamente' :
                tipo === 'devolucion' ? '↩️ Bien devuelto al almacén' :
                    '⚠️ Bien dado de baja'

            mostrarToast(movOk ? mensajeBase : mensajeBase + ' ⚠️ El historial no pudo guardarse', movOk ? 'success' : 'warning')

            setOpenTrasladoModal(false)
            resetTrasladoForm()
            cargarDatos()
            cargarBienesActivos()
        } catch (error) {
            mostrarToast(handleApiError(error, 'trasladar bien'), 'error')
        } finally {
            submittingRef.current = false
            setSubmitting(false)
        }
    }

    const resetTrasladoForm = () => {
        setTrasladoData({
            tipo: 'traslado',
            persona_destino_id: '',
            ambiente_destino_id: '',
            motivo: '',
            motivo_especifico: '',
            documento_referencia: '',
            usuario_efectivo: '',
            fecha: new Date().toISOString().split('T')[0],
            observaciones: '',
            persona_origen_id: ''
        })
        setInfoNuevoResponsable(null)
        setInfoNuevoAmbiente(null)
    }

    const handleInputChange = (e) => {
        const { name, value } = e.target
        setFormData({ ...formData, [name]: value })
    }

    const handleSubmit = async () => {
        if (submittingRef.current) return

        const esDevueltoOBaja = editMode && (formData.estado_asignacion === 'Devuelto' || formData.estado_asignacion === 'Baja')
        const bienIds = editMode ? [formData.bien_id].filter(Boolean) : formData.bien_ids

        if (bienIds.length === 0) {
            mostrarToast('Seleccione al menos un bien', 'error')
            return
        }

        if (!esDevueltoOBaja && !formData.persona_id) {
            mostrarToast('Seleccione el responsable', 'error')
            return
        }

        if (!editMode && !formData.persona_origen_id) {
            mostrarToast('Complete los campos obligatorios', 'error')
            return
        }

        submittingRef.current = true
        setSubmitting(true)
        try {
            if (editMode) {
                const esCierreEdit = formData.estado_asignacion === 'Devuelto' || formData.estado_asignacion === 'Trasladado' || formData.estado_asignacion === 'Baja'

                const payload = esCierreEdit
                    ? {
                        fecha_actualizacion: formData.fecha_asignacion,
                        observaciones: formData.observaciones,
                        documento_referencia: formData.documento_referencia || null,
                        motivo: formData.motivo || null,
                    }
                    : {
                        bien_id: formData.bien_id,
                        persona_id: formData.persona_id,
                        ambiente_id: formData.ambiente_id || null,
                        usuario_efectivo: formData.usuario_efectivo.trim() || null,
                        fecha_asignacion: formData.fecha_asignacion,
                        observaciones: formData.observaciones,
                        ubicacion_detalle: formData.ubicacion_detalle || null,
                        documento_referencia: formData.documento_referencia || null,
                        persona_origen_id: formData.persona_origen_id || null,
                        motivo: formData.motivo || null,
                        estado_asignacion: formData.estado_asignacion,
                    }
                const { error } = await supabase
                    .from('asignaciones')
                    .update({
                        ...payload,
                        ...(esCierreEdit ? {} : { fecha_actualizacion: new Date().toISOString().split('T')[0] }),
                    })
                    .eq('id', selectedAsignacion.id)

                if (error) throw error
                mostrarToast('Asignación actualizada ✨')
            } else {
                const { data: acta, error } = await supabase.rpc('crear_asignacion_lote', {
                    p_bien_ids: bienIds,
                    p_persona_id: formData.persona_id,
                    p_persona_origen_id: formData.persona_origen_id,
                    p_ambiente_id: formData.ambiente_id || null,
                    p_fecha_asignacion: formData.fecha_asignacion,
                    p_ubicacion_detalle: formData.ubicacion_detalle || null,
                    p_documento_referencia: formData.documento_referencia || null,
                    p_motivo: formData.motivo || null,
                    p_observaciones: formData.observaciones || null,
                    p_usuario_efectivo: formData.usuario_efectivo.trim() || null
                })
                if (error) throw error
                mostrarToast(
                    `Asignación registrada: acta ${acta.numero_acta} para ${acta.cantidad_bienes} bien(es).`,
                    'success'
                )
            }

            setOpenModal(false)
            resetForm()
            cargarDatos()
            cargarBienesActivos()
        } catch (error) {
            mostrarToast(handleApiError(error, 'guardar asignación'), 'error')
        } finally {
            submittingRef.current = false
            setSubmitting(false)
        }
    }

    const openModalAsignacion = () => {
        cargarBienesActivos()
        setOpenModal(true)
    }

    const handleEdit = (asignacion) => {
        setEditMode(true)
        setSelectedAsignacion(asignacion)
        setFormData({
            bien_id: asignacion.bien_id,
            bien_ids: [asignacion.bien_id].filter(Boolean),
            persona_id: asignacion.persona_id,
            ambiente_id: asignacion.ambiente_id || '',
            fecha_asignacion: (asignacion.estado_asignacion === ESTADOS.ASIGNACION.DEVUELTO || asignacion.estado_asignacion === ESTADOS.ASIGNACION.BAJA || asignacion.estado_asignacion === ESTADOS.ASIGNACION.TRASLADADO)
                ? (asignacion.fecha_actualizacion || asignacion.fecha_asignacion)
                : asignacion.fecha_asignacion,
            documento_referencia: asignacion.documento_referencia || '',
            persona_origen_id: asignacion.persona_origen_id || '',
            usuario_efectivo: asignacion.usuario_efectivo || '',
            motivo: asignacion.motivo || '',
            observaciones: asignacion.observaciones || '',
            ubicacion_detalle: asignacion.ubicacion_detalle || '',
            estado_asignacion: asignacion.estado_asignacion || ESTADOS.ASIGNACION.ACTIVO
        })
        if (asignacion.ambiente?.piso_id) setSelectedPiso(asignacion.ambiente.piso_id)

        const bienSeleccionado = bienes.find(b => b.id === asignacion.bien_id)
        if (bienSeleccionado) {
            setSearchTermBien(`${bienSeleccionado.tipo_equipo} - ${bienSeleccionado.codigo_patrimonial || 'S/C'} (${bienSeleccionado.marca || 'S/M'})`)
        }

        const personaData = personas.find(p => p.id === asignacion.persona_id)
        if (personaData) {
            setInfoResponsable({
                nombres: `${personaData.nombres} ${personaData.apellidos}`,
                dni: personaData.dni,
                cargo: personaData.cargo || 'No especificado',
                email: personaData.email || 'No registrado',
                telefono: personaData.telefono || 'No registrado'
            })
        }

        const ambienteData = todosLosAmbientes.find(a => a.id === asignacion.ambiente_id)
        if (ambienteData) {
            const cantidadBienes = asignaciones.filter(a => a.ambiente_id === ambienteData.id && a.estado_asignacion === ESTADOS.ASIGNACION.ACTIVO).length
            setInfoAmbiente({
                nombre: ambienteData.nombre,
                codigo: ambienteData.codigo,
                piso: ambienteData.piso?.nombre || `Piso ${ambienteData.piso?.numero}`,
                tipo: ambienteData.tipo || 'Oficina',
                area: ambienteData.area?.nombre || null,
                bienesOcupados: cantidadBienes
            })
        }

        cargarBienesActivos()
        setOpenModal(true)
    }

    const handleDelete = (asignacion) => {
        setDeleteTarget(asignacion)
    }

    const confirmDelete = async () => {
        if (submittingRef.current || !deleteTarget) return
        submittingRef.current = true
        setSubmitting(true)
        try {
            const { error } = await supabase.from('asignaciones').delete().eq('id', deleteTarget.id)
            if (error) throw error

            mostrarToast('Registro eliminado')
            cargarDatos()
            cargarBienesActivos()
        } catch (error) {
            mostrarToast(handleApiError(error, 'eliminar asignación'), 'error')
        } finally {
            submittingRef.current = false
            setSubmitting(false)
            setDeleteTarget(null)
        }
    }

    const resetForm = () => {
        setEditMode(false)
        setSelectedAsignacion(null)
        setSelectedPiso('')
        setInfoResponsable(null)
        setInfoAmbiente(null)
        setSearchTermBien('')
        setShowBienDropdown(false)
        setFormData({
            bien_id: '',
            bien_ids: [],
            persona_id: '',
            ambiente_id: '',
            fecha_asignacion: new Date().toISOString().split('T')[0],
            documento_referencia: '',
            persona_origen_id: '',
            usuario_efectivo: '',
            motivo: '',
            observaciones: '',
            ubicacion_detalle: '',
            estado_asignacion: ESTADOS.ASIGNACION.ACTIVO
        })
    }

    const obtenerPisosMapa = () => {
        return pisos.map(piso => ({
            ...piso,
            ambientes: todosLosAmbientes.filter(a => a.piso_id === piso.id)
        }))
    }

    const obtenerAreasMapa = () => {
        return areas.map(area => ({
            ...area,
            ambientes: todosLosAmbientes.filter(a => a.area_id === area.id)
        }))
    }

    const getEstadoPorTipo = (tipo) => {
        switch (tipo) {
        case 'traslado': return ESTADOS.ASIGNACION.TRASLADADO
        case 'devolucion': return ESTADOS.ASIGNACION.DEVUELTO
        case 'baja': return ESTADOS.ASIGNACION.BAJA
        default: return ESTADOS.ASIGNACION.ACTIVO
        }
    }

    const getTipoMovNombre = (tipo) => {
        switch (tipo) {
            case 'traslado': return 'Traslado'
            case 'devolucion': return 'Devolución'
            case 'baja': return 'Baja Definitiva'
            default: return null
        }
    }

    const getAlmacenGeneral = () => almacenGeneral

    const buildUpdateAsignacion = (tipo, asignacionActual, almacen) => {
        const motivoFinal = trasladoData.motivo === 'Otro'
            ? trasladoData.motivo_especifico
            : trasladoData.motivo
        const payload = {
            fecha_actualizacion: trasladoData.fecha,
            estado_asignacion: getEstadoPorTipo(tipo),
            persona_origen_id: trasladoData.persona_origen_id || null,
            motivo: motivoFinal || null,
            documento_referencia: trasladoData.documento_referencia || null
        }
        if (tipo === 'devolucion') {
            if (almacen) payload.ambiente_id = almacen.id
            payload.persona_id = null
        }
        return payload
    }

    const getMovimiento = (tipo, asignacionActual, tipoMovId, motivoFinal, usuarioRegistroNombre) => {
        const ambDestId = tipo === 'devolucion' ? getAlmacenGeneral()?.id : trasladoData.ambiente_destino_id
        return {
            bien_id: asignacionActual.bien_id,
            tipo_movimiento_id: tipoMovId,
            persona_origen_id: asignacionActual.persona_id,
            persona_destino_id: tipo === 'traslado' ? trasladoData.persona_destino_id : null,
            ambiente_origen_id: asignacionActual.ambiente_id,
            ambiente_destino_id: ambDestId || null,
            fecha_movimiento: trasladoData.fecha,
            motivo: motivoFinal,
            documento_referencia: trasladoData.documento_referencia,
            observaciones: trasladoData.observaciones,
            usuario_registro: usuarioRegistroNombre
        }
    }

    const [showCloseConfirm, setShowCloseConfirm] = useState(false)
    const [showTrasladoCloseConfirm, setShowTrasladoCloseConfirm] = useState(false)

    const formHasData = formData.bien_id || formData.persona_id || formData.ambiente_id || formData.fecha_asignacion || formData.persona_origen_id || formData.usuario_efectivo || formData.motivo || formData.observaciones || formData.ubicacion_detalle || formData.documento_referencia

    const requestCloseDrawer = () => {
        if (formHasData) {
            setShowCloseConfirm(true)
        } else {
            setOpenModal(false)
            resetForm()
            setSearchTermBien('')
        }
    }

    const confirmCloseDrawer = () => {
        setShowCloseConfirm(false)
        setOpenModal(false)
        setSearchTermBien('')
        resetForm()
    }

    const cancelCloseDrawer = () => {
        setShowCloseConfirm(false)
    }

    const trasladoHasData = trasladoData.persona_destino_id || trasladoData.ambiente_destino_id || trasladoData.motivo || trasladoData.observaciones || trasladoData.documento_referencia || trasladoData.usuario_efectivo

    const requestCloseTrasladoDrawer = () => {
        if (trasladoHasData) {
            setShowTrasladoCloseConfirm(true)
        } else {
            setOpenTrasladoModal(false)
            resetTrasladoForm()
        }
    }

    const confirmCloseTrasladoDrawer = () => {
        setShowTrasladoCloseConfirm(false)
        setOpenTrasladoModal(false)
        resetTrasladoForm()
    }

    const cancelCloseTrasladoDrawer = () => {
        setShowTrasladoCloseConfirm(false)
    }

    return {
        activeTab, setActiveTab,
        distribucionVista, setDistribucionVista,
        asignaciones, setAsignaciones,
        bienes, personas, areas, pisos, todosLosAmbientes, ambientesFiltrados,
        loading, setLoading,
        searchTerm, setSearchTerm, handleSearchChange,
        openModal, setOpenModal,
        openModalAsignacion,
        editMode, setEditMode,
        selectedAsignacion, setSelectedAsignacion,
        selectedPiso, setSelectedPiso,
        searchTermBien, setSearchTermBien,
        showBienDropdown, setShowBienDropdown,
        openTrasladoModal, setOpenTrasladoModal,
        openHistorialModal, setOpenHistorialModal,
        historialMovimientos, loadingHistorial, historialBienInfo,
        openDetalleModal, setOpenDetalleModal,
        selectedPersonaDetalle, bienesPorPersona,
        selectedRelacionIds, toggleRelacionBien, generarRelacionBienes,
        asignacionesToners,
        infoResponsable, setInfoResponsable,
        infoAmbiente, setInfoAmbiente,
        infoNuevoResponsable, setInfoNuevoResponsable,
        infoNuevoAmbiente, setInfoNuevoAmbiente,
        trasladoData, setTrasladoData,
        formData, setFormData,
        estadisticas,
        filtros, setFiltros,
        openReporteModal, setOpenReporteModal,
        reporteData, setReporteData,
        fechasReporte, setFechasReporte,
        exportando, setExportando,
        filteredAsignaciones,
        asignacionesFiltradasAvanzado,
        paginatedData, currentPage, setCurrentPage, totalPages, PAGE_SIZE,
        bienesDisponibles, bienesFiltrados,
        cargarDatos, verificarBienesSinMovimiento, mostrarToast,
        verBienesPorPersona, verBienesPorUbicacion,
        handlePersonaChange, handleAmbienteChange,
        handleNuevoResponsableChange, handleNuevoAmbienteChange,
        generarActaCargo, generarActaAsignacion, generarActaLote, generarActaDevolucion, regenerarActaDevolucion, abrirActa,
        exportarAExcel, exportarAPdf, generarReportePorPeriodo,
        cargarHistorialMovimientos, handleTraslado, resetTrasladoForm,
        handleInputChange, handleSubmit, handleEdit, handleDelete, confirmDelete,
        deleteTarget, setDeleteTarget, resetForm,
        submitting,
        obtenerPisosMapa, obtenerAreasMapa,
        getEstadoColor: getEstadoColorAsignacion,
        showCloseConfirm, showTrasladoCloseConfirm,
        requestCloseDrawer, confirmCloseDrawer, cancelCloseDrawer,
        requestCloseTrasladoDrawer, confirmCloseTrasladoDrawer, cancelCloseTrasladoDrawer,
    }
}
