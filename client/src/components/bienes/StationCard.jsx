import {
    Button,
    Card,
    Menu,
    MenuItem,
    MenuList,
    MenuPopover,
    MenuTrigger,
    Text
} from '@fluentui/react-components'
import { DesktopRegular, MoreVerticalRegular } from '@fluentui/react-icons'

const determinarEstadoGeneral = (assets) => {
    let hasBad = false
    let hasRegular = false
    for (const a of assets) {
        if (a.condicion === 'Malo' || a.condicion === 'Chatarra') hasBad = true
        else if (a.condicion === 'Regular') hasRegular = true
    }
    if (hasBad) return 'atencion'
    if (hasRegular) return 'regular'
    return 'ok'
}

const StationCard = ({ codigoTi, count, assets, onClick }) => {
    const tiposUnicos = [...new Set((assets || []).map(a => a.tipo_equipo).filter(Boolean))]
        .sort((a, b) => a.localeCompare(b, 'es'))
    const total = count ?? (assets?.length || 0)
    const estadoGeneral = determinarEstadoGeneral(assets || [])
    const resumen = [
        tiposUnicos.join(' · '),
        `${total} ${total === 1 ? 'bien' : 'bienes'}`
    ].filter(Boolean).join(' · ')

    return (
        <Card
            className="cursor-pointer transition-shadow border border-gray-200 bg-white shadow-sm hover:shadow-md !p-4"
            onClick={onClick}
        >
            <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                        <DesktopRegular className="text-gray-400 w-5 h-5 shrink-0" />
                        <Text weight="semibold" size={400} className="truncate">
                            {codigoTi}
                        </Text>
                    </div>
                    <div className="shrink-0" onClick={(event) => event.stopPropagation()}>
                        <Menu>
                            <MenuTrigger>
                                <Button
                                    appearance="subtle"
                                    size="small"
                                    icon={<MoreVerticalRegular />}
                                    aria-label={`Acciones de ${codigoTi}`}
                                    title="Acciones"
                                />
                            </MenuTrigger>
                            <MenuPopover>
                                <MenuList>
                                    <MenuItem onClick={onClick}>Ver detalle</MenuItem>
                                </MenuList>
                            </MenuPopover>
                        </Menu>
                    </div>
                </div>

                <p className="text-xs text-gray-500 truncate" title={resumen}>
                    {resumen}
                </p>

                {estadoGeneral === 'atencion' && (
                    <div className="flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-red-500 inline-block shrink-0" aria-hidden="true" />
                        <span className="text-xs font-medium text-red-600">
                            Requiere atención
                        </span>
                    </div>
                )}

                {estadoGeneral === 'regular' && (
                    <div className="flex items-center gap-1.5">
                        <span
                            className="w-1.5 h-1.5 rounded-full bg-gray-400 inline-block shrink-0"
                            role="img"
                            aria-label="Algunos regulares"
                            title="Algunos regulares"
                        />
                    </div>
                )}
            </div>
        </Card>
    )
}

export default StationCard
