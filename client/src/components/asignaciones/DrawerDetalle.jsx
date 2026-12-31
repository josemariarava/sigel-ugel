import { DismissRegular, BuildingRegular, DocumentPdfRegular } from '@fluentui/react-icons'
import {
    Button,
    Drawer,
    DrawerHeader,
    DrawerHeaderTitle,
    DrawerBody,
    DrawerFooter,
    Badge,
    Checkbox
} from '@fluentui/react-components'

export default function DrawerDetalle({
    openDetalleModal, setOpenDetalleModal,
    selectedPersonaDetalle, bienesPorPersona,
    generarActaCargo, personas,
    selectedRelacionIds, toggleRelacionBien, generarRelacionBienes, exportando
}) {
    return (
        <Drawer position="end" open={openDetalleModal} onOpenChange={(_, data) => setOpenDetalleModal(data.open)} size='medium'>
            <DrawerHeader className="border-b border-gray-100 bg-indigo-50/40">
                <DrawerHeaderTitle action={<Button appearance="subtle" icon={<DismissRegular />} onClick={() => setOpenDetalleModal(false)} />}>
                    <div>
                        <span className="text-lg font-bold text-slate-800">
                            {selectedPersonaDetalle?.esUbicacion ? '📍 Bienes y Tóners por Ubicación' : '👤 Bienes Asignados'}
                        </span>
                    </div>
                </DrawerHeaderTitle>
            </DrawerHeader>
            <DrawerBody className="p-6 my-6">
                <div className="mb-4 p-4 bg-blue-50/30 rounded-xl border border-blue-100">
                    <p className="text-xs text-blue-600 font-medium">{selectedPersonaDetalle?.esUbicacion ? 'Ubicación' : 'Responsable'}</p>
                    <p className="text-lg font-bold text-gray-800">{selectedPersonaDetalle?.nombre}</p>
                    <div className="flex flex-wrap gap-3 mt-1 text-xs text-gray-500">
                        {selectedPersonaDetalle?.esUbicacion && selectedPersonaDetalle?.ambienteData && (
                            <>
                                {selectedPersonaDetalle.ambienteData.piso && (
                                    <span className="flex items-center gap-1">
                                        <BuildingRegular style={{ fontSize: '12px' }} className="text-gray-400" />
                                        {selectedPersonaDetalle.ambienteData.piso.nombre || `Piso ${selectedPersonaDetalle.ambienteData.piso.numero}`}
                                    </span>
                                )}
                                {selectedPersonaDetalle.ambienteData.area && (
                                    <span className="bg-blue-50/50 text-blue-600 px-2 py-0.5 rounded-full font-medium">
                                        {selectedPersonaDetalle.ambienteData.area.nombre}
                                    </span>
                                )}
                            </>
                        )}
                        <span>
                            Total: {bienesPorPersona.filter(a => !a._esToner).length} bienes · {bienesPorPersona.filter(a => a._esToner).length} tóners
                        </span>
                    </div>
                </div>
                {bienesPorPersona.length === 0 ? (
                    <div className="text-center py-8 text-gray-400">No hay bienes ni tóners asignados</div>
                ) : (
                    <div className="space-y-3">
                        {bienesPorPersona.map((asig) => (
                            <div key={asig.id} className="bg-blue-50/20 rounded-xl p-4 border border-gray-100 hover:shadow-sm transition-all">
                                {!asig._esToner && asig.estado_asignacion === 'Activo' && (
                                    <div className="mb-2">
                                        <Checkbox
                                            checked={selectedRelacionIds.includes(asig.id)}
                                            onChange={() => toggleRelacionBien(asig.id)}
                                            label="Incluir en relación seleccionada"
                                        />
                                    </div>
                                )}
                                <div className="flex justify-between items-start">
                                    <div className="flex-1">
                                        <p className="font-semibold text-gray-800">
                                            {asig._esToner ? `🧴 ${asig.toner?.tipo_equipo || 'Tóner'}` : asig.bien?.tipo_equipo}
                                        </p>
                                        <p className="text-xs text-gray-500">{asig.toner?.marca || asig.bien?.marca} {asig.toner?.modelo || asig.bien?.modelo}</p>
                                        {asig._esToner ? (
                                            asig.toner?.serie && <p className="text-xs font-mono text-gray-400 mt-1">Serie: {asig.toner.serie}</p>
                                        ) : (
                                            <p className="text-xs font-mono text-gray-400 mt-1">Código: {asig.bien?.codigo_patrimonial}</p>
                                        )}
                                    </div>
                                    <Badge appearance="filled" color={asig._esToner ? "warning" : "success"}>{asig._esToner ? asig.estado : asig.estado_asignacion}</Badge>
                                </div>
                                <div className="mt-2 pt-2 border-t border-gray-100 text-xs text-gray-500 space-y-1">
                                    <div className="flex justify-between">
                                        <span>📍 {asig.ambiente?.nombre}</span>
                                        <span>📅 {asig.fecha_asignacion}</span>
                                    </div>
                                    {asig.numero_acta && <p>📄 Acta N°: {asig.numero_acta}</p>}
                                    {asig.motivo && <p>📌 Motivo: {asig.motivo}</p>}
                                    {asig.documento_referencia && <p>📎 Documento: {asig.documento_referencia}</p>}
                                    {asig.usuario_efectivo && <p>👤 Usuario efectivo: {asig.usuario_efectivo}</p>}
                                    {!asig._esToner && (asig.persona_origen?.nombres || asig.persona_origen?.apellidos) && (
                                        <p>👤 Asignado por: {asig.persona_origen.apellidos}, {asig.persona_origen.nombres}</p>
                                    )}
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </DrawerBody>
            <DrawerFooter className="border-t border-gray-100 pt-4 pb-4 flex flex-wrap gap-2 justify-end">
                {!selectedPersonaDetalle?.esUbicacion && (
                    <>
                        <Button
                            size="small"
                            appearance="secondary"
                            icon={<DocumentPdfRegular />}
                            onClick={generarRelacionBienes}
                            disabled={!selectedRelacionIds.length || exportando}
                        >
                            Relación seleccionada ({selectedRelacionIds.length})
                        </Button>
                        <Button
                            size="small"
                            appearance="primary"
                            icon={<DocumentPdfRegular />}
                            onClick={() => { const p = personas.find(p => p.id === selectedPersonaDetalle?.id); generarActaCargo(selectedPersonaDetalle?.id, p?.nombres, p?.apellidos, p) }}
                            disabled={bienesPorPersona.filter(a => !a._esToner && a.estado_asignacion === 'Activo').length === 0 || exportando}
                        >
                            Cargo total
                        </Button>
                    </>
                )}
            </DrawerFooter>
        </Drawer>
    )
}
