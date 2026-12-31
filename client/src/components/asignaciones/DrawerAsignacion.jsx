import {
    DismissRegular,
    SearchRegular,
    PersonRegular,
    BuildingRegular,
    WarningRegular,
    CheckmarkCircleRegular,
    DocumentArrowLeftRegular
} from '@fluentui/react-icons'
import {
    Button,
    Input,
    Textarea,
    Dropdown,
    Option,
    Drawer,
    DrawerHeader,
    DrawerHeaderTitle,
    DrawerBody,
    DrawerFooter,
    Field,
    Badge
} from '@fluentui/react-components'
import { useEffect, useRef, useState, useMemo } from 'react'
import { supabase } from '../../lib/supabaseClient'

const getCondicionBadge = (condicion) => {
    switch (condicion) {
        case 'Bueno': return <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-green-100 text-green-700 border border-green-200">Bueno</span>
        case 'Regular': return <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-yellow-100 text-yellow-700 border border-yellow-200">Regular</span>
        case 'Malo': return <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-red-100 text-red-700 border border-red-200">Malo</span>
        case 'Chatarra': return <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-gray-100 text-gray-600 border border-gray-200">Chatarra</span>
        default: return <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-500">{condicion || '—'}</span>
    }
}

const getEstadoBienBadge = (estado) => {
    switch (estado) {
        case 'Activo': return <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-blue-100 text-blue-700 border border-blue-200">Disponible</span>
        case 'Asignado': return <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-700 border border-amber-200">Asignado</span>
        default: return <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-500">{estado}</span>
    }
}

