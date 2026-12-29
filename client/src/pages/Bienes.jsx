import { useState, useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import {
    AddRegular,
    SearchRegular,
    ArrowSyncRegular,
    CartRegular,
    DesktopRegular,
    DocumentRegular,
    MoreHorizontalRegular,
    TableRegular,
    BoardRegular
} from '@fluentui/react-icons'
import {
    Button,
    Input,
    Card,
    Badge,
    Spinner,
    Select,
    TabList,
    Tab,
    Menu,
    MenuTrigger,
    MenuPopover,
    MenuList,
    MenuItem,
    Dialog,
    DialogTrigger,
    DialogSurface,
    DialogBody,
    DialogTitle,
    DialogContent,
    DialogActions
} from '@fluentui/react-components'
import ConfirmDialog from '../components/shared/ConfirmDialog'
import useBienes from '../hooks/useBienes'
import DrawerBien from '../components/bienes/DrawerBien'
import BienesTable from '../components/bienes/BienesTable'
import BatchActionBar from '../components/bienes/BatchActionBar'
import PaginationBar from '../components/bienes/PaginationBar'
import WorkstationGridView from '../components/bienes/WorkstationGridView'
import TonersPorOC from '../components/toners/TonersPorOC'
import DetalleOCDrawer from '../components/toners/DetalleOCDrawer'
import DrawerDetalleToner from '../components/toners/DrawerDetalleToner'
import CompraTonersDrawer from '../components/toners/CompraTonersDrawer'
import EquiposPorOC from '../components/equipos/EquiposPorOC'
import DetalleOCEquiposDrawer from '../components/equipos/DetalleOCEquiposDrawer'
import DrawerDetalleEquipo from '../components/equipos/DrawerDetalleEquipo'
import DrawerDetalleBien from '../components/bienes/DrawerDetalleBien'
import CompraEquiposDrawer from '../components/equipos/CompraEquiposDrawer'
import ImportarBienesExcelDrawer from '../components/equipos/ImportarBienesExcelDrawer'
import { formatearCodigoOC } from '../lib/ordenCompra'

const Bienes = () => {
    const location = useLocation()

    const {
        bienes, loading, searchTerm, setSearchTerm,
        openDrawer, setOpenDrawer,
        editMode,
        contextoRegistro, abrirNuevoBien, abrirNuevoMonitorEstacion,
        codigosEstacion,
        activeTab, setActiveTab,
        marcas, modelos, modelosFiltrados,
        comprasAgrupadas, openDetalleDrawer, setOpenDetalleDrawer,
        openCompraDrawer, setOpenCompraDrawer,
        selectedCompra, setSelectedCompra,
        selectedCompraToners, setSelectedCompraToners,
        prefillCompraId, setPrefillCompraId,
        ambientes,
        formData,
        tonerCountsByDetalle, tonersSinOC, chipsConsumibles,
        filteredBienes, paginatedData, stats, filtroOC, setFiltroOC,
        subFiltroTipo, setSubFiltroTipo,
        vistaResetKey,
        situacionImpresoras,
        currentPage, setCurrentPage, totalPages, PAGE_SIZE,
        cargarBienes,
        cargarCompras, cargarEquiposOC,
        handleAddMoreToCompra, handleCompraClick, handleBatchUpdate,
        handleRegistrarCompra,
        openDetalleEquipoDrawer, setOpenDetalleEquipoDrawer,
        openCompraEquipoDrawer, setOpenCompraEquipoDrawer,
        selectedCompraEquipo,
        selectedCompraEquipos,
        prefillCompraEquipoId, setPrefillCompraEquipoId,
        openImportarExcelDrawer, setOpenImportarExcelDrawer,
        bienesSinOC, equiposPorOC, resumenSinOC, debouncedSearch,
        handleCompraEquipoClick, handleAddMoreToCompraEquipo, handleBatchUpdateEquipo,
        handleRegistrarCompraEquipo,
        handleImportarExcelBienes,
        handleInputChange, handleSubmit, handleEdit, handleDelete, confirmDelete,
        deleteTarget, setDeleteTarget,
        handleEliminarOC, confirmEliminarOC,
        deleteOCTarget, setDeleteOCTarget,
        ocBloqueoInfo, setOcBloqueoInfo,
        agenteEstado, agenteDisponible, obtenerDatosConAgente, limpiarDeteccion,
        deteccion,
        monitoresDetectados, monitorSeleccionadoIndex, seleccionarMonitor,
        conflictoDuplicado, cerrarConflictoDuplicado, continuarConDuplicado, actualizarExistente,
        conflictosInline, modoOrigen,
        deteccionPendiente, aplicarDeteccionPendiente,
        resetForm,
        exportando, exportarAExcel,
        mostrarToast,
        handleSerieBlur, serieError
    } = useBienes()

    const handleConfirmDelete = async () => {
        await confirmDelete()
        setOpenDetalleDrawer(false)
        setOpenDetalleEquipoDrawer(false)
        setOpenTonerDetalleDrawer(false)
        setOpenEquipoDetalleDrawer(false)
        setOpenBienDetalleDrawer(false)
    }

    const [selectedIds, setSelectedIds] = useState(new Set())
    const [vistaEstaciones, setVistaEstaciones] = useState('tabla')
    const [batchCondicion, setBatchCondicion] = useState('')
    const [batchUpdating, setBatchUpdating] = useState(false)
    const [selectedTonerDetail, setSelectedTonerDetail] = useState(null)
    const [openTonerDetalleDrawer, setOpenTonerDetalleDrawer] = useState(false)
    const [selectedEquipoDetail, setSelectedEquipoDetail] = useState(null)
    const [openEquipoDetalleDrawer, setOpenEquipoDetalleDrawer] = useState(false)
    const [selectedBienDetail, setSelectedBienDetail] = useState(null)
    const [openBienDetalleDrawer, setOpenBienDetalleDrawer] = useState(false)

    useEffect(() => {
        setSelectedIds(new Set())
    }, [searchTerm, activeTab, filtroOC, subFiltroTipo, vistaResetKey])

    useEffect(() => {
        const params = new URLSearchParams(location.search)
        const q = params.get('search')
        if (q) {
            setSearchTerm(q)
        }
    }, [location.search])

    const toggleSelect = (id) => {
        setSelectedIds(prev => {
            const next = new Set(prev)
            if (next.has(id)) next.delete(id); else next.add(id)
            return next
        })
    }

    const toggleSelectAll = () => {
        if (selectedIds.size === filteredBienes.length) {
            setSelectedIds(new Set())
        } else {
            setSelectedIds(new Set(filteredBienes.map(b => b.id)))
        }
    }

    const handleBatchCondicion = async () => {
        if (!batchCondicion || selectedIds.size === 0) return

        if (batchCondicion === 'Chatarra' || batchCondicion === 'Malo') {
            const idsImpresora = [...selectedIds].filter(id => {
                const bien = filteredBienes.find(b => b.id === id)
                return bien && ['Impresora', 'Multifuncional'].includes(bien.tipo_equipo)
            })

            if (idsImpresora.length > 0) {
                const { data: tonersActivos, error: tonerError } = await supabase
                    .from('asignacion_toners')
                    .select('impresora_id, toner_id')
                    .in('impresora_id', idsImpresora)
                    .eq('estado', 'Activo')

                if (tonerError) throw tonerError

                if (tonersActivos && tonersActivos.length > 0) {
                    const impresorasBloqueadas = tonersActivos.map(t => {
                        const bien = filteredBienes.find(b => b.id === t.impresora_id)
                        return bien ? `${bien.marca} ${bien.modelo} (${bien.serie || 'sin serie'})` : t.impresora_id
                    })
                    mostrarToast(
                        `⚠️ No se puede cambiar condición. ${tonersActivos.length} impresora(s) tienen tóner activo: ${impresorasBloqueadas.join(', ')}`,
                        'error'
                    )
                    setBatchUpdating(false)
                    return
                }
            }
        }

        setBatchUpdating(true)
        try {
            const batchUpdate = { condicion: batchCondicion }
            if (batchCondicion === 'Chatarra') {
                batchUpdate.estado = 'Dado de Baja'
            } else if (batchCondicion === 'Malo') {
                batchUpdate.estado = 'Inactivo'
            }
            const { error } = await supabase
                .from('bienes')
                .update(batchUpdate)
                .in('id', [...selectedIds])
            if (error) throw error
            await cargarBienes(activeTab)
            setSelectedIds(new Set())
            setBatchCondicion('')
            mostrarToast(`${selectedIds.size} bienes actualizados a "${batchCondicion}"`, 'success')
        } catch (error) {
            mostrarToast(error.message || 'Error al actualizar condiciones', 'error')
        } finally {
            setBatchUpdating(false)
        }
    }

    const onCloseDrawer = () => {
        setOpenDrawer(false)
        resetForm()
    }

    const handleEditFromDetail = (toner) => {
        setOpenTonerDetalleDrawer(false)
        setSelectedTonerDetail(null)
        handleEdit(toner)
    }

    const handleEquipoDetailClick = (equipo) => {
        setSelectedEquipoDetail(equipo)
        setOpenEquipoDetalleDrawer(true)
    }

    const handleEditFromEquipoDetail = (equipo) => {
        setOpenEquipoDetalleDrawer(false)
        setSelectedEquipoDetail(null)
        handleEdit(equipo)
    }

    const handleBienDetailClick = (bien) => {
        setSelectedBienDetail(bien)
        setOpenBienDetalleDrawer(true)
    }

    const handleEditFromBienDetail = (bien) => {
        setOpenBienDetalleDrawer(false)
        setSelectedBienDetail(null)
        handleEdit(bien)
    }

    const tabsConfig = [
        { id: 'estaciones', label: 'Estaciones' },
        { id: 'equipos', label: 'Por OC' },
        { id: 'cpu', label: 'CPU', badge: stats.cpu, iniciaCategorias: true },
        { id: 'laptops', label: 'Laptops', badge: stats.laptops },
        { id: 'impresoras', label: 'Impresoras', badge: stats.impresoras },
        { id: 'proyectores', label: 'Proyectores', badge: stats.proyectores },
        { id: 'escaneres', label: 'Escáneres', badge: stats.escaneres },
        { id: 'monitores', label: 'Monitores', badge: stats.monitores },
        { id: 'teclados', label: 'Teclados', badge: stats.teclados },
        { id: 'perifericos', label: 'Periféricos', badge: stats.perifericos },
        { id: 'consumibles', label: 'Consumibles', badge: stats.consumibles },
        { id: 'otros', label: 'Otros', badge: stats.otros }
    ]

    const mostrarTipo =
        (activeTab === 'otros' || activeTab === 'perifericos' || activeTab === 'impresoras') &&
        subFiltroTipo === 'todos'

    const chipsTipo = activeTab === 'consumibles'
        ? chipsConsumibles
        : activeTab === 'impresoras'
            ? [
                { tipo: 'todos', label: 'Todas', count: stats.impresoras },
                { tipo: 'Impresora', label: 'Impresoras de escritorio', count: stats.impresorasDetalle.Impresora },
                { tipo: 'Multifuncional', label: 'Multifuncionales', count: stats.impresorasDetalle.Multifuncional }
            ]
            : activeTab === 'otros'
                ? [
                    { tipo: 'todos', label: 'Todos', count: stats.otros },
                    { tipo: 'Desktop', label: 'Desktop', count: stats.otrosDetalle.Desktop },
                    { tipo: 'Tablet', label: 'Tablet', count: stats.otrosDetalle.Tablet },
                    { tipo: 'All-in-One', label: 'All-in-One', count: stats.otrosDetalle['All-in-One'] },
                    { tipo: 'Otro', label: 'Otro', count: stats.otrosDetalle.Otro }
                ]
                : [
                    { tipo: 'todos', label: 'Todos', count: stats.perifericos },
                    { tipo: 'Cámara', label: 'Cámaras fotográficas', count: stats.perifericosDetalle['Cámara'] },
                    { tipo: 'Webcam', label: 'Cámaras web', count: stats.perifericosDetalle.Webcam },
                    { tipo: 'Mouse', label: 'Mouse', count: stats.perifericosDetalle.Mouse },
                    { tipo: 'Parlantes', label: 'Parlantes', count: stats.perifericosDetalle.Parlantes },
                    { tipo: 'Diadema', label: 'Diademas', count: stats.perifericosDetalle.Diadema },
                    { tipo: 'Router', label: 'Routers', count: stats.perifericosDetalle.Router },
                    { tipo: 'Switch', label: 'Switches', count: stats.perifericosDetalle.Switch }
                ]

    const chipsAriaLabel = activeTab === 'consumibles'
        ? 'Filtrar consumibles por subtipo'
        : activeTab === 'impresoras'
            ? 'Filtrar impresoras por tipo'
            : activeTab === 'otros'
                ? 'Filtrar otros bienes por tipo'
                : 'Filtrar periféricos por tipo'

    return (
        <div className="p-1 space-y-6">
            {/* Header Principal */}
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                <div>
                    <h1 className="text-2xl font-bold text-gray-800">Gestión de Bienes</h1>
                    <p className="text-sm text-gray-500 mt-0.5">
                        Administración del inventario tecnológico · {stats.total} {stats.total === 1 ? 'bien registrado' : 'bienes registrados'}
                    </p>
                </div>
                <div className="flex flex-wrap gap-2 items-center justify-end">
                    <Button
                        appearance="primary"
                        icon={<AddRegular />}
                        onClick={abrirNuevoBien}
                    >
                        Nuevo Bien
                    </Button>
                    <Menu>
                        <MenuTrigger>
                            <Button icon={<MoreHorizontalRegular />} appearance="secondary" className="!text-gray-700">Acciones</Button>
                        </MenuTrigger>
                        <MenuPopover>
                            <MenuList>
                                <MenuItem icon={<ArrowSyncRegular />} onClick={exportarAExcel} disabled={exportando}>
                                    Exportar Excel{exportando ? '...' : ''}
                                </MenuItem>
                                <MenuItem icon={<DocumentRegular />} onClick={() => setOpenImportarExcelDrawer(true)}>
                                    Importar Excel
                                </MenuItem>
                                <MenuItem divider />
                                <MenuItem icon={<CartRegular />} onClick={() => setOpenCompraDrawer(true)}>
                                    Registrar Compra Tóneres
                                </MenuItem>
                                <MenuItem icon={<DesktopRegular />} onClick={() => setOpenCompraEquipoDrawer(true)}>
                                    Registrar Compra Equipos
                                </MenuItem>
                            </MenuList>
                        </MenuPopover>
                    </Menu>
                </div>
            </div>

            {/* TABS DE NAVEGACIÓN */}
            <div className="max-w-full overflow-x-auto overscroll-x-contain [scrollbar-width:thin]">
                <TabList
                    selectedValue={activeTab}
                    onTabSelect={(_, d) => {
                        setActiveTab(d.value)
                        setSubFiltroTipo('todos')
                    }}
                    className="bienes-tabs min-w-max flex-nowrap"
                >
                    {tabsConfig.map(({ id, label, badge, iniciaCategorias }) => (
                        <Tab
                            key={id}
                            value={id}
                            className={`!min-h-0 !py-1.5 !px-2.5 !text-xs whitespace-nowrap !font-normal [&[aria-selected='true']]:!font-medium ${iniciaCategorias ? '!ml-2 !border-l !border-gray-200 !pl-3' : ''}`}
                        >
                            {label}
                            {badge !== undefined && (
                                <span className="ml-1 text-xs font-normal text-gray-500 tabular-nums">({badge})</span>
                            )}
                        </Tab>
                    ))}
                </TabList>
            </div>

            {/* Barra de Búsqueda y filtros */}
            <div className="flex flex-wrap items-center gap-2">
                <div className="flex-1 min-w-[220px]">
                    <Input
                        placeholder="Buscar por tipo, marca, modelo, código patrimonial, serie o código TI..."
                        contentBefore={<SearchRegular />}
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="w-full"
                    />
                </div>
                {activeTab !== 'consumibles' && activeTab !== 'equipos' && (
                    <div className="flex items-center gap-2 shrink-0">
                        <span className="text-xs text-gray-500 font-medium whitespace-nowrap">OC:</span>
                        <Select value={filtroOC} onChange={(e) => setFiltroOC(e.target.value)} size="small">
                            <option value="todos">Todos</option>
                            <option value="conOC">Con O/C</option>
                            <option value="sinOC">Sin O/C</option>
                        </Select>
                    </div>
                )}
                <Button
                    icon={<ArrowSyncRegular />}
                    onClick={() => {
                        if (activeTab === 'consumibles') {
                            cargarCompras(searchTerm)
                        } else if (activeTab === 'equipos') {
                            cargarEquiposOC()
                        } else {
                            cargarBienes(activeTab)
                        }
                    }}
                    appearance="subtle"
                    size="small"
                >
                    Sincronizar
                </Button>
                {activeTab === 'estaciones' && (
                    <div
                        className="flex items-center gap-1 shrink-0"
                        role="group"
                        aria-label="Vista de estaciones"
                    >
                        <Button
                            size="small"
                            appearance={vistaEstaciones === 'tabla' ? 'primary' : 'subtle'}
                            icon={<TableRegular />}
                            aria-pressed={vistaEstaciones === 'tabla'}
                            onClick={() => setVistaEstaciones('tabla')}
                        >
                            Tabla
                        </Button>
                        <Button
                            size="small"
                            appearance={vistaEstaciones === 'tarjetas' ? 'primary' : 'subtle'}
                            icon={<BoardRegular />}
                            aria-pressed={vistaEstaciones === 'tarjetas'}
                            onClick={() => setVistaEstaciones('tarjetas')}
                        >
                            Tarjetas
                        </Button>
                    </div>
                )}
            </div>

            {(activeTab === 'impresoras' || activeTab === 'perifericos' || activeTab === 'otros' || activeTab === 'consumibles') && (
                <div
                    className="flex flex-wrap items-center gap-1.5"
                    role="group"
                    aria-label={chipsAriaLabel}
                >
                    {chipsTipo.map(op => {
                        const activo = subFiltroTipo === op.tipo
                        return (
                            <button
                                key={op.tipo}
                                type="button"
                                aria-pressed={activo}
                                onClick={() => setSubFiltroTipo(op.tipo)}
                                className={`px-2.5 py-1 rounded-full text-xs transition-colors ${
                                    activo
                                        ? 'bg-gray-100 text-gray-800 border border-gray-300 font-medium'
                                        : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-50'
                                }`}
                            >
                                {op.label} <span className="text-gray-400 tabular-nums">({op.count})</span>
                            </button>
                        )
                    })}
                </div>
            )}

            {activeTab === 'impresoras' && (
                <p className="text-xs text-gray-500 -mt-4">
                    <strong>Impresoras de escritorio:</strong> equipos compactos para uso individual; imprimen y copian, y algunos también escanean.{' '}
                    <strong>Multifuncionales:</strong> equipos de área que imprimen, copian y escanean.
                </p>
            )}

            {/* VISTA POR TAB */}
            {activeTab === 'consumibles' ? (
                (() => {
                    const hayConsumiblesConOC = comprasAgrupadas.length > 0
                    const hayConsumiblesSinOC = tonersSinOC.length > 0

                    if (!hayConsumiblesConOC && !hayConsumiblesSinOC) {
                        const mensajeVacio = subFiltroTipo !== 'todos'
                            ? 'No hay consumibles para este subtipo'
                            : searchTerm.trim()
                                ? 'No hay consumibles para los filtros seleccionados'
                                : 'No hay consumibles registrados'
                        return (
                            <Card className="!p-8">
                                <div className="text-center text-gray-500">
                                    <CartRegular className="text-2xl mb-2 opacity-30" />
                                    <p className="text-sm font-medium">{mensajeVacio}</p>
                                    <p className="text-xs mt-1">Prueba con otro subtipo o término de búsqueda</p>
                                </div>
                            </Card>
                        )
                    }

                    return (
                        <>
                            {hayConsumiblesConOC && (
                                <TonersPorOC
                                    compras={comprasAgrupadas}
                                    tonerCountsByDetalle={tonerCountsByDetalle}
                                    onCompraClick={(compra) => handleCompraClick(compra.compraOriginal || compra)}
                                    onAgregarMas={(compra) => handleAddMoreToCompra(compra.compraOriginal || compra)}
                                    onEliminarOC={(compra) => handleEliminarOC(compra.compraOriginal || compra, 'toners')}
                                />
                            )}
                            {hayConsumiblesSinOC && (
                                <div className={hayConsumiblesConOC ? 'mt-6' : ''}>
                                    <div className="flex items-center gap-2 mb-3">
                                        <span className="text-sm font-semibold text-gray-700">
                                            Sin orden de compra ({tonersSinOC.length})
                                        </span>
                                    </div>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                                        {tonersSinOC.map(t => {
                                            const estadoLabel = t.estado === 'Activo' || t.estado === 'Disponible'
                                                ? 'Disponible'
                                                : t.estado === 'Asignado'
                                                    ? 'Asignado'
                                                    : 'Agotado'
                                            const badgeColor = estadoLabel === 'Disponible'
                                                ? 'success'
                                                : estadoLabel === 'Asignado'
                                                    ? 'warning'
                                                    : 'danger'
                                            const detalleSecundario = [
                                                t.modelo ? t.marca : null,
                                                t.color_toner
                                            ].filter(Boolean).join(' · ')

                                            return (
                                                <Card
                                                    key={t.id}
                                                    appearance="outline"
                                                    className="border-gray-200 !shadow-sm hover:!shadow-md transition-shadow cursor-pointer relative"
                                                    onClick={() => {
                                                        setSelectedTonerDetail(t)
                                                        setOpenTonerDetalleDrawer(true)
                                                    }}
                                                >
                                                    <div className="space-y-1.5">
                                                        <div className="flex items-start justify-between gap-2">
                                                            <span className="min-w-0 truncate text-xs font-semibold text-gray-600">
                                                                {t.tipo_equipo || 'Tóner'}
                                                            </span>
                                                            <Badge appearance="tint" color={badgeColor} size="small">
                                                                {estadoLabel}
                                                            </Badge>
                                                        </div>
                                                        <p
                                                            className="truncate text-sm font-medium text-gray-800"
                                                            title={[t.marca, t.modelo, t.color_toner, t.serie].filter(Boolean).join(' · ')}
                                                        >
                                                            {t.modelo || t.marca || 'Sin modelo'}
                                                        </p>
                                                        {detalleSecundario && (
                                                            <p className="truncate text-xs text-gray-500">{detalleSecundario}</p>
                                                        )}
                                                        {t.ubicacion_almacen && (
                                                            <p className="truncate text-xs text-gray-400">
                                                                Ubicación: {t.ubicacion_almacen}
                                                            </p>
                                                        )}
                                                    </div>
                                                </Card>
                                            )
                                        })}
                                    </div>
                                </div>
                            )}
                        </>
                    )
                })()
            ) : activeTab === 'equipos' ? (
                <EquiposPorOC
                    grupos={equiposPorOC}
                    sinOC={bienesSinOC}
                    resumenSinOC={resumenSinOC}
                    searchTerm={debouncedSearch}
                    onCompraClick={handleCompraEquipoClick}
                    onAgregarMas={handleAddMoreToCompraEquipo}
                    onEliminarOC={(compra) => handleEliminarOC(compra, 'equipos')}
                    onBienSinODetail={handleEquipoDetailClick}
                    onBienSinOClick={handleEdit}
                    onRegistrarCompraEquipo={() => setOpenCompraEquipoDrawer(true)}
                />
            ) : activeTab === 'estaciones' ? (
                <WorkstationGridView
                    key={vistaResetKey}
                    bienes={filteredBienes}
                    handleEdit={handleEdit}
                    handleDelete={handleDelete}
                    onAgregarMonitor={abrirNuevoMonitorEstacion}
                    vista={vistaEstaciones}
                />
            ) : (
                <>
                {selectedIds.size > 0 && (
                    <BatchActionBar
                        selectedCount={selectedIds.size}
                        batchCondicion={batchCondicion}
                        setBatchCondicion={setBatchCondicion}
                        onApply={handleBatchCondicion}
                        onCancel={() => setSelectedIds(new Set())}
                        updating={batchUpdating}
                    />
                )}
                <Card className="overflow-hidden !p-0">
                    {loading ? (
                        <div className="flex items-center justify-center h-48 text-gray-500">
                            <Spinner size="small" label="Cargando inventario..." labelPosition="after" />
                        </div>
                    ) : (
                        <BienesTable
                            filteredBienes={filteredBienes}
                            paginatedData={paginatedData}
                            selectedIds={selectedIds}
                            toggleSelect={toggleSelect}
                            toggleSelectAll={toggleSelectAll}
                            handleEdit={handleEdit}
                            handleDelete={handleDelete}
                            onDetailClick={handleBienDetailClick}
                            mostrarTipo={mostrarTipo}
                            mostrarSituacionImpresoras={activeTab === 'impresoras'}
                            situacionImpresoras={situacionImpresoras}
                        />
                    )}
                </Card>
                <PaginationBar
                    currentPage={currentPage}
                    setCurrentPage={setCurrentPage}
                    totalPages={totalPages}
                    pageSize={PAGE_SIZE}
                    totalItems={filteredBienes.length}
                />
                </>)}

            <DrawerBien
                open={openDrawer}
                onClose={onCloseDrawer}
                editMode={editMode}
                contextoRegistro={contextoRegistro}
                formData={formData}
                handleInputChange={handleInputChange}
                handleSubmit={handleSubmit}
                marcas={marcas}
                modelosFiltrados={modelosFiltrados}
                codigosEstacion={codigosEstacion}
                agenteEstado={agenteEstado}
                agenteDisponible={agenteDisponible}
                obtenerDatosConAgente={obtenerDatosConAgente}
                limpiarDeteccion={limpiarDeteccion}
                deteccion={deteccion}
                monitoresDetectados={monitoresDetectados}
                monitorSeleccionadoIndex={monitorSeleccionadoIndex}
                seleccionarMonitor={seleccionarMonitor}
                conflictosInline={conflictosInline}
                conflictoDuplicado={conflictoDuplicado}
                cerrarConflictoDuplicado={cerrarConflictoDuplicado}
                continuarConDuplicado={continuarConDuplicado}
                actualizarExistente={actualizarExistente}
                modoOrigen={modoOrigen}
                deteccionPendiente={deteccionPendiente}
                aplicarDeteccionPendiente={aplicarDeteccionPendiente}
                ambientes={ambientes}
                resetForm={resetForm}
                handleSerieBlur={handleSerieBlur}
                serieError={serieError}
            />

            <CompraTonersDrawer
                open={openCompraDrawer}
                onClose={() => {
                    setOpenCompraDrawer(false)
                    setPrefillCompraId('')
                }}
                marcas={marcas}
                modelos={modelos}
                prefillCompraId={prefillCompraId}
                onSave={handleRegistrarCompra}
            />

            <DetalleOCDrawer
                open={openDetalleDrawer}
                onClose={() => setOpenDetalleDrawer(false)}
                compra={selectedCompra}
                toners={selectedCompraToners}
                onEditToner={handleEdit}
                onDeleteToner={handleDelete}
                onAgregarMas={handleAddMoreToCompra}
                onBatchUpdate={handleBatchUpdate}
                onEliminarOC={(compra) => handleEliminarOC(compra, 'toners')}
            />

            <CompraEquiposDrawer
                open={openCompraEquipoDrawer}
                onClose={() => {
                    setOpenCompraEquipoDrawer(false)
                    setPrefillCompraEquipoId('')
                }}
                marcas={marcas}
                modelos={modelos}
                prefillCompraId={prefillCompraEquipoId}
                onSave={handleRegistrarCompraEquipo}
            />

            <DetalleOCEquiposDrawer
                open={openDetalleEquipoDrawer}
                onClose={() => setOpenDetalleEquipoDrawer(false)}
                compra={selectedCompraEquipo}
                equipos={selectedCompraEquipos}
                onEditEquipo={handleEdit}
                onDeleteEquipo={handleDelete}
                onAgregarMas={handleAddMoreToCompraEquipo}
                onBatchUpdate={handleBatchUpdateEquipo}
                onEliminarOC={(compra) => handleEliminarOC(compra, 'equipos')}
            />

            <ImportarBienesExcelDrawer
                open={openImportarExcelDrawer}
                onClose={() => setOpenImportarExcelDrawer(false)}
                onImport={handleImportarExcelBienes}
            />

            <DrawerDetalleToner
                open={openTonerDetalleDrawer}
                onClose={() => {
                    setOpenTonerDetalleDrawer(false)
                    setSelectedTonerDetail(null)
                }}
                toner={selectedTonerDetail}
                onEdit={handleEditFromDetail}
                onDelete={handleDelete}
            />

            <DrawerDetalleEquipo
                open={openEquipoDetalleDrawer}
                onClose={() => {
                    setOpenEquipoDetalleDrawer(false)
                    setSelectedEquipoDetail(null)
                }}
                equipo={selectedEquipoDetail}
                onEdit={handleEditFromEquipoDetail}
                onDelete={handleDelete}
            />

            <DrawerDetalleBien
                open={openBienDetalleDrawer}
                onClose={() => {
                    setOpenBienDetalleDrawer(false)
                    setSelectedBienDetail(null)
                }}
                bien={selectedBienDetail}
                onEdit={handleEditFromBienDetail}
                onDelete={handleDelete}
            />

            <ConfirmDialog
                title="Eliminar bien"
                open={!!deleteTarget}
                message="¿Estás seguro? Esta acción no se puede deshacer."
                onConfirm={handleConfirmDelete}
                onCancel={() => setDeleteTarget(null)}
            >
                {deleteTarget && (
                    <div className="border border-red-200 bg-red-50 rounded-lg p-3 text-sm space-y-1">
                        <div className="grid grid-cols-2 gap-x-3 gap-y-1">
                            <span className="text-gray-500">Tipo:</span>
                            <span className="font-medium">{deleteTarget.tipo_equipo}</span>
                            {deleteTarget.marca && <><span className="text-gray-500">Marca:</span><span className="font-medium">{deleteTarget.marca}</span></>}
                            {deleteTarget.modelo && <><span className="text-gray-500">Modelo:</span><span className="font-medium">{deleteTarget.modelo}</span></>}
                            {deleteTarget.serie && <><span className="text-gray-500">Serie:</span><span className="font-medium">{deleteTarget.serie}</span></>}
                            {deleteTarget.codigo_patrimonial && <><span className="text-gray-500">Cód. Pat.:</span><span className="font-medium">{deleteTarget.codigo_patrimonial}</span></>}
                            {deleteTarget.codigo_ti && <><span className="text-gray-500">Cód. TI:</span><span className="font-medium">{deleteTarget.codigo_ti}</span></>}
                            <span className="text-gray-500">Estado:</span>
                            <span className="font-medium">{deleteTarget.estado}</span>
                        </div>
                    </div>
                )}
            </ConfirmDialog>

            <ConfirmDialog
                title="Eliminar orden de compra"
                open={!!deleteOCTarget}
                message="¿Estás seguro? Esta acción eliminará la O/C y sus detalles. Los bienes asociados se conservarán sin vínculo a la O/C."
                onConfirm={confirmEliminarOC}
                onCancel={() => setDeleteOCTarget(null)}
            >
                {deleteOCTarget && (
                    <div className="border border-red-200 bg-red-50 rounded-lg p-3 text-sm space-y-1">
                        <div className="grid grid-cols-2 gap-x-3 gap-y-1">
                            <span className="text-gray-500">Orden de compra:</span>
                            <span className="font-medium">{formatearCodigoOC(deleteOCTarget.compra.orden_compra)}</span>
                            <span className="text-gray-500">Tipo:</span>
                            <span className="font-medium capitalize">{deleteOCTarget.tipo}</span>
                            {deleteOCTarget.compra.proveedor && <><span className="text-gray-500">Proveedor:</span><span className="font-medium">{deleteOCTarget.compra.proveedor}</span></>}
                        </div>
                    </div>
                )}
            </ConfirmDialog>

            <Dialog open={!!ocBloqueoInfo} onOpenChange={(_, d) => { if (!d.open) setOcBloqueoInfo(null) }}>
                <DialogSurface>
                    <DialogBody>
                        <DialogTitle>
                            <div className="flex items-center gap-2 text-red-600">
                                <span className="text-xl">⚠️</span>
                                <span>No se puede eliminar la O/C</span>
                            </div>
                        </DialogTitle>
                        <DialogContent>
                            <div className="space-y-3">
                                <p className="text-sm text-gray-600">
                                    Los siguientes bienes tienen asignaciones activas:
                                </p>
                                {ocBloqueoInfo && ocBloqueoInfo.items.length > 0 && (
                                    <div className="space-y-1 max-h-64 overflow-y-auto">
                                        {ocBloqueoInfo.items.map((item, i) => (
                                            <div key={i} className="flex items-center gap-2 text-xs bg-red-50 border border-red-100 rounded px-3 py-2">
                                                <span className="font-medium text-gray-700 min-w-[120px] truncate">{item.tipo}</span>
                                                <span className="text-gray-500 truncate">{item.descripcion}</span>
                                                <span className="ml-auto">
                                                    <span className="text-[10px] bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded-full font-medium">
                                                        {item.estado}
                                                    </span>
                                                </span>
                                            </div>
                                        ))}
                                    </div>
                                )}
                                <p className="text-xs text-gray-400 mt-3">
                                    Para eliminar la O/C, primero debes finalizar las asignaciones activas.
                                </p>
                            </div>
                        </DialogContent>
                        <DialogActions>
                            <DialogTrigger disableButtonEnhancement>
                                <Button appearance="primary">Entendido</Button>
                            </DialogTrigger>
                        </DialogActions>
                    </DialogBody>
                </DialogSurface>
            </Dialog>
        </div>
    )
}

export default Bienes
