import { useState, useEffect, useRef, useId } from 'react'
import {
    Button,
    Input,
    Textarea,
    Select,
    Field,
    InfoLabel,
    Divider,
    Drawer,
    DrawerBody,
    DrawerHeader,
    DrawerHeaderTitle,
    Tab,
    TabList,
    Dialog,
    DialogSurface,
    DialogBody,
    DialogTitle,
    DialogContent,
    DialogActions,
    MessageBar,
    MessageBarBody
} from '@fluentui/react-components'
import { TIPOS_CONSUMIBLES } from '../../lib/utils'
import { getConfigTipo, getCamposOcultos } from '../../lib/bienesConfig'
import { esTipoComputo, estadoCampoDeteccion, resumenBienExistente } from '../../lib/agenteUtils'
import { getRegistroLabel, getTipoLabel } from '../../lib/bienesTipos'
import ComboboxTipoBien from './ComboboxTipoBien'
import ComboboxCatalogo from './ComboboxCatalogo'
import AgenteDeteccion from './AgenteDeteccion'
import {
    DismissRegular,
    ChevronDownRegular,
    EditRegular,
    DocumentAddRegular,
    DocumentBulletListRegular,
    ClipboardRegular,
    WarningRegular
} from '@fluentui/react-icons'

const CAMBIO_TIPO_CAMPOS = [
    'marca', 'modelo', 'serie', 'color',
    'procesador', 'ram', 'almacenamiento', 'tipo_almacenamiento',
    'sistema_operativo', 'direccion_mac', 'tamano_pantalla',
    'capacidad', 'numero_salidas', 'voltaje_proteccion',
    'color_toner', 'rendimiento', 'lote', 'fecha_vencimiento', 'proveedor', 'ubicacion_almacen'
]

const SUBTIPOS_CONSUMIBLES = TIPOS_CONSUMIBLES.map(value => ({ value, label: getTipoLabel(value) }))

const ETIQUETAS_CAMPOS_CONSUMIBLE = {
    color_toner: 'color',
    rendimiento: 'rendimiento',
    lote: 'lote',
    fecha_vencimiento: 'fecha de vencimiento',
    proveedor: 'proveedor'
}

const CampoLabel = ({ nombre, formData, deteccion, children }) => {
    const estado = estadoCampoDeteccion(nombre, formData, deteccion)
    return (
        <span className="inline-flex items-center gap-1.5">
            <span>{children}</span>
            {estado && (
                <span className={`text-[10px] font-medium ${estado === 'agente' ? 'text-emerald-600' : 'text-amber-600'}`}>
                    {estado === 'agente' ? 'Agente' : 'Editado'}
                </span>
            )}
        </span>
    )
}

const SeccionTitulo = ({ children }) => (
    <h3 className="text-sm font-semibold text-gray-800">{children}</h3>
)

const resumenMarcaModelo = (marca, modelo) => {
    const marcaTexto = String(marca || '').trim().replace(/\s+/g, ' ')
    const modeloTexto = String(modelo || '').trim().replace(/\s+/g, ' ')
    if (!marcaTexto) return modeloTexto
    if (!modeloTexto) return marcaTexto
    if (modeloTexto.toLowerCase().includes(marcaTexto.toLowerCase())) return modeloTexto
    return `${marcaTexto} ${modeloTexto}`
}

