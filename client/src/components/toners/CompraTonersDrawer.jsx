
import { useEffect, useRef, useState } from 'react'
import { supabase } from '../../lib/supabaseClient'
import { TIPOS_CONSUMIBLES } from '../../lib/utils'
import { formatearCodigoOC } from '../../lib/ordenCompra'
import {
    DismissRegular, AddRegular, DeleteRegular, MoreHorizontalRegular,
    BoxRegular, ChevronDownRegular, ChevronUpRegular
} from '@fluentui/react-icons'
import {
    Button,
    Input,
    Textarea,
    Field,
    Drawer,
    DrawerBody,
    DrawerHeader,
    DrawerHeaderTitle,
    Select,
    Combobox,
    Option,
    Menu,
    MenuTrigger,
    MenuPopover,
    MenuList,
    MenuItem
} from '@fluentui/react-components'

const TIPO_CONTENEDOR_RESIDUO = 'Contenedor de Tóner (Residuo)'
const COLORES_TONER = ['Negro', 'Cian', 'Magenta', 'Amarillo']

const parsearSeriesManuales = (valor) => String(valor || '')
    .split(/[\n,]+/)
    .map(s => s.trim())
    .filter(Boolean)

const getErrorSeries = (detalle) => {
    const recibidoRaw = String(detalle.cantidad_recibida ?? '').trim()
    const recibido = Number(recibidoRaw)
    if (recibidoRaw === '' || !Number.isInteger(recibido) || recibido <= 0) return ''
    const manuales = parsearSeriesManuales(detalle.series_manual)
    if (manuales.length === 0) return ''
    if (manuales.length > recibido) {
        return `Ingresaste ${manuales.length} series para ${recibido} unidad${recibido === 1 ? '' : 'es'} recibida${recibido === 1 ? '' : 's'}.`
    }
    if (manuales.length < recibido) {
        const faltan = recibido - manuales.length
        return `Faltan ${faltan} serie${faltan === 1 ? '' : 's'} para completar las ${recibido} unidades. Usa "Generar automáticamente" o completa el campo.`
    }
    if (new Set(manuales).size !== manuales.length) {
        return 'Hay series duplicadas en este modelo. Revisa el campo de series.'
    }
    return ''
}

const getErroresDetalle = (detalle) => {
    const errores = {}
    const marca = String(detalle.marca || '').trim()
    const modelo = String(detalle.modelo || '').trim()
    if (!marca) errores.marca = 'La marca es obligatoria.'
    if (!modelo) errores.modelo = 'El modelo es obligatorio.'

    const pedidaRaw = String(detalle.cantidad_pedida ?? '').trim()
    const pedida = Number(pedidaRaw)
    if (pedidaRaw === '' || !Number.isInteger(pedida) || pedida < 1) {
        errores.cantidad_pedida = 'Debe ser un número entero mayor o igual a 1.'
    }

    const recibidaRaw = String(detalle.cantidad_recibida ?? '').trim()
    const recibida = Number(recibidaRaw)
    if (recibidaRaw === '' || !Number.isInteger(recibida) || recibida < 0) {
        errores.cantidad_recibida = 'Debe ser un número entero mayor o igual a 0.'
    }

    const errorSeries = getErrorSeries(detalle)
    if (errorSeries) errores.series = errorSeries

    const costoRaw = String(detalle.costo_unitario ?? '').trim()
    if (costoRaw !== '') {
        const costo = Number(costoRaw)
        if (!Number.isFinite(costo) || costo < 0) {
            errores.costo_unitario = 'Ingresa un costo válido mayor o igual a 0.'
        }
    }

    return errores
}

const getSeriesResumen = (detalle) => {
    const recibidaRaw = String(detalle.cantidad_recibida ?? '').trim()
    const recibida = Number(recibidaRaw)
    const manuales = parsearSeriesManuales(detalle.series_manual)

    if (recibidaRaw === '' || !Number.isInteger(recibida) || recibida <= 0) {
        return { texto: '0 de 0 series', tono: 'text-slate-500', faltan: 0 }
    }
    if (manuales.length === 0) {
        return {
            texto: `0 de ${recibida} serie${recibida === 1 ? '' : 's'} · se generarán automáticamente`,
            tono: 'text-slate-500',
            faltan: recibida
        }
    }
    if (manuales.length < recibida) {
        const faltan = recibida - manuales.length
        return {
            texto: `${manuales.length} de ${recibida} series · faltan ${faltan}`,
            tono: 'text-red-600',
            faltan
        }
    }
    if (manuales.length > recibida) {
        return {
            texto: `${manuales.length} de ${recibida} series · excede por ${manuales.length - recibida}`,
            tono: 'text-red-600',
            faltan: 0
        }
    }
    if (new Set(manuales).size !== manuales.length) {
        return {
            texto: `${manuales.length} de ${recibida} series · hay duplicadas`,
            tono: 'text-red-600',
            faltan: 0
        }
    }
    return { texto: `${manuales.length} de ${recibida} series`, tono: 'text-slate-700', faltan: 0 }
}

