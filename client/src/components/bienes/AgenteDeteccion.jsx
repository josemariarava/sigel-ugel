import { Button, Select, Spinner } from '@fluentui/react-components'
import {
    ArrowSyncRegular,
    CheckmarkCircleRegular,
    DismissRegular,
    ScanRegular,
    WarningRegular
} from '@fluentui/react-icons'
import { esTipoAsistido, resumenEquipoDetectado } from '../../lib/agenteUtils'

const ESTADOS_ERROR = {
    unavailable: 'Agente no disponible',
    permission: 'Sin permisos del agente',
    error: 'Error del agente',
    empty: 'Sin datos detectados'
}

const formatearHora = (fecha) => {
    if (!fecha) return ''
    const date = new Date(fecha)
    if (Number.isNaN(date.getTime())) return ''
    return date.toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' })
}

const AgenteDeteccion = ({
    tipo,
    agenteEstado,
    agenteDisponible,
    deteccion,
    monitoresDetectados = [],
    monitorSeleccionadoIndex,
    seleccionarMonitor,
    obtenerDatosConAgente,
    limpiarDeteccion
}) => {
    if (!tipo) return null

    if (!esTipoAsistido(tipo)) {
        return (
            <div className="flex items-center gap-2 text-xs text-gray-500">
                <ScanRegular style={{ fontSize: 14 }} />
                <span>
                    La detección con agente solo está disponible para equipos de cómputo y monitores.
                    Completa este registro manualmente.
                </span>
            </div>
        )
    }

    const fase = agenteEstado?.fase || 'idle'
    const cargando = fase === 'checking' || fase === 'loading'
    const hayDeteccion = Boolean(deteccion?.datos)
    const resumen = deteccion?.resumen || resumenEquipoDetectado(deteccion?.datos || {}, deteccion?.origen)
    const hora = formatearHora(deteccion?.fecha)
    const esMonitor = tipo === 'Monitor'
    const mostrarSelector = esMonitor && monitoresDetectados.length > 1
    const errorTitulo = ESTADOS_ERROR[fase]
    const mensajeError = agenteEstado?.mensaje || errorTitulo

    return (
        <div className="rounded-lg border border-gray-200 bg-slate-50/70 px-3 py-2 flex flex-col gap-1.5">
            {hayDeteccion ? (
                <>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                        <span className="text-xs text-gray-700 flex items-center gap-1.5 min-w-0">
                            <CheckmarkCircleRegular className="text-emerald-600 shrink-0" />
                            <span className="truncate">
                                Datos obtenidos{hora ? ` · ${hora}` : ''}{resumen ? ` · ${resumen}` : ''}
                            </span>
                        </span>
                        {mostrarSelector && (
                            <Select
                                size="small"
                                value={String(monitorSeleccionadoIndex ?? 0)}
                                onChange={(e) => seleccionarMonitor?.(Number(e.target.value))}
                                aria-label="Seleccionar monitor detectado"
                                style={{ maxWidth: 280 }}
                            >
                                {monitoresDetectados.map((monitor, idx) => {
                                    const nombre = [monitor.marca, monitor.modelo].filter(Boolean).join(' ')
                                    return (
                                        <option key={`${monitor.serie || ''}-${idx}`} value={idx}>
                                            Monitor {idx + 1}{nombre ? ` · ${nombre}` : ''}
                                        </option>
                                    )
                                })}
                            </Select>
                        )}
                        {cargando && <Spinner size="tiny" />}
                        <div className="flex items-center gap-1 ml-auto">
                            <Button
                                appearance="subtle"
                                size="small"
                                icon={<ArrowSyncRegular />}
                                onClick={obtenerDatosConAgente}
                                disabled={cargando}
                            >
                                Volver a detectar
                            </Button>
                            <Button
                                appearance="subtle"
                                size="small"
                                icon={<DismissRegular />}
                                onClick={limpiarDeteccion}
                                disabled={cargando}
                            >
                                Limpiar detección
                            </Button>
                        </div>
                    </div>
                    {agenteEstado?.advertencia && (
                        <span className="text-[11px] text-amber-700">{agenteEstado.advertencia}</span>
                    )}
                    {errorTitulo && !cargando && (
                        <span className="text-[11px] text-gray-500">{mensajeError}</span>
                    )}
                </>
            ) : cargando ? (
                <div className="flex items-center gap-2 text-xs text-gray-600">
                    <Spinner size="tiny" />
                    <span>{agenteEstado?.mensaje || 'Consultando agente...'}</span>
                </div>
            ) : (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                    {errorTitulo ? (
                        <span className="text-xs text-amber-800 flex items-center gap-1.5 min-w-0">
                            <WarningRegular className="shrink-0" />
                            <span>{mensajeError}</span>
                        </span>
                    ) : (
                        <span className="text-xs text-gray-500 flex items-center gap-1.5">
                            <span
                                className={`w-1.5 h-1.5 rounded-full ${
                                    agenteDisponible === false
                                        ? 'bg-gray-400'
                                        : agenteDisponible
                                            ? 'bg-emerald-500'
                                            : 'bg-gray-300'
                                }`}
                            />
                            {agenteDisponible === false
                                ? 'Agente no disponible'
                                : agenteDisponible
                                    ? 'Agente conectado'
                                    : 'Comprobando agente...'}
                        </span>
                    )}
                    <Button
                        appearance="secondary"
                        size="small"
                        icon={<ScanRegular />}
                        onClick={obtenerDatosConAgente}
                        className="ml-auto"
                    >
                        {errorTitulo ? 'Reintentar' : 'Obtener datos con agente'}
                    </Button>
                </div>
            )}
        </div>
    )
}

export default AgenteDeteccion
