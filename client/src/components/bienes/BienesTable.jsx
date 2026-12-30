import {
    CameraRegular,
    EditRegular,
    DeleteRegular,
    DocumentRegular,
    LaptopRegular,
    PrintRegular,
    TvRegular,
    PhoneTabletRegular,
    DesktopKeyboardRegular,
    ProjectionScreenRegular,
    PlugConnectedRegular
} from '@fluentui/react-icons'
import {
    Table,
    TableHeader,
    TableRow,
    TableHeaderCell,
    TableBody,
    TableCell,
    Tooltip,
    Button,
    Checkbox
} from '@fluentui/react-components'

const condicionBadge = (condicion) => {
    const map = {
        Bueno: 'bg-green-100 text-green-800',
        Regular: 'bg-amber-100 text-amber-800',
        Chatarra: 'bg-gray-200 text-gray-700'
    }
    return `px-2 py-0.5 rounded-full text-xs font-medium ${map[condicion] || 'bg-rose-100 text-rose-800'}`
}

const estadoBadge = (estado) => {
    const map = {
        Activo: 'bg-emerald-50 text-emerald-700',
        Disponible: 'bg-emerald-50 text-emerald-700',
        Inactivo: 'bg-gray-200 text-gray-800'
    }
    return `px-2 py-0.5 rounded-full text-xs font-medium ${map[estado] || 'bg-gray-100 text-gray-500'}`
}

const tipoIcono = (tipo) => {
    const map = {
        Laptop: <LaptopRegular className="text-blue-500" />,
        Impresora: <PrintRegular className="text-purple-500" />,
        Monitor: <TvRegular className="text-green-500" />,
        Cámara: <CameraRegular className="text-teal-500" />,
        Tablet: <PhoneTabletRegular className="text-black" />,
        Desktop: <DesktopKeyboardRegular className="text-orange-500" />,
        Proyector: <ProjectionScreenRegular className="text-green-500" />,
        Estabilizador: <PlugConnectedRegular className="text-amber-600" />
    }
    return map[tipo] || null
}

const TIPOS_CON_TONER = ['Impresora', 'Multifuncional']

const textoPersona = (persona) => persona
    ? [persona.apellidos, persona.nombres].filter(Boolean).join(', ')
    : ''

const textoPiso = (piso) => piso
    ? (piso.nombre || (piso.numero != null ? `Piso ${piso.numero}` : ''))
    : ''

const AsignacionCelda = ({ situacion }) => {
    if (!situacion) {
        return <span className="text-xs text-gray-300">—</span>
    }
    const asignacion = situacion.asignacion
    if (!asignacion) {
        return <span className="text-xs text-gray-400">Sin asignar</span>
    }
    const persona = textoPersona(asignacion.persona)
    const ambiente = [
        asignacion.ambiente?.nombre,
        textoPiso(asignacion.ambiente?.piso)
    ].filter(Boolean).join(' · ')
    return (
        <div className="flex flex-col min-w-0 max-w-[220px]" title={[persona, ambiente].filter(Boolean).join(' · ') || undefined}>
            <span className="text-xs font-medium text-gray-700 truncate">{persona || '—'}</span>
            {ambiente && <span className="text-[11px] text-gray-400 truncate">{ambiente}</span>}
        </div>
    )
}

const TonerCelda = ({ bien, situacion }) => {
    if (!situacion) {
        return <span className="text-xs text-gray-300">—</span>
    }
    if (!TIPOS_CON_TONER.includes(bien.tipo_equipo)) {
        return <span className="text-xs text-gray-400">No aplica</span>
    }
    const toner = situacion.toner
    if (!toner) {
        return (
            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-gray-100 text-gray-500">
                Sin tóner
            </span>
        )
    }
    if (!toner.toner) {
        return (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-green-100 text-green-800 w-fit">
                <span className="w-1.5 h-1.5 rounded-full bg-green-500 shrink-0" />
                Con tóner
            </span>
        )
    }
    const datosToner = toner.toner
    const nombre = [datosToner.marca, datosToner.modelo].filter(Boolean).join(' ') || 'Tóner'
    const detalle = [nombre, datosToner.color_toner].filter(Boolean).join(' · ')
    const titulo = [
        detalle,
        datosToner.serie ? `Serie: ${datosToner.serie}` : null,
        toner.numero_acta ? `Acta: ${toner.numero_acta}` : null,
        toner.fecha_asignacion ? `Instalado: ${toner.fecha_asignacion}` : null
    ].filter(Boolean).join(' · ')
    return (
        <div className="flex flex-col gap-0.5 min-w-0 max-w-[200px]" title={titulo}>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-green-100 text-green-800 w-fit">
                <span className="w-1.5 h-1.5 rounded-full bg-green-500 shrink-0" />
                Con tóner
            </span>
            <span className="text-[11px] text-gray-400 truncate">{detalle}</span>
        </div>
    )
}