const getResumenDetalle = (detalle) => {
    const tipo = detalle.tipo_equipo || 'Consumible'
    const marcaModelo = [detalle.marca, detalle.modelo]
        .map(v => String(v || '').trim())
        .filter(Boolean)
        .join(' ')
    const pedida = Number(detalle.cantidad_pedida) || 0
    const recibida = Number(detalle.cantidad_recibida) || 0
    const partes = [tipo]
    partes.push(marcaModelo || 'Sin marca/modelo')
    partes.push(`${recibida}/${pedida} recibidos`)
    return partes.join(' · ')
}

const INITIAL_DETALLE = {
    key: 1,
    tipo_equipo: 'Tóner',
    marca_id: '',
    modelo_id: '',
    marca: '',
    modelo: '',
    color_toner: '',
    rendimiento: '',
    cantidad_pedida: 1,
    cantidad_recibida: 1,
    costo_unitario: '',
    ubicacion: '',
    series_manual: '',
    colapsado: false
}

const fechaHoy = () => new Date().toISOString().split('T')[0]

const CompraTonersDrawer = ({ open, onClose, marcas, modelos, prefillCompraId = '', onSave }) => {
    const [compraMode, setCompraMode] = useState('nueva')
    const [existingCompras, setExistingCompras] = useState([])
    const [selectedExistingCompra, setSelectedExistingCompra] = useState('')
    const [compraForm, setCompraForm] = useState({
        orden_compra: '',
        proveedor: '',
        fecha_compra: fechaHoy(),
        observaciones: ''
    })
    const [detalles, setDetalles] = useState([{ ...INITIAL_DETALLE }])
    const [isSaving, setIsSaving] = useState(false)
    const [ambientes, setAmbientes] = useState([])
    const [observacionesAbiertas, setObservacionesAbiertas] = useState(false)
    const [mostrarErrores, setMostrarErrores] = useState(false)
    const nextKeyRef = useRef(2)

    const cargarCatalogos = async () => {
        const [comprasRes, ambientesRes] = await Promise.all([
            supabase.from('compras_toners')
                .select('id, orden_compra, proveedor, fecha_compra, observaciones')
                .order('fecha_compra', { ascending: false }),
            supabase.from('ambientes')
                .select('*, piso:pisos(*)')
                .order('nombre')
        ])
        setExistingCompras(comprasRes.data || [])
        setAmbientes(ambientesRes.data || [])
    }

    useEffect(() => {
        if (open) {
            cargarCatalogos()
        }
    }, [open])

    useEffect(() => {
        if (open && prefillCompraId && existingCompras.length > 0) {
            const compra = existingCompras.find(c => c.id === prefillCompraId)
            if (compra) {
                setCompraMode('existente')
                setSelectedExistingCompra(prefillCompraId)
                setCompraForm({
                    orden_compra: compra.orden_compra,
                    proveedor: compra.proveedor || '',
                    fecha_compra: compra.fecha_compra || fechaHoy(),
                    observaciones: compra.observaciones || ''
                })
            }
        }
    }, [open, prefillCompraId, existingCompras])

    const resetForm = () => {
        nextKeyRef.current = 2
        setCompraMode('nueva')
        setSelectedExistingCompra('')
        setCompraForm({
            orden_compra: '',
            proveedor: '',
            fecha_compra: fechaHoy(),
            observaciones: ''
        })
        setDetalles([{ ...INITIAL_DETALLE, key: 1 }])
        setObservacionesAbiertas(false)
        setMostrarErrores(false)
    }

    const cambiarModo = (modo) => {
        if (modo === compraMode) return
        if (modo === 'nueva' && selectedExistingCompra) {
            setSelectedExistingCompra('')
            setCompraForm({
                orden_compra: '',
                proveedor: '',
                fecha_compra: fechaHoy(),
                observaciones: ''
            })
            setObservacionesAbiertas(false)
        }
        setCompraMode(modo)
        setMostrarErrores(false)
    }

    const seleccionarCompraExistente = (id) => {
        setSelectedExistingCompra(id)
        const compra = existingCompras.find(c => c.id === id)
        if (compra) {
            setCompraForm({
                orden_compra: compra.orden_compra,
                proveedor: compra.proveedor || '',
                fecha_compra: compra.fecha_compra || fechaHoy(),
                observaciones: compra.observaciones || ''
            })
        } else {
            setCompraForm(prev => ({ ...prev, orden_compra: '', proveedor: '', observaciones: '' }))
        }
    }

    const handleCompraInputChange = (e) => {
        const { name, value } = e.target
        setCompraForm(prev => ({ ...prev, [name]: value }))
    }

    const handleDetalleChange = (index, field, value) => {
        setDetalles(prev => {
            const nuevos = [...prev]
            const anterior = nuevos[index]
            const actualizado = { ...anterior, [field]: value }

            if (field === 'marca') {
                const texto = String(value || '')
                const textoNorm = texto.trim().toLowerCase()
                const anteriorNorm = String(anterior.marca || '').trim().toLowerCase()
                const marcaMatch = marcas.find(m => String(m.nombre || '').trim().toLowerCase() === textoNorm)
                actualizado.marca_id = marcaMatch ? String(marcaMatch.id) : ''
                if (anteriorNorm && textoNorm !== anteriorNorm) {
                    actualizado.modelo = ''
                    actualizado.modelo_id = ''
                }
                const modeloTexto = String(actualizado.modelo || '').trim().toLowerCase()
                if (actualizado.marca_id && modeloTexto) {
                    const modeloMatch = modelos.find(m =>
                        String(m.marca_id) === String(actualizado.marca_id)
                        && String(m.nombre || '').trim().toLowerCase() === modeloTexto
                    )
                    actualizado.modelo_id = modeloMatch ? String(modeloMatch.id) : ''
                } else {
                    actualizado.modelo_id = ''
                }
            }

            if (field === 'modelo') {
                const texto = String(value || '')
                const textoNorm = texto.trim().toLowerCase()
                const modeloMatch = actualizado.marca_id
                    ? modelos.find(m =>
                        String(m.marca_id) === String(actualizado.marca_id)
                        && String(m.nombre || '').trim().toLowerCase() === textoNorm
                    )
                    : null
                actualizado.modelo_id = modeloMatch ? String(modeloMatch.id) : ''
            }

            if (field === 'tipo_equipo' && value === TIPO_CONTENEDOR_RESIDUO) {
                actualizado.color_toner = ''
                actualizado.rendimiento = ''
            }

            nuevos[index] = actualizado
            return nuevos
        })
    }

    const toggleColapsado = (index) => {
        setDetalles(prev => prev.map((detalle, i) =>
            i === index ? { ...detalle, colapsado: !detalle.colapsado } : detalle
        ))
    }

    const agregarDetalle = () => {
        const nuevaKey = nextKeyRef.current++
        setDetalles(prev => [
            ...prev.map(detalle => (
                Object.keys(getErroresDetalle(detalle)).length === 0 && Number(detalle.cantidad_recibida) > 0
                    ? { ...detalle, colapsado: true }
                    : detalle
            )),
            { ...INITIAL_DETALLE, key: nuevaKey }
        ])
    }

    const eliminarDetalle = (index) => {
        setDetalles(prev => {
            if (prev.length <= 1) return prev
            return prev.filter((_, i) => i !== index)
        })
    }

    const generarSeriesAutomaticas = (index) => {
        setDetalles(prev => {
            const detalle = prev[index]
            if (!detalle) return prev
            const recibidoRaw = String(detalle.cantidad_recibida ?? '').trim()
            const recibido = Number(recibidoRaw)
            if (recibidoRaw === '' || !Number.isInteger(recibido) || recibido <= 0) return prev
            const existentes = parsearSeriesManuales(detalle.series_manual)
            if (existentes.length >= recibido) return prev

            const faltantes = recibido - existentes.length
            const baseOC = (String(compraForm.orden_compra || 'OC').trim().replace(/[/\s]+/g, '-') || 'OC')
            const now = Date.now()
            const nuevas = Array.from({ length: faltantes }, (_, i) => {
                const numero = String(existentes.length + i + 1).padStart(3, '0')
                const bloque = String(index + 1).padStart(2, '0')
                return `${baseOC}-M${bloque}-${numero}-${now}`
            })
            const nuevos = [...prev]
            nuevos[index] = {
                ...detalle,
                series_manual: [...existentes, ...nuevas].join(', ')
            }
            return nuevos
        })
    }

    const hayRecibido = detalles.some(detalle => Number(detalle.cantidad_recibida) > 0)
    const erroresCabecera = []
    if (compraMode === 'nueva' && !String(compraForm.orden_compra || '').trim()) {
        erroresCabecera.push('La orden de compra es obligatoria.')
    }
    if (compraMode === 'existente' && !selectedExistingCompra) {
        erroresCabecera.push('Selecciona una orden de compra existente.')
    }
    if (!hayRecibido) {
        erroresCabecera.push('Agrega al menos un modelo con cantidad recibida mayor a 0.')
    }
    const hayErroresDetalle = detalles.some(detalle => Object.keys(getErroresDetalle(detalle)).length > 0)

    const handleSave = async () => {
        setMostrarErrores(true)

        if (erroresCabecera.length > 0 || hayErroresDetalle) {
            setDetalles(prev => prev.map(detalle => (
                Object.keys(getErroresDetalle(detalle)).length > 0
                    ? { ...detalle, colapsado: false }
                    : detalle
            )))
            return
        }

        setIsSaving(true)
        try {
            const compraFormNormalizado = compraMode === 'nueva'
                ? {
                    ...compraForm,
                    orden_compra: compraForm.orden_compra.trim(),
                    proveedor: compraForm.proveedor.trim(),
                    observaciones: compraForm.observaciones.trim()
                }
                : compraForm
            const detallesNormalizados = detalles.map(detalle => {
                const copia = { ...detalle }
                delete copia.colapsado
                return copia
            })
            await onSave({
                compraForm: compraFormNormalizado,
                detalles: detallesNormalizados,
                compraMode,
                selectedExistingCompra
            })
            resetForm()
            onClose()
        } catch {
            // El error se muestra mediante el toast del hook; conservamos el formulario abierto.
        } finally {
            setIsSaving(false)
        }
    }

    const modelosDeMarca = (marcaId) => (
        marcaId
            ? modelos.filter(m => String(m.marca_id) === String(marcaId))
            : []
    )

    return (
        <Drawer
            position="end"
            open={open}
            onOpenChange={(_, data) => {
                if (!data.open) onClose()
            }}
            style={{ width: 'min(900px, 100vw)', maxWidth: '100vw' }}
        >
            <DrawerHeader className="border-b border-gray-200 bg-white">
                <DrawerHeaderTitle
                    action={
                        <Button appearance="subtle" icon={<DismissRegular />} onClick={onClose} />
                    }
                >
                    <div className="flex min-w-0 items-center gap-2">
                        <BoxRegular className="shrink-0 text-xl text-blue-600" />
                        <div className="min-w-0">
                            <span className="block truncate text-lg font-semibold text-slate-800">
                                {compraMode === 'existente'
                                    ? `Agregar a ${formatearCodigoOC(compraForm.orden_compra) || 'orden existente'}`
                                    : 'Registrar Compra de Tóneres'}
                            </span>
                            <p className="mt-0.5 text-xs text-gray-500">
                                {compraMode === 'existente'
                                    ? 'Agrega nuevos modelos a la orden de compra existente'
                                    : 'Ingresa los datos de la orden y los consumibles recibidos'}
                            </p>
                        </div>
                    </div>
                </DrawerHeaderTitle>
            </DrawerHeader>

            <DrawerBody
                className="space-y-5 overflow-x-hidden overflow-y-auto bg-gray-50/40 p-5 sm:p-6"
                style={{ maxHeight: 'calc(100vh - 140px)' }}
            >
                <div
                    className="inline-flex w-full items-center gap-1 rounded-lg bg-gray-100 p-1 sm:w-auto"
                    role="group"
                    aria-label="Modo de compra"
                >
                    <button
                        type="button"
                        aria-pressed={compraMode === 'nueva'}
                        onClick={() => cambiarModo('nueva')}
                        className={`flex-1 rounded-md px-3 py-1.5 text-sm transition-colors sm:flex-none ${
                            compraMode === 'nueva'
                                ? 'bg-white font-semibold text-blue-700 shadow-sm'
                                : 'text-gray-600 hover:text-gray-900'
                        }`}
                    >
                        Nueva orden de compra
                    </button>
                    <button
                        type="button"
                        aria-pressed={compraMode === 'existente'}
                        onClick={() => cambiarModo('existente')}
                        className={`flex-1 rounded-md px-3 py-1.5 text-sm transition-colors sm:flex-none ${
                            compraMode === 'existente'
                                ? 'bg-white font-semibold text-blue-700 shadow-sm'
                                : 'text-gray-600 hover:text-gray-900'
                        }`}
                    >
                        Agregar a orden existente
                    </button>
                </div>

                {mostrarErrores && (erroresCabecera.length > 0 || hayErroresDetalle) && (
                    <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                        <p className="font-medium">Revisa los campos marcados antes de registrar la compra.</p>
                        {erroresCabecera.length > 0 && (
                            <p className="mt-0.5 text-xs">{erroresCabecera.join(' ')}</p>
                        )}
                    </div>
                )}

                {/* Cabecera de la orden de compra */}
                <section className="space-y-3">
                    <h3 className="text-sm font-semibold text-slate-700">
                        {compraMode === 'nueva' ? 'Orden de Compra' : 'Orden de Compra Existente'}
                    </h3>

                    {compraMode === 'existente' ? (
                        <div className="space-y-3">
                            <Field
                                label="Seleccionar orden de compra *"
                                required
                                className="min-w-0"
                                validationMessage={
                                    mostrarErrores && !selectedExistingCompra
                                        ? 'Selecciona una orden de compra.'
                                        : undefined
                                }
                                validationState={mostrarErrores && !selectedExistingCompra ? 'error' : undefined}
                            >
                                <Select
                                    className="w-full min-w-0"
                                    value={selectedExistingCompra}
                                    onChange={(e, data) => seleccionarCompraExistente(data.value)}
                                >
                                    <option value="">-- Seleccionar --</option>
                                    {existingCompras.map(c => (
                                        <option key={c.id} value={c.id}>
                                            {formatearCodigoOC(c.orden_compra)} — {c.proveedor || 'Sin proveedor'}
                                        </option>
                                    ))}
                                </Select>
                            </Field>
                            {selectedExistingCompra && (
                                <div className="grid grid-cols-1 gap-3 rounded-lg border border-gray-200 bg-white p-3 sm:grid-cols-3">
                                    <div className="min-w-0">
                                        <p className="text-[11px] uppercase tracking-wide text-gray-400">Orden de Compra</p>
                                        <p className="truncate text-sm font-medium text-slate-700">
                                            {compraForm.orden_compra ? formatearCodigoOC(compraForm.orden_compra) : '—'}
                                        </p>
                                    </div>
                                    <div className="min-w-0">
                                        <p className="text-[11px] uppercase tracking-wide text-gray-400">Proveedor</p>
                                        <p className="truncate text-sm font-medium text-slate-700">
                                            {compraForm.proveedor || '—'}
                                        </p>
                                    </div>
                                    <div className="min-w-0">
                                        <p className="text-[11px] uppercase tracking-wide text-gray-400">Fecha de Compra</p>
                                        <p className="truncate text-sm font-medium text-slate-700">
                                            {compraForm.fecha_compra || '—'}
                                        </p>
                                    </div>
                                </div>
                            )}
                            {selectedExistingCompra && compraForm.observaciones.trim() && (
                                <div className="rounded-lg border border-gray-200 bg-white px-3 py-2">
                                    <p className="text-[11px] uppercase tracking-wide text-gray-400">Observaciones</p>
                                    <p className="mt-0.5 whitespace-pre-wrap text-sm text-slate-700">
                                        {compraForm.observaciones}
                                    </p>
                                </div>
                            )}
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                            <Field
                                label="Orden de Compra *"
                                required
                                className="min-w-0"
                                validationMessage={
                                    mostrarErrores && !String(compraForm.orden_compra || '').trim()
                                        ? 'Ingresa la orden de compra.'
                                        : undefined
                                }
                                validationState={
                                    mostrarErrores && !String(compraForm.orden_compra || '').trim() ? 'error' : undefined
                                }
                            >
                                <Input
                                    className="w-full min-w-0"
                                    name="orden_compra"
                                    value={compraForm.orden_compra}
                                    onChange={handleCompraInputChange}
                                    placeholder="OC 2026-089"
                                />
                            </Field>
                            <Field label="Proveedor" className="min-w-0">
                                <Input
                                    className="w-full min-w-0"
                                    name="proveedor"
                                    value={compraForm.proveedor}
                                    onChange={handleCompraInputChange}
                                    placeholder="Nombre del proveedor"
                                />
                            </Field>
                            <Field label="Fecha de Compra" className="min-w-0">
                                <Input
                                    className="w-full min-w-0"
                                    type="date"
                                    name="fecha_compra"
                                    value={compraForm.fecha_compra}
                                    onChange={handleCompraInputChange}
                                />
                            </Field>
                        </div>
                    )}

                    {compraMode === 'nueva' && (
                        <div className="rounded-lg border border-gray-200 bg-white">
                            <button
                                type="button"
                                onClick={() => setObservacionesAbiertas(prev => !prev)}
                                className="flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-sm text-gray-600 hover:bg-gray-50"
                                aria-expanded={observacionesAbiertas}
                            >
                                <span className="font-medium">
                                    Observaciones <span className="text-xs font-normal text-gray-400">(opcional)</span>
                                </span>
                                <span className="flex min-w-0 items-center gap-2">
                                    {!observacionesAbiertas && compraForm.observaciones.trim() && (
                                        <span className="max-w-[280px] truncate text-xs text-gray-400">
                                            {compraForm.observaciones.trim()}
                                        </span>
                                    )}
                                    {observacionesAbiertas ? <ChevronUpRegular /> : <ChevronDownRegular />}
                                </span>
                            </button>
                            {observacionesAbiertas && (
                                <div className="px-3 pb-3">
                                    <Textarea
                                        className="w-full min-w-0"
                                        name="observaciones"
                                        value={compraForm.observaciones}
                                        onChange={handleCompraInputChange}
                                        rows={2}
                                        placeholder="Notas sobre la compra..."
                                    />
                                </div>
                            )}
                        </div>
                    )}
                </section>

                {/* Modelos comprados */}
                <section className="space-y-3">
                    <div className="flex items-center justify-between gap-3">
                        <h3 className="text-sm font-semibold text-slate-700">Modelos Comprados</h3>
                        <Button
                            appearance="outline"
                            icon={<AddRegular />}
                            onClick={agregarDetalle}
                            size="small"
                        >
                            Agregar otro modelo
                        </Button>
                    </div>

                    <div className="space-y-3">
                        {detalles.map((detalle, index) => {
                            const esContenedor = detalle.tipo_equipo === TIPO_CONTENEDOR_RESIDUO
                            const errores = getErroresDetalle(detalle)
                            const seriesResumen = getSeriesResumen(detalle)
                            const resumen = getResumenDetalle(detalle)
                            const modelosDisponibles = modelosDeMarca(detalle.marca_id)

                            return (
                                <div
                                    key={detalle.key}
                                    className="min-w-0 rounded-lg border border-gray-200 bg-white p-4 shadow-sm"
                                >
                                    <div className="flex items-center justify-between gap-2">
                                        <button
                                            type="button"
                                            onClick={() => toggleColapsado(index)}
                                            className="flex min-w-0 flex-1 items-center gap-2 text-left"
                                            aria-expanded={!detalle.colapsado}
                                        >
                                            <span className="shrink-0 text-xs font-semibold uppercase tracking-wide text-slate-500">
                                                Modelo #{index + 1}
                                            </span>
                                            <span className="truncate text-sm font-medium text-slate-800">
                                                {resumen}
                                            </span>
                                        </button>
                                        <div className="flex shrink-0 items-center gap-1">
                                            <Button
                                                appearance="subtle"
                                                size="small"
                                                icon={detalle.colapsado ? <ChevronDownRegular /> : <ChevronUpRegular />}
                                                onClick={() => toggleColapsado(index)}
                                                aria-label={detalle.colapsado ? 'Expandir modelo' : 'Colapsar modelo'}
                                            />
                                            {detalles.length > 1 && (
                                                <Menu>
                                                    <MenuTrigger disableButtonEnhancement>
                                                        <Button
                                                            appearance="subtle"
                                                            size="small"
                                                            icon={<MoreHorizontalRegular />}
                                                            aria-label="Más acciones del modelo"
                                                        />
                                                    </MenuTrigger>
                                                    <MenuPopover>
                                                        <MenuList>
                                                            <MenuItem
                                                                icon={<DeleteRegular />}
                                                                className="text-red-600"
                                                                onClick={() => eliminarDetalle(index)}
                                                            >
                                                                Eliminar modelo
                                                            </MenuItem>
                                                        </MenuList>
                                                    </MenuPopover>
                                                </Menu>
                                            )}
                                        </div>
                                    </div>

                                    {!detalle.colapsado && (
                                        <div className="mt-4 space-y-4">
                                            {/* Fila 1: Producto */}
                                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                                                <Field label="Tipo *" required className="min-w-0">
                                                    <Select
                                                        className="w-full min-w-0"
                                                        value={detalle.tipo_equipo}
                                                        onChange={(e, data) => handleDetalleChange(index, 'tipo_equipo', data.value)}
                                                    >
                                                        {TIPOS_CONSUMIBLES.map(t => (
                                                            <option key={t} value={t}>{t}</option>
                                                        ))}
                                                    </Select>
                                                </Field>

                                                <Field
                                                    label="Marca *"
                                                    required
                                                    className="min-w-0"
                                                    validationMessage={mostrarErrores && errores.marca ? errores.marca : undefined}
                                                    validationState={mostrarErrores && errores.marca ? 'error' : undefined}
                                                >
                                                    <Combobox
                                                        className="w-full min-w-0"
                                                        freeform
                                                        value={detalle.marca}
                                                        onChange={(e) => handleDetalleChange(index, 'marca', e.target.value)}
                                                        onOptionSelect={(e, data) => {
                                                            if (data.optionValue) {
                                                                handleDetalleChange(index, 'marca', data.optionValue)
                                                            }
                                                        }}
                                                        placeholder="Selecciona o escribe una marca"
                                                    >
                                                        {marcas.map(m => (
                                                            <Option key={m.id} value={m.nombre} text={m.nombre}>
                                                                {m.nombre}
                                                            </Option>
                                                        ))}
                                                    </Combobox>
                                                </Field>

                                                <Field
                                                    label="Modelo *"
                                                    required
                                                    className="min-w-0"
                                                    validationMessage={mostrarErrores && errores.modelo ? errores.modelo : undefined}
                                                    validationState={mostrarErrores && errores.modelo ? 'error' : undefined}
                                                >
                                                    <Combobox
                                                        className="w-full min-w-0"
                                                        freeform
                                                        value={detalle.modelo}
                                                        onChange={(e) => handleDetalleChange(index, 'modelo', e.target.value)}
                                                        onOptionSelect={(e, data) => {
                                                            if (data.optionValue) {
                                                                handleDetalleChange(index, 'modelo', data.optionValue)
                                                            }
                                                        }}
                                                        placeholder={detalle.marca_id ? 'Selecciona o escribe un modelo' : 'Escribe el modelo'}
                                                    >
                                                        {modelosDisponibles.map(m => (
                                                            <Option key={m.id} value={m.nombre} text={m.nombre}>
                                                                {m.nombre}
                                                            </Option>
                                                        ))}
                                                    </Combobox>
                                                </Field>
                                            </div>

                                            {/* Fila 2: Atributos dinámicos */}
                                            {!esContenedor && (
                                                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                                    <Field label="Color Tóner" className="min-w-0">
                                                        <Select
                                                            className="w-full min-w-0"
                                                            value={detalle.color_toner}
                                                            onChange={(e, data) => handleDetalleChange(index, 'color_toner', data.value)}
                                                        >
                                                            <option value="">-- Color --</option>
                                                            {COLORES_TONER.map(color => (
                                                                <option key={color} value={color}>{color}</option>
                                                            ))}
                                                        </Select>
                                                    </Field>
                                                    <Field label="Rendimiento (págs)" className="min-w-0">
                                                        <Input
                                                            className="w-full min-w-0"
                                                            type="number"
                                                            min={0}
                                                            step={1}
                                                            value={detalle.rendimiento}
                                                            onChange={(e) => handleDetalleChange(index, 'rendimiento', e.target.value)}
                                                            placeholder="1500"
                                                        />
                                                    </Field>
                                                </div>
                                            )}

                                            {/* Fila 3: Cantidades y Series */}
                                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                                                <Field
                                                    label="Cant. Pedida"
                                                    required
                                                    className="min-w-0"
                                                    validationMessage={
                                                        mostrarErrores && errores.cantidad_pedida
                                                            ? errores.cantidad_pedida
                                                            : undefined
                                                    }
                                                    validationState={
                                                        mostrarErrores && errores.cantidad_pedida ? 'error' : undefined
                                                    }
                                                >
                                                    <Input
                                                        className="w-full min-w-0"
                                                        type="number"
                                                        min={1}
                                                        step={1}
                                                        value={detalle.cantidad_pedida}
                                                        onChange={(e) => handleDetalleChange(index, 'cantidad_pedida', e.target.value)}
                                                    />
                                                </Field>
                                                <Field
                                                    label="Cant. Recibida"
                                                    required
                                                    className="min-w-0"
                                                    validationMessage={
                                                        mostrarErrores && errores.cantidad_recibida
                                                            ? errores.cantidad_recibida
                                                            : undefined
                                                    }
                                                    validationState={
                                                        mostrarErrores && errores.cantidad_recibida ? 'error' : undefined
                                                    }
                                                >
                                                    <Input
                                                        className="w-full min-w-0"
                                                        type="number"
                                                        min={0}
                                                        step={1}
                                                        value={detalle.cantidad_recibida}
                                                        onChange={(e) => handleDetalleChange(index, 'cantidad_recibida', e.target.value)}
                                                    />
                                                </Field>
                                                <Field
                                                    label="Series"
                                                    className="min-w-0 sm:col-span-2"
                                                    validationMessage={errores.series || undefined}
                                                    validationState={errores.series ? 'error' : undefined}
                                                >
                                                    <div className="space-y-1.5">
                                                        <Textarea
                                                            className="w-full min-w-0"
                                                            value={detalle.series_manual}
                                                            onChange={(e) => handleDetalleChange(index, 'series_manual', e.target.value)}
                                                            placeholder="TNR-001, TNR-002, TNR-003..."
                                                            rows={2}
                                                            disabled={Number(detalle.cantidad_recibida) === 0}
                                                        />
                                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                                            <span className={`text-[11px] ${seriesResumen.tono}`}>
                                                                {seriesResumen.texto}
                                                            </span>
                                                            {seriesResumen.faltan > 0 && (
                                                                <Button
                                                                    appearance="subtle"
                                                                    size="small"
                                                                    onClick={() => generarSeriesAutomaticas(index)}
                                                                    disabled={Number(detalle.cantidad_recibida) <= 0}
                                                                >
                                                                    Generar automáticamente
                                                                </Button>
                                                            )}
                                                        </div>
                                                    </div>
                                                </Field>
                                            </div>

                                            {/* Fila 4: Recepción / Costo */}
                                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                                <Field label="Ubicación en Almacén (opcional)" className="min-w-0">
                                                    <Select
                                                        className="w-full min-w-0"
                                                        value={detalle.ubicacion}
                                                        onChange={(e, data) => handleDetalleChange(index, 'ubicacion', data.value)}
                                                    >
                                                        <option value="">-- Seleccionar --</option>
                                                        {ambientes.map(a => (
                                                            <option key={a.id} value={a.nombre}>
                                                                {a.nombre}{a.piso ? ` · ${a.piso.nombre}` : ''}
                                                            </option>
                                                        ))}
                                                    </Select>
                                                </Field>
                                                <Field
                                                    label="Costo Unitario (S/) (opcional)"
                                                    className="min-w-0"
                                                    validationMessage={errores.costo_unitario || undefined}
                                                    validationState={errores.costo_unitario ? 'error' : undefined}
                                                >
                                                    <Input
                                                        className="w-full min-w-0"
                                                        type="number"
                                                        min={0}
                                                        step="0.01"
                                                        value={detalle.costo_unitario}
                                                        onChange={(e) => handleDetalleChange(index, 'costo_unitario', e.target.value)}
                                                        placeholder="0.00"
                                                    />
                                                </Field>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            )
                        })}
                    </div>
                </section>
            </DrawerBody>

            {/* Footer */}
            <div className="flex justify-end gap-2 border-t border-gray-200 bg-white p-4">
                <Button appearance="secondary" onClick={onClose} disabled={isSaving}>
                    Cancelar
                </Button>
                <Button appearance="primary" onClick={handleSave} disabled={isSaving}>
                    {isSaving ? 'Guardando...' : 'Registrar Compra'}
                </Button>
            </div>
        </Drawer>
    )
}

export default CompraTonersDrawer
