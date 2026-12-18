export const determinarEstadoGeneral = (assets = []) => {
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

export const obtenerTiposUnicos = (assets = []) => (
    [...new Set((assets || []).map(a => a.tipo_equipo).filter(Boolean))]
        .sort((a, b) => a.localeCompare(b, 'es'))
)
