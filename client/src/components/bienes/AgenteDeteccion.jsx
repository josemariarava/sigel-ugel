import {
    Badge,
    Button,
    Caption1,
    MessageBar,
    MessageBarBody,
    Spinner,
    Subtitle2
} from '@fluentui/react-components'
import {
    ArrowSyncRegular,
    CheckmarkCircleRegular,
    ChevronDownRegular,
    EditRegular,
    LightbulbRegular,
    ScanRegular,
    TvRegular,
    WarningRegular
} from '@fluentui/react-icons'
import { getTipoLabel } from '../../lib/bienesTipos'

const ESTADOS_ERROR = {
    unavailable: {
        titulo: 'Agente no disponible',
        icono: <WarningRegular />,
        intent: 'warning'
    },
    permission: {
        titulo: 'Sin permisos del agente',
        icono: <WarningRegular />,
        intent: 'warning'
    },
    error: {
        titulo: 'Error del agente',
        icono: <WarningRegular />,
        intent: 'error'
    },
    empty: {
        titulo: 'Sin datos detectados',
        icono: <WarningRegular />,
        intent: 'warning'
    }
}

const formatearFecha = (fecha) => {
    if (!fecha) return ''
    const date = new Date(fecha)
    if (Number.isNaN(date.getTime())) return ''
    return date.toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
}

const valorResumen = (valor, vacio = 'No detectado') => {
    const texto = String(valor ?? '').trim()
    return texto || vacio
}

const FilaResumen = ({ etiqueta, valor, vacio }) => (
    <div className="flex items-start justify-between gap-3 py-1.5 border-b border-gray-100 last:border-b-0">
        <span className="text-xs text-gray-500">{etiqueta}</span>
        <span className="text-xs font-medium text-gray-800 text-right break-all">
            {valorResumen(valor, vacio)}
        </span>
    </div>
)