export default function DrawerAsignacion({
    openModal, setOpenModal,
    editMode,
    formData, setFormData,
    searchTermBien, setSearchTermBien,
    showBienDropdown, setShowBienDropdown,
    bienes, personas, pisos, todosLosAmbientes,
    selectedPiso, setSelectedPiso,
    infoResponsable, infoAmbiente,
    areas,
    handlePersonaChange, handleAmbienteChange, handleInputChange,
    handleSubmit,
    onRegenerarActaDevolucion,
    submitting,
    requestCloseDrawer
}) {
    const dropdownRef = useRef(null)

    const esDevueltoOBaja = editMode && (formData.estado_asignacion === 'Devuelto' || formData.estado_asignacion === 'Baja')
    const esCierreEdit = esDevueltoOBaja || (editMode && formData.estado_asignacion === 'Trasladado')
    const selectedBienIds = useMemo(
        () => editMode ? [formData.bien_id].filter(Boolean) : (formData.bien_ids || []),
        [editMode, formData.bien_id, formData.bien_ids]
    )

    const [localPersonas, setLocalPersonas] = useState([])
    const [localPisos, setLocalPisos] = useState([])
    const [localAmbientes, setLocalAmbientes] = useState([])
    const [localBienes, setLocalBienes] = useState([])

    const fetchLocalPersonas = async () => {
        const { data } = await supabase.from('personas').select('*').order('apellidos')
        if (data) setLocalPersonas(data)
    }
    const fetchLocalPisos = async () => {
        const { data } = await supabase.from('pisos').select('*').order('nombre')
        if (data) setLocalPisos(data)
    }
    const fetchLocalAmbientes = async () => {
        const { data } = await supabase.from('ambientes').select('*, piso:pisos(nombre)').order('nombre')
        if (data) setLocalAmbientes(data)
    }
    const fetchLocalBienes = async () => {
        const { data } = await supabase.from('bienes').select('*').in('estado', ['Activo', 'Disponible']).neq('condicion', 'Chatarra').order('tipo_equipo')
        if (data) setLocalBienes(data)
    }

    const mergedBienes = useMemo(() => {
        if (localBienes.length === 0) return bienes
        const m = [...localBienes]
        bienes.forEach(b => { if (!m.some(x => x.id === b.id)) m.push(b) })
        return m
    }, [localBienes, bienes])

    const localBienesFiltrados = useMemo(() => {
        const base = editMode ? mergedBienes : mergedBienes.filter(b =>
            b.condicion !== 'Chatarra' &&
            b.estado !== 'Asignado'
        )
        const selectedIds = new Set(selectedBienIds)
        const available = editMode ? base : base.filter(b => !selectedIds.has(b.id))
        if (!searchTermBien) return available
        const q = searchTermBien.toLowerCase()
        return available.filter(b =>
            b.tipo_equipo?.toLowerCase().includes(q) ||
            b.marca?.toLowerCase().includes(q) ||
            b.modelo?.toLowerCase().includes(q) ||
            b.codigo_patrimonial?.toLowerCase().includes(q) ||
            b.serie?.toLowerCase().includes(q)
        )
    }, [mergedBienes, searchTermBien, editMode, selectedBienIds])

    const mergedPersonas = useMemo(() => {
        if (localPersonas.length === 0) return personas
        const m = [...localPersonas]
        personas.forEach(p => { if (!m.some(x => x.id === p.id)) m.push(p) })
        return m
    }, [localPersonas, personas])

    const mergedPisos = useMemo(() => {
        if (localPisos.length === 0) return pisos
        const m = [...localPisos]
        pisos.forEach(p => { if (!m.some(x => x.id === p.id)) m.push(p) })
        return m
    }, [localPisos, pisos])

    const mergedAmbientes = useMemo(() => {
        if (localAmbientes.length === 0) return todosLosAmbientes
        const m = [...localAmbientes]
        todosLosAmbientes.forEach(a => { if (!m.some(x => x.id === a.id)) m.push(a) })
        return m
    }, [localAmbientes, todosLosAmbientes])

    const ambientesLocalFiltrados = useMemo(() => {
        if (!selectedPiso) return mergedAmbientes
        return mergedAmbientes.filter(a => a.piso_id === selectedPiso)
    }, [mergedAmbientes, selectedPiso])

    useEffect(() => {
        const handleClickOutside = (event) => {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
                setShowBienDropdown(false)
            }
        }
        document.addEventListener('mousedown', handleClickOutside)
        return () => document.removeEventListener('mousedown', handleClickOutside)
    }, [])

    return (
        <Drawer position="end" open={openModal} onOpenChange={(_, data) => { if (!data.open) requestCloseDrawer(); else setOpenModal(true) }} size='large'>
            <DrawerHeader className="border-b border-gray-100 bg-blue-50/40">
                <DrawerHeaderTitle
                    action={
                        <Button appearance="subtle" icon={<DismissRegular />} onClick={requestCloseDrawer} />
                    }
                >
                    <div>
                        <span className="text-lg font-bold text-slate-800">
                            {editMode ? (esDevueltoOBaja ? '✏️ Editar Asignación Devuelta' : '✏️ Editar Asignación') : '📝 Nueva Asignación'}
                        </span>
                        <p className="text-xs text-gray-500 mt-0.5">Complete los datos de los bienes y del servidor responsable</p>
                    </div>
                </DrawerHeaderTitle>
            </DrawerHeader>

            <DrawerBody className="space-y-5 p-5">
                {esCierreEdit && (
                    <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg">
                        <div className="flex items-start gap-2">
                            <WarningRegular className="text-amber-600 mt-0.5" />
                            <div>
                                <p className="text-xs font-semibold text-amber-800">
                                    Asignación {formData.estado_asignacion === 'Devuelto' ? 'Devuelta' : formData.estado_asignacion === 'Trasladado' ? 'Traslada' : 'Baja'}
                                </p>
                                <p className="text-[11px] text-amber-700 mt-0.5">
                                    Solo puede editar fecha, motivo y observaciones. Para re-asignar este bien, use "Nueva Asignación".
                                </p>
                            </div>
                        </div>
                    </div>
                )}

                <Field label={editMode ? "Bien Patrimonial *" : "Bienes Patrimoniales *"} required>
                    <div className="relative">
                        <Input
                            size="small"
                            contentBefore={<SearchRegular className="text-gray-400" />}
                            placeholder={esDevueltoOBaja ? "Bien asignado (no editable)" : "Buscar y agregar por tipo, marca, modelo, código o serie..."}
                            value={searchTermBien}
                            disabled={esDevueltoOBaja}
                            onChange={(e) => {
                                setSearchTermBien(e.target.value)
                                setShowBienDropdown(true)
                            }}
                            onFocus={() => {
                                if (!esDevueltoOBaja) {
                                    setShowBienDropdown(true)
                                    fetchLocalBienes()
                                }
                            }}
                        />

                        {showBienDropdown && localBienesFiltrados.length > 0 && (
                            <div ref={dropdownRef} className="absolute z-10 w-full mt-1 bg-white border rounded-lg shadow-sm max-h-64 overflow-y-auto">
                                {localBienesFiltrados.map(b => (
                                    <div
                                        key={b.id}
                                        className="px-3 py-2.5 hover:bg-blue-50/50 cursor-pointer border-b last:border-0 transition-colors"
                                        onClick={() => {
                                            if (editMode) {
                                                setFormData({ ...formData, bien_id: b.id, bien_ids: [b.id] })
                                            } else {
                                                setFormData(prev => {
                                                    const nextIds = [...new Set([...(prev.bien_ids || []), b.id])]
                                                    return { ...prev, bien_id: nextIds[0] || '', bien_ids: nextIds }
                                                })
                                            }
                                            setSearchTermBien('')
                                            setShowBienDropdown(false)
                                        }}
                                    >
                                        <div className="flex justify-between items-start">
                                            <div className="flex-1">
                                                <div className="flex items-center gap-2 flex-wrap">
                                                    <span className="font-semibold text-sm">{b.tipo_equipo}</span>
                                                    <Badge appearance="outline" color="brand" size="small">
                                                        {b.codigo_patrimonial || 'S/C'}
                                                    </Badge>
                                                </div>
                                                <p className="text-xs text-gray-500 mt-1">
                                                    {b.marca} {b.modelo}
                                                </p>
                                                <div className="flex gap-3 mt-1 text-[10px] text-gray-400">
                                                    <span>🔢 Serie: {b.serie || 'N/A'}</span>
                                                    <span>🏷️ Código TI: {b.codigo_ti || 'N/A'}</span>
                                                </div>
                                            </div>
                                            <div className="text-right shrink-0 ml-2 flex flex-col items-end gap-1">
                                                {getEstadoBienBadge(b.estado)}
                                                {getCondicionBadge(b.condicion)}
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}

                        {showBienDropdown && localBienesFiltrados.length === 0 && searchTermBien && (
                            <div className="absolute z-10 w-full mt-1 bg-white border rounded-lg shadow-sm p-4 text-center text-gray-500 text-sm">
                                No se encontraron bienes con: "{searchTermBien}"
                            </div>
                        )}

                        {selectedBienIds.length > 0 && !showBienDropdown && (
                            <div className="mt-3 space-y-2">
                                <div className="text-xs font-semibold text-blue-800">
                                    {selectedBienIds.length} bien(es) seleccionado(s) para una misma acta
                                </div>
                                {selectedBienIds.map((id, index) => {
                                    const bien = mergedBienes.find(item => item.id === id)
                                    if (!bien) return null
                                    return (
                                        <div key={id} className="flex items-start justify-between gap-3 p-3 bg-blue-50/30 rounded-xl border border-blue-100">
                                            <div className="min-w-0">
                                                <div className="flex items-center gap-2 flex-wrap">
                                                    <span className="text-xs font-semibold text-blue-800">Bien {index + 1}</span>
                                                    <Badge appearance="filled" color="brand" size="small">
                                                        {bien.codigo_patrimonial || 'S/C'}
                                                    </Badge>
                                                    {getCondicionBadge(bien.condicion)}
                                                </div>
                                                <p className="text-sm font-semibold text-gray-800 mt-1">{bien.tipo_equipo}</p>
                                                <p className="text-xs text-gray-600">{bien.marca} {bien.modelo}</p>
                                                <p className="text-[10px] text-gray-400 mt-1">Serie: {bien.serie || 'N/A'}</p>
                                            </div>
                                            {!esCierreEdit && (
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setFormData(prev => {
                                                            const nextIds = editMode
                                                                ? []
                                                                : (prev.bien_ids || []).filter(selectedId => selectedId !== id)
                                                            return { ...prev, bien_id: nextIds[0] || '', bien_ids: nextIds }
                                                        })
                                                    }}
                                                    className="shrink-0 text-xs text-red-500 hover:text-red-700 underline"
                                                >
                                                    Quitar
                                                </button>
                                            )}
                                        </div>
                                    )
                                })}
                            </div>
                        )}
                    </div>
                </Field>

                <div className="grid grid-cols-2 gap-4">
                    <div style={{ minWidth: 0 }}>
                        <Field label="Entregado por" required={!editMode && !esDevueltoOBaja}>
                            <Dropdown
                                size="small"
                                value={(() => {
                                    if (!formData.persona_origen_id) return ''
                                    const p = mergedPersonas.find(x => x.id === formData.persona_origen_id)
                                    return p ? `👤 ${p.apellidos}, ${p.nombres}` : ''
                                })()}
                                selectedOptions={formData.persona_origen_id ? [formData.persona_origen_id] : []}
                                onOptionSelect={(_, data) => handleInputChange({ target: { name: 'persona_origen_id', value: data.optionValue } })}
                                onOpenChange={(_, data) => { if (data.open) fetchLocalPersonas() }}
                                placeholder="-- Seleccionar --"
                            >
                                {(() => {
                                    const areaInformatica = areas.find(a => a.nombre?.toLowerCase() === 'informática')
                                    const filtradas = areaInformatica
                                        ? mergedPersonas.filter(p => p.area_id === areaInformatica.id)
                                        : mergedPersonas
                                    return filtradas.map(p => (
                                        <Option key={p.id} value={p.id}>
                                            👤 {p.apellidos}, {p.nombres} - {p.cargo || 'Personal'}
                                        </Option>
                                    ))
                                })()}
                            </Dropdown>
                        </Field>
                    </div>
                    <div style={{ minWidth: 0 }}>
                        <Field label="Servidor Público Responsable" required={!esDevueltoOBaja}>
                            <Dropdown
                                size="small"
                                value={(() => {
                                    if (!formData.persona_id) return ''
                                    const p = mergedPersonas.find(x => x.id === formData.persona_id)
                                    return p ? `👤 ${p.apellidos}, ${p.nombres}` : ''
                                })()}
                                selectedOptions={formData.persona_id ? [formData.persona_id] : []}
                                onOptionSelect={(_, data) => handlePersonaChange({ target: { name: 'persona_id', value: data.optionValue } })}
                                onOpenChange={(_, data) => { if (data.open) fetchLocalPersonas() }}
                                placeholder={esCierreEdit ? (formData.estado_asignacion === 'Devuelto' ? "Sin responsable (asignación devuelta)" : formData.estado_asignacion === 'Trasladado' ? "Nuevo responsable (traslado)" : "Sin responsable (asignación en baja)") : "-- Seleccionar Responsable --"}
                                disabled={esCierreEdit}
                            >
                                {mergedPersonas.map(p => (
                                    <Option key={p.id} value={p.id}>
                                        👤 {p.apellidos}, {p.nombres} - {p.cargo || 'Personal'}
                                    </Option>
                                ))}
                            </Dropdown>
                        </Field>
                    </div>
                </div>

                {infoResponsable && (
                    <div className="bg-blue-50/30 rounded-xl p-3 border border-blue-100">
                        <div className="flex items-center gap-2 mb-2">
                            <PersonRegular className="text-blue-600 text-sm" />
                            <span className="text-xs font-semibold text-blue-800">Información del Responsable</span>
                        </div>
                        <div className="grid grid-cols-2 gap-3 text-sm">
                            <div>
                                <p className="text-[10px] text-gray-500">Nombre completo</p>
                                <p className="font-medium text-gray-800">{infoResponsable.nombres}</p>
                            </div>
                            <div>
                                <p className="text-[10px] text-gray-500">DNI</p>
                                <p className="font-mono font-medium">{infoResponsable.dni}</p>
                            </div>
                            <div>
                                <p className="text-[10px] text-gray-500">Cargo</p>
                                <p className="font-medium">{infoResponsable.cargo}</p>
                            </div>
                            <div>
                                <p className="text-[10px] text-gray-500">Contacto</p>
                                <p className="text-xs">{infoResponsable.email} | {infoResponsable.telefono}</p>
                            </div>
                        </div>
                    </div>
                )}

                {!esCierreEdit && (
                    <Field
                        label="Usuario efectivo (opcional)"
                        hint="Usuario distinto del responsable institucional. Se aplicará a todos los bienes de este lote; luego puedes editar cada asignación por separado."
                    >
                        <Input
                            size="small"
                            name="usuario_efectivo"
                            value={formData.usuario_efectivo || ''}
                            onChange={handleInputChange}
                            placeholder="Ej. Nombre del locador o usuario del equipo"
                            maxLength={150}
                        />
                    </Field>
                )}

                <div className="grid grid-cols-2 gap-4">
                    <Field label="Piso / Nivel">
                        <Dropdown
                            size="small"
                            value={(() => {
                                if (!selectedPiso) return ''
                                const p = mergedPisos.find(x => x.id === selectedPiso)
                                return p ? `🏢 ${p.nombre || `Piso ${p.numero}`}` : ''
                            })()}
                            selectedOptions={selectedPiso ? [selectedPiso] : []}
                            onOptionSelect={(_, data) => {
                                setSelectedPiso(data.optionValue)
                                handleInputChange({ target: { name: 'ambiente_id', value: '' } })
                            }}
                            onOpenChange={(_, data) => { if (data.open) fetchLocalPisos() }}
                            placeholder={esCierreEdit ? "Ubicación actual (no editable)" : "-- Todos los pisos --"}
                            disabled={esCierreEdit}
                        >
                            {mergedPisos.map(p => (
                                <Option key={p.id} value={p.id}>
                                    🏢 {p.nombre || `Piso ${p.numero}`}
                                </Option>
                            ))}
                        </Dropdown>
                    </Field>

                    <Field label="Ambiente / Oficina">
                        <Dropdown
                            size="small"
                            value={(() => {
                                if (!formData.ambiente_id) return ''
                                const a = mergedAmbientes.find(x => x.id === formData.ambiente_id)
                                return a ? `📍 ${a.nombre} (${a.codigo})` : ''
                            })()}
                            selectedOptions={formData.ambiente_id ? [formData.ambiente_id] : []}
                            onOptionSelect={(_, data) => handleAmbienteChange({ target: { name: 'ambiente_id', value: data.optionValue } })}
                            onOpenChange={(_, data) => { if (data.open) fetchLocalAmbientes() }}
                            placeholder={esCierreEdit ? "Ubicación actual (no editable)" : "-- Seleccionar Ambiente --"}
                            disabled={esCierreEdit}
                        >
                            {(selectedPiso ? ambientesLocalFiltrados : mergedAmbientes).map(a => (
                                <Option key={a.id} value={a.id}>
                                    📍 {a.nombre} ({a.codigo})
                                </Option>
                            ))}
                        </Dropdown>
                    </Field>
                </div>

                {infoAmbiente && (
                    <div className="bg-green-50/30 rounded-xl p-3 border border-green-100">
                        <div className="flex items-center gap-2 mb-2">
                            <BuildingRegular className="text-green-600 text-sm" />
                            <span className="text-xs font-semibold text-green-800">Información de la Ubicación</span>
                        </div>
                        <div className="grid grid-cols-2 gap-3 text-sm">
                            <div>
                                <p className="text-[10px] text-gray-500">Ambiente</p>
                                <p className="font-medium text-gray-800">{infoAmbiente.nombre}</p>
                            </div>
                            <div>
                                <p className="text-[10px] text-gray-500">Código</p>
                                <p className="font-mono font-medium">{infoAmbiente.codigo}</p>
                            </div>
                            <div>
                                <p className="text-[10px] text-gray-500">Ubicación</p>
                                <p className="font-medium">{infoAmbiente.piso}</p>
                            </div>
                            {infoAmbiente.area && (
                                <div>
                                    <p className="text-[10px] text-gray-500">Área</p>
                                    <p className="font-medium text-blue-700">{infoAmbiente.area}</p>
                                </div>
                            )}
                            <div>
                                <p className="text-[10px] text-gray-500">Bienes ocupados</p>
                                <p className={`font-medium ${infoAmbiente.bienesOcupados > 0 ? 'text-amber-600' : 'text-green-600'}`}>
                                    {infoAmbiente.bienesOcupados} equipos
                                </p>
                            </div>
                        </div>
                        {infoAmbiente.bienesOcupados > 0 && (
                            <div className="mt-2 pt-2 border-t border-green-100 text-[11px] text-amber-600 flex items-center gap-1">
                                <WarningRegular className="text-amber-500 text-xs" />
                                ⚠️ Este ambiente ya tiene {infoAmbiente.bienesOcupados} bienes asignados
                            </div>
                        )}
                    </div>
                )}

                {!esCierreEdit && (
                    <Field label="Detalle de ubicación">
                        <Input
                            size="small"
                            name="ubicacion_detalle"
                            value={formData.ubicacion_detalle}
                            onChange={handleInputChange}
                            placeholder="Ej. Oficina 205, escritorio 3, ala norte..."
                            maxLength={500}
                        />
                    </Field>
                )}

                <Field label={formData.estado_asignacion === 'Devuelto' ? 'Fecha de Devolución' : formData.estado_asignacion === 'Trasladado' ? 'Fecha de Traslado' : formData.estado_asignacion === 'Baja' ? 'Fecha de Baja' : 'Fecha de Asignación'}>
                    <Input
                        size="small"
                        type="date"
                        name="fecha_asignacion"
                        value={formData.fecha_asignacion}
                        onChange={handleInputChange}
                    />
                </Field>

                {!esCierreEdit && (
                    <Field label="Documento de referencia">
                        <Input
                            size="small"
                            name="documento_referencia"
                            value={formData.documento_referencia}
                            onChange={handleInputChange}
                            placeholder="Ej. Memorando N° 001-2025, Resolución Directoral..."
                            maxLength={200}
                        />
                    </Field>
                )}

                <Field label="Motivo de asignación">
                    <Dropdown
                        size="small"
                        value={formData.motivo || ''}
                        selectedOptions={formData.motivo ? [formData.motivo] : []}
                        onOptionSelect={(_, data) => handleInputChange({ target: { name: 'motivo', value: data.optionValue } })}
                        placeholder="-- Seleccionar motivo --"
                    >
                        <Option value="Asignación por cargo">👔 Asignación por cargo</Option>
                        <Option value="Nueva contratación">🆕 Nueva contratación</Option>
                        <Option value="Reemplazo de equipo">🔄 Reemplazo de equipo</Option>
                        <Option value="Asignación temporal">⏱️ Asignación temporal</Option>
                        <Option value="Inventario inicial">📋 Inventario inicial</Option>
                        <Option value="Otro">📝 Otro</Option>
                    </Dropdown>
                </Field>

                <Field label="Observaciones">
                    <Textarea
                        size="small"
                        name="observaciones"
                        value={formData.observaciones}
                        onChange={handleInputChange}
                        placeholder="Ej. Bien asignado para uso administrativo, incluye cargador y funda..."
                        maxLength={1000}
                    />
                </Field>

                {selectedBienIds.length > 0 && formData.persona_id && (
                    <div className="bg-blue-50/20 rounded-xl p-4 mt-2">
                        <p className="text-sm font-semibold text-gray-700 mb-2 flex items-center gap-2">
                            <CheckmarkCircleRegular className="text-green-600" />
                            Resumen de la asignación y acta
                        </p>
                        <div className="grid grid-cols-2 gap-2 text-xs text-gray-600">
                            <div className="flex items-center gap-1">🔹 <span className="font-medium">Bienes:</span> {selectedBienIds.length}</div>
                            <div className="flex items-center gap-1">🔹 <span className="font-medium">Códigos:</span> {selectedBienIds.map(id => mergedBienes.find(b => b.id === id)?.codigo_patrimonial || 'N/A').join(', ')}</div>
                            <div className="flex items-center gap-1">🔹 <span className="font-medium">Responsable:</span> {mergedPersonas.find(p => p.id === formData.persona_id)?.apellidos}</div>
                            <div className="flex items-center gap-1">🔹 <span className="font-medium">Ubicación:</span> {mergedAmbientes.find(a => a.id === formData.ambiente_id)?.nombre || 'Pendiente'}</div>
                            <div className="flex items-center gap-1 col-span-2">🔹 <span className="font-medium">Fecha:</span> {formData.fecha_asignacion}</div>
                        </div>
                    </div>
                )}
            </DrawerBody>

            <DrawerFooter className="border-t border-gray-100 pt-4 pb-4 flex justify-end gap-3">
                <Button size="small" appearance="secondary" onClick={requestCloseDrawer}>
                    Cancelar
                </Button>
                {editMode && formData.estado_asignacion === 'Devuelto' && onRegenerarActaDevolucion && (
                    <Button size="small" appearance="secondary" icon={<DocumentArrowLeftRegular />} onClick={onRegenerarActaDevolucion} disabled={submitting}>
                        Regenerar Acta
                    </Button>
                )}
                <Button size="small" appearance="primary" icon={<CheckmarkCircleRegular />} onClick={handleSubmit} disabled={submitting}>
                    {submitting ? 'Guardando...' : (editMode ? (esDevueltoOBaja ? 'Guardar Cambios' : 'Actualizar Asignación') : 'Confirmar Asignación')}
                </Button>
            </DrawerFooter>
        </Drawer>
    )
}
