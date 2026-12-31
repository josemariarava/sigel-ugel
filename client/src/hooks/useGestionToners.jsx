import { useEffect, useMemo, useState, useRef } from 'react'
import { supabase } from '../lib/supabaseClient'
import { handleApiError } from '../lib/errorHandler'
import { buildMostrarToast } from '../lib/toastUtils'
import { openActaDocument } from '../lib/actasStorage'
import { createActaTonerPdf } from '../lib/pdfGeneratorToners'
import { getEstadoColorToner, TIPOS_TONER } from '../lib/utils'
import { formatearCodigoOC } from '../lib/ordenCompra'
import { Toast, ToastTitle, ToastBody } from '@fluentui/react-components'

const normalizar = (valor) => String(valor ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')

export function useGestionToners(dispatchToast) {
    const [asignaciones, setAsignaciones] = useState([])
    const [toners, setToners] = useState([])
    const [impresoras, setImpresoras] = useState([])
    const [personas, setPersonas] = useState([])
    const [ambientes, setAmbientes] = useState([])
    const [pisos, setPisos] = useState([])
    const [selectedPiso, setSelectedPiso] = useState('')
    const [ambientesFiltrados, setAmbientesFiltrados] = useState([])
    const [loading, setLoading] = useState(true)
    const [searchTerm, setSearchTerm] = useState('')
    const [openDrawer, setOpenDrawer] = useState(false)
    const [editMode, setEditMode] = useState(false)
    const [selectedAsignacion, setSelectedAsignacion] = useState(null)
    const [openTerminarModal, setOpenTerminarModal] = useState(false)
    const [terminarData, setTerminarData] = useState({
        fecha_terminado: new Date().toISOString().split('T')[0],
        observaciones: ''
    })
    const [openActaModal, setOpenActaModal] = useState(false)
    const [actaData, setActaData] = useState(null)
    const [openHistorialModal, setOpenHistorialModal] = useState(false)
    const [historialAsignaciones, setHistorialAsignaciones] = useState([])
    const [deleteTarget, setDeleteTarget] = useState(null)
    const [devolverTarget, setDevolverTarget] = useState(null)
    const [detallesTarget, setDetallesTarget] = useState(null)
    const [submitting, setSubmitting] = useState(false)
    const submittingRef = useRef(false)
    const impresorasCache = useRef(null)
    const impresoraLoadGenRef = useRef(0)
    const [currentPage, setCurrentPage] = useState(1)
    const PAGE_SIZE = 25

    const [formData, setFormData] = useState({
        toner_id: '',
        impresora_id: '',
        persona_id: '',
        ambiente_id: '',
        fecha_asignacion: new Date().toISOString().split('T')[0],
        observaciones: '',
        documento_referencia: ''
    })

    const [selectedTonerPreview, setSelectedTonerPreview] = useState(null)
    const [impresoraConTonerActivo, setImpresoraConTonerActivo] = useState(null)
    const [stockMismoModelo, setStockMismoModelo] = useState({ total: 0, disponibles: 0, asignados: 0 })
    const [entregadoPor, setEntregadoPor] = useState('')

    useEffect(() => {
        cargarDatos()
    }, [])

    useEffect(() => {
        if (formData.toner_id) {
            const toner = toners.find(t => t.id === formData.toner_id) || selectedAsignacion?.toner
            setSelectedTonerPreview(toner || null)
            if (toner) {
                const asignadosActivos = asignaciones.filter(a => a.estado === 'Activo').map(a => a.toner_id)
                const mismoModelo = toners.filter(t => t.marca === toner.marca && t.modelo === toner.modelo)
                const disponibles = mismoModelo.filter(t => t.estado !== 'Agotado' && !asignadosActivos.includes(t.id))
                setStockMismoModelo({
                    total: mismoModelo.length,
                    disponibles: disponibles.length,
                    asignados: mismoModelo.length - disponibles.length
                })
            }
        } else {
            setSelectedTonerPreview(null)
            setStockMismoModelo({ total: 0, disponibles: 0, asignados: 0 })
        }
    }, [formData.toner_id, toners, asignaciones, selectedAsignacion])

    useEffect(() => {
        if (!formData.impresora_id) {
            setImpresoraConTonerActivo(null)
            return
        }
        const gen = ++impresoraLoadGenRef.current
        let query = supabase
            .from('asignacion_toners')
            .select('id, toner_id')
            .eq('impresora_id', formData.impresora_id)
            .eq('estado', 'Activo')
            .limit(1)
        if (editMode && selectedAsignacion?.impresora_id === formData.impresora_id) {
            query = query.neq('id', selectedAsignacion.id)
        }
        query.then(({ data }) => {
            if (gen !== impresoraLoadGenRef.current) return
            setImpresoraConTonerActivo(data && data.length > 0 ? data[0] : false)
        })
    }, [formData.impresora_id, editMode, selectedAsignacion])

    useEffect(() => {
        if (selectedPiso) {
            const filtrados = ambientes.filter(amb => amb.piso_id === selectedPiso)
            setAmbientesFiltrados(filtrados)
        } else {
            setAmbientesFiltrados([])
        }
    }, [selectedPiso, ambientes])

    const mostrarToast = buildMostrarToast(dispatchToast)

    const cargarDatos = async () => {
        try {
            setLoading(true)

            const [
                asignacionesResult,
                tonersResult,
                personasResult,
                ambientesResult,
                pisosResult,
                comprasDetalleResult,
                impresorasResult,
            ] = await Promise.all([
                supabase.from('asignacion_toners').select(`
                    *,
                    toner:bienes!asignacion_toners_toner_id_fkey(*),
                    impresora:bienes!asignacion_toners_impresora_id_fkey(*),
                    persona:personas!asignacion_toners_persona_id_fkey(*),
                    ambiente:ambientes!asignacion_toners_ambiente_id_fkey(*)
                `).order('fecha_asignacion', { ascending: false }),
                supabase.from('bienes').select('*').in('tipo_equipo', TIPOS_TONER).in('estado', ['Disponible', 'Asignado', 'Activo', 'Agotado']).order('marca'),
                supabase.from('personas').select('*').order('apellidos'),
                supabase.from('ambientes').select('*, piso:pisos(*)').order('nombre'),
                supabase.from('pisos').select('*').order('numero'),
                supabase.from('compra_detalles').select('*, compra:compras_toners!compra_detalles_compra_id_fkey(*)'),
                supabase.from('bienes').select('*').in('tipo_equipo', ['Impresora', 'Multifuncional']).eq('estado', 'Activo').order('marca'),
            ])

            let asignacionesData = asignacionesResult.data
            if (!asignacionesData || asignacionesResult.error) {
                const asignacionesBase = (await supabase.from('asignacion_toners').select('*').order('fecha_asignacion', { ascending: false })).data || []

                const tonerIds = [...new Set(asignacionesBase.map(a => a.toner_id).filter(Boolean))]
                const impresoraIds = [...new Set(asignacionesBase.map(a => a.impresora_id).filter(Boolean))]
                const personaIds = [...new Set(asignacionesBase.map(a => a.persona_id).filter(Boolean))]
                const ambienteIds = [...new Set(asignacionesBase.map(a => a.ambiente_id).filter(Boolean))]

                const todosIdsBienes = [...new Set([...tonerIds, ...impresoraIds])]
                const bienesRes = todosIdsBienes.length
                    ? await supabase.from('bienes').select('*').in('id', todosIdsBienes)
                    : { data: [] }
                const bienesMap = {}
                ;(bienesRes.data || []).forEach(b => { bienesMap[b.id] = b })

                const personasData = personasResult.data || []
                const ambientesData = ambientesResult.data || []
                const personasExtraIds = personaIds.filter(id => !personasData.some(p => p.id === id))
                const ambientesExtraIds = ambienteIds.filter(id => !ambientesData.some(a => a.id === id))
                const [persExtra, ambExtra] = await Promise.all([
                    personasExtraIds.length ? supabase.from('personas').select('*').in('id', personasExtraIds) : Promise.resolve({ data: [] }),
                    ambientesExtraIds.length ? supabase.from('ambientes').select('*').in('id', ambientesExtraIds) : Promise.resolve({ data: [] }),
                ])
                const personaMap = {}
                ;[...personasData, ...(persExtra.data || [])].forEach(p => { personaMap[p.id] = p })
                const ambienteMap = {}
                ;[...ambientesData, ...(ambExtra.data || [])].forEach(a => { ambienteMap[a.id] = a })

                asignacionesData = asignacionesBase.map(a => ({
                    ...a, toner: bienesMap[a.toner_id] || null, impresora: bienesMap[a.impresora_id] || null,
                    persona: personaMap[a.persona_id] || null, ambiente: ambienteMap[a.ambiente_id] || null,
                }))
            }

            let comprasData = comprasDetalleResult.data
            if (!comprasData || comprasDetalleResult.error) {
                const detalles = (await supabase.from('compra_detalles').select('*')).data || []
                const headerIds = [...new Set(detalles.map(d => d.compra_id).filter(Boolean))]
                const headers = headerIds.length ? (await supabase.from('compras_toners').select('*').in('id', headerIds)).data || [] : []
                const headerMap = {}
                headers.forEach(h => { headerMap[h.id] = h })
                comprasData = detalles.map(d => ({ ...d, compra: headerMap[d.compra_id] || null }))
            }
            const comprasMap = {}
            ;(comprasData || []).forEach(det => { comprasMap[det.id] = det })

            const tonersConCompra = (tonersResult.data || []).map(toner => ({
                ...toner,
                compra_detalle: comprasMap[toner.compra_detalle_id] || null
            }))

            setAsignaciones(asignacionesData || [])
            setToners(tonersConCompra)
            setPersonas(personasResult.data || [])
            setAmbientes(ambientesResult.data || [])
            setPisos(pisosResult.data || [])
            setImpresoras(impresorasResult.data || [])
            impresorasCache.current = impresorasResult.data || []

        } catch (error) {
            mostrarToast(handleApiError(error, 'cargar datos'), 'error')
        } finally {
            setLoading(false)
        }
    }

    const cargarImpresoras = async () => {
        if (impresorasCache.current) {
            setImpresoras(impresorasCache.current)
            return
        }
        try {
            const { data, error } = await supabase
                .from('bienes')
                .select('*')
                .in('tipo_equipo', ['Impresora', 'Multifuncional'])
                .eq('estado', 'Activo')
                .order('marca')
            if (error) throw error
            impresorasCache.current = data || []
            setImpresoras(data || [])
        } catch (error) {
            console.error('Error al cargar impresoras:', error.message)
            mostrarToast(handleApiError(error, 'cargar impresoras'), 'error')
        }
    }

    const openDrawerToners = () => {
        cargarImpresoras()
        supabase.auth.getSession().then(({ data }) => {
            const email = data?.session?.user?.email
            if (!email) return
            const match = personas.find(p => p.email?.toLowerCase() === email.toLowerCase())
            if (match) {
                setEntregadoPor(match.id)
            }
        })
        setOpenDrawer(true)
    }

    const handleInputChange = (e) => {
        const { name, value } = e.target
        setFormData({ ...formData, [name]: value })
    }

    const handleSubmit = async () => {
        if (submittingRef.current) return
        if (!formData.toner_id || !formData.persona_id) {
            mostrarToast('Complete los campos obligatorios', 'error')
            return
        }
        if (!editMode && !entregadoPor) {
            mostrarToast('Seleccione quien entrega el tóner', 'error')
            return
        }

        if (formData.impresora_id) {
            const { data: ocupada } = await supabase
                .from('asignacion_toners')
                .select('id, toner_id')
                .eq('impresora_id', formData.impresora_id)
                .eq('estado', 'Activo')
                .limit(1)
            if (ocupada && ocupada.length > 0 &&
                !(editMode && selectedAsignacion?.id === ocupada[0].id)) {
                mostrarToast(
                    '⚠️ Esta impresora ya tiene un tóner asignado activamente. Debe finalizar esa asignación antes de asignar uno nuevo.',
                    'error'
                )
                submittingRef.current = false
                setSubmitting(false)
                return
            }
        }

        submittingRef.current = true
        setSubmitting(true)
        try {
            const payload = {
                toner_id: formData.toner_id,
                impresora_id: formData.impresora_id || null,
                persona_id: formData.persona_id,
                ambiente_id: formData.ambiente_id || null,
                fecha_asignacion: formData.fecha_asignacion,
                observaciones: formData.observaciones,
                documento_referencia: formData.documento_referencia,
                entregado_por: entregadoPor || null,
                ...(editMode ? { estado: selectedAsignacion.estado } : { estado: 'Activo' })
            }

            if (editMode) {
                const { error } = await supabase
                    .from('asignacion_toners')
                    .update(payload)
                    .eq('id', selectedAsignacion.id)

                if (error) throw error
                mostrarToast('Asignación actualizada correctamente')
            } else {
                const anio = new Date().getFullYear()
                let data
                let numeroActa

                for (let attempt = 0; attempt < 3; attempt++) {
                    const { data: nextNum, error: actaError } = await supabase.rpc('siguiente_acta', { p_anio: anio })

                    if (actaError) throw actaError
                    numeroActa = `${String(nextNum).padStart(4, '0')}-${anio}`

                    const { data: inserted, error } = await supabase
                        .from('asignacion_toners')
                        .insert([{ ...payload, numero_acta: numeroActa }])
                        .select()

                    if (error) {
                        if (error.message?.includes('uq_toner_impresora_activo')) {
                            throw new Error('⚠️ Esta impresora ya tiene un tóner asignado activamente. Debe finalizar esa asignación antes de asignar uno nuevo.')
                        }
                        if (error.code === '23505' && attempt < 2) continue
                        throw error
                    }
                    data = inserted
                    break
                }

                if (data && data[0]) {
                    const { error: updateError } = await supabase
                        .from('bienes')
                        .update({ estado: 'Asignado' })
                        .eq('id', formData.toner_id)

                    if (updateError) {
                        await supabase.from('asignacion_toners').delete().eq('id', data[0].id)
                        throw updateError
                    }

                    await generarActa(data[0])
                }

                try {
                    await supabase
                        .from('toner_movimientos')
                        .insert([{
                            toner_id: formData.toner_id,
                            tipo: 'asignacion',
                            fecha: formData.fecha_asignacion,
                            descripcion: 'Tóner asignado',
                            metadata: {
                                asignacion_id: data[0].id,
                                persona: formData.persona_id,
                                ambiente: formData.ambiente_id || null,
                                impresora: formData.impresora_id || null,
                                numero_acta: numeroActa,
                                documento_referencia: formData.documento_referencia || null,
                                observaciones: formData.observaciones || null
                            }
                        }])
                } catch (movError) {
                    console.warn('Tabla toner_movimientos no disponible:', movError)
                }

                try {
                    await supabase.rpc('incrementar_veces_asignado', { toner_id: formData.toner_id })
                } catch (countError) {
                    console.warn('No se pudo incrementar veces_asignado:', countError)
                }

                mostrarToast('Asignación registrada y acta generada ✅')
            }

            setOpenDrawer(false)
            resetForm()
            cargarDatos()
        } catch (error) {
            mostrarToast(handleApiError(error, 'guardar asignación de tóner'), 'error')
        } finally {
            submittingRef.current = false
            setSubmitting(false)
        }
    }

    const handleEdit = (asignacion) => {
        setEditMode(true)
        setSelectedAsignacion(asignacion)
        setEntregadoPor(asignacion.entregado_por || '')
        setFormData({
            toner_id: asignacion.toner_id,
            impresora_id: asignacion.impresora_id || '',
            persona_id: asignacion.persona_id,
            ambiente_id: asignacion.ambiente_id || '',
            fecha_asignacion: asignacion.fecha_asignacion,
            observaciones: asignacion.observaciones || '',
            documento_referencia: asignacion.documento_referencia || ''
        })
        if (asignacion.ambiente_id) {
            const amb = ambientes.find(a => a.id === asignacion.ambiente_id)
            if (amb) setSelectedPiso(amb.piso_id || '')
        } else {
            setSelectedPiso('')
        }
        cargarImpresoras()
        setOpenDrawer(true)
    }

    const handleDelete = (asignacion) => {
        setDeleteTarget(asignacion)
    }

    const ejecutarLiberacion = async (asignacion, tipo, descripcion) => {
        if (submittingRef.current) return false
        submittingRef.current = true
        setSubmitting(true)
        try {
            const { error: tonerError } = await supabase
                .from('bienes')
                .update({ estado: 'Disponible' })
                .eq('id', asignacion.toner_id)
            if (tonerError) throw tonerError

            const { error } = await supabase
                .from('asignacion_toners')
                .delete()
                .eq('id', asignacion.id)
            if (error) throw error

            try {
                await supabase
                    .from('toner_movimientos')
                    .insert([{
                        toner_id: asignacion.toner_id,
                        tipo,
                        fecha: new Date().toISOString().split('T')[0],
                        descripcion,
                        metadata: {
                            asignacion_id: asignacion.id,
                            persona: asignacion.persona_id || null,
                            ambiente: asignacion.ambiente_id || null,
                            impresora: asignacion.impresora_id || null,
                            numero_acta: asignacion.numero_acta,
                            documento_referencia: asignacion.documento_referencia || null,
                            observaciones: asignacion.observaciones || null
                        }
                    }])
            } catch (movError) {
                console.warn('Tabla toner_movimientos no disponible:', movError)
            }

            cargarDatos()
            return true
        } catch (error) {
            mostrarToast(handleApiError(error, tipo === 'devolucion' ? 'devolver tóner' : 'eliminar asignación de tóner'), 'error')
            return false
        } finally {
            submittingRef.current = false
            setSubmitting(false)
        }
    }

    const confirmDelete = async () => {
        if (!deleteTarget) return
        const ok = await ejecutarLiberacion(deleteTarget, 'liberado', 'Asignación eliminada, tóner liberado')
        if (ok) {
            mostrarToast('Asignación eliminada y tóner liberado')
            setDeleteTarget(null)
        }
    }

    const devolverToner = async (asignacion) => {
        const ok = await ejecutarLiberacion(
            asignacion, 'devolucion',
            `Devuelto a stock por ${asignacion.persona?.apellidos || ''}, ${asignacion.persona?.nombres || ''}`
        )
        if (ok) {
            mostrarToast('✅ Tóner devuelto a stock correctamente')
        }
    }

    const handleTerminar = async () => {
        if (submittingRef.current) return
        if (!terminarData.fecha_terminado) {
            mostrarToast('Seleccione la fecha de terminado', 'error')
            return
        }

        submittingRef.current = true
        setSubmitting(true)
        try {
            const fechaAsignacion = new Date(selectedAsignacion.fecha_asignacion)
            const fechaTermino = new Date(terminarData.fecha_terminado)
            const duracionDias = Math.ceil((fechaTermino - fechaAsignacion) / (1000 * 60 * 60 * 24))

            const { error: tonerError } = await supabase
                .from('bienes')
                .update({ estado: 'Agotado' })
                .eq('id', selectedAsignacion.toner_id)

            if (tonerError) throw tonerError

            const tonerActual = selectedAsignacion.toner
            const { data: tonersMismoModelo } = await supabase
                .from('bienes')
                .select('*')
                .in('tipo_equipo', TIPOS_TONER)
                .eq('marca', tonerActual.marca)
                .eq('modelo', tonerActual.modelo)
                .in('estado', ['Activo', 'Disponible'])

            if (tonersMismoModelo.length === 0) {
                mostrarToast(`⚠️ ALERTA: Es el último tóner ${tonerActual.marca} ${tonerActual.modelo}. ¡Reabastecer!`, 'warning')
            }

            const { error: updateError } = await supabase
                .from('asignacion_toners')
                .update({
                    fecha_terminado: terminarData.fecha_terminado,
                    duracion_dias: duracionDias,
                    estado: 'Terminado',
                    observaciones: terminarData.observaciones || selectedAsignacion.observaciones
                })
                .eq('id', selectedAsignacion.id)

            if (updateError) throw updateError

            try {
                await supabase
                    .from('toner_movimientos')
                    .insert([{
                        toner_id: selectedAsignacion.toner_id,
                        tipo: 'terminado',
                        fecha: terminarData.fecha_terminado,
                        descripcion: `Tóner terminado (${duracionDias} días)`,
                        metadata: { asignacion_id: selectedAsignacion.id, duracion_dias: duracionDias }
                    }])
            } catch (movError) {
                console.warn('Tabla toner_movimientos no disponible:', movError)
            }

            mostrarToast(`✅ Tóner marcado como terminado. Duración: ${duracionDias} días`, 'success')
            setOpenTerminarModal(false)
            cargarDatos()
        } catch (error) {
            mostrarToast(handleApiError(error, 'terminar tóner'), 'error')
        } finally {
            submittingRef.current = false
            setSubmitting(false)
        }
    }

    const generarActa = async (asignacion) => {
        try {
            // Defensa: re-fecha de la BD para evitar stale state tras edición
            try {
                const { data: _fresh } = await supabase.from('asignacion_toners').select('fecha_asignacion').eq('id', asignacion.id).single()
                if (_fresh?.fecha_asignacion) asignacion.fecha_asignacion = _fresh.fecha_asignacion
            } catch { /* si falla el re-fetch, usa la fecha del objeto pasado */ }

            const personaRecibe = personas.find(p => p.id === asignacion.persona_id)
            const entregaPersonaId = asignacion.entregado_por || entregadoPor
            const entregador = personas.find(p => p.id === entregaPersonaId)
            const toner = toners.find(t => t.id === asignacion.toner_id)
            const impresora = asignacion.impresora || impresoras.find(i => i.id === asignacion.impresora_id)
            const ambiente = ambientes.find(a => a.id === asignacion.ambiente_id)

            const doc = await createActaTonerPdf({ asignacion, personaRecibe, entregador, toner, impresora, ambiente })

            const esContenedor = TIPOS_TONER.includes(toner?.tipo_equipo) && toner?.tipo_equipo !== 'Tóner'
            const prefix = esContenedor ? 'Acta_Contenedor' : 'Acta_Toner'
            doc.save(`${prefix}_${asignacion.numero_acta || 'NUEVA'}.pdf`)

            let uploadedUrl = null
            let storageError = null
            try {
                const blob = doc.output('blob')
                const fileName = `toners/${prefix}_${asignacion.numero_acta || 'NUEVA'}.pdf`

                const { error: uploadError } = await supabase.storage
                    .from('actas')
                    .upload(fileName, blob, { contentType: 'application/pdf', upsert: true })

                if (uploadError) throw uploadError
                const { error: updateError } = await supabase
                    .from('asignacion_toners')
                    .update({ acta_url: fileName })
                    .eq('id', asignacion.id)
                if (updateError) throw updateError
                uploadedUrl = fileName
            } catch (error) {
                storageError = error
                console.warn('No se pudo subir el acta al storage:', error)
            }

            await cargarDatos()
            if (storageError) {
                mostrarToast(`Acta descargada, pero no se pudo guardar en Supabase: ${storageError.message}`, 'warning')
            } else {
                mostrarToast('Acta generada correctamente 📄', 'success')
            }
            return uploadedUrl
        } catch (error) {
            mostrarToast(handleApiError(error, 'generar acta'), 'error')
            return false
        }
    }

    const generarActaManual = async (asignacion) => {
        const popup = window.open('about:blank', '_blank')
        if (!popup) {
            mostrarToast('Permite las ventanas emergentes para abrir el acta.', 'error')
            return
        }
        popup.opener = null
        const url = await generarActa(asignacion)
        if (url) {
            try {
                await openActaDocument(url, popup)
            } catch (error) {
                popup.close()
                mostrarToast(handleApiError(error, 'abrir acta'), 'error')
            }
        } else {
            popup.close()
        }
    }

    const abrirActa = async (reference) => {
        try {
            await openActaDocument(reference)
        } catch (error) {
            mostrarToast(handleApiError(error, 'abrir acta'), 'error')
        }
    }

    const verHistorial = async (tonerId) => {
        try {
            const { data: tonerData } = await supabase
                .from('bienes').select('*, compra_detalle:compra_detalles(*)')
                .eq('id', tonerId).single()

            const { data: movimientos } = await supabase
                .from('toner_movimientos').select('*')
                .eq('toner_id', tonerId)
                .order('fecha', { ascending: true })

            const { data: rawAsignaciones } = await supabase
                .from('asignacion_toners').select('*')
                .eq('toner_id', tonerId)
                .order('fecha_asignacion', { ascending: true })

            const idsPersona = [...new Set([
                ...(rawAsignaciones || []).map(a => a.persona_id),
                ...(movimientos || []).map(m => m.metadata?.persona)
            ].filter(Boolean))]

            const idsAmbiente = [...new Set([
                ...(rawAsignaciones || []).map(a => a.ambiente_id),
                ...(movimientos || []).map(m => m.metadata?.ambiente)
            ].filter(Boolean))]

            const idsImpresora = [...new Set([
                ...(rawAsignaciones || []).map(a => a.impresora_id),
                ...(movimientos || []).map(m => m.metadata?.impresora)
            ].filter(Boolean))]

            let compraHeader = null
            if (tonerData?.compra_detalle?.compra_id) {
                const { data: ch } = await supabase
                    .from('compras_toners').select('*')
                    .eq('id', tonerData.compra_detalle.compra_id).single()
                compraHeader = ch
            }

            const [persRes, ambRes, impRes] = await Promise.all([
                idsPersona.length ? supabase.from('personas').select('*').in('id', idsPersona) : Promise.resolve({ data: [] }),
                idsAmbiente.length ? supabase.from('ambientes').select('*, piso:pisos(*)').in('id', idsAmbiente) : Promise.resolve({ data: [] }),
                idsImpresora.length ? supabase.from('bienes').select('*').in('id', idsImpresora) : Promise.resolve({ data: [] }),
            ])
            const persMap = {}; (persRes.data || []).forEach(p => { persMap[p.id] = p })
            const ambMap = {}; (ambRes.data || []).forEach(a => { ambMap[a.id] = a })
            const impMap = {}; (impRes.data || []).forEach(i => { impMap[i.id] = i })

            const asignaciones = (rawAsignaciones || []).map(a => ({
                ...a,
                persona: persMap[a.persona_id] || null,
                ambiente: ambMap[a.ambiente_id] || null,
                impresora: impMap[a.impresora_id] || null,
            }))

            const timeline = []
            const asignacionesActivasIds = new Set(asignaciones.map(a => a.id))

            if (tonerData?.compra_detalle || compraHeader) {
                const det = tonerData.compra_detalle || {}
                timeline.push({
                    id: 'recepcion',
                    tipo: 'recepcion',
                    fecha: compraHeader?.fecha_compra || det.created_at?.split('T')[0] || tonerData.created_at?.split('T')[0],
                    descripcion: `Tóner recibido`,
                    detalle: `${compraHeader?.orden_compra ? formatearCodigoOC(compraHeader.orden_compra) : 'S/N'}${compraHeader?.proveedor ? ` - ${compraHeader.proveedor}` : ''}`,
                    metadata: { marca: tonerData?.marca, modelo: tonerData?.modelo, serie: tonerData?.serie, vencimiento: tonerData?.fecha_vencimiento }
                })
            }

            ;(movimientos || []).forEach(m => {
                const p = m.metadata?.persona ? persMap[m.metadata.persona] : null
                const pName = p ? `${p.apellidos}, ${p.nombres}` : null
                const amb = m.metadata?.ambiente ? ambMap[m.metadata.ambiente] : null
                const imp = m.metadata?.impresora ? impMap[m.metadata.impresora] : null
                const acta = m.metadata?.numero_acta
                const doc = m.metadata?.documento_referencia
                const isDeleted = m.tipo === 'asignacion' && m.metadata?.asignacion_id && !asignacionesActivasIds.has(m.metadata.asignacion_id)

                let desc = m.descripcion
                let det = ''

                if (m.tipo === 'asignacion') {
                    desc = pName ? `Asignado a ${pName}` : 'Tóner asignado'
                    if (acta) det = `Acta: ${acta}`
                } else if (m.tipo === 'liberado') {
                    desc = pName ? `Liberado de ${pName}` : 'Asignación eliminada, tóner liberado'
                    if (acta) det = `Acta: ${acta}`
                }

                const extra = []
                if (imp) extra.push(`${imp.marca || ''} ${imp.modelo || ''}`.trim())
                if (amb) extra.push(amb.nombre)
                if (doc && !det.includes(doc)) extra.push(`Doc: ${doc}`)
                if (extra.length) det = det ? `${det} · ${extra.join(' · ')}` : extra.join(' · ')

                timeline.push({
                    id: `mov-${m.id}`,
                    tipo: m.tipo,
                    fecha: m.fecha,
                    descripcion: desc,
                    detalle: det,
                    metadata: { ...(m.metadata || {}), personaObj: p, ambienteObj: amb, impresoraObj: imp, isDeleted }
                })
            })

            const asignacionIdsEnMovimientos = new Set(
                (movimientos || [])
                    .filter(m => m.metadata?.asignacion_id)
                    .map(m => m.metadata.asignacion_id)
            )
            ;(asignaciones || []).forEach(a => {
                if (asignacionIdsEnMovimientos.has(a.id)) return
                const pName = a.persona ? `${a.persona.apellidos}, ${a.persona.nombres}` : '—'
                timeline.push({
                    id: `asig-${a.id}`,
                    tipo: 'asignacion',
                    fecha: a.fecha_asignacion,
                    descripcion: `Asignado a ${pName}`,
                    detalle: `${a.impresora?.marca || ''} ${a.impresora?.modelo || ''}${a.ambiente?.nombre ? ` · ${a.ambiente.nombre}` : ''}`,
                    metadata: { asignacion: a, acta: a.numero_acta, doc: a.documento_referencia }
                })
                if (a.fecha_terminado) {
                    timeline.push({
                        id: `fin-${a.id}`,
                        tipo: 'terminado',
                        fecha: a.fecha_terminado,
                        descripcion: `Tóner terminado (${a.duracion_dias || '?'} días)`,
                        detalle: a.observaciones || '',
                        metadata: { asignacion: a }
                    })
                }
            })

            timeline.sort((a, b) => new Date(a.fecha) - new Date(b.fecha))

            setHistorialAsignaciones(timeline)
            setOpenHistorialModal(true)
        } catch (error) {
            mostrarToast(handleApiError(error, 'cargar historial'), 'error')
        }
    }

    const resetForm = () => {
        setEditMode(false)
        setSelectedAsignacion(null)
        setEntregadoPor('')
        setImpresoraConTonerActivo(null)
        setFormData({
            toner_id: '',
            impresora_id: '',
            persona_id: '',
            ambiente_id: '',
            fecha_asignacion: new Date().toISOString().split('T')[0],
            observaciones: '',
            documento_referencia: ''
        })
    }

    const filteredAsignaciones = useMemo(() => {
        const s = normalizar(searchTerm).trim()
        if (!s) return asignaciones

        const coincide = (valor) => normalizar(valor).includes(s)

        return asignaciones.filter(asig =>
            coincide(asig.toner?.marca) ||
            coincide(asig.toner?.modelo) ||
            coincide(asig.toner?.serie) ||
            coincide(asig.toner?.color_toner) ||
            coincide(asig.numero_acta) ||
            coincide(asig.persona?.nombres) ||
            coincide(asig.persona?.apellidos) ||
            coincide(`${asig.persona?.nombres ?? ''} ${asig.persona?.apellidos ?? ''}`) ||
            coincide(`${asig.persona?.apellidos ?? ''} ${asig.persona?.nombres ?? ''}`) ||
            coincide(asig.persona?.dni) ||
            coincide(asig.impresora?.marca) ||
            coincide(asig.impresora?.modelo) ||
            coincide(asig.ambiente?.nombre)
        )
    }, [asignaciones, searchTerm])

    const handleSearchChange = (value) => {
        setSearchTerm(value)
        setCurrentPage(1)
    }

    const totalPages = Math.max(1, Math.ceil(filteredAsignaciones.length / PAGE_SIZE))
    const paginatedData = filteredAsignaciones.slice(
        (currentPage - 1) * PAGE_SIZE,
        currentPage * PAGE_SIZE
    )

    useEffect(() => {
        if (currentPage > totalPages) setCurrentPage(totalPages)
    }, [filteredAsignaciones.length])

    useEffect(() => {
        setCurrentPage(1)
    }, [searchTerm])

    const tonersDisponibles = toners.filter(toner =>
        toner.estado !== 'Agotado' &&
        !asignaciones.some(asig =>
            asig.toner_id === toner.id && asig.estado === 'Activo'
        )
    )

    const calcularDuracion = (asignacion) => {
        if (asignacion.duracion_dias) {
            return asignacion.duracion_dias
        }
        if (asignacion.estado === 'Activo' && asignacion.fecha_asignacion) {
            const inicio = new Date(asignacion.fecha_asignacion)
            const hoy = new Date()
            const diff = Math.floor((hoy - inicio) / (1000 * 60 * 60 * 24))
            if (diff === 0) return 'Hoy (activo)'
            if (diff === 1) return '1 día (activo)'
            return `${diff} días (activo)`
        }
        return '-'
    }

    return {
        asignaciones, toners, impresoras, personas, ambientes, pisos,
        selectedPiso, setSelectedPiso, ambientesFiltrados,
        loading, searchTerm, setSearchTerm, handleSearchChange,
        openDrawer, setOpenDrawer, openDrawerToners,
        editMode, setEditMode,
        selectedAsignacion, setSelectedAsignacion,
        openTerminarModal, setOpenTerminarModal,
        terminarData, setTerminarData,
        openActaModal, setOpenActaModal,
        actaData, setActaData,
        openHistorialModal, setOpenHistorialModal,
        historialAsignaciones,
        formData, setFormData,
        selectedTonerPreview, stockMismoModelo,
        entregadoPor, setEntregadoPor,
        filteredAsignaciones, paginatedData, currentPage, setCurrentPage, totalPages, PAGE_SIZE, tonersDisponibles,
        getEstadoColor: getEstadoColorToner, calcularDuracion,
        cargarDatos, cargarImpresoras, mostrarToast,
        handleInputChange, handleSubmit, handleEdit, handleDelete, confirmDelete, devolverToner,
        deleteTarget, setDeleteTarget,
        devolverTarget, setDevolverTarget,
        detallesTarget, setDetallesTarget,
        submitting,
        impresoraConTonerActivo,
        handleTerminar, generarActaManual, abrirActa, verHistorial, resetForm,
    }
}
