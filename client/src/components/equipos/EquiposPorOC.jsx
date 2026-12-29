import { useState } from 'react'
import {
    AddRegular,
    ChevronDownRegular,
    ChevronUpRegular,
    DeleteRegular,
    DesktopRegular,
    EditRegular,
    InfoRegular
} from '@fluentui/react-icons'
import {
    Badge,
    Button,
    Card
} from '@fluentui/react-components'
import { getTipoLabel } from '../../lib/bienesTipos'
import { formatearResumenTipos } from '../../lib/equiposOC'
import { formatearCodigoOC } from '../../lib/ordenCompra'

const LOTE_EQUIPOS = 25

const formatearFecha = (fecha) => {
    if (!fecha) return null
    const date = new Date(`${fecha}T00:00:00`)
    if (Number.isNaN(date.getTime())) return fecha
    return date.toLocaleDateString('es-PE')
}

const formatearIdentificadores = (equipo) => {
    const partes = []
    if (equipo?.serie) partes.push(`Serie ${equipo.serie}`)
    if (equipo?.codigo_patrimonial) partes.push(`Cód. pat. ${equipo.codigo_patrimonial}`)
    if (equipo?.codigo_ti) partes.push(`Cód. TI ${equipo.codigo_ti}`)
    return partes.join(' · ')
}

const EstadoVacio = ({ titulo, descripcion, onRegistrarCompraEquipo }) => (
    <Card appearance="outline" className="!p-0 !border-gray-200 !shadow-none">
        <div className="flex flex-col items-center gap-2 px-6 py-10 text-center">
            <DesktopRegular className="text-3xl text-gray-300" />
            <h2 className="text-base font-semibold text-gray-800">{titulo}</h2>
            <p className="max-w-md text-sm text-gray-500">{descripcion}</p>
            {onRegistrarCompraEquipo && (
                <Button
                    appearance="secondary"
                    icon={<AddRegular />}
                    onClick={onRegistrarCompraEquipo}
                    className="mt-2"
                >
                    Registrar compra de equipos
                </Button>
            )}
        </div>
    </Card>
)

const EquipoFila = ({ equipo, onDetail, onEdit, mostrarAsignar = false }) => {
    const modelo = [equipo?.marca, equipo?.modelo].filter(Boolean).join(' ') || 'Sin marca/modelo'
    const identificadores = formatearIdentificadores(equipo)

    return (
        <li className="flex flex-col gap-2 px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                    <span className="text-xs font-medium text-gray-600">
                        {getTipoLabel(equipo?.tipo_equipo) || 'Sin tipo'}
                    </span>
                    <span className="truncate text-sm text-gray-900">{modelo}</span>
                </div>
                <p className="mt-0.5 truncate font-mono text-[11px] text-gray-400">
                    {identificadores || 'Sin identificadores'}
                </p>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                <span className="mr-1 text-[11px] text-gray-500">{equipo?.estado || '—'}</span>
                <Button
                    appearance="subtle"
                    size="small"
                    icon={<InfoRegular />}
                    onClick={() => onDetail(equipo)}
                >
                    Ver detalle
                </Button>
                <Button
                    appearance="subtle"
                    size="small"
                    icon={<EditRegular />}
                    onClick={() => onEdit(equipo)}
                >
                    {mostrarAsignar ? 'Editar / asignar O/C' : 'Editar'}
                </Button>
            </div>
        </li>
    )
}

const ListaEquipos = ({ equipos, onDetail, onEdit, mostrarAsignar = false }) => {
    const [visibles, setVisibles] = useState(LOTE_EQUIPOS)
    const equiposVisibles = equipos.slice(0, visibles)
    const restantes = equipos.length - equiposVisibles.length

    return (
        <>
            <ul className="divide-y divide-gray-100 overflow-hidden rounded-lg border border-gray-200 bg-white">
                {equiposVisibles.map((equipo) => (
                    <EquipoFila
                        key={equipo.id}
                        equipo={equipo}
                        onDetail={onDetail}
                        onEdit={onEdit}
                        mostrarAsignar={mostrarAsignar}
                    />
                ))}
            </ul>
            {restantes > 0 && (
                <div className="mt-2 flex justify-center">
                    <Button
                        appearance="subtle"
                        size="small"
                        onClick={() => setVisibles(prev => prev + LOTE_EQUIPOS)}
                    >
                        Mostrar más ({restantes})
                    </Button>
                </div>
            )}
        </>
    )
}