const DrawerBien = ({
    open,
    onClose,
    editMode,
    contextoRegistro,
    formData,
    handleInputChange,
    handleSubmit,
    marcas,
    modelosFiltrados,
    codigosEstacion = [],
    agenteEstado,
    agenteDisponible,
    obtenerDatosConAgente,
    limpiarDeteccion,
    deteccion,
    monitoresDetectados,
    monitorSeleccionadoIndex,
    seleccionarMonitor,
    conflictosInline,
    conflictoDuplicado,
    cerrarConflictoDuplicado,
    continuarConDuplicado,
    actualizarExistente,
    deteccionPendiente,
    aplicarDeteccionPendiente,
    ambientes,
    resetForm,
    handleSerieBlur,
    serieError,
    modoOrigen = 'manual'
}) => {
    const descripcionSalidaId = useId()
    const [formDirty, setFormDirty] = useState(false)
    const [confirmClose, setConfirmClose] = useState(false)
    const [showConfirmSave, setShowConfirmSave] = useState(false)
    const [activeFormTab, setActiveFormTab] = useState('datos')
    const [cambiandoTipo, setCambiandoTipo] = useState(false)
    const [tipoPendiente, setTipoPendiente] = useState(null)
    const [tipoError, setTipoError] = useState('')
    const [focoAdmin, setFocoAdmin] = useState(null)
    const [showEstadoWarning, setShowEstadoWarning] = useState(false)
    const initialFormRef = useRef(null)
    const prevCondicion = useRef(formData.condicion)
    const adminRefs = useRef({})
    const serieWrapRef = useRef(null)

    const cfg = getConfigTipo(formData.tipo_equipo)
    const esContextoEstacion = !editMode && contextoRegistro?.modo === 'estacion'
    const codigoEstacion = contextoRegistro?.codigoTi || ''
    const esModoConsumible = TIPOS_CONSUMIBLES.includes(formData.tipo_equipo) ||
        (!editMode && contextoRegistro?.grupo === 'consumibles')
    const camposOcultosConsumible = getCamposOcultos(formData.tipo_equipo)
    const ocultarColorToner = camposOcultosConsumible.includes('color_toner')
    const ocultarRendimiento = camposOcultosConsumible.includes('rendimiento')
    const esContenedorResiduo = formData.tipo_equipo === 'Contenedor de Tóner (Residuo)'
    const mostrarLoteConsumible = editMode && !esContenedorResiduo && Boolean(String(formData.lote ?? '').trim())
    const mostrarVencimientoConsumible = editMode && !esContenedorResiduo && Boolean(String(formData.fecha_vencimiento ?? '').trim())
    const mostrarProveedorConsumible = editMode && Boolean(String(formData.proveedor ?? '').trim())
    const mostrarDetallesConsumible = !ocultarColorToner || !ocultarRendimiento || mostrarLoteConsumible || mostrarVencimientoConsumible

    const modoContexto = editMode ? 'tipo' : (contextoRegistro?.modo || 'generico')
    const subtiposContexto = contextoRegistro?.subtipos || []
    const tipoPerteneceAlGrupo = Boolean(
        formData.tipo_equipo && subtiposContexto.some(st => st.value === formData.tipo_equipo)
    )
    const mostrarComboTipo = cambiandoTipo || modoContexto === 'generico'
    const mostrarGrupoChips = modoContexto === 'grupo' && !cambiandoTipo &&
        (!formData.tipo_equipo || tipoPerteneceAlGrupo)
    const registroLabel = getRegistroLabel(formData.tipo_equipo, contextoRegistro?.grupoLabel)
    const etiquetaTipo = editMode && formData.tipo_equipo
        ? `Tipo: ${getTipoLabel(formData.tipo_equipo)}`
        : registroLabel
    const tipoLabelActual = formData.tipo_equipo ? getTipoLabel(formData.tipo_equipo) : ''
    const tituloPrincipal = esModoConsumible
        ? `${editMode ? 'Editar Consumible' : 'Registrando Consumible'}${tipoLabelActual ? ` · ${tipoLabelActual}` : ''}`
        : (editMode ? 'Editar Registro Patrimonial' : 'Añadir Nuevo Bien al Sistema')
    const subtituloCabecera = esModoConsumible
        ? (editMode ? 'Edita los datos del consumible' : 'Registro individual sin orden de compra')
        : editMode
            ? `Edita los datos del bien patrimonial${tipoLabelActual ? ` · ${tipoLabelActual}` : ''}`
            : `${registroLabel}${esContextoEstacion ? ` · Estación: ${codigoEstacion}` : ''}`

    const faltantesAdmin = []
    if (!String(formData.codigo_patrimonial || '').trim()) faltantesAdmin.push('codigo_patrimonial')
    if (!String(formData.anio_compra ?? '').trim()) faltantesAdmin.push('anio_compra')

    const serieLocalInvalida = /^SIN-SERIE-/i.test(String(formData.serie || '').trim())
    const serieMensaje = serieLocalInvalida
        ? 'Este patrón está reservado para auto-generación. Deje el campo vacío.'
        : (serieError || '')

    const conflictosDuros = conflictosInline?.duros || []
    const conflictosBlandos = conflictosInline?.blandos || []
    const conflictosAsociacion = conflictosInline?.asociacion || []
    const conflictosAccion = [...conflictosDuros, ...conflictosBlandos]
    const hayConflictosInline = conflictosAccion.length > 0 || conflictosAsociacion.length > 0

    useEffect(() => {
        if (open) {
            initialFormRef.current = JSON.stringify(formData)
            setFormDirty(false)
            setActiveFormTab('datos')
            setCambiandoTipo(false)
            setTipoPendiente(null)
            setTipoError('')
            setFocoAdmin(null)
        }
    }, [open, editMode])

    useEffect(() => {
        if (open && initialFormRef.current !== null) {
            setFormDirty(JSON.stringify(formData) !== initialFormRef.current)
        }
    }, [formData, open])

    useEffect(() => {
        const mejoro = (
            (prevCondicion.current === 'Malo' && formData.condicion !== 'Malo' && formData.condicion !== 'Chatarra' && formData.estado === 'Inactivo') ||
            (prevCondicion.current === 'Chatarra' && formData.condicion !== 'Chatarra' && formData.estado === 'Dado de Baja')
        )
        setShowEstadoWarning(mejoro)
        prevCondicion.current = formData.condicion
    }, [formData.condicion, formData.estado])

    useEffect(() => {
        if (!open || activeFormTab !== 'administrativo' || !focoAdmin) return
        const raf = requestAnimationFrame(() => {
            const contenedor = adminRefs.current[focoAdmin]
            const control = contenedor?.querySelector('input, textarea, select')
            control?.focus()
            contenedor?.scrollIntoView({ block: 'center', behavior: 'smooth' })
            setFocoAdmin(null)
        })
        return () => cancelAnimationFrame(raf)
    }, [open, activeFormTab, focoAdmin])

    const handleConfirmClose = () => {
        setConfirmClose(false)
        setFormDirty(false)
        initialFormRef.current = null
        onClose()
        resetForm()
    }

    const handleCancelClose = () => {
        setConfirmClose(false)
    }

    const handleConfirmDialogOpenChange = (_, data) => {
        if (!data.open) handleCancelClose()
    }

    const handleCloseRequest = () => {
        if (formDirty) {
            setConfirmClose(true)
        } else {
            onClose()
            resetForm()
        }
    }

    const hayDatosTecnicos = () => CAMBIO_TIPO_CAMPOS.some(campo => String(formData[campo] ?? '').trim() !== '')

    const handleTipoCloseWithoutValue = (event) => {
        const esCancelarOVolver = (el) => {
            if (!(el instanceof Element)) return false
            const control = el.closest('button, [role="button"], a')
            if (!control || control.closest('.fui-Combobox')) return false
            const etiqueta = [
                control.innerText,
                control.getAttribute('aria-label'),
                control.getAttribute('title')
            ].filter(Boolean).join(' ')
            return /cancelar|volver|cerrar|close|regresar/i.test(etiqueta)
        }
        if (esCancelarOVolver(event?.relatedTarget)) return
        if (esCancelarOVolver(event?.target)) return
        setTipoError('Selecciona un tipo de bien de la lista.')
    }

    const solicitarCambioTipo = (nuevoTipo) => {
        setTipoError('')
        if (!nuevoTipo || nuevoTipo === formData.tipo_equipo) {
            setCambiandoTipo(false)
            return
        }
        const camposOcultosConDatos = esModoConsumible
            ? getCamposOcultos(nuevoTipo).filter(c => String(formData[c] ?? '').trim() !== '')
            : []
        const requiereConfirmacion = esModoConsumible
            ? camposOcultosConDatos.length > 0 || Boolean(deteccion)
            : Boolean(deteccion) || hayDatosTecnicos()
        if (!requiereConfirmacion) {
            handleInputChange({ target: { name: 'tipo_equipo', value: nuevoTipo } })
            setCambiandoTipo(false)
            return
        }
        setTipoPendiente(nuevoTipo)
    }

    const confirmarCambioTipo = () => {
        if (!tipoPendiente) return
        setTipoError('')
        handleInputChange({ target: { name: 'tipo_equipo', value: tipoPendiente } })
        setTipoPendiente(null)
        setCambiandoTipo(false)
    }

    const cancelarCambioTipo = () => {
        setTipoPendiente(null)
        setCambiandoTipo(false)
        setTipoError('')
    }

    const deteccionCompatibleConTipo = Boolean(deteccion) && (
        (deteccion.origen === 'equipo' && esTipoComputo(tipoPendiente)) ||
        (deteccion.origen === 'monitor' && tipoPendiente === 'Monitor')
    )
    const cfgTipoPendiente = tipoPendiente ? getConfigTipo(tipoPendiente) : null
    const esCambioConsumible = esModoConsumible && TIPOS_CONSUMIBLES.includes(tipoPendiente)
    const etiquetasLimpiadasConsumible = esCambioConsumible && tipoPendiente
        ? getCamposOcultos(tipoPendiente)
            .filter(c => String(formData[c] ?? '').trim() !== '')
            .map(c => ETIQUETAS_CAMPOS_CONSUMIBLE[c] || c)
        : []
    const preservadosTexto = [
        'marca',
        'modelo',
        'número de serie',
        ...(cfgTipoPendiente?.color ? ['color'] : []),
        ...(cfgTipoPendiente?.condicion ? ['condición física'] : []),
        'estado'
    ].join(', ')

    const continuarAAdministrativo = () => {
        if (!formData.tipo_equipo) {
            setTipoError('Selecciona un tipo de bien de la lista.')
            return
        }
        if (serieLocalInvalida) {
            serieWrapRef.current?.querySelector('input')?.focus()
            return
        }
        setActiveFormTab('administrativo')
        const faltante = !String(formData.codigo_patrimonial || '').trim()
            ? 'codigo_patrimonial'
            : (!String(formData.anio_compra ?? '').trim() ? 'anio_compra' : null)
        if (faltante) setFocoAdmin(faltante)
    }

    const tipoResumen = getTipoLabel(formData.tipo_equipo) || 'Nuevo bien'
    const marcaModeloResumen = resumenMarcaModelo(formData.marca, formData.modelo)
    const lineaResumen = marcaModeloResumen ? `${tipoResumen} · ${marcaModeloResumen}` : tipoResumen
    const serieResumen = String(formData.serie || '').trim() || 'sin especificar'

    return (
        <Drawer
            open={open}
            onClose={handleCloseRequest}
            position="end"
            style={{ width: '100%', maxWidth: '1100px' }}
        >
            <DrawerHeader className="border-b border-gray-100 pb-2">
                <DrawerHeaderTitle
                    action={
                        <div className="flex items-center gap-1">
                            {formData.tipo_equipo && !esContextoEstacion && !mostrarComboTipo && !esModoConsumible && (
                                <Button
                                    appearance="subtle"
                                    size="small"
                                    onClick={() => {
                                        setTipoError('')
                                        setCambiandoTipo(true)
                                    }}
                                >
                                    Cambiar tipo
                                </Button>
                            )}
                            <Button
                                appearance="subtle"
                                aria-label="Close"
                                icon={<DismissRegular />}
                                onClick={handleCloseRequest}
                            />
                        </div>
                    }
                >
                    <div>
                        <span className="text-lg font-bold text-slate-800 flex items-center gap-2">
                            {editMode ? <EditRegular /> : <DocumentAddRegular />}
                            {tituloPrincipal}
                        </span>
                        <p className="text-xs text-gray-500 mt-0.5">{subtituloCabecera}</p>
                    </div>
                </DrawerHeaderTitle>
            </DrawerHeader>

            <DrawerBody className="p-0 flex flex-col">
                <div className="flex-1 overflow-y-auto p-6 flex flex-col gap-4">
                    {esModoConsumible ? (
                        <TabList selectedValue="datos">
                            <Tab value="datos" icon={<ClipboardRegular />}>Datos del Consumible</Tab>
                        </TabList>
                    ) : (
                        <TabList selectedValue={activeFormTab} onTabSelect={(_, d) => setActiveFormTab(d.value)}>
                            <Tab value="datos" icon={<ClipboardRegular />}>Datos del Equipo</Tab>
                            <Tab value="administrativo" icon={<DocumentBulletListRegular />}>
                                <span className="inline-flex items-center gap-1.5">
                                    Administrativo
                                    {faltantesAdmin.length > 0 && (
                                        <span
                                            className="w-1.5 h-1.5 rounded-full bg-amber-500"
                                            title="Faltan datos administrativos"
                                        />
                                    )}
                                </span>
                            </Tab>
                        </TabList>
                    )}

                    {!esModoConsumible && deteccionPendiente && (
                        <MessageBar
                            intent="info"
                            layout="multiline"
                            actions={{
                                children: (
                                    <Button appearance="primary" size="small" onClick={aplicarDeteccionPendiente}>
                                        Aplicar datos detectados
                                    </Button>
                                )
                            }}
                        >
                            <MessageBarBody>
                                Antes de actualizar este bien existente se habían detectado datos técnicos con el agente.
                                Puedes aplicarlos al formulario para revisarlos y guardar.
                            </MessageBarBody>
                        </MessageBar>
                    )}

                    {!editMode && formData.tipo_equipo && hayConflictosInline && (
                        <div className="rounded-lg border border-amber-200/80 bg-amber-50/40 px-3 py-2 flex flex-col gap-1.5">
                            {conflictosAccion.map((conflicto, idx) => (
                                <div
                                    key={`${conflicto.campo}-${conflicto.existente?.id || idx}`}
                                    className="flex flex-wrap items-center justify-between gap-2"
                                >
                                    <span className="text-xs text-gray-700 min-w-0">
                                        <strong>{conflicto.etiqueta}:</strong> {conflicto.mensaje}{' '}
                                        <span className="text-gray-500">
                                            Existente: {resumenBienExistente(conflicto.existente)}
                                        </span>
                                    </span>
                                    {conflicto.existente && (
                                        <Button
                                            appearance="subtle"
                                            size="small"
                                            onClick={() => actualizarExistente?.(conflicto.existente)}
                                        >
                                            Vincular/actualizar existente
                                        </Button>
                                    )}
                                </div>
                            ))}
                            {conflictosAsociacion.map((item, idx) => (
                                <span key={`asoc-${idx}`} className="text-xs text-gray-600">
                                    {item.mensaje}
                                </span>
                            ))}
                        </div>
                    )}

                    {esModoConsumible && (
                        <div className="bg-white rounded-xl border border-gray-200 p-4 flex flex-col gap-4">
                            {!editMode && (
                                <div className="flex flex-col gap-2">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <span className="text-sm font-medium text-gray-800">Subtipo</span>
                                        <div
                                            className="flex flex-wrap gap-1.5"
                                            role="group"
                                            aria-label="Seleccionar subtipo de consumible"
                                        >
                                            {SUBTIPOS_CONSUMIBLES.map(st => {
                                                const activo = formData.tipo_equipo === st.value
                                                return (
                                                    <button
                                                        key={st.value}
                                                        type="button"
                                                        aria-pressed={activo}
                                                        onClick={() => solicitarCambioTipo(st.value)}
                                                        className={`px-2.5 py-1 rounded-full text-xs transition-colors ${
                                                            activo
                                                                ? 'bg-gray-100 text-gray-800 border border-gray-300 font-medium'
                                                                : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-50'
                                                        }`}
                                                    >
                                                        {st.label}
                                                    </button>
                                                )
                                            })}
                                        </div>
                                    </div>
                                    {!formData.tipo_equipo && (
                                        <p className="text-xs text-gray-500">
                                            Selecciona un subtipo para continuar con el registro.
                                        </p>
                                    )}
                                </div>
                            )}

                            {formData.tipo_equipo && (
                                <>
                                    <div className="flex flex-col gap-3">
                                        <SeccionTitulo>Identificación</SeccionTitulo>
                                        <Divider />
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
                                            <Field
                                                label="Marca *"
                                                hint="Escribe para buscar en el catálogo o ingresa una nueva"
                                            >
                                                <ComboboxCatalogo
                                                    name="marca"
                                                    value={formData.marca}
                                                    onChange={handleInputChange}
                                                    options={marcas}
                                                    placeholder="Escribe o selecciona una marca..."
                                                />
                                            </Field>

                                            <Field
                                                label="Modelo *"
                                                hint={formData.marca?.trim()
                                                    ? 'Escribe para buscar en el catálogo o ingresa uno nuevo'
                                                    : 'Escribe una marca para habilitar este campo'}
                                            >
                                                <ComboboxCatalogo
                                                    name="modelo"
                                                    value={formData.modelo}
                                                    onChange={handleInputChange}
                                                    options={modelosFiltrados}
                                                    placeholder={formData.marca?.trim()
                                                        ? 'Escribe o selecciona un modelo...'
                                                        : 'Escribe una marca primero'}
                                                    disabled={!formData.marca?.trim()}
                                                />
                                            </Field>

                                            <div ref={serieWrapRef}>
                                                <Field
                                                    label={
                                                        <InfoLabel info="Opcional. Si se deja vacío, se auto-generará una serie (SIN-SERIE-...)">
                                                            Número de Serie
                                                        </InfoLabel>
                                                    }
                                                    validationMessage={serieMensaje || undefined}
                                                    validationState={serieMensaje ? 'error' : undefined}
                                                >
                                                    <Input
                                                        name="serie"
                                                        value={formData.serie || ''}
                                                        onChange={handleInputChange}
                                                        onBlur={handleSerieBlur}
                                                        placeholder="SN-12345XYZ"
                                                        maxLength={50}
                                                        style={{ width: '100%' }}
                                                    />
                                                </Field>
                                            </div>
                                        </div>
                                    </div>

                                    {mostrarDetallesConsumible && (
                                        <div className="flex flex-col gap-3">
                                            <SeccionTitulo>Detalles del consumible</SeccionTitulo>
                                            <Divider />
                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
                                                {!ocultarColorToner && (
                                                    <Field label="Color">
                                                        <Select
                                                            name="color_toner"
                                                            value={formData.color_toner || ''}
                                                            onChange={handleInputChange}
                                                            style={{ width: '100%' }}
                                                        >
                                                            <option value="">Seleccionar color...</option>
                                                            <option value="Negro">⚫ Negro</option>
                                                            <option value="Cian">🔵 Cian</option>
                                                            <option value="Magenta">🔴 Magenta</option>
                                                            <option value="Amarillo">🟡 Amarillo</option>
                                                        </Select>
                                                    </Field>
                                                )}

                                                {!ocultarRendimiento && (
                                                    <Field label="Rendimiento (páginas, opcional)">
                                                        <Input
                                                            type="number"
                                                            min="0"
                                                            name="rendimiento"
                                                            value={formData.rendimiento || ''}
                                                            onChange={handleInputChange}
                                                            placeholder="Ej. 1500"
                                                            style={{ width: '100%' }}
                                                        />
                                                    </Field>
                                                )}

                                                {mostrarLoteConsumible && (
                                                    <Field label="Número de Lote">
                                                        <Input
                                                            name="lote"
                                                            value={formData.lote || ''}
                                                            onChange={handleInputChange}
                                                            placeholder="Lote de compra"
                                                            style={{ width: '100%' }}
                                                        />
                                                    </Field>
                                                )}

                                                {mostrarVencimientoConsumible && (
                                                    <Field label="Fecha de Vencimiento">
                                                        <Input
                                                            name="fecha_vencimiento"
                                                            type="date"
                                                            value={formData.fecha_vencimiento || ''}
                                                            onChange={handleInputChange}
                                                            style={{ width: '100%' }}
                                                        />
                                                    </Field>
                                                )}
                                            </div>
                                        </div>
                                    )}

                                    <div className="flex flex-col gap-3">
                                        <SeccionTitulo>Stock / Ubicación</SeccionTitulo>
                                        <Divider />
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
                                            <Field label="Estado Operativo">
                                                <Select
                                                    name="estado"
                                                    value={formData.estado || ''}
                                                    onChange={handleInputChange}
                                                    style={{ width: '100%' }}
                                                >
                                                    <option value="Disponible">🔵 Disponible</option>
                                                    {editMode && <option value="Asignado">🟠 Asignado</option>}
                                                    {editMode && <option value="Agotado">⚪ Agotado</option>}
                                                </Select>
                                            </Field>

                                            <Field label="Ubicación (Almacén)">
                                                <Select
                                                    name="ubicacion_almacen"
                                                    value={formData.ubicacion_almacen || ''}
                                                    onChange={handleInputChange}
                                                    style={{ width: '100%' }}
                                                >
                                                    <option value="">Seleccionar ubicación...</option>
                                                    {ambientes.map(a => (
                                                        <option key={a.id} value={a.nombre}>📍 {a.nombre}</option>
                                                    ))}
                                                </Select>
                                            </Field>

                                            {mostrarProveedorConsumible && (
                                                <Field label="Proveedor">
                                                    <Input
                                                        name="proveedor"
                                                        value={formData.proveedor || ''}
                                                        onChange={handleInputChange}
                                                        placeholder="Nombre del proveedor"
                                                        style={{ width: '100%' }}
                                                    />
                                                </Field>
                                            )}
                                        </div>

                                        <Field label="Observaciones (opcional)">
                                            <Textarea
                                                name="other"
                                                value={formData.other || ''}
                                                onChange={handleInputChange}
                                                rows={3}
                                                placeholder="Detalles del consumible, procedencia, incidencias..."
                                            />
                                        </Field>
                                    </div>
                                </>
                            )}
                        </div>
                    )}

                    {!esModoConsumible && activeFormTab === 'datos' && (
                        <div className="bg-white rounded-xl border border-gray-200 p-4 flex flex-col gap-4">
                            {mostrarComboTipo && (
                                <div className="flex flex-col gap-2">
                                    {cambiandoTipo && modoContexto !== 'generico' && (
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="text-sm font-medium text-gray-800">Cambiar tipo de bien</span>
                                            <Button
                                                appearance="subtle"
                                                size="small"
                                                onClick={cancelarCambioTipo}
                                            >
                                                Cancelar
                                            </Button>
                                        </div>
                                    )}
                                    <Field
                                        label="Tipo de Bien *"
                                        hint="Escribe para buscar entre los tipos agrupados"
                                        validationState={tipoError ? 'error' : 'none'}
                                        validationMessage={tipoError || undefined}
                                    >
                                        <ComboboxTipoBien
                                            value={formData.tipo_equipo}
                                            onChange={(tipo) => {
                                                setTipoError('')
                                                solicitarCambioTipo(tipo)
                                                if (modoContexto === 'generico') setCambiandoTipo(false)
                                            }}
                                            onCloseWithoutValue={handleTipoCloseWithoutValue}
                                            onInteraction={() => {
                                                if (tipoError) setTipoError('')
                                            }}
                                        />
                                    </Field>
                                </div>
                            )}

                            {mostrarGrupoChips && (
                                <div className="flex flex-col gap-2">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <span className="text-sm font-medium text-gray-800">{etiquetaTipo}</span>
                                        <div
                                            className="flex flex-wrap gap-1.5"
                                            role="group"
                                            aria-label="Seleccionar tipo"
                                        >
                                            {subtiposContexto.map(st => {
                                                const activo = formData.tipo_equipo === st.value
                                                return (
                                                    <button
                                                        key={st.value}
                                                        type="button"
                                                        aria-pressed={activo}
                                                        onClick={() => solicitarCambioTipo(st.value)}
                                                        className={`px-2.5 py-1 rounded-full text-xs transition-colors ${
                                                            activo
                                                                ? 'bg-gray-100 text-gray-800 border border-gray-300 font-medium'
                                                                : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-50'
                                                        }`}
                                                    >
                                                        {st.label}
                                                    </button>
                                                )
                                            })}
                                        </div>
                                    </div>
                                    {!formData.tipo_equipo && (
                                        <p className="text-xs text-gray-500">
                                            Selecciona un subtipo para continuar con el registro.
                                        </p>
                                    )}
                                </div>
                            )}

                            {!formData.tipo_equipo && !mostrarGrupoChips && (
                                <p className="text-xs text-gray-500">Selecciona un tipo de bien para continuar.</p>
                            )}

                            {formData.tipo_equipo && (
                                <>
                                    {!editMode && formData.tipo_equipo !== 'Estabilizador' && (
                                        <AgenteDeteccion
                                            tipo={formData.tipo_equipo}
                                            agenteEstado={agenteEstado}
                                            agenteDisponible={agenteDisponible}
                                            deteccion={deteccion}
                                            monitoresDetectados={monitoresDetectados}
                                            monitorSeleccionadoIndex={monitorSeleccionadoIndex}
                                            seleccionarMonitor={seleccionarMonitor}
                                            obtenerDatosConAgente={obtenerDatosConAgente}
                                            limpiarDeteccion={limpiarDeteccion}
                                        />
                                    )}

                                    <div className="flex flex-col gap-3">
                                        <SeccionTitulo>Identificación</SeccionTitulo>
                                        <Divider />
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
                                            <Field
                                                label={<CampoLabel nombre="marca" formData={formData} deteccion={deteccion}>Marca</CampoLabel>}
                                                hint="Escribe para buscar en el catálogo o ingresa una nueva"
                                            >
                                                <ComboboxCatalogo
                                                    name="marca"
                                                    value={formData.marca}
                                                    onChange={handleInputChange}
                                                    options={marcas}
                                                    placeholder="Escribe o selecciona una marca..."
                                                />
                                            </Field>

                                            <Field
                                                label={<CampoLabel nombre="modelo" formData={formData} deteccion={deteccion}>Modelo</CampoLabel>}
                                                hint={formData.marca?.trim()
                                                    ? 'Escribe para buscar en el catálogo o ingresa uno nuevo'
                                                    : 'Escribe una marca para habilitar este campo'}
                                            >
                                                <ComboboxCatalogo
                                                    name="modelo"
                                                    value={formData.modelo}
                                                    onChange={handleInputChange}
                                                    options={modelosFiltrados}
                                                    placeholder={formData.marca?.trim()
                                                        ? 'Escribe o selecciona un modelo...'
                                                        : 'Escribe una marca primero'}
                                                    disabled={!formData.marca?.trim()}
                                                />
                                            </Field>

                                            <div ref={serieWrapRef}>
                                                <Field
                                                    label={
                                                        <CampoLabel nombre="serie" formData={formData} deteccion={deteccion}>
                                                            <InfoLabel info="Si se deja vacío, se auto-generará una serie (SIN-SERIE-...)">
                                                                Número de Serie
                                                            </InfoLabel>
                                                        </CampoLabel>
                                                    }
                                                    validationMessage={serieMensaje || undefined}
                                                    validationState={serieMensaje ? 'error' : undefined}
                                                >
                                                    <Input
                                                        name="serie"
                                                        value={formData.serie || ''}
                                                        onChange={handleInputChange}
                                                        onBlur={handleSerieBlur}
                                                        placeholder="SN-12345XYZ"
                                                        maxLength={50}
                                                        style={{ width: '100%' }}
                                                    />
                                                </Field>
                                            </div>

                                            {cfg.color && (
                                                <Field label="Color" hint="Escribe para buscar o ingresa un nuevo color">
                                                    <Input
                                                        name="color"
                                                        value={formData.color || ''}
                                                        onChange={handleInputChange}
                                                        placeholder="Escribe o selecciona un color..."
                                                        maxLength={30}
                                                        list="color-suggestions"
                                                        contentAfter={<ChevronDownRegular />}
                                                    />
                                                    <datalist id="color-suggestions">
                                                        <option value="Negro" />
                                                        <option value="Blanco" />
                                                        <option value="Gris" />
                                                        <option value="Azul" />
                                                        <option value="Rojo" />
                                                        <option value="Plateado" />
                                                        <option value="Verde" />
                                                        <option value="Beige" />
                                                        <option value="Multicolor" />
                                                    </datalist>
                                                </Field>
                                            )}
                                        </div>

                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
                                            {cfg.condicion && (
                                                <Field label="Condición Física">
                                                    <Select name="condicion" value={formData.condicion || ''} onChange={handleInputChange}>
                                                        <option value="Bueno">✅ Bueno</option>
                                                        <option value="Regular">⚠️ Regular</option>
                                                        <option value="Malo">❌ Malo</option>
                                                        <option value="Chatarra">🗑️ Chatarra</option>
                                                    </Select>
                                                </Field>
                                            )}
                                            <Field label="Estado Operativo">
                                                <Select name="estado" value={formData.estado || ''} onChange={handleInputChange}>
                                                    {TIPOS_CONSUMIBLES.includes(formData.tipo_equipo) ? (
                                                        <>
                                                            <option value="Disponible">🔵 Disponible</option>
                                                            {editMode && <option value="Asignado">🟠 Asignado</option>}
                                                            {editMode && <option value="Agotado">⚪ Agotado</option>}
                                                        </>
                                                    ) : (
                                                        <>
                                                            <option value="Activo">🔵 Activo</option>
                                                            <option value="Inactivo">⚪ Inactivo</option>
                                                            <option value="Dado de Baja">⚫ Dado de Baja</option>
                                                        </>
                                                    )}
                                                </Select>
                                            </Field>
                                        </div>

                                        {showEstadoWarning && cfg.condicion && (
                                            <MessageBar
                                                intent="warning"
                                                layout="multiline"
                                                actions={{
                                                    children: (
                                                        <Button
                                                            appearance="transparent"
                                                            onClick={() => {
                                                                handleInputChange({
                                                                    target: {
                                                                        name: 'estado',
                                                                        value: formData.condicion === 'Malo' ? 'Inactivo' : 'Activo'
                                                                    }
                                                                })
                                                                setShowEstadoWarning(false)
                                                            }}
                                                        >
                                                            Cambiar a {formData.condicion === 'Malo' ? 'Inactivo' : 'Activo'}
                                                        </Button>
                                                    )
                                                }}
                                            >
                                                <MessageBarBody>
                                                    La condición física mejoró, pero el estado sigue como <strong>{formData.estado}</strong>.
                                                    ¿Deseas cambiarlo a <strong>{formData.condicion === 'Malo' ? 'Inactivo' : 'Activo'}</strong>?
                                                </MessageBarBody>
                                            </MessageBar>
                                        )}
                                    </div>

                                    {cfg.grupos.includes('especificaciones') && (
                                        <div className="flex flex-col gap-3">
                                            <SeccionTitulo>Especificaciones</SeccionTitulo>
                                            <Divider />
                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
                                                <Field
                                                    label={<CampoLabel nombre="procesador" formData={formData} deteccion={deteccion}>Procesador</CampoLabel>}
                                                >
                                                    <Input name="procesador" value={formData.procesador || ''} onChange={handleInputChange} placeholder="Ej. Intel Core i5-12400" />
                                                </Field>
                                                <Field
                                                    label={<CampoLabel nombre="ram" formData={formData} deteccion={deteccion}>Memoria RAM</CampoLabel>}
                                                >
                                                    <Input name="ram" value={formData.ram || ''} onChange={handleInputChange} placeholder="Ej. 8 GB, 16 GB" />
                                                </Field>
                                                <Field
                                                    label={<CampoLabel nombre="almacenamiento" formData={formData} deteccion={deteccion}>Almacenamiento</CampoLabel>}
                                                >
                                                    <Input name="almacenamiento" value={formData.almacenamiento || ''} onChange={handleInputChange} placeholder="Ej. 256 GB, 512 GB" />
                                                </Field>
                                                <Field
                                                    label={<CampoLabel nombre="tipo_almacenamiento" formData={formData} deteccion={deteccion}>Tipo de Almacenamiento</CampoLabel>}
                                                >
                                                    <Input name="tipo_almacenamiento" value={formData.tipo_almacenamiento || ''} onChange={handleInputChange} placeholder="SSD, HDD, NVMe" />
                                                </Field>
                                                <Field
                                                    label={<CampoLabel nombre="sistema_operativo" formData={formData} deteccion={deteccion}>Sistema Operativo</CampoLabel>}
                                                >
                                                    <Input name="sistema_operativo" value={formData.sistema_operativo || ''} onChange={handleInputChange} placeholder="Ej. Windows 11, Ubuntu 24.04" />
                                                </Field>
                                                <Field
                                                    label={<CampoLabel nombre="direccion_mac" formData={formData} deteccion={deteccion}>Dirección MAC</CampoLabel>}
                                                >
                                                    <Input name="direccion_mac" value={formData.direccion_mac || ''} onChange={handleInputChange} placeholder="Ej. 00:1A:2B:3C:4D:5E" />
                                                </Field>
                                            </div>
                                        </div>
                                    )}

                                    {cfg.grupos.includes('pantalla') && (
                                        <div className="flex flex-col gap-3">
                                            <SeccionTitulo>Especificaciones</SeccionTitulo>
                                            <Divider />
                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
                                                <Field
                                                    label={<CampoLabel nombre="tamano_pantalla" formData={formData} deteccion={deteccion}>Tamaño de Pantalla</CampoLabel>}
                                                >
                                                    <Input name="tamano_pantalla" value={formData.tamano_pantalla || ''} onChange={handleInputChange} placeholder='Ej. 21.5", 27", 32"' />
                                                </Field>
                                            </div>
                                        </div>
                                    )}

                                    {cfg.grupos.includes('toner') && (
                                        <div className="flex flex-col gap-3">
                                            <SeccionTitulo>
                                                Datos del {formData.tipo_equipo === 'Contenedor de Tóner (Residuo)' ? 'Contenedor' : formData.tipo_equipo}
                                            </SeccionTitulo>
                                            <Divider />
                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
                                                <Field label="Color del Tóner">
                                                    <Select name="color_toner" value={formData.color_toner || ''} onChange={handleInputChange}>
                                                        <option value="">Seleccionar color...</option>
                                                        <option value="Negro">⚫ Negro</option>
                                                        <option value="Cian">🔵 Cian</option>
                                                        <option value="Magenta">🔴 Magenta</option>
                                                        <option value="Amarillo">🟡 Amarillo</option>
                                                    </Select>
                                                </Field>
                                                <Field label="Rendimiento (páginas)">
                                                    <Input type="number" name="rendimiento" value={formData.rendimiento || ''} onChange={handleInputChange} placeholder="Ej. 1500 páginas" />
                                                </Field>
                                                <Field label="Número de Lote">
                                                    <Input name="lote" value={formData.lote || ''} onChange={handleInputChange} placeholder="Lote de compra" />
                                                </Field>
                                                <Field label="Fecha Vencimiento">
                                                    <Input name="fecha_vencimiento" type="date" value={formData.fecha_vencimiento || ''} onChange={handleInputChange} />
                                                </Field>
                                                <Field label="Proveedor">
                                                    <Input name="proveedor" value={formData.proveedor || ''} onChange={handleInputChange} placeholder="Nombre del proveedor" />
                                                </Field>
                                                <Field label="Ubicación (Almacén)">
                                                    <select
                                                        name="ubicacion_almacen"
                                                        value={formData.ubicacion_almacen || ''}
                                                        onChange={handleInputChange}
                                                        className="w-full text-sm border rounded-lg px-3 py-2.5 bg-white"
                                                    >
                                                        <option value="">Seleccionar ubicación...</option>
                                                        {ambientes.map(a => (
                                                            <option key={a.id} value={a.nombre}>📍 {a.nombre}</option>
                                                        ))}
                                                    </select>
                                                </Field>
                                            </div>
                                        </div>
                                    )}

                                    {cfg.grupos.includes('estabilizador') && (
                                        <div className="flex flex-col gap-3">
                                            <SeccionTitulo>Datos del Estabilizador</SeccionTitulo>
                                            <Divider />
                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
                                                <Field label="Capacidad (VA/Watts)">
                                                    <Input
                                                        name="capacidad"
                                                        value={formData.capacidad || ''}
                                                        onChange={handleInputChange}
                                                        placeholder="Ej. 1000 VA / 600 W"
                                                        maxLength={50}
                                                    />
                                                </Field>
                                                <Field label="Número de tomacorrientes / salidas">
                                                    <Input
                                                        type="number"
                                                        min="0"
                                                        step="1"
                                                        name="numero_salidas"
                                                        value={formData.numero_salidas ?? ''}
                                                        onChange={handleInputChange}
                                                        placeholder="Ej. 6"
                                                    />
                                                </Field>
                                                <Field label="Voltaje / Protección (opcional)">
                                                    <Input
                                                        name="voltaje_proteccion"
                                                        value={formData.voltaje_proteccion || ''}
                                                        onChange={handleInputChange}
                                                        placeholder="Ej. 220 V, regulador automático"
                                                        maxLength={100}
                                                    />
                                                </Field>
                                                <Field label="Ubicación (Almacén)">
                                                    <Select
                                                        name="ubicacion_almacen"
                                                        value={formData.ubicacion_almacen || ''}
                                                        onChange={handleInputChange}
                                                        style={{ width: '100%' }}
                                                    >
                                                        <option value="">Seleccionar ubicación...</option>
                                                        {ambientes.map(a => (
                                                            <option key={a.id} value={a.nombre}>📍 {a.nombre}</option>
                                                        ))}
                                                    </Select>
                                                </Field>
                                                <div className="flex flex-wrap items-center justify-between gap-2 sm:col-span-2 rounded-lg border border-gray-200 bg-slate-50 px-3 py-2">
                                                    <span className="text-xs text-gray-600">
                                                        {formData.codigo_ti
                                                            ? `Estación asignada: ${formData.codigo_ti}`
                                                            : 'Asignación a estación (opcional)'}
                                                        {' · se gestiona en Administrativo → Código TI Interno'}
                                                    </span>
                                                    {!esContextoEstacion && (
                                                        <Button
                                                            appearance="link"
                                                            size="small"
                                                            onClick={() => setActiveFormTab('administrativo')}
                                                        >
                                                            Ir a Administrativo
                                                        </Button>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    )}

                                    {!cfg.grupos.includes('especificaciones') && !cfg.grupos.includes('pantalla') && !cfg.grupos.includes('toner') && !cfg.grupos.includes('estabilizador') && (
                                        <p className="text-xs text-gray-500">
                                            No se requieren especificaciones adicionales para este tipo de bien.
                                        </p>
                                    )}
                                </>
                            )}
                        </div>
                    )}

                    {!esModoConsumible && activeFormTab === 'administrativo' && (
                        <div className="bg-white rounded-xl border border-gray-200 p-4 flex flex-col gap-4">
                            <div className="flex flex-col gap-3">
                                <SeccionTitulo>Identificadores</SeccionTitulo>
                                <Divider />
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
                                    <div ref={(el) => { adminRefs.current.codigo_patrimonial = el }}>
                                        <Field label="Código Patrimonial">
                                            <Input
                                                name="codigo_patrimonial"
                                                value={formData.codigo_patrimonial || ''}
                                                onChange={handleInputChange}
                                                placeholder="742212340001"
                                                maxLength={20}
                                                className="font-mono"
                                                style={{ width: '100%' }}
                                            />
                                        </Field>
                                    </div>
                                    <Field
                                        label="Código TI Interno"
                                        hint={esContextoEstacion
                                            ? (formData.tipo_equipo === 'Estabilizador'
                                                ? 'Estación destino precargada para este estabilizador.'
                                                : 'Estación destino precargada para este monitor.')
                                            : formData.tipo_equipo === 'Estabilizador'
                                                ? 'Código TI de la estación a la que pertenece el estabilizador (opcional).'
                                                : 'Identifica la estación o equipo. Puedes elegir una estación existente o escribir una nueva.'}
                                    >
                                        <Input
                                            name="codigo_ti"
                                            value={formData.codigo_ti || ''}
                                            onChange={handleInputChange}
                                            placeholder="UGEL-TI-045"
                                            maxLength={50}
                                            className="font-mono"
                                            list="codigo-ti-suggestions"
                                            disabled={esContextoEstacion}
                                        />
                                        {!esContextoEstacion && (
                                            <datalist id="codigo-ti-suggestions">
                                                {codigosEstacion.map((codigo) => (
                                                    <option key={codigo} value={codigo} />
                                                ))}
                                            </datalist>
                                        )}
                                    </Field>
                                </div>
                            </div>

                            <div className="flex flex-col gap-3">
                                <SeccionTitulo>Logística y Estados</SeccionTitulo>
                                <Divider />
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-start">
                                    <div ref={(el) => { adminRefs.current.anio_compra = el }}>
                                        <Field label="Año Compra">
                                            <Input
                                                type="number"
                                                name="anio_compra"
                                                value={formData.anio_compra || ''}
                                                onChange={handleInputChange}
                                                style={{ width: '100%' }}
                                            />
                                        </Field>
                                    </div>
                                    <Field label="Valor (S/)">
                                        <Input type="number" name="valor_compra" value={formData.valor_compra || ''} onChange={handleInputChange} placeholder="0.00" step="0.01" />
                                    </Field>
                                    <Field label="Orden Compra">
                                        <Input name="orden_compra" value={formData.orden_compra || ''} onChange={handleInputChange} placeholder="O/C 2026-089" />
                                    </Field>
                                </div>
                            </div>

                            <p className="text-xs text-gray-500">
                                La asignación a un responsable, el área y la ubicación física se gestionan en el módulo
                                {' '}<strong>Asignaciones</strong>. Aquí solo se registran los datos del bien.
                            </p>

                            <div className="flex flex-col gap-3">
                                <SeccionTitulo>Notas</SeccionTitulo>
                                <Divider />
                                <Field label="Observaciones">
                                    <Textarea
                                        name="other"
                                        value={formData.other || ''}
                                        onChange={handleInputChange}
                                        rows={3}
                                        placeholder="Detalles de entrega, componentes incluidos, incidencias..."
                                    />
                                </Field>
                            </div>
                        </div>
                    )}
                </div>

                <div className="sticky bottom-0 bg-white border-t border-gray-200 p-4 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs text-gray-500 min-w-0">
                        {esModoConsumible
                            ? (!formData.tipo_equipo ? 'Selecciona un subtipo de consumible.' : '')
                            : !formData.tipo_equipo
                                ? 'Selecciona un tipo de bien.'
                                : !editMode && faltantesAdmin.length > 0
                                    ? 'Faltan datos administrativos (no bloquean el guardado).'
                                    : ''}
                    </span>
                    <div className="flex flex-wrap gap-2 justify-end">
                        <Button appearance="secondary" onClick={handleCloseRequest}>Cancelar</Button>
                        {esModoConsumible ? (
                            <Button
                                appearance="primary"
                                onClick={() => handleSubmit()}
                                disabled={!formData.tipo_equipo}
                            >
                                {editMode ? 'Guardar cambios' : 'Guardar consumible'}
                            </Button>
                        ) : (
                            <>
                                {activeFormTab === 'administrativo' && (
                                    <Button appearance="secondary" onClick={() => setActiveFormTab('datos')}>
                                        Volver a Datos
                                    </Button>
                                )}
                                {editMode ? (
                                    <Button
                                        appearance="primary"
                                        onClick={() => setShowConfirmSave(true)}
                                        disabled={!formData.tipo_equipo}
                                    >
                                        {activeFormTab === 'datos' ? 'Actualizar' : 'Actualizar bien'}
                                    </Button>
                                ) : activeFormTab === 'datos' ? (
                                    <Button
                                        appearance="primary"
                                        onClick={continuarAAdministrativo}
                                        disabled={!formData.tipo_equipo}
                                    >
                                        Continuar a Administrativo
                                    </Button>
                                ) : (
                                    <Button
                                        appearance="primary"
                                        onClick={() => setShowConfirmSave(true)}
                                        disabled={!formData.tipo_equipo}
                                    >
                                        Guardar bien
                                    </Button>
                                )}
                            </>
                        )}
                    </div>
                </div>
            </DrawerBody>

            <Dialog open={showConfirmSave} onOpenChange={(_, d) => setShowConfirmSave(d.open)}>
                <DialogSurface>
                    <DialogBody>
                        <DialogTitle>{editMode ? 'Confirmar actualización' : 'Confirmar registro'}</DialogTitle>
                        <DialogContent>
                            <div className="flex flex-col gap-3">
                                {(!formData.codigo_patrimonial || !formData.anio_compra) && (
                                    <MessageBar intent="warning">
                                        <MessageBarBody>
                                            Faltan campos por llenar en la pestaña <strong>Administrativo</strong>
                                            {!formData.codigo_patrimonial && ' (Código Patrimonial)'}
                                            {!formData.codigo_patrimonial && !formData.anio_compra && ' y'}
                                            {!formData.anio_compra && ' (Año de Compra)'}
                                        </MessageBarBody>
                                    </MessageBar>
                                )}
                                <div className="rounded-lg border border-gray-200 p-3 flex flex-col gap-2">
                                    <div>
                                        <p className="font-semibold text-gray-800">{formData.tipo_equipo || 'Nuevo Equipo'}</p>
                                        <p className="text-xs text-gray-500">
                                            {formData.marca || 'Marca'} — {formData.modelo || 'Modelo'}
                                        </p>
                                    </div>
                                    <Divider />
                                    <div className="grid grid-cols-2 gap-2 text-xs">
                                        <span className="text-gray-500">N° Serie:</span>
                                        <span className="font-mono font-medium text-right">{formData.serie || 'Auto-generado'}</span>
                                        <span className="text-gray-500">Cód. Patrimonial:</span>
                                        <span className="font-mono font-medium text-right">{formData.codigo_patrimonial || '—'}</span>
                                        <span className="text-gray-500">Estado:</span>
                                        <span className="font-medium text-right">{formData.estado || '—'}</span>
                                        <span className="text-gray-500">Condición:</span>
                                        <span className="font-medium text-right">{formData.condicion || '—'}</span>
                                        <span className="text-gray-500">Valor:</span>
                                        <span className="font-semibold text-right">
                                            {formData.valor_compra ? `S/ ${parseFloat(formData.valor_compra).toFixed(2)}` : 'S/ 0.00'}
                                        </span>
                                    </div>
                                    {deteccion && (
                                        <p className="text-[11px] text-gray-500">
                                            Datos técnicos: {modoOrigen === 'mixto' ? 'agente (con campos editados manualmente)' : 'obtenidos con agente'}.
                                        </p>
                                    )}
                                </div>
                            </div>
                        </DialogContent>
                        <DialogActions>
                            <Button appearance="secondary" onClick={() => setShowConfirmSave(false)}>
                                Volver a editar
                            </Button>
                            <Button appearance="primary" onClick={() => { setShowConfirmSave(false); handleSubmit() }}>
                                {editMode ? 'Sí, actualizar' : 'Sí, guardar'}
                            </Button>
                        </DialogActions>
                    </DialogBody>
                </DialogSurface>
            </Dialog>

            <Dialog open={Boolean(conflictoDuplicado)} onOpenChange={(_, d) => { if (!d.open) cerrarConflictoDuplicado?.() }}>
                <DialogSurface style={{ maxWidth: '640px' }}>
                    <DialogBody>
                        <DialogTitle>Posible duplicado detectado</DialogTitle>
                        <DialogContent>
                            <div className="flex flex-col gap-3">
                                {(conflictoDuplicado?.duros || []).length > 0 && (
                                    <MessageBar intent="error" layout="multiline">
                                        <MessageBarBody>
                                            <strong>No se puede guardar:</strong> los datos coinciden con un bien existente.
                                            Debes actualizar el registro existente o corregir los datos.
                                        </MessageBarBody>
                                    </MessageBar>
                                )}
                                {(conflictoDuplicado?.blandos || []).length > 0 && (
                                    <MessageBar intent="warning" layout="multiline">
                                        <MessageBarBody>
                                            <strong>Posible duplicado:</strong> hay coincidencias que conviene revisar.
                                            Puedes actualizar el registro existente, crear de todos modos o corregir los datos.
                                        </MessageBarBody>
                                    </MessageBar>
                                )}

                                {['duros', 'blandos'].map(grupo => (
                                    (conflictoDuplicado?.[grupo] || []).map((conflicto, idx) => (
                                        <div
                                            key={`${grupo}-${conflicto.campo}-${conflicto.existente?.id || idx}`}
                                            className="border-b border-gray-100 pb-2 last:border-b-0 flex flex-col gap-1"
                                        >
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="text-sm font-semibold text-gray-800">{conflicto.etiqueta}</span>
                                                <span className="text-xs font-mono text-gray-500 break-all">{conflicto.valor}</span>
                                            </div>
                                            <p className="text-xs text-gray-600">{conflicto.mensaje}</p>
                                            <p className="text-xs text-gray-500">
                                                Existente: <span className="font-medium text-gray-700">{resumenBienExistente(conflicto.existente)}</span>
                                            </p>
                                        </div>
                                    ))
                                ))}

                                {(conflictoDuplicado?.asociacion || []).length > 0 && (
                                    <MessageBar intent="info" layout="multiline">
                                        <MessageBarBody>
                                            {(conflictoDuplicado.asociacion || []).map((item, idx) => (
                                                <p key={`asoc-${idx}`}>{item.mensaje}</p>
                                            ))}
                                        </MessageBarBody>
                                    </MessageBar>
                                )}
                            </div>
                        </DialogContent>
                        <DialogActions>
                            <Button appearance="secondary" onClick={() => cerrarConflictoDuplicado?.()}>
                                Corregir datos
                            </Button>
                            {conflictoDuplicado?.blandos?.length === 0 && conflictoDuplicado?.duros?.some(d => d.existente) && (
                                <Button
                                    appearance="primary"
                                    onClick={() => actualizarExistente?.(conflictoDuplicado.duros.find(d => d.existente)?.existente)}
                                >
                                    Actualizar existente
                                </Button>
                            )}
                            {conflictoDuplicado?.blandos?.length > 0 && (
                                <>
                                    {conflictoDuplicado?.duros?.length > 0 ? (
                                        <Button
                                            appearance="primary"
                                            onClick={() => actualizarExistente?.(
                                                conflictoDuplicado.duros.find(d => d.existente)?.existente ||
                                                conflictoDuplicado.blandos.find(b => b.existente)?.existente
                                            )}
                                        >
                                            Actualizar existente
                                        </Button>
                                    ) : (
                                        <>
                                            <Button
                                                appearance="secondary"
                                                onClick={() => actualizarExistente?.(conflictoDuplicado.blandos.find(b => b.existente)?.existente)}
                                            >
                                                Actualizar existente
                                            </Button>
                                            <Button appearance="primary" onClick={() => continuarConDuplicado?.()}>
                                                Crear de todos modos
                                            </Button>
                                        </>
                                    )}
                                </>
                            )}
                        </DialogActions>
                    </DialogBody>
                </DialogSurface>
            </Dialog>

            <Dialog open={Boolean(tipoPendiente)} onOpenChange={(_, d) => { if (!d.open) cancelarCambioTipo() }}>
                <DialogSurface>
                    <DialogBody>
                        <DialogTitle>{esCambioConsumible ? 'Cambiar subtipo de consumible' : 'Cambiar tipo de bien'}</DialogTitle>
                        <DialogContent>
                            <div className="flex flex-col gap-2 text-sm text-gray-600">
                                <p>
                                    ¿Cambiar de <strong>{getTipoLabel(formData.tipo_equipo)}</strong> a{' '}
                                    <strong>{getTipoLabel(tipoPendiente)}</strong>?
                                </p>
                                {esCambioConsumible ? (
                                    <p>
                                        Se conservarán la marca, el modelo, la serie, el estado, la ubicación
                                        y las observaciones.
                                        {etiquetasLimpiadasConsumible.length > 0
                                            ? ` Se limpiarán los campos que no aplican al nuevo subtipo: ${etiquetasLimpiadasConsumible.join(', ')}.`
                                            : ''}
                                    </p>
                                ) : (
                                    <p>
                                        Se conservarán {preservadosTexto} y los datos administrativos. Solo se limpiarán las
                                        especificaciones que no correspondan al nuevo tipo.
                                    </p>
                                )}
                                {deteccion && (
                                    <p>
                                        {deteccionCompatibleConTipo
                                            ? 'Los datos detectados por el agente se conservan.'
                                            : 'Se limpiará la detección del agente porque no aplica al nuevo tipo.'}
                                    </p>
                                )}
                            </div>
                        </DialogContent>
                        <DialogActions>
                            <Button appearance="secondary" onClick={cancelarCambioTipo}>
                                Cancelar
                            </Button>
                            <Button appearance="primary" onClick={confirmarCambioTipo}>
                                {esCambioConsumible ? 'Cambiar subtipo' : 'Cambiar tipo'}
                            </Button>
                        </DialogActions>
                    </DialogBody>
                </DialogSurface>
            </Dialog>

            <Dialog open={confirmClose} onOpenChange={handleConfirmDialogOpenChange}>
                <DialogSurface
                    aria-describedby={descripcionSalidaId}
                    style={{
                        maxWidth: 460,
                        width: 'calc(100vw - 32px)',
                        padding: 20,
                        border: '1px solid #e5e7eb',
                        borderRadius: 14,
                        boxShadow: '0 12px 32px rgba(15, 23, 42, 0.12), 0 2px 8px rgba(15, 23, 42, 0.06)'
                    }}
                >
                    <DialogBody style={{ gap: 14 }}>
                        <DialogTitle style={{ fontSize: 18, lineHeight: 1.3 }}>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
                                <span
                                    aria-hidden="true"
                                    style={{
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        width: 28,
                                        height: 28,
                                        borderRadius: '9999px',
                                        backgroundColor: '#fffbeb',
                                        color: '#d97706',
                                        flexShrink: 0
                                    }}
                                >
                                    <WarningRegular style={{ fontSize: 16 }} />
                                </span>
                                <span>¿Salir sin guardar?</span>
                            </span>
                        </DialogTitle>
                        <DialogContent>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                                <p
                                    id={descripcionSalidaId}
                                    className="text-sm text-gray-600"
                                    style={{ margin: 0 }}
                                >
                                    Hay cambios sin guardar en este formulario. Si sales ahora, se perderán.
                                </p>
                                <div
                                    style={{
                                        borderRadius: 10,
                                        border: '1px solid #f1f5f9',
                                        backgroundColor: '#f8fafc',
                                        padding: '10px 12px',
                                        display: 'flex',
                                        flexDirection: 'column',
                                        gap: 2,
                                        minWidth: 0
                                    }}
                                >
                                    <span
                                        className="text-sm font-medium text-gray-800 truncate"
                                        title={lineaResumen}
                                    >
                                        {lineaResumen}
                                    </span>
                                    <span
                                        className="text-xs text-gray-500 font-mono truncate"
                                        title={`Serie: ${serieResumen}`}
                                    >
                                        Serie: {serieResumen}
                                    </span>
                                </div>
                            </div>
                        </DialogContent>
                        <div className="dialogo-salida__acciones">
                            <Button
                                appearance="primary"
                                autoFocus
                                onClick={handleCancelClose}
                                className="dialogo-salida__seguro"
                                style={{ whiteSpace: 'nowrap', flexShrink: 0, height: 32 }}
                            >
                                Seguir editando
                            </Button>
                            <Button
                                appearance="subtle"
                                onClick={handleConfirmClose}
                                className="dialogo-salida__descartar"
                                style={{ whiteSpace: 'nowrap', flexShrink: 0, height: 32 }}
                            >
                                Descartar cambios
                            </Button>
                        </div>
                    </DialogBody>
                </DialogSurface>
            </Dialog>
        </Drawer>
    )
}

export default DrawerBien
