import { useState, useEffect } from 'react'
import { limpiarCodigoOC } from '../../lib/ordenCompra'
import { CartRegular, DismissRegular, EditRegular, DeleteRegular, MoreHorizontalRegular, SaveRegular, BoxRegular } from '@fluentui/react-icons'
import { supabase } from '../../lib/supabaseClient'
import {
    Button,
    Badge,
    Table,
    TableHeader,
    TableRow,
    TableHeaderCell,
    TableBody,
    TableCell,
    Field,
    Input,
    Drawer,
    DrawerBody,
    DrawerHeader,
    DrawerHeaderTitle,
    Tooltip,
    Select,
    Menu,
    MenuTrigger,
    MenuPopover,
    MenuList,
    MenuItem
} from '@fluentui/react-components'

const formatearFechaCompra = (fecha) => {
    if (!fecha) return 'Sin fecha'
    const date = new Date(`${fecha}T00:00:00`)
    if (Number.isNaN(date.getTime())) return fecha
    return date.toLocaleDateString('es-PE')
}

const DetalleOCDrawer = ({ open, onClose, compra, toners, onEditToner, onDeleteToner, onAgregarMas, onBatchUpdate, onEliminarOC }) => {
    const [batchEdit, setBatchEdit] = useState({ detalleId: null, open: false })
    const [batchForm, setBatchForm] = useState({
        lote: '', ubicacion: '', fecha_vencimiento: '', rendimiento: ''
    })
    const [ocEditOpen, setOcEditOpen] = useState(false)
    const [ocForm, setOcForm] = useState({
        fecha_compra: '', proveedor: '', observaciones: ''
    })
    const [ambientes, setAmbientes] = useState([])
    const [asignacionesMap, setAsignacionesMap] = useState({})
    const [saving, setSaving] = useState(false)
    const [savingOC, setSavingOC] = useState(false)

    useEffect(() => {
        if (open) {
            const tonerIds = (toners || []).flatMap(d => (d.toners || []).map(t => t.id))
            Promise.all([
                supabase.from('ambientes').select('*').order('nombre'),
                supabase.from('asignacion_toners')
                    .select('toner_id, numero_acta, persona:personas!asignacion_toners_persona_id_fkey(*), impresora:bienes!asignacion_toners_impresora_id_fkey(*)')
                    .in('toner_id', tonerIds)
                    .order('fecha_asignacion', { ascending: true })
            ]).then(([amb, asig]) => {
                if (amb.error) console.error('[DetalleOCDrawer] ambientes:', amb.error)
                setAmbientes(amb.data || [])
                if (asig.error) {
                    console.error('[DetalleOCDrawer] asignaciones:', asig.error)
                    return
                }
                const map = {}
                ;(asig.data || []).forEach(a => {
                    const imp = a.impresora
                    map[a.toner_id] = {
                        acta: a.numero_acta,
                        persona: a.persona ? `${a.persona.nombres} ${a.persona.apellidos}` : '—',
                        impresora: imp ? `${imp.marca} ${imp.modelo}${imp.serie ? ` (${imp.serie})` : ''}` : null
                    }
                })
                setAsignacionesMap(map)
            })
        }
    }, [open, toners])

    const handleClose = () => {
        setOcEditOpen(false)
        setBatchEdit({ detalleId: null, open: false })
        onClose()
    }

    const openOCEdit = () => {
        setOcForm({
            fecha_compra: compra?.fecha_compra || '',
            proveedor: compra?.proveedor || '',
            observaciones: compra?.observaciones || ''
        })
        setOcEditOpen(true)
    }

    const handleOCSave = async () => {
        const compraUpdates = {}
        const fechaOriginal = compra?.fecha_compra || ''
        if (ocForm.fecha_compra && ocForm.fecha_compra !== fechaOriginal) {
            compraUpdates.fecha_compra = ocForm.fecha_compra
        }
        const proveedorOriginal = String(compra?.proveedor ?? '').trim()
        const proveedorNuevo = String(ocForm.proveedor ?? '').trim()
        if (proveedorNuevo !== proveedorOriginal) {
            compraUpdates.proveedor = proveedorNuevo || null
        }
        const observacionesOriginal = String(compra?.observaciones ?? '').trim()
        const observacionesNuevas = String(ocForm.observaciones ?? '').trim()
        if (observacionesNuevas !== observacionesOriginal) {
            compraUpdates.observaciones = observacionesNuevas || null
        }

        if (Object.keys(compraUpdates).length === 0) {
            setOcEditOpen(false)
            return
        }

        setSavingOC(true)
        try {
            const { error } = await supabase
                .from('compras_toners')
                .update(compraUpdates)
                .eq('id', compra?.id)
            if (error) throw error

            if (onBatchUpdate) await onBatchUpdate()
            setOcEditOpen(false)
        } catch (error) {
            console.error('Error al actualizar datos de la O/C:', error.message)
        } finally {
            setSavingOC(false)
        }
    }

    const openBatchEdit = (detalle) => {
        setBatchForm({
            lote: '', ubicacion: '', fecha_vencimiento: '', rendimiento: ''
        })
        setBatchEdit({ detalleId: detalle.id, open: true })
    }

    const handleBatchSave = async () => {
        const bienesUpdates = {}
        if (batchForm.lote !== '') bienesUpdates.lote = batchForm.lote
        if (batchForm.ubicacion !== '') bienesUpdates.ubicacion_almacen = batchForm.ubicacion
        if (batchForm.fecha_vencimiento !== '') bienesUpdates.fecha_vencimiento = batchForm.fecha_vencimiento
        if (batchForm.rendimiento !== '') bienesUpdates.rendimiento = Number(batchForm.rendimiento)

        if (Object.keys(bienesUpdates).length === 0) return

        setSaving(true)
        try {
            const { error } = await supabase
                .from('bienes')
                .update(bienesUpdates)
                .eq('compra_detalle_id', batchEdit.detalleId)
            if (error) throw error

            setBatchEdit({ detalleId: null, open: false })
            if (onBatchUpdate) onBatchUpdate()
        } catch (error) {
            console.error('Error al actualizar en lote:', error.message)
        } finally {
            setSaving(false)
        }
    }

    const proveedorOC = String(compra?.proveedor ?? '').trim()
    const observacionesOC = String(compra?.observaciones ?? '').trim()
    const fechaCompraOC = formatearFechaCompra(compra?.fecha_compra)
    const codigoOC = limpiarCodigoOC(compra?.orden_compra)

    return (
        <Drawer
            position="end"
            open={open}
            onOpenChange={(_, data) => {
                if (!data.open) handleClose()
            }}
            style={{ width: 'min(900px, 100vw)', maxWidth: '100vw' }}
        >
            <DrawerHeader className="!border-b !border-gray-200 !bg-white !px-4 !py-3 sm:!px-6">
                <DrawerHeaderTitle
                    className="min-w-0"
                    action={
                        <div className="flex shrink-0 items-center gap-1">
                            <Button
                                appearance="subtle"
                                icon={<CartRegular />}
                                size="small"
                                onClick={() => {
                                    if (compra) onAgregarMas(compra)
                                }}
                                className="whitespace-nowrap text-teal-700"
                            >
                                Agregar más
                            </Button>
                            <Menu>
                                <MenuTrigger disableButtonEnhancement>
                                    <Button
                                        appearance="subtle"
                                        aria-label="Más acciones"
                                        icon={<MoreHorizontalRegular />}
                                        size="small"
                                    />
                                </MenuTrigger>
                                <MenuPopover>
                                    <MenuList>
                                        <MenuItem
                                            icon={<DeleteRegular />}
                                            className="text-red-600"
                                            onClick={() => onEliminarOC(compra)}
                                        >
                                            Eliminar orden de compra
                                        </MenuItem>
                                    </MenuList>
                                </MenuPopover>
                            </Menu>
                            <Button
                                appearance="subtle"
                                aria-label="Cerrar"
                                icon={<DismissRegular />}
                                size="small"
                                onClick={handleClose}
                            />
                        </div>
                    }
                >
                    <div className="flex min-w-0 items-center gap-2">
                        <CartRegular className="shrink-0 text-xl text-teal-600" />
                        <span className="break-words text-base font-semibold text-slate-800 sm:text-lg">
                            Detalle de O/C {codigoOC || 's/código'}
                        </span>
                    </div>
                </DrawerHeaderTitle>
            </DrawerHeader>

            <DrawerBody className="space-y-6 overflow-x-hidden p-4 sm:p-6">
                <div className="rounded-lg border border-gray-200 bg-gray-50/60 p-4">
                    <div className="mb-3 flex items-start justify-between gap-3">
                        <div>
                            <p className="text-sm font-semibold text-gray-800">Datos de la Orden de Compra</p>
                            <p className="text-[11px] text-gray-500">Estos datos se aplican a toda la O/C.</p>
                        </div>
                        {!ocEditOpen && (
                            <Button
                                appearance="subtle"
                                size="small"
                                icon={<EditRegular />}
                                onClick={openOCEdit}
                                className="shrink-0 text-gray-600"
                            >
                                Editar
                            </Button>
                        )}
                    </div>

                    {ocEditOpen ? (
                        <div className="space-y-3">
                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                <Field label="Fecha de compra" className="min-w-0">
                                    <Input
                                        type="date"
                                        className="w-full min-w-0"
                                        value={ocForm.fecha_compra}
                                        onChange={(e) => setOcForm(p => ({ ...p, fecha_compra: e.target.value }))}
                                    />
                                </Field>
                                <Field label="Proveedor" className="min-w-0">
                                    <Input
                                        className="w-full min-w-0"
                                        value={ocForm.proveedor}
                                        onChange={(e) => setOcForm(p => ({ ...p, proveedor: e.target.value }))}
                                        placeholder="Nombre del proveedor"
                                    />
                                </Field>
                            </div>
                            <Field label="Observaciones" className="min-w-0">
                                <Input
                                    className="w-full min-w-0"
                                    value={ocForm.observaciones}
                                    onChange={(e) => setOcForm(p => ({ ...p, observaciones: e.target.value }))}
                                    placeholder="Nota complementaria de la O/C (opcional)"
                                />
                            </Field>
                            <p className="text-[11px] text-gray-500">
                                Proveedor es el dato principal de la O/C; Observaciones es una nota complementaria.
                            </p>
                            <div className="flex flex-col-reverse items-stretch gap-2 border-t border-gray-200 pt-3 sm:flex-row sm:items-center sm:justify-end">
                                <Button
                                    appearance="subtle"
                                    size="small"
                                    onClick={() => setOcEditOpen(false)}
                                    disabled={savingOC}
                                >
                                    Cancelar
                                </Button>
                                <Button
                                    appearance="primary"
                                    size="small"
                                    icon={<SaveRegular />}
                                    onClick={handleOCSave}
                                    disabled={savingOC}
                                >
                                    {savingOC ? 'Guardando...' : 'Guardar cambios'}
                                </Button>
                            </div>
                        </div>
                    ) : (
                        <>
                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                <div>
                                    <p className="text-[11px] font-medium uppercase tracking-wide text-gray-400">
                                        Proveedor
                                    </p>
                                    <p className="mt-1 break-words text-sm font-medium text-gray-900">
                                        {proveedorOC || (
                                            <span className="font-normal text-gray-400">Sin proveedor registrado</span>
                                        )}
                                    </p>
                                </div>
                                <div>
                                    <p className="text-[11px] font-medium uppercase tracking-wide text-gray-400">
                                        Fecha de compra
                                    </p>
                                    <p className="mt-1 text-sm text-gray-700">{fechaCompraOC}</p>
                                </div>
                            </div>
                            <div className="mt-4 border-t border-gray-200 pt-3">
                                <p className="text-[11px] font-medium uppercase tracking-wide text-gray-400">
                                    Observaciones
                                </p>
                                <p className="mt-1 whitespace-pre-wrap break-words text-sm text-gray-600">
                                    {observacionesOC || (
                                        <span className="text-gray-400">Sin observaciones</span>
                                    )}
                                </p>
                            </div>
                        </>
                    )}
                </div>

                {toners.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-12 text-gray-400">
                        <BoxRegular className="mb-2" style={{ fontSize: 32 }} />
                        <p className="text-sm">No se encontraron consumibles individuales</p>
                    </div>
                ) : (
                    toners.map((detalle) => {
                        const totalGrupo = (detalle.toners || []).length
                        const tipoDetalle = detalle.toners?.[0]?.tipo_equipo || detalle.tipo_equipo || ''
                        const nombreConsumible = [detalle.marca, detalle.modelo, detalle.color_toner]
                            .filter(Boolean)
                            .join(' · ')

                        return (
                        <div key={detalle.id}>
                            <div className="mb-2 flex flex-wrap items-center gap-2">
                                <Badge appearance="filled" color="brand" size="small">
                                    {detalle.marca} {detalle.modelo}
                                </Badge>
                                {detalle.color_toner && (
                                    <span className="text-xs uppercase text-gray-400">{detalle.color_toner}</span>
                                )}
                                {tipoDetalle && tipoDetalle !== 'Tóner' && (
                                    <Badge appearance="tint" color="warning" size="small">
                                        {tipoDetalle === 'Contenedor de Tóner (Residuo)' ? 'Contenedor' : tipoDetalle}
                                    </Badge>
                                )}
                                <span className="ml-auto text-xs text-gray-500">
                                    {detalle.cantidad_recibida} unidades
                                </span>
                                <Button
                                    appearance="subtle"
                                    icon={<EditRegular />}
                                    size="small"
                                    onClick={() => openBatchEdit(detalle)}
                                    disabled={totalGrupo === 0}
                                    className="text-gray-600"
                                >
                                    Editar en lote
                                </Button>
                            </div>

                            {/* Edición en lote del consumible seleccionado */}
                            {batchEdit.open && batchEdit.detalleId === detalle.id && (
                                <div className="mb-3 space-y-3 rounded-lg border border-gray-200 bg-gray-50/60 p-4">
                                    <div>
                                        <p className="flex items-center gap-1.5 text-sm font-semibold text-gray-800">
                                            <EditRegular className="text-sm text-gray-500" />
                                            Edición en lote del consumible
                                        </p>
                                        <p className="mt-0.5 text-xs font-medium text-gray-600">
                                            {nombreConsumible}
                                        </p>
                                        <p className="mt-1 text-[11px] text-gray-500">
                                            {totalGrupo > 0
                                                ? `Se aplicarán los cambios a ${totalGrupo} consumible${totalGrupo === 1 ? '' : 's'} de este grupo. Los campos vacíos no se modifican.`
                                                : 'Este grupo no tiene consumibles individuales para actualizar.'}
                                        </p>
                                    </div>

                                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                                        <Field label="Lote" className="min-w-0">
                                            <Input
                                                className="w-full min-w-0"
                                                value={batchForm.lote}
                                                onChange={(e) => setBatchForm(p => ({ ...p, lote: e.target.value }))}
                                                placeholder="Nuevo lote"
                                            />
                                        </Field>
                                        <Field label="Ubicación" className="min-w-0">
                                            <Select
                                                className="w-full min-w-0"
                                                value={batchForm.ubicacion}
                                                onChange={(e, data) => setBatchForm(p => ({ ...p, ubicacion: data.value }))}
                                            >
                                                <option value="">-- Sin cambio --</option>
                                                {ambientes.map(a => (
                                                    <option key={a.id} value={a.nombre}>{a.nombre}</option>
                                                ))}
                                            </Select>
                                        </Field>
                                        <Field label="Fecha de vencimiento" className="min-w-0">
                                            <Input
                                                type="date"
                                                className="w-full min-w-0"
                                                value={batchForm.fecha_vencimiento}
                                                onChange={(e) => setBatchForm(p => ({ ...p, fecha_vencimiento: e.target.value }))}
                                            />
                                        </Field>
                                        <Field label="Rendimiento" className="min-w-0">
                                            <Input
                                                type="number"
                                                min={0}
                                                className="w-full min-w-0"
                                                value={batchForm.rendimiento}
                                                onChange={(e) => setBatchForm(p => ({ ...p, rendimiento: e.target.value }))}
                                                placeholder="páginas"
                                            />
                                        </Field>
                                    </div>
                                    <div className="flex flex-col-reverse items-stretch gap-2 border-t border-gray-200 pt-3 sm:flex-row sm:items-center sm:justify-end">
                                        <Button
                                            appearance="subtle"
                                            size="small"
                                            onClick={() => setBatchEdit({ detalleId: null, open: false })}
                                            disabled={saving}
                                        >
                                            Cancelar
                                        </Button>
                                        <Button
                                            appearance="primary"
                                            icon={<SaveRegular />}
                                            size="small"
                                            onClick={handleBatchSave}
                                            disabled={saving || totalGrupo === 0}
                                        >
                                            {saving ? 'Guardando...' : 'Aplicar cambios'}
                                        </Button>
                                    </div>
                                </div>
                            )}

                            <div className="mb-6 overflow-x-auto">
                            <Table className="w-full min-w-[760px]">
                                <TableHeader>
                                    <TableRow>
                                        <TableHeaderCell>Tipo</TableHeaderCell>
                                        <TableHeaderCell>Serie</TableHeaderCell>
                                        <TableHeaderCell>Lote</TableHeaderCell>
                                        <TableHeaderCell>Fecha Venc.</TableHeaderCell>
                                        <TableHeaderCell>Estado</TableHeaderCell>
                                        <TableHeaderCell>Asignado a</TableHeaderCell>
                                        <TableHeaderCell>Ubicación</TableHeaderCell>
                                        <TableHeaderCell>Acciones</TableHeaderCell>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {(detalle.toners || []).length === 0 ? (
                                        <TableRow>
                                            <TableCell colSpan={8} className="text-center py-6 text-gray-400">
                                                No se encontraron consumibles individuales
                                            </TableCell>
                                        </TableRow>
                                    ) : (
                                        (detalle.toners || []).map((toner) => (
                                            <TableRow key={toner.id} className="hover:bg-gray-50 transition-colors">
                                                <TableCell className="text-xs">
                                                    {toner.tipo_equipo === 'Contenedor de Tóner (Residuo)' ? (
                                                        <Badge appearance="tint" color="warning" size="small">Contenedor</Badge>
                                                    ) : toner.tipo_equipo === 'Cartucho' ? (
                                                        <Badge appearance="tint" color="brand" size="small">Cartucho</Badge>
                                                    ) : (
                                                        <span className="text-gray-400">Tóner</span>
                                                    )}
                                                </TableCell>
                                                <TableCell className="font-mono text-xs">
                                                    {toner.serie || '—'}
                                                </TableCell>
                                                <TableCell className={`font-mono text-xs ${batchEdit.detalleId === detalle.id && batchForm.lote ? 'bg-yellow-50' : ''}`}>
                                                    {toner.lote || '—'}
                                                </TableCell>
                                                <TableCell className="text-xs">
                                                    {toner.fecha_vencimiento || '—'}
                                                </TableCell>
                                                <TableCell>
                                                    <Badge appearance="filled" color={
                                                        toner.estado === 'Disponible' || toner.estado === 'Activo'
                                                            ? 'success'
                                                            : toner.estado === 'Asignado'
                                                                ? 'warning'
                                                                : toner.estado === 'Agotado'
                                                                    ? 'danger'
                                                                    : 'seafoam'
                                                    }>
                                                        {toner.estado}
                                                    </Badge>
                                                </TableCell>
                                                <TableCell className="text-xs">
                                                    {toner.estado === 'Asignado' && asignacionesMap[toner.id] ? (
                                                        <Tooltip content={`Acta: ${asignacionesMap[toner.id].acta}${asignacionesMap[toner.id].impresora ? ` · Impresora: ${asignacionesMap[toner.id].impresora}` : ''}`} relationship="label">
                                                            <span className="text-amber-700 font-medium cursor-default">
                                                                {asignacionesMap[toner.id].persona}
                                                            </span>
                                                        </Tooltip>
                                                    ) : (
                                                        <span className="text-gray-400">—</span>
                                                    )}
                                                </TableCell>
                                                <TableCell className="text-xs">
                                                    {toner.ubicacion_almacen || '—'}
                                                </TableCell>
                                                <TableCell>
                                                    <div className="flex gap-1">
                                                        <Tooltip content="Editar tóner" relationship="label">
                                                            <Button
                                                                appearance="subtle"
                                                                icon={<EditRegular />}
                                                                onClick={() => {
                                                                    handleClose()
                                                                    onEditToner(toner)
                                                                }}
                                                                size="small"
                                                            />
                                                        </Tooltip>
                                                        <Tooltip content="Eliminar tóner" relationship="label">
                                                            <Button
                                                                appearance="subtle"
                                                                icon={<DeleteRegular />}
                                                                onClick={() => onDeleteToner(toner)}
                                                                size="small"
                                                                className="text-red-500 hover:text-red-700"
                                                            />
                                                        </Tooltip>
                                                    </div>
                                                </TableCell>
                                            </TableRow>
                                        ))
                                    )}
                                </TableBody>
                            </Table>
                            </div>
                        </div>
                        )
                    }))}
            </DrawerBody>
        </Drawer>
    )
}

export default DetalleOCDrawer
