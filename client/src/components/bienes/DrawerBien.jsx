import { useState, useEffect, useRef } from 'react'
import {
    Button,
    Input,
    Textarea,
    Select,
    Card,
    Field,
    InfoLabel,
    Subtitle2,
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
import { getConfigTipo } from '../../lib/bienesConfig'
import { esTipoAsistido, resumenBienExistente } from '../../lib/agenteUtils'
import { getDestinoLabel, getRegistroLabel, getTipoLabel } from '../../lib/bienesTipos'
import ComboboxTipoBien from './ComboboxTipoBien'
import ComboboxCatalogo from './ComboboxCatalogo'
import AgenteDeteccion from './AgenteDeteccion'
import {
    DismissRegular,
    ChevronDownRegular,
    LaptopRegular,
    PrintRegular,
    CartRegular,
    DesktopRegular,
    TvRegular,
    CameraRegular,
    EditRegular,
    DocumentAddRegular,
    DocumentBulletListRegular,
    ClipboardRegular
} from '@fluentui/react-icons'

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
    obtenerDatosConAgente,
    deteccion,
    monitoresDetectados,
    monitorSeleccionadoIndex,
    seleccionarMonitor,
    conflictoDuplicado,
    cerrarConflictoDuplicado,
    continuarConDuplicado,
    actualizarExistente,
    deteccionPendiente,
    aplicarDeteccionPendiente,
    ambientes,
    resetForm,
    handleSerieBlur,
    serieError
}) => {
    const [formDirty, setFormDirty] = useState(false)
    const [confirmClose, setConfirmClose] = useState(false)
    const [showConfirmSave, setShowConfirmSave] = useState(false)
    const [activeFormTab, setActiveFormTab] = useState('datos')
    const [cambiandoTipo, setCambiandoTipo] = useState(false)
    const [modoManualAgente, setModoManualAgente] = useState(false)
    const [editandoDeteccion, setEditandoDeteccion] = useState(false)
    const [resumenExpandido, setResumenExpandido] = useState(true)
    const initialFormRef = useRef(null)
    const [showEstadoWarning, setShowEstadoWarning] = useState(false)
    const prevCondicion = useRef(formData.condicion)
    const cfg = getConfigTipo(formData.tipo_equipo)
    const esContextoEstacion = !editMode && contextoRegistro?.modo === 'estacion'
    const codigoEstacion = contextoRegistro?.codigoTi || ''
    const mostrarResumenTecnico = !editMode && Boolean(deteccion) && !editandoDeteccion

    const modoContexto = editMode ? 'tipo' : (contextoRegistro?.modo || 'generico')
    const subtiposContexto = contextoRegistro?.subtipos || []
    const tipoPerteneceAlGrupo = Boolean(
        formData.tipo_equipo && subtiposContexto.some(st => st.value === formData.tipo_equipo)
    )
    const mostrarComboTipo = cambiandoTipo || modoContexto === 'generico'
    const mostrarGrupoChips = modoContexto === 'grupo' && !cambiandoTipo &&
        (!formData.tipo_equipo || tipoPerteneceAlGrupo)
    const mostrarCompacto = !mostrarComboTipo && !mostrarGrupoChips && Boolean(formData.tipo_equipo)
    const registroLabel = getRegistroLabel(formData.tipo_equipo, contextoRegistro?.grupoLabel)
    const etiquetaTipo = editMode && formData.tipo_equipo
        ? `Tipo: ${getTipoLabel(formData.tipo_equipo)}`
        : registroLabel
    const destinoLabel = getDestinoLabel(formData.tipo_equipo)

    useEffect(() => {
        if (open) {
            initialFormRef.current = JSON.stringify(formData)
            setFormDirty(false)
            setActiveFormTab('datos')
            setCambiandoTipo(false)
            setModoManualAgente(false)
            setEditandoDeteccion(false)
            setResumenExpandido(true)
        }
    }, [open, editMode])

    useEffect(() => {
        if (open && initialFormRef.current !== null) {
            setFormDirty(JSON.stringify(formData) !== initialFormRef.current)
        }
    }, [formData])

    useEffect(() => {
        const mejoro = (
            (prevCondicion.current === 'Malo' && formData.condicion !== 'Malo' && formData.condicion !== 'Chatarra' && formData.estado === 'Inactivo') ||
            (prevCondicion.current === 'Chatarra' && formData.condicion !== 'Chatarra' && formData.estado === 'Dado de Baja')
        )
        setShowEstadoWarning(mejoro)
        prevCondicion.current = formData.condicion
    }, [formData.condicion, formData.estado])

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

    const handleCloseRequest = () => {
        if (formDirty) {
            setConfirmClose(true)
        } else {
            onClose()
            resetForm()
        }
    }

    return (
        <Drawer
            position="end"
            open={open}
            onOpenChange={(_, data) => {
                if (!data.open) {
                    if (formDirty) {
                        setConfirmClose(true)
                    } else {
                        onClose()
                        resetForm()
                    }
                }
            }}
            style={{ width: '100%', maxWidth: '1100px' }}
        >
            <DrawerHeader className="border-b border-gray-100 pb-2 bg-gradient-to-r from-blue-50 to-white">
                <DrawerHeaderTitle
                    action={
                        <Button
                            appearance="subtle"
                            aria-label="Close"
                            icon={<DismissRegular />}
                            onClick={handleCloseRequest}
                        />
                    }
                >
                    <div>
                        <span className="text-lg font-bold text-slate-800 flex items-center gap-2">
                            {editMode ? <><EditRegular /> Editar Registro Patrimonial</> : <><DocumentAddRegular /> Añadir Nuevo Bien al Sistema</>}
                        </span>
                        <p className="text-xs text-gray-500 mt-0.5">
                            {editMode
                                ? 'Edita los datos del bien patrimonial'
                                : registroLabel}
                            {!editMode && destinoLabel && (
                                <span className="text-gray-400"> · Destino: {destinoLabel}</span>
                            )}
                        </p>
                    </div>
                </DrawerHeaderTitle>
            </DrawerHeader>

            <DrawerBody className="p-0 flex flex-col">
                <div className="flex-1 overflow-y-auto p-6 flex flex-col gap-5">
                    <TabList selectedValue={activeFormTab} onTabSelect={(_, d) => setActiveFormTab(d.value)}>
                        <Tab value="datos" icon={<ClipboardRegular />}>Datos del Equipo</Tab>
                        <Tab value="administrativo" icon={<DocumentBulletListRegular />}>Administrativo</Tab>
                    </TabList>

                    {deteccionPendiente && (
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

                    {activeFormTab === 'datos' && (
                        <div className="flex flex-col gap-4">
                            <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5 flex flex-col gap-4">
                                {mostrarComboTipo ? (
                                    <div className="flex flex-col sm:flex-row sm:items-end gap-2">
                                        <div className="flex-1 min-w-0">
                                            <Field
                                                label="Tipo de Bien"
                                                required
                                                hint="Escribe para buscar entre los tipos agrupados"
                                            >
                                                <ComboboxTipoBien
                                                    value={formData.tipo_equipo}
                                                    onChange={(tipo) => {
                                                        handleInputChange({ target: { name: 'tipo_equipo', value: tipo } })
                                                        setCambiandoTipo(false)
                                                    }}
                                                />
                                            </Field>
                                        </div>
                                        {cambiandoTipo && modoContexto !== 'generico' && (
                                            <Button appearance="secondary" onClick={() => setCambiandoTipo(false)}>
                                                Cancelar
                                            </Button>
                                        )}
                                    </div>
                                ) : mostrarGrupoChips ? (
                                    <div className="rounded-lg border border-gray-200 bg-gray-50/60 p-3 flex flex-col gap-2">
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="text-sm font-medium text-gray-800">{etiquetaTipo}</span>
                                            <Button appearance="subtle" size="small" onClick={() => setCambiandoTipo(true)}>
                                                Cambiar tipo
                                            </Button>
                                        </div>
                                        <div
                                            className="flex flex-wrap gap-1.5"
                                            role="group"
                                            aria-label="Seleccionar subtipo"
                                        >
                                            {subtiposContexto.map(st => {
                                                const activo = formData.tipo_equipo === st.value
                                                return (
                                                    <button
                                                        key={st.value}
                                                        type="button"
                                                        aria-pressed={activo}
                                                        onClick={() => handleInputChange({ target: { name: 'tipo_equipo', value: st.value } })}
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
                                        {!formData.tipo_equipo && (
                                            <p className="text-xs text-amber-700">
                                                Selecciona un subtipo para continuar con el registro.
                                            </p>
                                        )}
                                    </div>
                                ) : mostrarCompacto ? (
                                    <div className="rounded-lg border border-gray-200 bg-gray-50/60 p-3 flex items-center justify-between gap-2">
                                        <div className="min-w-0">
                                            <p className="text-sm font-medium text-gray-800 truncate">{etiquetaTipo}</p>
                                            {!editMode && esContextoEstacion ? (
                                                <p className="text-xs text-blue-700 font-medium">
                                                    Estación destino: <span className="font-mono">{codigoEstacion}</span>
                                                </p>
                                            ) : !editMode && destinoLabel && (
                                                <p className="text-xs text-gray-500">Destino: {destinoLabel}</p>
                                            )}
                                        </div>
                                        {!esContextoEstacion && (
                                            <Button appearance="subtle" size="small" onClick={() => setCambiandoTipo(true)}>
                                                Cambiar tipo
                                            </Button>
                                        )}
                                    </div>
                                ) : null}

                                {formData.tipo_equipo ? (
                                    <>
                                        {!editMode && esTipoAsistido(formData.tipo_equipo) && (
                                            <AgenteDeteccion
                                                tipo={formData.tipo_equipo}
                                                formData={formData}
                                                agenteEstado={agenteEstado}
                                                deteccion={deteccion}
                                                monitoresDetectados={monitoresDetectados}
                                                monitorSeleccionadoIndex={monitorSeleccionadoIndex}
                                                seleccionarMonitor={seleccionarMonitor}
                                                obtenerDatosConAgente={obtenerDatosConAgente}
                                                modoManual={modoManualAgente}
                                                onRegistroManual={() => setModoManualAgente(true)}
                                                onUsarAgente={() => setModoManualAgente(false)}
                                                editandoManual={editandoDeteccion}
                                                onEditarManual={() => setEditandoDeteccion(true)}
                                                onVerResumen={() => setEditandoDeteccion(false)}
                                                resumenExpandido={resumenExpandido}
                                                onToggleResumen={() => setResumenExpandido(prev => !prev)}
                                                onVolverADeteccionar={() => {
                                                    setEditandoDeteccion(false)
                                                    setResumenExpandido(true)
                                                    obtenerDatosConAgente()
                                                }}
                                            />
                                        )}

                                        {!mostrarResumenTecnico && (
                                        <>
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
                                            <Field label="Marca" hint="Escribe para buscar en el catálogo o ingresa una nueva">
                                                <ComboboxCatalogo
                                                    name="marca"
                                                    value={formData.marca}
                                                    onChange={handleInputChange}
                                                    options={marcas}
                                                    placeholder="Escribe o selecciona una marca..."
                                                />
                                            </Field>

                                            <Field
                                                label="Modelo"
                                                hint={formData.marca?.trim()
                                                    ? 'Escribe para buscar en el catálogo o ingresa uno nuevo'
                                                    : 'Selecciona o escribe una marca primero'}
                                            >
                                                <ComboboxCatalogo
                                                    name="modelo"
                                                    value={formData.modelo}
                                                    onChange={handleInputChange}
                                                    options={modelosFiltrados}
                                                    placeholder={formData.marca?.trim()
                                                        ? 'Escribe o selecciona un modelo...'
                                                        : 'Primero selecciona o escribe una marca'}
                                                    disabled={!formData.marca?.trim()}
                                                />
                                            </Field>

                                            <Field
                                                label={<InfoLabel info="Si se deja vacío, se auto-generará una serie (SIN-SERIE-...)">Número de Serie</InfoLabel>}
                                                validationMessage={serieError || undefined}
                                                validationState={serieError ? 'error' : undefined}
                                            >
                                                <Input name="serie" value={formData.serie || ''} onChange={handleInputChange} onBlur={handleSerieBlur} placeholder="SN-12345XYZ" style={{ width: '100%' }} />
                                            </Field>
                                        </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
                                    {cfg.color && (
                                        <Field label="Color" hint="Escribe para buscar o ingresa un nuevo color">
                                            <Input name="color" value={formData.color || ''} onChange={handleInputChange} placeholder="Buscar o escribir color..." list="color-suggestions" contentAfter={<ChevronDownRegular />} />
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

                                    {cfg.grupos.includes('pantalla') && (
                                        <Field label="Tamaño de Pantalla">
                                            <Input name="tamano_pantalla" value={formData.tamano_pantalla || ''} onChange={handleInputChange} placeholder='Ej. 21.5", 27", 32"' />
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
                                                    <option value="Disponible">🟢 Disponible</option>
                                                    {editMode && <option value="Asignado">🟠 Asignado</option>}
                                                    {editMode && <option value="Agotado">🔴 Agotado</option>}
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
                                    <MessageBar intent="warning" layout="multiline"
                                        actions={{
                                            children: (
                                                <Button appearance="transparent" onClick={() => {
                                                    handleInputChange({ target: { name: 'estado', value: formData.condicion === 'Malo' ? 'Inactivo' : 'Activo' } })
                                                    setShowEstadoWarning(false)
                                                }}>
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

                                        </>
                                        )}
                                    </>
                                ) : !mostrarGrupoChips && (
                                    <MessageBar intent="info">
                                        <MessageBarBody>
                                            Selecciona un tipo de bien para continuar.
                                        </MessageBarBody>
                                    </MessageBar>
                                )}
                            </div>

                            {cfg.grupos.includes('toner') && (
                                <div className="bg-amber-50 p-5 rounded-xl border border-amber-200">
                                    <Subtitle2 className="text-amber-700 flex items-center gap-2 mb-3">
                                        <CartRegular />
                                        Datos del {formData.tipo_equipo === 'Contenedor de Tóner (Residuo)' ? 'Contenedor' : formData.tipo_equipo}
                                    </Subtitle2>
                                    <div className="grid grid-cols-2 gap-4">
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
                                            <select name="ubicacion_almacen" value={formData.ubicacion_almacen || ''} onChange={handleInputChange} className="w-full text-sm border rounded-lg px-3 py-2.5 bg-white">
                                                <option value="">Seleccionar ubicación...</option>
                                                {ambientes.map(a => (
                                                    <option key={a.id} value={a.nombre}>📍 {a.nombre}</option>
                                                ))}
                                            </select>
                                        </Field>
                                    </div>
                                </div>
                            )}

                            {!mostrarResumenTecnico && cfg.grupos.includes('especificaciones') && (
                                <div className="bg-cyan-50 p-5 rounded-xl border border-cyan-200">
                                    <Subtitle2 className="text-cyan-700 flex items-center gap-2 mb-3">
                                        <LaptopRegular />
                                        Especificaciones del Equipo
                                    </Subtitle2>
                                    <div className="grid grid-cols-2 gap-4">
                                        <Field label="Procesador">
                                            <Input name="procesador" value={formData.procesador || ''} onChange={handleInputChange} placeholder="Ej. Intel Core i5-12400" />
                                        </Field>
                                        <Field label="Memoria RAM">
                                            <Input name="ram" value={formData.ram || ''} onChange={handleInputChange} placeholder="Ej. 8 GB, 16 GB" />
                                        </Field>
                                        <Field label="Almacenamiento">
                                            <Input name="almacenamiento" value={formData.almacenamiento || ''} onChange={handleInputChange} placeholder="Ej. 256 GB, 512 GB" />
                                        </Field>
                                        <Field label="Tipo de Almacenamiento">
                                            <Input name="tipo_almacenamiento" value={formData.tipo_almacenamiento || ''} onChange={handleInputChange} placeholder="SSD, HDD, NVMe" />
                                        </Field>
                                        <Field label="Sistema Operativo">
                                            <Input name="sistema_operativo" value={formData.sistema_operativo || ''} onChange={handleInputChange} placeholder="Ej. Windows 11, Ubuntu 24.04" />
                                        </Field>
                                        <Field label="Dirección MAC">
                                            <Input name="direccion_mac" value={formData.direccion_mac || ''} onChange={handleInputChange} placeholder="Ej. 00:1A:2B:3C:4D:5E" />
                                        </Field>
                                    </div>
                                </div>
                            )}

                            {!cfg.grupos.includes('especificaciones') && !cfg.grupos.includes('toner') && (
                                <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-8 flex flex-col items-center gap-2 text-gray-400">
                                    <DesktopRegular style={{ fontSize: 40 }} />
                                    <p className="text-sm">No se requieren especificaciones adicionales para este tipo de equipo.</p>
                                </div>
                            )}

                            <MessageBar intent="info">
                                <MessageBarBody>
                                    Recuerda completar los datos en la pestaña <strong>Administrativo</strong>
                                </MessageBarBody>
                            </MessageBar>
                        </div>
                    )}

                    {activeFormTab === 'administrativo' && (
                        <div className="flex flex-col gap-4">
                            <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5 flex flex-col gap-3">
                                <Subtitle2 className="text-blue-600 flex items-center gap-2">
                                    <span className="w-1.5 h-4 bg-blue-600 rounded-full"></span>
                                    Identificadores
                                </Subtitle2>
                                <Divider />
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <Field label="Código Patrimonial">
                                        <Input name="codigo_patrimonial" value={formData.codigo_patrimonial || ''} onChange={handleInputChange} placeholder="742212340001" className="font-mono" />
                                    </Field>
                                    <Field
                                        label="Código TI Interno"
                                        hint={esContextoEstacion
                                            ? 'Estación destino precargada para este monitor.'
                                            : 'Identifica la estación o equipo. Puedes elegir una estación existente o escribir una nueva.'}
                                    >
                                        <Input
                                            name="codigo_ti"
                                            value={formData.codigo_ti || ''}
                                            onChange={handleInputChange}
                                            placeholder="UGEL-TI-045"
                                            className="font-mono"
                                            list="codigo-ti-suggestions"
                                            disabled={esContextoEstacion}
                                        />
                                        {!esContextoEstacion && (
                                            <datalist id="codigo-ti-suggestions">
                                                {codigosEstacion.map(codigo => (
                                                    <option key={codigo} value={codigo} />
                                                ))}
                                            </datalist>
                                        )}
                                    </Field>
                                </div>
                            </div>

                            <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5 flex flex-col gap-3">
                                <Subtitle2 className="text-blue-600 flex items-center gap-2">
                                    <span className="w-1.5 h-4 bg-blue-600 rounded-full"></span>
                                    Logística y Estados
                                </Subtitle2>
                                <Divider />
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                    <Field label="Año Compra">
                                        <Input type="number" name="anio_compra" value={formData.anio_compra || ''} onChange={handleInputChange} />
                                    </Field>
                                    <Field label="Valor (S/)">
                                        <Input type="number" name="valor_compra" value={formData.valor_compra || ''} onChange={handleInputChange} placeholder="0.00" step="0.01" />
                                    </Field>
                                    <Field label="Orden Compra">
                                        <Input name="orden_compra" value={formData.orden_compra || ''} onChange={handleInputChange} placeholder="O/C 2026-089" />
                                    </Field>
                                </div>
                            </div>

                            <MessageBar intent="info">
                                <MessageBarBody>
                                    La <strong>asignación a un responsable</strong>, el <strong>área</strong> y la{' '}
                                    <strong>ubicación física</strong> se gestionan en el módulo{' '}
                                    <strong>Asignaciones</strong>. Aquí solo se registran los datos del bien.
                                </MessageBarBody>
                            </MessageBar>

                            <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5 flex flex-col gap-3">
                                <Subtitle2 className="text-blue-600 flex items-center gap-2">
                                    <span className="w-1.5 h-4 bg-blue-600 rounded-full"></span>
                                    Notas
                                </Subtitle2>
                                <Divider />
                                <Field label="Observaciones">
                                    <Textarea name="other" value={formData.other || ''} onChange={handleInputChange} rows={3} placeholder="Detalles de entrega, componentes incluidos, incidencias..." />
                                </Field>
                            </div>
                        </div>
                    )}
                </div>

                <div className="sticky bottom-0 bg-white border-t border-gray-200 p-4 flex gap-2 justify-end">
                    <Button appearance="secondary" onClick={handleCloseRequest}>Cancelar</Button>
                    <Button appearance="primary" onClick={() => setShowConfirmSave(true)} disabled={!formData.tipo_equipo}>
                        {editMode ? 'Actualizar' : 'Guardar'}
                    </Button>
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
                                <Card className="!p-4 flex flex-col gap-3">
                                    <div className="flex items-center gap-3">
                                        <div className="p-2 bg-gradient-to-br from-blue-500 to-blue-600 text-white rounded-lg">
                                            {formData.tipo_equipo === 'Laptop' && <LaptopRegular style={{ fontSize: 24 }} />}
                                            {formData.tipo_equipo === 'Impresora' && <PrintRegular style={{ fontSize: 24 }} />}
                                            {formData.tipo_equipo === 'Monitor' && <TvRegular style={{ fontSize: 24 }} />}
                                            {formData.tipo_equipo === 'Cámara' && <CameraRegular style={{ fontSize: 24 }} />}
                                            {TIPOS_CONSUMIBLES.includes(formData.tipo_equipo) && <CartRegular style={{ fontSize: 24 }} />}
                                            {!['Laptop', 'Impresora', 'Monitor', 'Cámara', ...TIPOS_CONSUMIBLES].includes(formData.tipo_equipo) && <DesktopRegular style={{ fontSize: 24 }} />}
                                        </div>
                                        <div>
                                            <p className="font-bold text-gray-800">{formData.tipo_equipo || 'Nuevo Equipo'}</p>
                                            <p className="text-xs text-gray-500">{formData.marca || 'Marca'} — {formData.modelo || 'Modelo'}</p>
                                        </div>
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
                                        <span className="font-semibold text-right">{formData.valor_compra ? `S/ ${parseFloat(formData.valor_compra).toFixed(2)}` : 'S/ 0.00'}</span>
                                    </div>
                                </Card>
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
                                        <Card key={`${grupo}-${conflicto.campo}-${conflicto.existente?.id || idx}`} className="!p-3 flex flex-col gap-1">
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="text-sm font-semibold text-gray-800">{conflicto.etiqueta}</span>
                                                <span className="text-xs font-mono text-gray-500 break-all">{conflicto.valor}</span>
                                            </div>
                                            <p className="text-xs text-gray-600">{conflicto.mensaje}</p>
                                            <p className="text-xs text-gray-500">
                                                Existente: <span className="font-medium text-gray-700">{resumenBienExistente(conflicto.existente)}</span>
                                            </p>
                                        </Card>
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
                                            onClick={() => actualizarExistente?.(conflictoDuplicado.duros.find(d => d.existente)?.existente || conflictoDuplicado.blandos.find(b => b.existente)?.existente)}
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
            <Dialog open={confirmClose} onOpenChange={(_, d) => setConfirmClose(d.open)}>
                <DialogSurface>
                    <DialogBody>
                        <DialogTitle>¿Salir sin guardar?</DialogTitle>
                        <DialogContent>
                            <div className="flex flex-col gap-3">
                                <p className="text-sm text-gray-600">
                                    Tienes cambios sin guardar en el formulario. Si sales ahora, se perderán los datos que modificaste.
                                </p>
                                <Card className="!p-3">
                                    <div className="flex items-center gap-2 text-xs">
                                        <span className="font-semibold text-gray-800">{formData.tipo_equipo || 'Nuevo Equipo'}</span>
                                        <span className="text-gray-400">·</span>
                                        <span className="text-gray-500">{[formData.marca, formData.modelo].filter(Boolean).join(' ') || '—'}</span>
                                    </div>
                                    {formData.serie && (
                                        <p className="text-xs text-gray-400 mt-1 font-mono">Serie: {formData.serie}</p>
                                    )}
                                </Card>
                            </div>
                        </DialogContent>
                        <DialogActions>
                            <Button appearance="secondary" onClick={handleCancelClose}>
                                Seguir editando
                            </Button>
                            <Button appearance="subtle" className="text-red-600" onClick={handleConfirmClose}>
                                Descartar cambios
                            </Button>
                        </DialogActions>
                    </DialogBody>
                </DialogSurface>
            </Dialog>
        </Drawer>
    )
}

export default DrawerBien