const GrupoOCCard = ({
    grupo,
    onCompraClick,
    onAgregarMas,
    onEliminarOC,
    onBienSinODetail,
    onBienSinOClick
}) => {
    const [expandido, setExpandido] = useState(false)
    const compra = grupo.compra
    const metaItems = [
        compra?.razon_social || 'Sin proveedor',
        compra?.ruc ? `RUC ${compra.ruc}` : null,
        formatearFecha(compra?.fecha_compra),
        compra?.mes_calendario || null
    ].filter(Boolean)
    const etiquetaTotal = `${grupo.total} ${grupo.total === 1 ? 'equipo' : 'equipos'}`
    const resumen = grupo.resumenTexto || formatearResumenTipos(grupo.resumenTipos)

    return (
        <Card appearance="outline" className="!p-0 !border-gray-200 !shadow-none">
            <div className="p-4 sm:p-5">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                    <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-base font-semibold text-gray-900">
                                {formatearCodigoOC(grupo.codigo)}
                            </h3>
                            <Badge appearance="tint" color="neutral" size="small">
                                {etiquetaTotal}
                            </Badge>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-gray-500">
                            {metaItems.map((item, index) => (
                                <span key={`${item}-${index}`} className="inline-flex items-center gap-1.5">
                                    {index > 0 && (
                                        <span aria-hidden="true" className="text-gray-300">·</span>
                                    )}
                                    <span className="whitespace-nowrap">{item}</span>
                                </span>
                            ))}
                        </div>
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                        <Button
                            appearance="secondary"
                            size="small"
                            icon={<InfoRegular />}
                            onClick={() => onCompraClick(compra)}
                        >
                            Ver detalle O/C
                        </Button>
                        <Button
                            appearance="subtle"
                            size="small"
                            icon={<AddRegular />}
                            onClick={() => onAgregarMas(compra)}
                        >
                            Agregar más
                        </Button>
                        <Button
                            appearance="subtle"
                            size="small"
                            icon={<DeleteRegular />}
                            onClick={() => onEliminarOC(compra)}
                        >
                            Eliminar
                        </Button>
                    </div>
                </div>

                <div className="mt-3">
                    <p className="text-sm text-gray-700">
                        {grupo.total > 0 ? resumen : 'Sin equipos vinculados todavía'}
                    </p>
                    {compra?.observaciones && (
                        <p className="mt-1 line-clamp-2 text-xs text-gray-500" title={compra.observaciones}>
                            <span className="font-medium text-gray-600">Obs.:</span>{' '}
                            {compra.observaciones}
                        </p>
                    )}
                </div>

                <div className="mt-3 border-t border-gray-100 pt-3">
                    <button
                        type="button"
                        aria-expanded={expandido}
                        onClick={() => setExpandido(prev => !prev)}
                        className="flex w-full items-center justify-between gap-2 rounded px-1 py-1 text-left text-xs font-medium text-gray-600 transition-colors hover:text-gray-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-300"
                    >
                        <span>{expandido ? 'Ocultar equipos' : `Ver ${etiquetaTotal}`}</span>
                        {expandido ? <ChevronUpRegular /> : <ChevronDownRegular />}
                    </button>
                    {expandido && (
                        <div className="mt-2">
                            {grupo.equipos.length === 0 ? (
                                <p className="rounded-lg border border-dashed border-gray-200 px-3 py-4 text-center text-xs text-gray-500">
                                    Esta orden de compra aún no tiene equipos registrados.
                                </p>
                            ) : (
                                <ListaEquipos
                                    equipos={grupo.equipos}
                                    onDetail={onBienSinODetail}
                                    onEdit={onBienSinOClick}
                                />
                            )}
                        </div>
                    )}
                </div>
            </div>
        </Card>
    )
}