const BienesTable = ({
    filteredBienes,
    paginatedData,
    selectedIds,
    toggleSelect,
    toggleSelectAll,
    handleEdit,
    handleDelete,
    onDetailClick,
    mostrarTipo = true,
    mostrarSituacionImpresoras = false,
    situacionImpresoras = {},
    esEstabilizadores = false
}) => {
    const resumenEstabilizador = (bien) => {
        const partes = []
        if (bien.capacidad) partes.push(bien.capacidad)
        if (bien.numero_salidas !== null && bien.numero_salidas !== undefined && bien.numero_salidas !== '') {
            partes.push(`${bien.numero_salidas} ${Number(bien.numero_salidas) === 1 ? 'salida' : 'salidas'}`)
        }
        return partes.join(' · ')
    }
    return (
        <div className="overflow-x-auto">
            <Table className="w-full">
                <TableHeader className="sticky top-0 z-10 bg-white">
                    <TableRow>
                        <TableHeaderCell className="w-8">
                            <Checkbox
                                checked={filteredBienes.length === 0 ? false :
                                    selectedIds.size === filteredBienes.length ? true : 'mixed'}
                                onChange={toggleSelectAll}
                            />
                        </TableHeaderCell>
                        {mostrarTipo && (
                            <TableHeaderCell><span className="font-semibold">Tipo</span></TableHeaderCell>
                        )}
                        <TableHeaderCell><span className="font-semibold">Marca / Modelo</span></TableHeaderCell>
                        <TableHeaderCell className="hidden sm:table-cell"><span className="font-semibold">Código Patrimonial</span></TableHeaderCell>
                        <TableHeaderCell className="hidden sm:table-cell"><span className="font-semibold">Serie</span></TableHeaderCell>
                        {esEstabilizadores && (
                            <TableHeaderCell className="hidden md:table-cell"><span className="font-semibold">Capacidad / Salidas</span></TableHeaderCell>
                        )}
                        <TableHeaderCell className="hidden md:table-cell"><span className="font-semibold">Condición</span></TableHeaderCell>
                        <TableHeaderCell><span className="font-semibold">Estado</span></TableHeaderCell>
                        {mostrarSituacionImpresoras && (
                            <TableHeaderCell className="hidden md:table-cell"><span className="font-semibold">Asignado a</span></TableHeaderCell>
                        )}
                        {mostrarSituacionImpresoras && !esEstabilizadores && (
                            <TableHeaderCell className="hidden md:table-cell"><span className="font-semibold">Tóner</span></TableHeaderCell>
                        )}
                        <TableHeaderCell className="hidden md:table-cell"><span className="font-semibold">Código TI</span></TableHeaderCell>
                        <TableHeaderCell className="hidden sm:table-cell"><span className="font-semibold">O/C</span></TableHeaderCell>
                        <TableHeaderCell><span className="font-semibold">Acciones</span></TableHeaderCell>
                    </TableRow>
                </TableHeader>

                <TableBody>
                    {paginatedData.length === 0 ? (
                        <TableRow>
                            <TableCell colSpan={9 + (mostrarTipo ? 1 : 0) + (mostrarSituacionImpresoras ? 2 : 0)} className="text-center py-12 text-gray-500">
                                No se encontraron bienes registrados en esta categoría.
                            </TableCell>
                        </TableRow>
                    ) : (
                        paginatedData.map((bien) => (
                            <TableRow key={bien.id} className={`hover:bg-gray-50 transition-colors ${selectedIds.has(bien.id) ? 'bg-gray-100' : ''}`}>
                                <TableCell className="w-8">
                                    <Checkbox checked={selectedIds.has(bien.id)} onChange={() => toggleSelect(bien.id)} />
                                </TableCell>
                                {mostrarTipo && (
                                    <TableCell>
                                        <div className="flex items-center gap-2">
                                            {tipoIcono(bien.tipo_equipo)}
                                            <b>{bien.tipo_equipo === 'Impresora' ? 'Impresora de escritorio' : bien.tipo_equipo}</b>
                                        </div>
                                    </TableCell>
                                )}
                                <TableCell>
                                    <span className="text-sm">{bien.marca || '-'} {bien.modelo || ''}</span>
                                </TableCell>
                                <TableCell className="hidden sm:table-cell">
                                    <span className="font-mono bg-gray-100 px-2 py-0.5 rounded text-xs text-gray-700">
                                        {bien.codigo_patrimonial || 'SIN CÓDIGO'}
                                    </span>
                                </TableCell>
                                <TableCell className="hidden sm:table-cell font-mono text-xs">{bien.serie || '-'}</TableCell>
                                {esEstabilizadores && (
                                    <TableCell className="hidden md:table-cell">
                                        {resumenEstabilizador(bien) ? (
                                            <span
                                                className="text-xs text-gray-700"
                                                title={[bien.capacidad, bien.numero_salidas !== null && bien.numero_salidas !== undefined ? `${bien.numero_salidas} salidas` : null, bien.voltaje_proteccion].filter(Boolean).join(' · ')}
                                            >
                                                {resumenEstabilizador(bien)}
                                            </span>
                                        ) : (
                                            <span className="text-xs text-gray-300">—</span>
                                        )}
                                    </TableCell>
                                )}
                                <TableCell className="hidden md:table-cell">
                                    <span className={condicionBadge(bien.condicion)}>
                                        {bien.condicion}
                                    </span>
                                </TableCell>
                                <TableCell>
                                    <span className={estadoBadge(bien.estado)}>
                                        {bien.estado}
                                    </span>
                                </TableCell>
                                {mostrarSituacionImpresoras && (
                                    <TableCell className="hidden md:table-cell">
                                        <AsignacionCelda situacion={situacionImpresoras?.[bien.id]} />
                                    </TableCell>
                                )}
                                {mostrarSituacionImpresoras && !esEstabilizadores && (
                                    <TableCell className="hidden md:table-cell">
                                        <TonerCelda bien={bien} situacion={situacionImpresoras?.[bien.id]} />
                                    </TableCell>
                                )}
                                <TableCell className="hidden md:table-cell font-mono text-xs">{bien.codigo_ti || '-'}</TableCell>
                                <TableCell className="hidden sm:table-cell">
                                    {bien.compra_equipo_detalle_id || bien.compra_detalle_id || (bien.orden_compra && bien.orden_compra.trim()) ? (
                                        <span className="text-[10px] bg-emerald-100 text-emerald-700 px-1.5 py-0.5 rounded font-medium whitespace-nowrap">
                                            Con O/C
                                        </span>
                                    ) : (
                                        <span className="text-[10px] bg-gray-100 text-gray-400 px-1.5 py-0.5 rounded font-medium">
                                            Sin O/C
                                        </span>
                                    )}
                                </TableCell>
                                <TableCell>
                                    <div className="flex gap-1">
                                        {onDetailClick && (
                                            <Tooltip content="Ver detalle" relationship="label">
                                                <Button
                                                    appearance="subtle"
                                                    icon={<DocumentRegular />}
                                                    onClick={() => onDetailClick(bien)}
                                                    size="small"
                                                />
                                            </Tooltip>
                                        )}
                                        <Tooltip content="Editar bien" relationship="label">
                                            <Button
                                                appearance="subtle"
                                                icon={<EditRegular />}
                                                onClick={() => handleEdit(bien)}
                                                size="small"
                                            />
                                        </Tooltip>
                                        <Tooltip content="Eliminar bien" relationship="label">
                                            <Button
                                                appearance="subtle"
                                                icon={<DeleteRegular />}
                                                onClick={() => handleDelete(bien)}
                                                size="small"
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
    )
}

export default BienesTable
