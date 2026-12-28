export const TIPOS_ASISTIDOS_COMPUTO = ['CPU', 'Desktop', 'Laptop', 'Tablet', 'All-in-One']
export const TIPOS_ASISTIDOS = [...TIPOS_ASISTIDOS_COMPUTO, 'Monitor']

export const esTipoComputo = (tipo) => TIPOS_ASISTIDOS_COMPUTO.includes(tipo)
export const esTipoAsistido = (tipo) => TIPOS_ASISTIDOS.includes(tipo)

export const limpiarTexto = (value, max = 100) => String(value ?? '')
    .replace(/\p{Cc}/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max)

const SERIE_PLACEHOLDER = /^(system serial number|default string|to be filled by o\.?e\.?m\.?|none|null|unknown|n\/?a|not specified|not applicable|serial number|0+|123456789)$/i

export const limpiarSerie = (value) => {
    const serie = limpiarTexto(value, 50)
    if (!serie || SERIE_PLACEHOLDER.test(serie)) return ''
    return serie
}

export const CAMPOS_DETECCION = [
    'marca',
    'modelo',
    'serie',
    'procesador',
    'ram',
    'almacenamiento',
    'tipo_almacenamiento',
    'sistema_operativo',
    'direccion_mac',
    'tamano_pantalla'
]

export const estadoCampoDeteccion = (nombre, formData, deteccion) => {
    if (!deteccion || !CAMPOS_DETECCION.includes(nombre)) return null
    const actual = String(formData?.[nombre] ?? '').trim()
    const detectado = String(deteccion?.datos?.[nombre] ?? '').trim()
    if (!detectado) return null
    return actual === detectado ? 'agente' : 'editado'
}

export const camposDetectadosEquipo = (datos = {}) => CAMPOS_DETECCION
    .filter(campo => campo !== 'tamano_pantalla')
    .filter(campo => String(datos?.[campo] ?? '').trim() !== '')

export const camposDetectadosMonitor = (datos = {}) => [
    'marca', 'modelo', 'serie', 'tamano_pantalla'
].filter(campo => String(datos?.[campo] ?? '').trim() !== '')

export const resumenEquipoDetectado = (datos = {}, origen = 'equipo') => {
    const nombre = [datos?.marca, datos?.modelo].filter(Boolean).join(' ').trim()
    if (nombre) return nombre
    if (datos?.serie) return String(datos.serie).trim()
    return origen === 'monitor' ? 'Monitor detectado' : 'Equipo detectado'
}

export const normalizarMac = (value) => String(value ?? '')
    .toUpperCase()
    .replace(/[^0-9A-F]/g, '')

export const formatearMac = (value) => {
    const normalizada = normalizarMac(value)
    if (normalizada.length === 12) {
        return normalizada.match(/.{2}/g).join(':')
    }
    return limpiarTexto(value, 50)
}

export const normalizarDeteccionEquipo = (raw = {}) => ({
    marca: limpiarTexto(raw.marca, 50),
    modelo: limpiarTexto(raw.modelo, 50),
    serie: limpiarSerie(raw.numero_serie ?? raw.serie),
    procesador: limpiarTexto(raw.procesador, 100),
    ram: limpiarTexto(raw.ram, 30),
    almacenamiento: limpiarTexto(raw.almacenamiento, 30),
    tipo_almacenamiento: limpiarTexto(raw.tipo_almacenamiento, 30),
    sistema_operativo: limpiarTexto(raw.sistema_operativo, 100),
    direccion_mac: formatearMac(raw.direccion_mac)
})

export const normalizarDeteccionMonitor = (raw = {}) => ({
    marca: limpiarTexto(raw.marca, 50),
    modelo: limpiarTexto(raw.modelo, 50),
    serie: limpiarSerie(raw.serie),
    tamano_pantalla: limpiarTexto(raw.tamano_pantalla, 20)
})

export const tieneDatosDeteccion = (datos) => Boolean(
    datos && Object.values(datos).some(valor => String(valor ?? '').trim())
)

export const esErrorPermisos = (mensaje) => /access.*denied|acceso.*denegado|denied|permiso|permission|0x80041003|no se permite|unauthorized/i
    .test(String(mensaje ?? ''))

export const resumenBienExistente = (bien) => {
    if (!bien) return ''
    const identificador = bien.serie || bien.codigo_patrimonial || bien.codigo_ti || ''
    const nombre = [bien.tipo_equipo, bien.marca, bien.modelo].filter(Boolean).join(' ')
    return identificador ? `${nombre || 'Bien'} · ${identificador}` : (nombre || 'Bien existente')
}