const SinOCSection = ({ equipos, resumen, onBienSinODetail, onBienSinOClick }) => {
    const [expandido, setExpandido] = useState(false)
    if (equipos.length === 0) return null
    const resumenTexto = formatearResumenTipos(resumen)

    return (
        <Card appearance="outline" className="!p-0 !border-gray-200 !bg-gray-50/50 !shadow-none">
            <div className="p-4 sm:p-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-sm font-semibold text-gray-800">Equipos sin O/C</h3>
                            <Badge appearance="tint" color="neutral" size="small">
                                {equipos.length}
                            </Badge>
                        </div>
                        <p className="mt-1 break-words text-xs text-gray-500">{resumenTexto}</p>
                    </div>
                    <Button
                        appearance={expandido ? 'secondary' : 'outline'}
                        size="small"
                        icon={expandido ? <ChevronUpRegular /> : <ChevronDownRegular />}
                        aria-expanded={expandido}
                        onClick={() => setExpandido(prev => !prev)}
                        className="shrink-0"
                    >
                        {expandido ? 'Ocultar equipos' : 'Revisar / asignar O/C'}
                    </Button>
                </div>

                {expandido && (
                    <div className="mt-4 space-y-3 border-t border-gray-200 pt-4">
                        <p className="text-xs leading-relaxed text-gray-500">
                            Para vincular un equipo a una O/C registrada, edítalo y completa el campo{' '}
                            <span className="font-medium text-gray-700">Orden Compra</span>. Los equipos sin una O/C registrada permanecen en esta sección.
                        </p>
                        <ListaEquipos
                            equipos={equipos}
                            onDetail={onBienSinODetail}
                            onEdit={onBienSinOClick}
                            mostrarAsignar
                        />
                    </div>
                )}
            </div>
        </Card>
    )
}

const EquiposPorOC = ({
    grupos = [],
    sinOC = [],
    resumenSinOC = [],
    searchTerm = '',
    onCompraClick,
    onAgregarMas,
    onEliminarOC,
    onBienSinODetail,
    onBienSinOClick,
    onRegistrarCompraEquipo
}) => {
    const hayBusqueda = Boolean(String(searchTerm || '').trim())

    if (grupos.length === 0 && sinOC.length === 0) {
        return hayBusqueda ? (
            <EstadoVacio
                titulo="Sin resultados para la búsqueda"
                descripcion="No hay órdenes de compra ni equipos sin O/C que coincidan con el término ingresado."
            />
        ) : (
            <EstadoVacio
                titulo="Aún no hay equipos vinculados a una orden de compra"
                descripcion="Registra una compra de equipos o asigna una O/C registrada desde la edición de cada equipo."
                onRegistrarCompraEquipo={onRegistrarCompraEquipo}
            />
        )
    }

    const totalEquiposEnOC = grupos.reduce((total, grupo) => total + (grupo.total || 0), 0)

    return (
        <div className="space-y-4">
            {grupos.length > 0 ? (
                <>
                    <p className="text-xs text-gray-500">
                        {grupos.length} {grupos.length === 1 ? 'orden de compra' : 'órdenes de compra'} · {totalEquiposEnOC} {totalEquiposEnOC === 1 ? 'equipo vinculado' : 'equipos vinculados'}
                    </p>
                    <div className="grid grid-cols-1 items-start gap-3 lg:grid-cols-2">
                        {grupos.map((grupo) => (
                            <GrupoOCCard
                                key={grupo.key}
                                grupo={grupo}
                                onCompraClick={onCompraClick}
                                onAgregarMas={onAgregarMas}
                                onEliminarOC={onEliminarOC}
                                onBienSinODetail={onBienSinODetail}
                                onBienSinOClick={onBienSinOClick}
                            />
                        ))}
                    </div>
                </>
            ) : hayBusqueda ? (
                <EstadoVacio
                    titulo="Sin órdenes de compra que coincidan con la búsqueda"
                    descripcion="Puedes revisar los equipos sin O/C que coinciden con el término ingresado."
                />
            ) : (
                <EstadoVacio
                    titulo="Aún no hay equipos vinculados a una orden de compra"
                    descripcion="Registra una compra de equipos o asigna una O/C registrada desde la edición de cada equipo."
                    onRegistrarCompraEquipo={onRegistrarCompraEquipo}
                />
            )}

            {sinOC.length > 0 && (
                <SinOCSection
                    equipos={sinOC}
                    resumen={resumenSinOC}
                    onBienSinODetail={onBienSinODetail}
                    onBienSinOClick={onBienSinOClick}
                />
            )}
        </div>
    )
}

export default EquiposPorOC