const AgenteDeteccion = ({
    tipo,
    formData,
    agenteEstado,
    deteccion,
    monitoresDetectados,
    monitorSeleccionadoIndex,
    seleccionarMonitor,
    obtenerDatosConAgente,
    modoManual,
    onRegistroManual,
    onUsarAgente,
    editandoManual,
    onEditarManual,
    onVerResumen,
    resumenExpandido,
    onToggleResumen,
    onVolverADeteccionar
}) => {
    const fase = agenteEstado?.fase || 'idle'
    const cargando = fase === 'checking' || fase === 'loading'
    const hayDeteccion = Boolean(deteccion?.datos)
    const datos = deteccion?.datos || {}
    const esMonitor = tipo === 'Monitor'
    const tituloTipo = getTipoLabel(tipo)

    if (modoManual && !hayDeteccion) {
        return (
            <div className="rounded-xl border border-gray-200 bg-slate-50 p-3 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs text-gray-600 flex items-center gap-1.5">
                    <EditRegular style={{ fontSize: 14 }} />
                    Registro manual activo. Completa los campos técnicos libremente.
                </span>
                <Button appearance="subtle" size="small" icon={<ScanRegular />} onClick={onUsarAgente}>
                    Usar agente
                </Button>
            </div>
        )
    }

    if (hayDeteccion && editandoManual) {
        return (
            <div className="rounded-xl border border-blue-200 bg-blue-50 p-3 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs text-blue-800 flex items-center gap-1.5">
                    <EditRegular style={{ fontSize: 14 }} />
                    Datos del agente aplicados. Edición manual activa.
                </span>
                <div className="flex gap-1">
                    <Button appearance="subtle" size="small" onClick={onVerResumen}>
                        Ver resumen
                    </Button>
                    <Button
                        appearance="subtle"
                        size="small"
                        icon={<ArrowSyncRegular />}
                        onClick={obtenerDatosConAgente}
                    >
                        Volver a detectar
                    </Button>
                </div>
            </div>
        )
    }

    const estadoError = ESTADOS_ERROR[fase]

    return (
        <div className="flex flex-col gap-3">
            <div className="rounded-xl border border-blue-200 bg-gradient-to-r from-blue-50/80 to-white p-4 flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                        <div className="w-8 h-8 rounded-lg bg-blue-600 text-white flex items-center justify-center">
                            <ScanRegular />
                        </div>
                        <div>
                            <p className="text-sm font-semibold text-slate-800">Asistente de datos con agente</p>
                            <p className="text-xs text-gray-500">
                                {esMonitor
                                    ? 'Detecta monitores conectados y completa marca, modelo, serie y tamaño.'
                                    : `Completa automáticamente los datos técnicos de ${tituloTipo || 'este equipo'}.`}
                            </p>
                        </div>
                    </div>
                    {fase === 'success' && (
                        <Badge appearance="tint" color="success" size="small">
                            <CheckmarkCircleRegular style={{ fontSize: 12 }} className="mr-1" />
                            Agente conectado
                        </Badge>
                    )}
                </div>

                {fase === 'idle' && (
                    <div className="flex flex-wrap gap-2">
                        <Button appearance="primary" icon={<ScanRegular />} onClick={obtenerDatosConAgente}>
                            Obtener datos con agente
                        </Button>
                        <Button appearance="secondary" onClick={onRegistroManual}>
                            Registro manual
                        </Button>
                    </div>
                )}

                {cargando && (
                    <div className="flex items-center gap-2 text-sm text-blue-700 bg-blue-50 border border-blue-100 rounded-lg p-3">
                        <Spinner size="tiny" />
                        <span>{agenteEstado?.mensaje || 'Consultando agente...'}</span>
                    </div>
                )}

                {estadoError && (
                    <MessageBar intent={estadoError.intent} layout="multiline">
                        <MessageBarBody>
                            <div className="font-semibold flex items-center gap-1.5">
                                {estadoError.icono}
                                <span>{estadoError.titulo}</span>
                            </div>
                            <p className="mt-0.5">{agenteEstado?.mensaje}</p>
                        </MessageBarBody>
                    </MessageBar>
                )}

                {(fase === 'idle' || fase === 'empty' || fase === 'unavailable' || fase === 'permission' || fase === 'error') && (
                    <div className="flex flex-wrap gap-2">
                        {fase !== 'idle' && (
                            <>
                                <Button appearance="primary" icon={<ArrowSyncRegular />} onClick={obtenerDatosConAgente}>
                                    Reintentar
                                </Button>
                                <Button appearance="secondary" onClick={onRegistroManual}>
                                    Registro manual
                                </Button>
                            </>
                        )}
                    </div>
                )}

                {fase === 'success' && (
                    <div className="text-xs text-green-800 bg-green-50 border border-green-200 rounded-lg p-3">
                        <span className="font-medium flex items-center gap-1.5">
                            <CheckmarkCircleRegular />
                            {agenteEstado?.mensaje || 'Datos obtenidos con el agente.'}
                        </span>
                        {agenteEstado?.advertencia && (
                            <p className="mt-1 text-amber-700">{agenteEstado.advertencia}</p>
                        )}
                    </div>
                )}
            </div>

            {esMonitor && monitoresDetectados.length > 0 && (
                <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-4 flex flex-col gap-3">
                    <div className="flex items-center justify-between gap-2">
                        <Subtitle2 className="text-blue-600 flex items-center gap-1.5">
                            <TvRegular />
                            Monitores detectados ({monitoresDetectados.length})
                        </Subtitle2>
                        {monitoresDetectados.length > 1 && (
                            <Caption1 className="text-amber-600 flex items-center gap-1">
                                <LightbulbRegular style={{ fontSize: 12 }} />
                                Selecciona cuál monitor registrar
                            </Caption1>
                        )}
                    </div>
                    <div className="space-y-2 max-h-64 overflow-y-auto">
                        {monitoresDetectados.map((monitor, idx) => {
                            const isSelected = monitorSeleccionadoIndex === idx
                            return (
                                <button
                                    key={`${monitor.marca || ''}-${monitor.modelo || ''}-${monitor.serie || ''}-${idx}`}
                                    type="button"
                                    onClick={() => seleccionarMonitor(idx)}
                                    className={`w-full text-left p-3 rounded-lg cursor-pointer transition-all duration-200 border-2 ${
                                        isSelected
                                            ? 'bg-blue-50 border-blue-500 shadow-md'
                                            : 'bg-white border-gray-200 hover:border-blue-300 hover:shadow-sm'
                                    }`}
                                >
                                    <div className="flex items-start justify-between gap-2">
                                        <div className="flex-1 min-w-0">
                                            <div className="flex items-center gap-2 flex-wrap">
                                                <span className="font-semibold text-gray-800">
                                                    Monitor {idx + 1}
                                                </span>
                                                {isSelected && (
                                                    <Badge appearance="filled" color="brand" size="tiny">
                                                        <CheckmarkCircleRegular className="w-3 h-3 inline mr-1" />
                                                        Seleccionado
                                                    </Badge>
                                                )}
                                            </div>
                                            <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
                                                {monitor.marca && (
                                                    <>
                                                        <span className="text-gray-500">Marca:</span>
                                                        <span className="font-medium text-gray-800 break-words">{monitor.marca}</span>
                                                    </>
                                                )}
                                                {monitor.modelo && (
                                                    <>
                                                        <span className="text-gray-500">Modelo:</span>
                                                        <span className="font-medium text-gray-800 break-words">{monitor.modelo}</span>
                                                    </>
                                                )}
                                                {monitor.serie && (
                                                    <>
                                                        <span className="text-gray-500">N° Serie:</span>
                                                        <span className="font-mono text-xs text-gray-600 break-words">{monitor.serie}</span>
                                                    </>
                                                )}
                                                {monitor.tamano_pantalla && (
                                                    <>
                                                        <span className="text-gray-500">Tamaño:</span>
                                                        <span className="font-medium text-gray-800">{monitor.tamano_pantalla}</span>
                                                    </>
                                                )}
                                            </div>
                                        </div>
                                        {isSelected && (
                                            <CheckmarkCircleRegular className="w-6 h-6 text-blue-600 shrink-0" />
                                        )}
                                    </div>
                                </button>
                            )
                        })}
                    </div>
                </div>
            )}

            {hayDeteccion && (
                <div className="bg-white rounded-xl border border-blue-200 shadow-sm overflow-hidden">
                    <div className="flex flex-wrap items-center justify-between gap-2 p-4 bg-blue-50/60 border-b border-blue-100">
                        <button
                            type="button"
                            onClick={onToggleResumen}
                            className="flex items-center gap-2 text-left min-w-0"
                            aria-expanded={resumenExpandido}
                        >
                            <span className={`transition-transform ${resumenExpandido ? '' : '-rotate-90'}`}>
                                <ChevronDownRegular />
                            </span>
                            <span>
                                <span className="block text-sm font-semibold text-slate-800">
                                    Datos detectados por el agente
                                </span>
                                <span className="block text-[11px] text-gray-500">
                                    Solo lectura · {deteccion?.origen === 'monitor' ? 'Monitor' : 'Equipo'}
                                    {deteccion?.fecha ? ` · ${formatearFecha(deteccion.fecha)}` : ''}
                                </span>
                            </span>
                        </button>
                        <div className="flex flex-wrap gap-1">
                            <Button appearance="secondary" size="small" icon={<EditRegular />} onClick={onEditarManual}>
                                Editar manualmente
                            </Button>
                            <Button appearance="subtle" size="small" icon={<ArrowSyncRegular />} onClick={onVolverADeteccionar}>
                                Volver a detectar
                            </Button>
                        </div>
                    </div>

                    {resumenExpandido && (
                        <div className="p-4">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6">
                                <div>
                                    <FilaResumen etiqueta="Tipo" valor={tituloTipo} />
                                    <FilaResumen etiqueta="Marca" valor={datos.marca} />
                                    <FilaResumen etiqueta="Modelo" valor={datos.modelo} />
                                    <FilaResumen
                                        etiqueta="Número de serie"
                                        valor={datos.serie}
                                        vacio="Sin serie detectada (se generará al guardar)"
                                    />
                                    {esMonitor && (
                                        <FilaResumen etiqueta="Tamaño de pantalla" valor={datos.tamano_pantalla} />
                                    )}
                                </div>
                                <div>
                                    {!esMonitor && (
                                        <>
                                            <FilaResumen etiqueta="Procesador" valor={datos.procesador} />
                                            <FilaResumen etiqueta="Memoria RAM" valor={datos.ram} />
                                            <FilaResumen etiqueta="Almacenamiento" valor={datos.almacenamiento} />
                                            <FilaResumen etiqueta="Tipo de almacenamiento" valor={datos.tipo_almacenamiento} />
                                            <FilaResumen etiqueta="Sistema operativo" valor={datos.sistema_operativo} />
                                            <FilaResumen etiqueta="Dirección MAC" valor={datos.direccion_mac} />
                                        </>
                                    )}
                                    <FilaResumen etiqueta="Condición física" valor={formData.condicion} />
                                    <FilaResumen etiqueta="Estado operativo" valor={formData.estado} />
                                </div>
                            </div>
                            <p className="text-[11px] text-gray-500 mt-3">
                                Los datos administrativos (Código Patrimonial, Código TI, año, valor, O/C y observaciones)
                                se completan en la pestaña <strong>Administrativo</strong>. Usa <strong>Editar manualmente</strong> si
                                necesitas corregir algún dato técnico.
                            </p>
                        </div>
                    )}
                </div>
            )}
        </div>
    )
}

export default AgenteDeteccion
