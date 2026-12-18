import {
    Button,
    Table,
    TableBody,
    TableCell,
    TableHeader,
    TableHeaderCell,
    TableRow,
    Tooltip
} from '@fluentui/react-components'
import { DesktopRegular, DocumentRegular } from '@fluentui/react-icons'
import { determinarEstadoGeneral, obtenerTiposUnicos } from './stationUtils'

const EstadoEstacion = ({ assets }) => {
    const estado = determinarEstadoGeneral(assets)
    if (estado === 'atencion') {
        return (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-red-600">
                <span className="w-2 h-2 rounded-full bg-red-500 shrink-0" aria-hidden="true" />
                Requiere atención
            </span>
        )
    }
    if (estado === 'regular') {
        return (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-gray-500">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0" aria-hidden="true" />
                Algunos regulares
            </span>
        )
    }
    return <span className="text-xs font-medium text-gray-400">Buen estado</span>
}

const WorkstationTable = ({ groups, onSelect }) => (
    <div className="overflow-x-auto border border-gray-200 rounded-lg bg-white">
        <Table className="w-full">
            <TableHeader>
                <TableRow>
                    <TableHeaderCell className="!py-2"><span className="font-semibold">Estación</span></TableHeaderCell>
                    <TableHeaderCell className="!py-2"><span className="font-semibold">Equipos incluidos</span></TableHeaderCell>
                    <TableHeaderCell className="!py-2"><span className="font-semibold">Cantidad</span></TableHeaderCell>
                    <TableHeaderCell className="!py-2"><span className="font-semibold">Estado</span></TableHeaderCell>
                    <TableHeaderCell className="!py-2"><span className="font-semibold">Acciones</span></TableHeaderCell>
                </TableRow>
            </TableHeader>
            <TableBody>
                {groups.length === 0 ? (
                    <TableRow>
                        <TableCell colSpan={5} className="text-center py-8 text-gray-500">
                            No hay estaciones en esta página.
                        </TableCell>
                    </TableRow>
                ) : (
                    groups.map(group => {
                        const tipos = obtenerTiposUnicos(group.assets)
                        const tiposTexto = tipos.join(' · ') || '—'
                        return (
                            <TableRow
                                key={group.codigoTi}
                                className="cursor-pointer hover:bg-gray-50 transition-colors"
                                onClick={() => onSelect(group)}
                            >
                                <TableCell className="!py-2">
                                    <div className="flex items-center gap-2 min-w-0">
                                        <DesktopRegular className="text-gray-400 w-4 h-4 shrink-0" />
                                        <span className="text-sm font-medium text-gray-800 truncate">
                                            {group.codigoTi}
                                        </span>
                                    </div>
                                </TableCell>
                                <TableCell className="!py-2">
                                    <span className="block text-xs text-gray-500 truncate max-w-[360px]" title={tiposTexto}>
                                        {tiposTexto}
                                    </span>
                                </TableCell>
                                <TableCell className="!py-2">
                                    <span className="text-sm text-gray-700 tabular-nums">{group.count}</span>
                                </TableCell>
                                <TableCell className="!py-2">
                                    <EstadoEstacion assets={group.assets} />
                                </TableCell>
                                <TableCell className="!py-2">
                                    <Tooltip content="Ver detalle" relationship="label">
                                        <Button
                                            appearance="subtle"
                                            icon={<DocumentRegular />}
                                            size="small"
                                            aria-label={`Ver detalle de ${group.codigoTi}`}
                                            onClick={(event) => {
                                                event.stopPropagation()
                                                onSelect(group)
                                            }}
                                        />
                                    </Tooltip>
                                </TableCell>
                            </TableRow>
                        )
                    })
                )}
            </TableBody>
        </Table>
    </div>
)

export default WorkstationTable
