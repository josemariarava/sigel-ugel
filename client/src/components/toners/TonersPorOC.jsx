import { useState } from 'react'
import { CartRegular, InfoRegular, DeleteRegular, PersonRegular, MoreVerticalRegular } from '@fluentui/react-icons'
import {
    Button,
    Card,
    Badge,
    Menu,
    MenuTrigger,
    MenuPopover,
    MenuList,
    MenuItem
} from '@fluentui/react-components'
import { formatearCodigoOC } from '../../lib/ordenCompra'
import { getEstadoStock, normalizarNombreAsignado } from '../../lib/consumiblesOC'

const MAX_ITEMS_VISIBLES = 1

const TonersPorOC = ({
    compras,
    tonerCountsByDetalle = {},
    onCompraClick,
    onAgregarMas,
    onEliminarOC
}) => {
    const [comprasExpandidas, setComprasExpandidas] = useState(() => new Set())

    const toggleExpandida = (compraId) => {
        setComprasExpandidas(prev => {
            const siguiente = new Set(prev)
            if (siguiente.has(compraId)) siguiente.delete(compraId)
            else siguiente.add(compraId)
            return siguiente
        })
    }

    if (compras.length === 0) {
        return (
            <div className="rounded-lg border border-gray-200 bg-gray-50/60 px-4 py-3 text-sm text-gray-500">
                No hay consumibles con Orden de Compra para este subtipo.
            </div>
        )
    }

    return (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 items-start gap-3">
            {compras.map((compra) => {
                const detalles = compra.detalles || []
                const expandida = comprasExpandidas.has(compra.id)
                const detallesVisibles = expandida ? detalles : detalles.slice(0, MAX_ITEMS_VISIBLES)
                const itemsRestantes = Math.max(detalles.length - MAX_ITEMS_VISIBLES, 0)

                const totalUnidades = compra.totalUnidades
                    ?? (detalles.reduce((s, d) => s + (tonerCountsByDetalle[d.id]?.total || 0), 0) || 0)
                const totalDisponibles = compra.totalDisponibles
                    ?? (detalles.reduce((s, d) => s + (tonerCountsByDetalle[d.id]?.disponibles ?? tonerCountsByDetalle[d.id]?.activos ?? 0), 0) || 0)
                const estadoOC = compra.estadoOC || null
                const asignadosA = compra.asignadosA || []
                const observaciones = String(compra.observaciones ?? '').trim()
                const nombresAsignadosNorm = new Set(asignadosA.map(normalizarNombreAsignado))
                const observacionesVisibles = observaciones && !nombresAsignadosNorm.has(normalizarNombreAsignado(observaciones))
                    ? observaciones
                    : ''

                return (
                    <Card
                        key={compra.id}
                        className="self-start w-full min-w-0 !p-0 cursor-pointer hover:shadow-lg transition-shadow"
                        onClick={() => onCompraClick(compra)}
                    >
                        <div className="p-2.5">
                            <div className="flex items-start justify-between mb-2 gap-2 min-w-0">
                                <div className="flex items-start gap-2 min-w-0">
                                    <div className="w-1 bg-gray-300 rounded-full shrink-0 mt-0.5" style={{ height: '1.75rem' }} />
                                    <div className="min-w-0">
                                        <h3 className="text-sm font-semibold text-gray-900 truncate">
                                            {formatearCodigoOC(compra.orden_compra)}
                                        </h3>
                                        <p className="text-[11px] text-gray-500 mt-0.5 truncate">
                                            {compra.proveedor || 'Sin proveedor'} · {compra.fecha_compra
                                                ? new Date(compra.fecha_compra + 'T00:00:00').toLocaleDateString('es-PE')
                                                : 'Sin fecha'}
                                        </p>
                                    </div>
                                </div>
                                {estadoOC && (
                                    <Badge appearance="tint" color={estadoOC.color} size="small" className="shrink-0">
                                        {estadoOC.label}
                                    </Badge>
                                )}
                            </div>

                            <div className="space-y-1.5 mb-2 min-w-0">
                                {asignadosA.length > 0 && (
                                    <div className="flex items-start gap-1.5 text-xs text-gray-600 min-w-0">
                                        <PersonRegular className="mt-0.5 shrink-0 text-gray-400" style={{ fontSize: 14 }} />
                                        <span className="truncate" title={asignadosA.join(' · ')}>
                                            <span className="font-medium text-gray-600">Asignado a:</span>{' '}
                                            {asignadosA.length <= 2
                                                ? asignadosA.join(' · ')
                                                : `${asignadosA.slice(0, 2).join(' · ')} +${asignadosA.length - 2}`}
                                        </span>
                                    </div>
                                )}

                                {totalUnidades > 0 ? (
                                    <div className="flex items-center gap-2 min-w-0">
                                        <div className="flex-1 h-1.5 bg-gray-200 rounded-full overflow-hidden max-w-[200px]">
                                            <div
                                                className="h-full bg-emerald-500 rounded-full transition-all"
                                                style={{ width: `${(totalDisponibles / totalUnidades) * 100}%` }}
                                            />
                                        </div>
                                        <span className="text-[11px] text-gray-500 font-mono whitespace-nowrap">
                                            Disponibles: {totalDisponibles} de {totalUnidades}
                                        </span>
                                    </div>
                                ) : (
                                    <p className="text-xs text-gray-400">Sin unidades registradas</p>
                                )}
                            </div>

                            <div className="space-y-0.5 mt-2 min-w-0">
                                {detallesVisibles.map((det) => {
                                    const real = tonerCountsByDetalle[det.id]
                                    const total = real?.total || 0
                                    const disponibles = real?.disponibles ?? real?.activos ?? 0
                                    const estado = getEstadoStock({ total, disponibles })
                                    const nombreProducto = [det.marca, det.modelo].filter(Boolean).join(' ')

                                    return (
                                        <div
                                            key={det.id}
                                            className="flex items-center gap-1.5 text-xs bg-white border border-gray-100 rounded-md px-2.5 py-1 hover:bg-gray-50 transition-colors min-w-0"
                                        >
                                            <span className="min-w-0 flex-1 truncate text-gray-700" title={nombreProducto}>
                                                {nombreProducto || 'Sin marca ni modelo'}
                                            </span>
                                            {det.color_toner && (
                                                <span className="text-[10px] text-gray-400 uppercase shrink-0">{det.color_toner}</span>
                                            )}
                                            <span className="text-[11px] text-gray-500 font-mono whitespace-nowrap">
                                                {disponibles}/{total}
                                            </span>
                                            {estado ? (
                                                <Badge appearance="tint" color={estado.color} size="small" className="shrink-0">
                                                    {estado.label}
                                                </Badge>
                                            ) : (
                                                <Badge appearance="tint" color="neutral" size="small" className="shrink-0">
                                                    Sin unidades
                                                </Badge>
                                            )}
                                        </div>
                                    )
                                })}

                                {itemsRestantes > 0 && (
                                    <Button
                                        appearance="transparent"
                                        size="small"
                                        className="!h-6 !px-1.5 text-[11px] font-normal text-teal-700"
                                        onClick={(e) => {
                                            e.stopPropagation()
                                            toggleExpandida(compra.id)
                                        }}
                                    >
                                        {expandida
                                            ? 'Ver menos'
                                            : itemsRestantes === 1
                                                ? 'Ver el 1 ítem restante'
                                                : `Ver los ${itemsRestantes} ítems restantes`}
                                    </Button>
                                )}
                            </div>
                        </div>

                        {observacionesVisibles && (
                            <div className="bg-gray-50/50 border-t border-gray-100 px-2.5 py-1.5">
                                <p
                                    className="truncate text-[11px] leading-relaxed text-gray-500"
                                    title={observacionesVisibles}
                                >
                                    <span className="font-medium text-gray-600">Obs.:</span>{' '}
                                    {observacionesVisibles}
                                </p>
                            </div>
                        )}

                        <div
                            className="border-t border-gray-100 px-2.5 py-1.5 bg-white flex flex-wrap justify-between items-center gap-1"
                            onClick={(e) => e.stopPropagation()}
                        >
                            <Button
                                appearance="subtle"
                                icon={<CartRegular />}
                                size="small"
                                onClick={() => onAgregarMas(compra)}
                            >
                                + Agregar más
                            </Button>
                            <div className="flex items-center gap-1 min-w-0">
                                <Button
                                    appearance="subtle"
                                    size="small"
                                    icon={<InfoRegular />}
                                    onClick={() => onCompraClick(compra)}
                                >
                                    Ver detalle
                                </Button>
                                <Menu>
                                    <MenuTrigger disableButtonEnhancement>
                                        <Button
                                            appearance="subtle"
                                            size="small"
                                            icon={<MoreVerticalRegular />}
                                            aria-label="Más acciones"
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
                            </div>
                        </div>
                    </Card>
                )
            })}
        </div>
    )
}

export default TonersPorOC
