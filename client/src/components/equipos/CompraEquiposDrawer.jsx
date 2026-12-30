import { useEffect, useRef, useState } from 'react'
import { supabase } from '../../lib/supabaseClient'
import { formatearCodigoOC } from '../../lib/ordenCompra'
import {
    DismissRegular,
    AddRegular,
    DeleteRegular,
    MoreHorizontalRegular,
    ChevronDownRegular,
    ChevronUpRegular,
    DesktopRegular
} from '@fluentui/react-icons'
import {
    Button,
    Input,
    Textarea,
    Field,
    Select,
    Drawer,
    DrawerBody,
    DrawerHeader,
    DrawerHeaderTitle,
    Combobox,
    Option,
    Menu,
    MenuTrigger,
    MenuPopover,
    MenuList,
    MenuItem,
    Dialog,
    DialogSurface,
    DialogBody,
    DialogTitle,
    DialogContent,
    DialogActions
} from '@fluentui/react-components'

const TIPOS_EQUIPO_OPTGROUPS = [
    { label: 'Cómputo', options: ['Laptop', 'Desktop', 'CPU', 'All-in-One', 'Tablet'] },
    { label: 'Impresión', options: ['Impresora', 'Multifuncional'] },
    { label: 'Proyección y Escaneo', options: ['Proyector', 'Escáner'] },
    { label: 'Redes', options: ['Router', 'Switch'] },
    { label: 'Periféricos', options: ['Monitor', 'Teclado', 'Mouse', 'Parlantes', 'Webcam'] },
    { label: 'Protección Eléctrica', options: ['Estabilizador'] },
    { label: 'Otros', options: ['Otro'] }
]

const TIPOS_COMPUTO = ['Laptop', 'Desktop', 'CPU', 'All-in-One', 'Tablet']
const TIPOS_CON_MAC = [...TIPOS_COMPUTO, 'Router', 'Switch']
const CONDICIONES = ['Bueno', 'Regular', 'Malo', 'Chatarra']
const TIPOS_ALMACENAMIENTO = ['SSD', 'HDD', 'NVMe', 'eMMC']
const GRID_UNIDADES_CON_MAC = 'sm:grid-cols-[36px_minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)]'
const GRID_UNIDADES_SIN_MAC = 'sm:grid-cols-[36px_minmax(0,1.5fr)_minmax(0,1fr)]'

const esTipoComputoEquipo = (tipo) => TIPOS_COMPUTO.includes(tipo)
const requiereMac = (tipo) => TIPOS_CON_MAC.includes(tipo)
const fechaHoy = () => new Date().toISOString().split('T')[0]
const crearUnidad = () => ({ serie: '', codigo_patrimonial: '', direccion_mac: '' })
const crearCompraForm = () => ({
    orden_compra: '',
    razon_social: '',
    ruc: '',
    direccion: '',
    mes_calendario: '',
    fecha_compra: fechaHoy(),
    observaciones: ''
})
const crearDetalle = (key) => ({
    key,
    tipo_equipo: '',
    marca_id: '',
    modelo_id: '',
    marca: '',
    modelo: '',
    condicion: 'Bueno',
    cantidad: 1,
    costo_unitario: '',
    ubicacion: '',
    procesador: '',
    ram: '',
    almacenamiento: '',
    tipo_almacenamiento: '',
    sistema_operativo: '',
    tamano_pantalla: '',
    capacidad: '',
    numero_salidas: '',
    voltaje_proteccion: '',
    other: '',
    unidades: [crearUnidad()],
    colapsado: false,
    obsAbierta: false,
    loteAbierto: false,
    loteTexto: '',
    loteError: ''
})

const parsearSeries = (valor) => String(valor || '')
    .split(/[\n,]+/)
    .map(s => s.trim())
    .filter(Boolean)

const sincronizarUnidades = (cantidadRaw, unidadesActuales = []) => {
    const cantidad = Number(cantidadRaw)
    const esValida = String(cantidadRaw ?? '').trim() !== '' && Number.isInteger(cantidad) && cantidad >= 1
    if (!esValida) return unidadesActuales
    if (cantidad < unidadesActuales.length) return unidadesActuales.slice(0, cantidad)
    const resultado = [...unidadesActuales]
    while (resultado.length < cantidad) resultado.push(crearUnidad())
    return resultado
}

const getErroresDetalle = (detalle, index, todos) => {
    const errores = {}
    if (!String(detalle.tipo_equipo || '').trim()) {
        errores.tipo_equipo = 'Selecciona un tipo de equipo.'
    }

    const cantidadRaw = String(detalle.cantidad ?? '').trim()
    const cantidad = Number(cantidadRaw)
    const cantidadValida = cantidadRaw !== '' && Number.isInteger(cantidad) && cantidad >= 1
    if (!cantidadValida) {
        errores.cantidad = 'Ingresa una cantidad entera mayor o igual a 1.'
    }

    const costoRaw = String(detalle.costo_unitario ?? '').trim()
    if (costoRaw !== '') {
        const costo = Number(costoRaw)
        if (!Number.isFinite(costo) || costo < 0) {
            errores.costo_unitario = 'Ingresa un costo válido mayor o igual a 0.'
        }
    }

    if (detalle.tipo_equipo === 'Estabilizador') {
        const salidasRaw = String(detalle.numero_salidas ?? '').trim()
        if (salidasRaw !== '') {
            const salidas = Number(salidasRaw)
            if (!Number.isInteger(salidas) || salidas < 0) {
                errores.numero_salidas = 'Ingresa un número entero mayor o igual a 0.'
            }
        }
    }

    if (!cantidadValida) return errores

    const unidades = Array.isArray(detalle.unidades) ? detalle.unidades : []
    const erroresUnidades = {}
    const series = Array.from({ length: cantidad }, (_, i) => String(unidades[i]?.serie || '').trim())
    const faltantes = series.filter(s => !s).length

    if (faltantes > 0) {
        errores.series = faltantes === cantidad
            ? `Ingresa las series de las ${cantidad} unidad${cantidad === 1 ? '' : 'es'}.`
            : `Faltan ${faltantes} serie${faltantes === 1 ? '' : 's'} para completar las ${cantidad} unidades.`
        series.forEach((s, i) => {
            if (!s) erroresUnidades[i] = 'La serie es obligatoria.'
        })
    } else {
        const normalizadas = series.map(s => s.toLowerCase())
        const duplicadaIdx = normalizadas.findIndex((s, i) => normalizadas.indexOf(s) !== i)
        if (duplicadaIdx !== -1) {
            const valor = series[duplicadaIdx]
            errores.series = `Serie duplicada en este equipo: "${valor}".`
            normalizadas.forEach((s, i) => {
                if (s === normalizadas[duplicadaIdx]) erroresUnidades[i] = 'Serie duplicada.'
            })
        } else {
            const ajenas = new Set()
            todos.forEach((otro, j) => {
                if (j === index) return
                const cantOtro = Number(otro.cantidad)
                const totalOtro = Number.isInteger(cantOtro) && cantOtro > 0
                    ? cantOtro
                    : (otro.unidades?.length || 0)
                ;(otro.unidades || []).slice(0, totalOtro).forEach(u => {
                    const s = String(u.serie || '').trim().toLowerCase()
                    if (s) ajenas.add(s)
                })
            })
            const repetidaIdx = normalizadas.findIndex(s => ajenas.has(s))
            if (repetidaIdx !== -1) {
                const valor = series[repetidaIdx]
                errores.series = `La serie "${valor}" ya está ingresada en otro equipo.`
                normalizadas.forEach((s, i) => {
                    if (s === normalizadas[repetidaIdx]) erroresUnidades[i] = 'Serie duplicada en el formulario.'
                })
            }
        }
    }

    const patrimoniales = Array.from({ length: cantidad }, (_, i) =>
        String(unidades[i]?.codigo_patrimonial || '').trim()
    ).filter(Boolean)
    if (patrimoniales.length > 0) {
        const norm = patrimoniales.map(p => p.toLowerCase())
        const dupIdx = norm.findIndex((p, i) => norm.indexOf(p) !== i)
        if (dupIdx !== -1) {
            errores.patrimonial = `Código patrimonial duplicado en este equipo: "${patrimoniales[dupIdx]}".`
        } else {
            const ajenos = new Set()
            todos.forEach((otro, j) => {
                if (j === index) return
                const cantOtro = Number(otro.cantidad)
                const totalOtro = Number.isInteger(cantOtro) && cantOtro > 0
                    ? cantOtro
                    : (otro.unidades?.length || 0)
                ;(otro.unidades || []).slice(0, totalOtro).forEach(u => {
                    const p = String(u.codigo_patrimonial || '').trim().toLowerCase()
                    if (p) ajenos.add(p)
                })
            })
            const repetido = patrimoniales.find(p => ajenos.has(p.toLowerCase()))
            if (repetido) {
                errores.patrimonial = `El código patrimonial "${repetido}" ya está ingresado en otro equipo.`
            }
        }
    }

    if (Object.keys(erroresUnidades).length > 0) errores.unidades = erroresUnidades
    return errores
}

const bloqueTieneErrores = (errores) => Object.keys(errores || {}).length > 0

const getResumenDetalle = (detalle) => {
    const tipo = String(detalle.tipo_equipo || '').trim() || 'Equipo'
    const marcaModelo = [detalle.marca, detalle.modelo]
        .map(v => String(v || '').trim())
        .filter(Boolean)
        .join(' ')
    const cantidad = Number(detalle.cantidad)
    const unidadesTexto = Number.isInteger(cantidad) && cantidad > 0
        ? `${cantidad} unidad${cantidad === 1 ? '' : 'es'}`
        : 'Sin cantidad'
    return [tipo, marcaModelo || 'Sin marca/modelo', unidadesTexto].join(' · ')
}

const getEstadoSeries = (detalle) => {
    const cantidadRaw = String(detalle.cantidad ?? '').trim()
    const cantidad = Number(cantidadRaw)
    const esValida = cantidadRaw !== '' && Number.isInteger(cantidad) && cantidad >= 1
    if (!esValida) return { texto: 'Define la cantidad', completo: false, count: 0, esperadas: 0 }
    const unidades = Array.isArray(detalle.unidades) ? detalle.unidades : []
    const count = Array.from({ length: cantidad }, (_, i) => String(unidades[i]?.serie || '').trim())
        .filter(Boolean).length
    return {
        texto: `${count} de ${cantidad} serie${cantidad === 1 ? '' : 's'}`,
        completo: count === cantidad,
        count,
        esperadas: cantidad
    }
}

const CompraEquiposDrawer = ({ open, onClose, marcas, modelos, prefillCompraId = '', onSave }) => {
    const [compraMode, setCompraMode] = useState('nueva')
    const [existingCompras, setExistingCompras] = useState([])
    const [selectedExistingCompra, setSelectedExistingCompra] = useState('')
    const [compraForm, setCompraForm] = useState(crearCompraForm)
    const [detalles, setDetalles] = useState(() => [crearDetalle(1)])
    const [isSaving, setIsSaving] = useState(false)
    const [ambientes, setAmbientes] = useState([])
    const [observacionesAbiertas, setObservacionesAbiertas] = useState(false)
    const [mostrarErrores, setMostrarErrores] = useState(false)
    const [saveError, setSaveError] = useState('')
    const [isDirty, setIsDirty] = useState(false)
    const [showCloseConfirm, setShowCloseConfirm] = useState(false)
    const nextKeyRef = useRef(2)
    const prefillAplicadoRef = useRef('')

    const cargarCatalogos = async () => {
        const [comprasRes, ambientesRes] = await Promise.all([
            supabase
                .from('compras_equipos')
                .select('id, orden_compra, razon_social, ruc, direccion, mes_calendario, fecha_compra, observaciones')
                .order('fecha_compra', { ascending: false }),
            supabase
                .from('ambientes')
                .select('*, piso:pisos(*)')
                .order('nombre')
        ])
        setExistingCompras(comprasRes.data || [])
        setAmbientes(ambientesRes.data || [])
    }

    useEffect(() => {
        if (open) cargarCatalogos()
    }, [open])

    useEffect(() => {
        if (!open) {
            prefillAplicadoRef.current = ''
            return
        }
        if (!prefillCompraId || existingCompras.length === 0) return
        if (prefillAplicadoRef.current === prefillCompraId) return
        const compra = existingCompras.find(c => c.id === prefillCompraId)
        if (!compra) return
        prefillAplicadoRef.current = prefillCompraId
        nextKeyRef.current = 2
        setCompraMode('existente')
        setSelectedExistingCompra(prefillCompraId)
        setCompraForm({
            orden_compra: compra.orden_compra,
            razon_social: compra.razon_social || '',
            ruc: compra.ruc || '',
            direccion: compra.direccion || '',
            mes_calendario: compra.mes_calendario || '',
            fecha_compra: compra.fecha_compra || fechaHoy(),
            observaciones: compra.observaciones || ''
        })
        setDetalles([crearDetalle(1)])
        setObservacionesAbiertas(false)
        setMostrarErrores(false)
        setSaveError('')
        setIsDirty(false)
    }, [open, prefillCompraId, existingCompras])

    const resetForm = () => {
        nextKeyRef.current = 2
        setCompraMode('nueva')
        setSelectedExistingCompra('')
        setCompraForm(crearCompraForm())
        setDetalles([crearDetalle(1)])
        setObservacionesAbiertas(false)
        setMostrarErrores(false)
        setSaveError('')
        setIsDirty(false)
    }

    const cambiarModo = (modo) => {
        if (modo === compraMode) return
        if (modo === 'nueva' && selectedExistingCompra) {
            setSelectedExistingCompra('')
            setCompraForm(crearCompraForm())
            setObservacionesAbiertas(false)
        }
        setCompraMode(modo)
        setMostrarErrores(false)
        setSaveError('')
        setIsDirty(true)
    }

    const seleccionarCompraExistente = (id) => {
        setSelectedExistingCompra(id)
        const compra = existingCompras.find(c => c.id === id)
        if (compra) {
            setCompraForm({
                orden_compra: compra.orden_compra,
                razon_social: compra.razon_social || '',
                ruc: compra.ruc || '',
                direccion: compra.direccion || '',
                mes_calendario: compra.mes_calendario || '',
                fecha_compra: compra.fecha_compra || fechaHoy(),
                observaciones: compra.observaciones || ''
            })
        } else {
            setCompraForm(prev => ({
                ...prev,
                orden_compra: '',
                razon_social: '',
                ruc: '',
                direccion: '',
                mes_calendario: '',
                observaciones: ''
            }))
        }
        setSaveError('')
        setIsDirty(true)
    }

    const handleCompraInputChange = (e) => {
        const { name, value } = e.target
        setCompraForm(prev => ({ ...prev, [name]: value }))
        setSaveError('')
        setIsDirty(true)
    }

    const handleDetalleChange = (index, field, value) => {
        setDetalles(prev => prev.map((detalle, i) => {
            if (i !== index) return detalle
            const actualizado = { ...detalle, [field]: value }

            if (field === 'tipo_equipo') {
                if (value !== 'Monitor') actualizado.tamano_pantalla = ''
                if (!esTipoComputoEquipo(value)) {
                    actualizado.procesador = ''
                    actualizado.ram = ''
                    actualizado.almacenamiento = ''
                    actualizado.tipo_almacenamiento = ''
                    actualizado.sistema_operativo = ''
                }
                if (!requiereMac(value)) {
                    actualizado.unidades = (actualizado.unidades || []).map(u => ({ ...u, direccion_mac: '' }))
                }
                if (value !== 'Estabilizador') {
                    actualizado.capacidad = ''
                    actualizado.numero_salidas = ''
                    actualizado.voltaje_proteccion = ''
                }
            }

            if (field === 'cantidad') {
                actualizado.unidades = sincronizarUnidades(
                    value,
                    detalle.unidades || [crearUnidad()]
                )
            }

            if (field === 'marca') {
                const texto = String(value || '')
                const textoNorm = texto.trim().toLowerCase()
                const anteriorNorm = String(detalle.marca || '').trim().toLowerCase()
                const marcaMatch = marcas.find(m =>
                    String(m.nombre || '').trim().toLowerCase() === textoNorm
                )
                actualizado.marca_id = marcaMatch ? String(marcaMatch.id) : ''

                if (anteriorNorm && textoNorm !== anteriorNorm) {
                    actualizado.modelo = ''
                    actualizado.modelo_id = ''
                } else {
                    const modeloTexto = String(actualizado.modelo || '').trim().toLowerCase()
                    if (actualizado.marca_id && modeloTexto) {
                        const modeloMatch = modelos.find(m =>
                            String(m.marca_id) === String(actualizado.marca_id)
                            && String(m.nombre || '').trim().toLowerCase() === modeloTexto
                        )
                        actualizado.modelo_id = modeloMatch ? String(modeloMatch.id) : ''
                    } else {
                        actualizado.modelo_id = ''
                    }
                }
            }

            if (field === 'modelo') {
                const textoNorm = String(value || '').trim().toLowerCase()
                const modeloMatch = actualizado.marca_id
                    ? modelos.find(m =>
                        String(m.marca_id) === String(actualizado.marca_id)
                        && String(m.nombre || '').trim().toLowerCase() === textoNorm
                    )
                    : null
                actualizado.modelo_id = modeloMatch ? String(modeloMatch.id) : ''
            }

            return actualizado
        }))
        setSaveError('')
        setIsDirty(true)
    }

    const handleUnidadChange = (index, unidadIndex, field, value) => {
        setDetalles(prev => prev.map((detalle, i) => {
            if (i !== index) return detalle
            const unidades = sincronizarUnidades(
                detalle.cantidad,
                detalle.unidades || [crearUnidad()]
            ).map((unidad, uIdx) => (
                uIdx === unidadIndex ? { ...unidad, [field]: value } : unidad
            ))
            return { ...detalle, unidades }
        }))
        setSaveError('')
        setIsDirty(true)
    }

    const toggleColapsado = (index) => {
        setDetalles(prev => prev.map((detalle, i) => (
            i === index ? { ...detalle, colapsado: !detalle.colapsado } : detalle
        )))
    }

    const toggleObservaciones = (index) => {
        setDetalles(prev => prev.map((detalle, i) => (
            i === index ? { ...detalle, obsAbierta: !detalle.obsAbierta } : detalle
        )))
    }

    const toggleLote = (index) => {
        setDetalles(prev => prev.map((detalle, i) => (
            i === index
                ? { ...detalle, loteAbierto: !detalle.loteAbierto, loteError: '' }
                : detalle
        )))
    }

    const handleLoteTextoChange = (index, value) => {
        setDetalles(prev => prev.map((detalle, i) => (
            i === index ? { ...detalle, loteTexto: value, loteError: '' } : detalle
        )))
        setSaveError('')
        setIsDirty(true)
    }

    const aplicarSeriesLote = (index) => {
        const detalle = detalles[index]
        if (!detalle) return
        const cantidadRaw = String(detalle.cantidad ?? '').trim()
        const cantidad = Number(cantidadRaw)
        if (cantidadRaw === '' || !Number.isInteger(cantidad) || cantidad < 1) {
            setDetalles(prev => prev.map((d, i) => (
                i === index
                    ? { ...d, loteError: 'Define una cantidad válida antes de aplicar las series.' }
                    : d
            )))
            return
        }
        const series = parsearSeries(detalle.loteTexto)
        if (series.length === 0) {
            setDetalles(prev => prev.map((d, i) => (
                i === index ? { ...d, loteError: 'Pega al menos una serie.' } : d
            )))
            return
        }
        if (series.length > cantidad) {
            setDetalles(prev => prev.map((d, i) => (
                i === index
                    ? {
                        ...d,
                        loteError: `Ingresaste ${series.length} series para ${cantidad} unidad${cantidad === 1 ? '' : 'es'}. Ajusta la lista antes de aplicar.`
                    }
                    : d
            )))
            return
        }
        setDetalles(prev => prev.map((d, i) => {
            if (i !== index) return d
            const base = sincronizarUnidades(cantidad, d.unidades || [crearUnidad()])
            const unidades = base.map((unidad, idx) => ({
                ...unidad,
                serie: series[idx] || ''
            }))
            return { ...d, unidades, loteAbierto: false, loteTexto: '', loteError: '' }
        }))
        setSaveError('')
        setIsDirty(true)
    }

    const generarCodigosPatrimoniales = (index) => {
        const detalle = detalles[index]
        if (!detalle) return
        const usados = new Set()
        detalles.forEach(d => {
            (d.unidades || []).forEach(u => {
                const codigo = String(u.codigo_patrimonial || '').trim().toLowerCase()
                if (codigo) usados.add(codigo)
            })
        })
        const baseOC = String(compraForm.orden_compra || 'OC')
            .trim()
            .replace(/[^A-Za-z0-9]+/g, '-')
            .replace(/^-+|-+$/g, '') || 'OC'
        const bloque = String(index + 1).padStart(2, '0')
        const nuevasUnidades = (detalle.unidades || []).map((unidad, uIdx) => {
            if (String(unidad.codigo_patrimonial || '').trim()) return unidad
            const numUnidad = String(uIdx + 1).padStart(2, '0')
            let intento = 0
            let candidato
            do {
                candidato = `P-${baseOC}-${bloque}-${numUnidad}${intento ? `-${intento}` : ''}`
                intento++
            } while (usados.has(candidato.toLowerCase()))
            usados.add(candidato.toLowerCase())
            return { ...unidad, codigo_patrimonial: candidato }
        })
        setDetalles(prev => prev.map((d, i) => (
            i === index ? { ...d, unidades: nuevasUnidades } : d
        )))
        setSaveError('')
        setIsDirty(true)
    }

    const agregarDetalle = () => {
        const nuevaKey = nextKeyRef.current++
        setDetalles(prev => {
            const erroresPrev = prev.map((d, i) => getErroresDetalle(d, i, prev))
            return [
                ...prev.map((d, i) => (
                    bloqueTieneErrores(erroresPrev[i]) ? d : { ...d, colapsado: true }
                )),
                crearDetalle(nuevaKey)
            ]
        })
        setSaveError('')
        setIsDirty(true)
    }

    const eliminarDetalle = (index) => {
        if (detalles.length <= 1) return
        setDetalles(prev => prev.filter((_, i) => i !== index))
        setSaveError('')
        setIsDirty(true)
    }

    const erroresCabecera = []
    if (compraMode === 'nueva' && !String(compraForm.orden_compra || '').trim()) {
        erroresCabecera.push('La orden de compra es obligatoria.')
    }
    if (compraMode === 'existente' && !selectedExistingCompra) {
        erroresCabecera.push('Selecciona una orden de compra existente.')
    }
    const erroresDetalles = detalles.map((detalle, index) =>
        getErroresDetalle(detalle, index, detalles)
    )
    const hayErroresDetalles = erroresDetalles.some(bloqueTieneErrores)

    const handleSave = async () => {
        setMostrarErrores(true)
        setSaveError('')

        const erroresActuales = detalles.map((detalle, index) =>
            getErroresDetalle(detalle, index, detalles)
        )
        const hayErrores = erroresCabecera.length > 0 || erroresActuales.some(bloqueTieneErrores)
        if (hayErrores) {
            setDetalles(prev => prev.map((detalle, i) => (
                bloqueTieneErrores(erroresActuales[i])
                    ? { ...detalle, colapsado: false }
                    : detalle
            )))
            return
        }

        const expanded = detalles.flatMap(detalle => {
            const cantidad = Number(detalle.cantidad)
            const base = { ...detalle }
            delete base.colapsado
            delete base.obsAbierta
            delete base.loteAbierto
            delete base.loteTexto
            delete base.loteError
            const unidades = detalle.unidades || []
            delete base.unidades
            return unidades.slice(0, cantidad).map(unidad => ({
                ...base,
                serie: String(unidad.serie || '').trim(),
                codigo_patrimonial: String(unidad.codigo_patrimonial || '').trim(),
                direccion_mac: String(unidad.direccion_mac || '').trim(),
                cantidad: 1
            }))
        })
        if (expanded.length === 0) {
            setSaveError('No se pudieron generar los equipos. Revisa los datos ingresados.')
            return
        }

        const compraFormNormalizado = compraMode === 'nueva'
            ? {
                ...compraForm,
                orden_compra: String(compraForm.orden_compra || '').trim(),
                razon_social: String(compraForm.razon_social || '').trim(),
                ruc: String(compraForm.ruc || '').trim(),
                direccion: String(compraForm.direccion || '').trim(),
                mes_calendario: String(compraForm.mes_calendario || '').trim(),
                observaciones: String(compraForm.observaciones || '').trim()
            }
            : compraForm

        setIsSaving(true)
        try {
            await onSave({
                compraForm: compraFormNormalizado,
                detalles: expanded,
                compraMode,
                selectedExistingCompra
            })
            resetForm()
            onClose()
        } catch {
            setSaveError('No se pudo registrar la compra. Revisa los datos e intenta de nuevo.')
        } finally {
            setIsSaving(false)
        }
    }

    const handleClose = () => {
        if (isDirty) {
            setShowCloseConfirm(true)
        } else {
            resetForm()
            onClose()
        }
    }

    const handleConfirmClose = () => {
        setShowCloseConfirm(false)
        resetForm()
        onClose()
    }

    const handleCancelClose = () => {
        setShowCloseConfirm(false)
    }

    const totalUnidades = detalles.reduce((sum, detalle) => {
        const cantidad = Number(detalle.cantidad)
        return sum + (Number.isInteger(cantidad) && cantidad > 0 ? cantidad : 0)
    }, 0)
    const totalCosto = detalles.reduce((sum, detalle) => {
        const cantidad = Number(detalle.cantidad)
        const unitario = Number(detalle.costo_unitario)
        return sum + (
            Number.isInteger(cantidad) && cantidad > 0 && Number.isFinite(unitario) && unitario > 0
                ? unitario * cantidad
                : 0
        )
    }, 0)

    return (
        <Drawer
            position="end"
            open={open}
            onOpenChange={(_, data) => {
                if (!data.open) handleClose()
            }}
            style={{ width: 'min(900px, 100vw)', maxWidth: '100vw' }}
        >
            <DrawerHeader className="border-b border-gray-200 bg-white">
                <DrawerHeaderTitle
                    action={
                        <Button appearance="subtle" icon={<DismissRegular />} onClick={handleClose} aria-label="Cerrar" />
                    }
                >
                    <div className="flex min-w-0 items-center gap-2">
                        <DesktopRegular className="shrink-0 text-xl text-slate-500" />
                        <div className="min-w-0">
                            <span className="block truncate text-lg font-semibold text-slate-800">
                                {compraMode === 'existente'
                                    ? `Agregar a ${formatearCodigoOC(compraForm.orden_compra) || 'orden existente'}`
                                    : 'Registrar Compra de Equipos'}
                            </span>
                            <p className="mt-0.5 text-xs text-gray-500">
                                {compraMode === 'existente'
                                    ? 'Agrega nuevos equipos a la orden de compra existente'
                                    : 'Ingresa los datos de la orden y los equipos adquiridos'}
                            </p>
                        </div>
                    </div>
                </DrawerHeaderTitle>
            </DrawerHeader>

            <DrawerBody
                className="space-y-5 overflow-x-hidden overflow-y-auto bg-gray-50/40 p-5 sm:p-6"
                style={{ maxHeight: 'calc(100vh - 140px)' }}
            >
                <div
                    className="inline-flex w-full items-center gap-1 rounded-lg bg-gray-100 p-1 sm:w-auto"
                    role="group"
                    aria-label="Modo de compra"
                >
                    <button
                        type="button"
                        aria-pressed={compraMode === 'nueva'}
                        onClick={() => cambiarModo('nueva')}
                        className={`flex-1 rounded-md px-3 py-1.5 text-sm transition-colors sm:flex-none ${
                            compraMode === 'nueva'
                                ? 'bg-white font-semibold text-blue-700 shadow-sm'
                                : 'text-gray-600 hover:text-gray-900'
                        }`}
                    >
                        Nueva orden de compra
                    </button>
                    <button
                        type="button"
                        aria-pressed={compraMode === 'existente'}
                        onClick={() => cambiarModo('existente')}
                        className={`flex-1 rounded-md px-3 py-1.5 text-sm transition-colors sm:flex-none ${
                            compraMode === 'existente'
                                ? 'bg-white font-semibold text-blue-700 shadow-sm'
                                : 'text-gray-600 hover:text-gray-900'
                        }`}
                    >
                        Agregar a orden existente
                    </button>
                </div>

                {saveError && (
                    <div className="rounded-md border border-gray-200 bg-white px-3 py-2 text-sm text-red-600">
                        {saveError}
                    </div>
                )}
                {mostrarErrores && (erroresCabecera.length > 0 || hayErroresDetalles) && (
                    <div className="rounded-md border border-gray-200 bg-white px-3 py-2 text-sm text-red-600">
                        <p className="font-medium">Revisa los campos marcados antes de registrar la compra.</p>
                        {erroresCabecera.length > 0 && (
                            <p className="mt-0.5 text-xs">{erroresCabecera.join(' ')}</p>
                        )}
                    </div>
                )}

                <section className="space-y-3">
                    <h3 className="text-sm font-semibold text-slate-700">
                        {compraMode === 'nueva' ? 'Orden de Compra' : 'Orden de Compra Existente'}
                    </h3>

                    {compraMode === 'existente' ? (
                        <div className="space-y-3">
                            <Field
                                label="Seleccionar orden de compra *"
                                required
                                className="min-w-0"
                                validationMessage={
                                    mostrarErrores && !selectedExistingCompra
                                        ? 'Selecciona una orden de compra.'
                                        : undefined
                                }
                                validationState={mostrarErrores && !selectedExistingCompra ? 'error' : undefined}
                            >
                                <Select
                                    className="w-full min-w-0"
                                    value={selectedExistingCompra}
                                    onChange={(e, data) => seleccionarCompraExistente(data.value)}
                                >
                                    <option value="">-- Seleccionar --</option>
                                    {existingCompras.map(compra => (
                                        <option key={compra.id} value={compra.id}>
                                            {formatearCodigoOC(compra.orden_compra)} — {compra.razon_social || 'Sin proveedor'}
                                        </option>
                                    ))}
                                </Select>
                            </Field>
                            {selectedExistingCompra && (
                                <div className="grid grid-cols-1 gap-3 rounded-lg border border-gray-200 bg-white p-3 sm:grid-cols-3">
                                    {[
                                        ['Orden de Compra', compraForm.orden_compra ? formatearCodigoOC(compraForm.orden_compra) : '—'],
                                        ['Razón Social', compraForm.razon_social || '—'],
                                        ['RUC', compraForm.ruc || '—'],
                                        ['Dirección', compraForm.direccion || '—'],
                                        ['Mes Calendario', compraForm.mes_calendario || '—'],
                                        ['Fecha de Compra', compraForm.fecha_compra || '—']
                                    ].map(([label, value]) => (
                                        <div key={label} className="min-w-0">
                                            <p className="text-[11px] uppercase tracking-wide text-gray-400">{label}</p>
                                            <p className="truncate text-sm font-medium text-slate-700" title={value}>{value}</p>
                                        </div>
                                    ))}
                                </div>
                            )}
                            {selectedExistingCompra && compraForm.observaciones.trim() && (
                                <div className="rounded-lg border border-gray-200 bg-white px-3 py-2">
                                    <p className="text-[11px] uppercase tracking-wide text-gray-400">Observaciones</p>
                                    <p className="mt-0.5 whitespace-pre-wrap text-sm text-slate-700">
                                        {compraForm.observaciones}
                                    </p>
                                </div>
                            )}
                        </div>
                    ) : (
                        <div className="space-y-3">
                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                                <Field
                                    label="Orden de Compra *"
                                    required
                                    className="min-w-0"
                                    validationMessage={
                                        mostrarErrores && !String(compraForm.orden_compra || '').trim()
                                            ? 'Ingresa la orden de compra.'
                                            : undefined
                                    }
                                    validationState={
                                        mostrarErrores && !String(compraForm.orden_compra || '').trim()
                                            ? 'error'
                                            : undefined
                                    }
                                >
                                    <Input
                                        className="w-full min-w-0"
                                        name="orden_compra"
                                        value={compraForm.orden_compra}
                                        onChange={handleCompraInputChange}
                                        placeholder="OC 2026-089"
                                    />
                                </Field>
                                <Field label="Razón Social" className="min-w-0">
                                    <Input
                                        className="w-full min-w-0"
                                        name="razon_social"
                                        value={compraForm.razon_social}
                                        onChange={handleCompraInputChange}
                                        placeholder="Razón social del proveedor"
                                    />
                                </Field>
                                <Field label="RUC" className="min-w-0">
                                    <Input
                                        className="w-full min-w-0"
                                        name="ruc"
                                        value={compraForm.ruc}
                                        onChange={handleCompraInputChange}
                                        placeholder="20XXXXXXXXX"
                                        maxLength={11}
                                    />
                                </Field>
                            </div>
                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                                <Field label="Dirección" className="min-w-0">
                                    <Input
                                        className="w-full min-w-0"
                                        name="direccion"
                                        value={compraForm.direccion}
                                        onChange={handleCompraInputChange}
                                        placeholder="Dirección del proveedor"
                                    />
                                </Field>
                                <Field label="Mes Calendario" className="min-w-0">
                                    <Input
                                        className="w-full min-w-0"
                                        name="mes_calendario"
                                        value={compraForm.mes_calendario}
                                        onChange={handleCompraInputChange}
                                        placeholder="Ej. Enero 2026"
                                    />
                                </Field>
                                <Field label="Fecha de Compra" className="min-w-0">
                                    <Input
                                        className="w-full min-w-0"
                                        type="date"
                                        name="fecha_compra"
                                        value={compraForm.fecha_compra}
                                        onChange={handleCompraInputChange}
                                    />
                                </Field>
                            </div>
                            <div className="rounded-lg border border-gray-200 bg-white">
                                <button
                                    type="button"
                                    onClick={() => setObservacionesAbiertas(prev => !prev)}
                                    className="flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-sm text-gray-600 hover:bg-gray-50"
                                    aria-expanded={observacionesAbiertas}
                                >
                                    <span className="font-medium">
                                        Observaciones <span className="text-xs font-normal text-gray-400">(opcional)</span>
                                    </span>
                                    <span className="flex min-w-0 items-center gap-2">
                                        {!observacionesAbiertas && compraForm.observaciones.trim() && (
                                            <span className="max-w-[280px] truncate text-xs text-gray-400">
                                                {compraForm.observaciones.trim()}
                                            </span>
                                        )}
                                        {observacionesAbiertas ? <ChevronUpRegular /> : <ChevronDownRegular />}
                                    </span>
                                </button>
                                {observacionesAbiertas && (
                                    <div className="px-3 pb-3">
                                        <Textarea
                                            className="w-full min-w-0"
                                            name="observaciones"
                                            value={compraForm.observaciones}
                                            onChange={handleCompraInputChange}
                                            rows={2}
                                            placeholder="Notas sobre la compra..."
                                        />
                                    </div>
                                )}
                            </div>
                        </div>
                    )}
                </section>

                <section className="space-y-3">
                    <div className="flex items-center justify-between gap-3">
                        <h3 className="text-sm font-semibold text-slate-700">Equipos Adquiridos</h3>
                        <Button
                            appearance="outline"
                            icon={<AddRegular />}
                            onClick={agregarDetalle}
                            size="small"
                        >
                            Agregar otro equipo
                        </Button>
                    </div>

                    <div className="space-y-3">
                        {detalles.map((detalle, index) => {
                            const errores = erroresDetalles[index] || {}
                            const esComputo = esTipoComputoEquipo(detalle.tipo_equipo)
                            const esMonitor = detalle.tipo_equipo === 'Monitor'
                            const esEstabilizador = detalle.tipo_equipo === 'Estabilizador'
                            const usaMac = requiereMac(detalle.tipo_equipo)
                            const cantidadRaw = String(detalle.cantidad ?? '').trim()
                            const cantidad = Number(cantidadRaw)
                            const cantidadValida = cantidadRaw !== '' && Number.isInteger(cantidad) && cantidad >= 1
                            const esIndividual = cantidadValida && cantidad === 1
                            const esMultiple = cantidadValida && cantidad > 1
                            const seriesEstado = getEstadoSeries(detalle)
                            const resumen = getResumenDetalle(detalle)
                            const modelosDisponibles = detalle.marca_id
                                ? modelos.filter(m => String(m.marca_id) === String(detalle.marca_id))
                                : []
                            const hayPatrimonialesVacios = (detalle.unidades || []).some(
                                u => !String(u.codigo_patrimonial || '').trim()
                            )
                            const mostrarErrorSeries = mostrarErrores || /duplicad/i.test(String(errores.series || ''))
                            const mostrarErrorPatrimonial = mostrarErrores || /duplicad/i.test(String(errores.patrimonial || ''))
                            const unidad0 = detalle.unidades?.[0] || crearUnidad()
                            const gridUnidades = usaMac ? GRID_UNIDADES_CON_MAC : GRID_UNIDADES_SIN_MAC

                            return (
                                <div
                                    key={detalle.key}
                                    className="min-w-0 rounded-lg border border-gray-200 bg-white p-4 shadow-sm"
                                >
                                    <div className="flex items-center justify-between gap-2">
                                        <button
                                            type="button"
                                            onClick={() => toggleColapsado(index)}
                                            className="flex min-w-0 flex-1 items-center gap-2 text-left"
                                            aria-expanded={!detalle.colapsado}
                                        >
                                            <span className="shrink-0 text-xs font-semibold uppercase tracking-wide text-slate-500">
                                                Equipo #{index + 1}
                                            </span>
                                            <span className="truncate text-sm font-medium text-slate-800" title={resumen}>
                                                · {resumen}
                                            </span>
                                        </button>
                                        <div className="flex shrink-0 items-center gap-1">
                                            <Button
                                                appearance="subtle"
                                                size="small"
                                                icon={detalle.colapsado ? <ChevronDownRegular /> : <ChevronUpRegular />}
                                                onClick={() => toggleColapsado(index)}
                                                aria-label={detalle.colapsado ? 'Expandir equipo' : 'Colapsar equipo'}
                                            />
                                            {detalles.length > 1 && (
                                                <Menu>
                                                    <MenuTrigger disableButtonEnhancement>
                                                        <Button
                                                            appearance="subtle"
                                                            size="small"
                                                            icon={<MoreHorizontalRegular />}
                                                            aria-label="Más acciones del equipo"
                                                        />
                                                    </MenuTrigger>
                                                    <MenuPopover>
                                                        <MenuList>
                                                            <MenuItem
                                                                icon={<DeleteRegular />}
                                                                className="text-red-600"
                                                                onClick={() => eliminarDetalle(index)}
                                                            >
                                                                Eliminar equipo
                                                            </MenuItem>
                                                        </MenuList>
                                                    </MenuPopover>
                                                </Menu>
                                            )}
                                        </div>
                                    </div>

                                    {!detalle.colapsado && (
                                        <div className="mt-4 space-y-4">
                                            <div className="space-y-2">
                                                <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                                                    Identificación
                                                </h4>
                                                <div className="equipos-identificacion-grid">
                                                    <Field
                                                        label="Tipo de Equipo *"
                                                        required
                                                        className="min-w-0"
                                                        validationMessage={mostrarErrores && errores.tipo_equipo ? errores.tipo_equipo : undefined}
                                                        validationState={mostrarErrores && errores.tipo_equipo ? 'error' : undefined}
                                                    >
                                                        <Select
                                                            className="w-full min-w-0"
                                                            value={detalle.tipo_equipo}
                                                            onChange={(e, data) => handleDetalleChange(index, 'tipo_equipo', data.value)}
                                                        >
                                                            <option value="">-- Seleccionar --</option>
                                                            {TIPOS_EQUIPO_OPTGROUPS.map(grupo => (
                                                                <optgroup key={grupo.label} label={grupo.label}>
                                                                    {grupo.options.map(opcion => (
                                                                        <option key={opcion} value={opcion}>{opcion}</option>
                                                                    ))}
                                                                </optgroup>
                                                            ))}
                                                        </Select>
                                                    </Field>

                                                    <Field label="Marca" className="min-w-0">
                                                        <Combobox
                                                            className="w-full min-w-0"
                                                            freeform
                                                            value={detalle.marca}
                                                            onChange={(e) => handleDetalleChange(index, 'marca', e.target.value)}
                                                            onOptionSelect={(e, data) => {
                                                                if (data.optionValue) {
                                                                    handleDetalleChange(index, 'marca', data.optionValue)
                                                                }
                                                            }}
                                                            placeholder="Ej. HP, Lenovo"
                                                        >
                                                            {marcas.map(marca => (
                                                                <Option key={marca.id} value={marca.nombre} text={marca.nombre}>
                                                                    {marca.nombre}
                                                                </Option>
                                                            ))}
                                                        </Combobox>
                                                    </Field>

                                                    <Field label="Modelo" className="min-w-0">
                                                        <Combobox
                                                            className="w-full min-w-0"
                                                            freeform
                                                            value={detalle.modelo}
                                                            onChange={(e) => handleDetalleChange(index, 'modelo', e.target.value)}
                                                            onOptionSelect={(e, data) => {
                                                                if (data.optionValue) {
                                                                    handleDetalleChange(index, 'modelo', data.optionValue)
                                                                }
                                                            }}
                                                            placeholder="Ej. ProBook 450"
                                                        >
                                                            {modelosDisponibles.map(modelo => (
                                                                <Option key={modelo.id} value={modelo.nombre} text={modelo.nombre}>
                                                                    {modelo.nombre}
                                                                </Option>
                                                            ))}
                                                        </Combobox>
                                                    </Field>

                                                    <Field label="Condición" className="min-w-0">
                                                        <Select
                                                            className="w-full min-w-0"
                                                            value={detalle.condicion}
                                                            onChange={(e, data) => handleDetalleChange(index, 'condicion', data.value)}
                                                        >
                                                            {CONDICIONES.map(condicion => (
                                                                <option key={condicion} value={condicion}>{condicion}</option>
                                                            ))}
                                                        </Select>
                                                    </Field>
                                                </div>
                                            </div>

                                            <div className="space-y-2">
                                                <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                                                    Cantidad y Compra
                                                </h4>
                                                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                                                    <Field
                                                        label="Cantidad *"
                                                        required
                                                        className="min-w-0"
                                                        validationMessage={mostrarErrores && errores.cantidad ? errores.cantidad : undefined}
                                                        validationState={mostrarErrores && errores.cantidad ? 'error' : undefined}
                                                    >
                                                        <Input
                                                            className="w-full min-w-0"
                                                            type="number"
                                                            min={1}
                                                            step={1}
                                                            value={detalle.cantidad}
                                                            onChange={(e) => handleDetalleChange(index, 'cantidad', e.target.value)}
                                                        />
                                                    </Field>
                                                    <Field
                                                        label="Costo Unitario (S/) (opcional)"
                                                        className="min-w-0"
                                                        validationMessage={mostrarErrores && errores.costo_unitario ? errores.costo_unitario : undefined}
                                                        validationState={mostrarErrores && errores.costo_unitario ? 'error' : undefined}
                                                    >
                                                        <Input
                                                            className="w-full min-w-0"
                                                            type="number"
                                                            min={0}
                                                            step="0.01"
                                                            value={detalle.costo_unitario}
                                                            onChange={(e) => handleDetalleChange(index, 'costo_unitario', e.target.value)}
                                                            placeholder="0.00"
                                                        />
                                                    </Field>
                                                    <Field label="Ubicación en Almacén (opcional)" className="min-w-0">
                                                        <Select
                                                            className="w-full min-w-0"
                                                            value={detalle.ubicacion}
                                                            onChange={(e, data) => handleDetalleChange(index, 'ubicacion', data.value)}
                                                        >
                                                            <option value="">-- Seleccionar --</option>
                                                            {ambientes.map(ambiente => (
                                                                <option key={ambiente.id} value={ambiente.nombre}>
                                                                    {ambiente.nombre}{ambiente.piso ? ` · ${ambiente.piso.nombre}` : ''}
                                                                </option>
                                                            ))}
                                                        </Select>
                                                    </Field>
                                                </div>
                                            </div>

                                            {esComputo && (
                                                <div className="space-y-2">
                                                    <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                                                        Especificaciones de Cómputo
                                                    </h4>
                                                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                                                        <Field label="Procesador" className="min-w-0 sm:col-span-2">
                                                            <Input
                                                                className="w-full min-w-0"
                                                                value={detalle.procesador}
                                                                onChange={(e) => handleDetalleChange(index, 'procesador', e.target.value)}
                                                                placeholder="Ej. Intel i5 12va gen"
                                                            />
                                                        </Field>
                                                        <Field label="RAM" className="min-w-0">
                                                            <Input
                                                                className="w-full min-w-0"
                                                                value={detalle.ram}
                                                                onChange={(e) => handleDetalleChange(index, 'ram', e.target.value)}
                                                                placeholder="Ej. 16 GB"
                                                            />
                                                        </Field>
                                                        <Field label="Almacenamiento" className="min-w-0">
                                                            <Input
                                                                className="w-full min-w-0"
                                                                value={detalle.almacenamiento}
                                                                onChange={(e) => handleDetalleChange(index, 'almacenamiento', e.target.value)}
                                                                placeholder="Ej. 512 GB SSD"
                                                            />
                                                        </Field>
                                                        <Field label="Tipo de Almacenamiento" className="min-w-0">
                                                            <Select
                                                                className="w-full min-w-0"
                                                                value={detalle.tipo_almacenamiento}
                                                                onChange={(e, data) => handleDetalleChange(index, 'tipo_almacenamiento', data.value)}
                                                            >
                                                                <option value="">-- Seleccionar --</option>
                                                                {TIPOS_ALMACENAMIENTO.map(tipo => (
                                                                    <option key={tipo} value={tipo}>{tipo}</option>
                                                                ))}
                                                            </Select>
                                                        </Field>
                                                        <Field label="Sistema Operativo" className="min-w-0">
                                                            <Input
                                                                className="w-full min-w-0"
                                                                value={detalle.sistema_operativo}
                                                                onChange={(e) => handleDetalleChange(index, 'sistema_operativo', e.target.value)}
                                                                placeholder="Ej. Windows 11 Pro"
                                                            />
                                                        </Field>
                                                    </div>
                                                </div>
                                            )}

                                            {esMonitor && (
                                                <div className="space-y-2">
                                                    <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                                                        Especificaciones de Monitor
                                                    </h4>
                                                    <div className="max-w-xs">
                                                        <Field label="Tamaño de Pantalla" className="min-w-0">
                                                            <Input
                                                                className="w-full min-w-0"
                                                                value={detalle.tamano_pantalla}
                                                                onChange={(e) => handleDetalleChange(index, 'tamano_pantalla', e.target.value)}
                                                                placeholder="Ej. 21.5 pulgadas"
                                                            />
                                                        </Field>
                                                    </div>
                                                </div>
                                            )}

                                            {esEstabilizador && (
                                                <div className="space-y-2">
                                                    <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                                                        Datos del Estabilizador
                                                    </h4>
                                                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                                                        <Field label="Capacidad (VA/Watts)" className="min-w-0">
                                                            <Input
                                                                className="w-full min-w-0"
                                                                value={detalle.capacidad}
                                                                onChange={(e) => handleDetalleChange(index, 'capacidad', e.target.value)}
                                                                placeholder="Ej. 1000 VA / 600 W"
                                                                maxLength={50}
                                                            />
                                                        </Field>
                                                        <Field
                                                            label="Número de tomacorrientes / salidas"
                                                            className="min-w-0"
                                                            validationMessage={mostrarErrores && errores.numero_salidas ? errores.numero_salidas : undefined}
                                                            validationState={mostrarErrores && errores.numero_salidas ? 'error' : undefined}
                                                        >
                                                            <Input
                                                                className="w-full min-w-0"
                                                                type="number"
                                                                min={0}
                                                                step={1}
                                                                value={detalle.numero_salidas}
                                                                onChange={(e) => handleDetalleChange(index, 'numero_salidas', e.target.value)}
                                                                placeholder="Ej. 6"
                                                            />
                                                        </Field>
                                                        <Field label="Voltaje / Protección (opcional)" className="min-w-0">
                                                            <Input
                                                                className="w-full min-w-0"
                                                                value={detalle.voltaje_proteccion}
                                                                onChange={(e) => handleDetalleChange(index, 'voltaje_proteccion', e.target.value)}
                                                                placeholder="Ej. 220 V, regulador automático"
                                                                maxLength={100}
                                                            />
                                                        </Field>
                                                    </div>
                                                </div>
                                            )}

                                            <div className="space-y-2">
                                                <div className="flex flex-wrap items-center justify-between gap-2">
                                                    <div className="min-w-0">
                                                        <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                                                            {esMultiple
                                                                ? `Identificadores de las ${cantidad} unidades`
                                                                : 'Identificadores'}
                                                        </h4>
                                                        {esMultiple && (
                                                            <p className={`text-[11px] ${seriesEstado.completo ? 'text-slate-700' : 'text-slate-500'}`}>
                                                                {seriesEstado.texto}
                                                            </p>
                                                        )}
                                                    </div>
                                                    <div className="flex flex-wrap items-center gap-1">
                                                        {esMultiple && (
                                                            <Button
                                                                appearance="subtle"
                                                                size="small"
                                                                onClick={() => toggleLote(index)}
                                                                aria-expanded={detalle.loteAbierto}
                                                            >
                                                                Pegar series en lote
                                                            </Button>
                                                        )}
                                                        {cantidadValida && hayPatrimonialesVacios && (
                                                            <Button
                                                                appearance="subtle"
                                                                size="small"
                                                                onClick={() => generarCodigosPatrimoniales(index)}
                                                            >
                                                                Autogenerar patrimoniales
                                                            </Button>
                                                        )}
                                                    </div>
                                                </div>

                                                {esIndividual && (
                                                    <div className={`grid grid-cols-1 gap-3 ${usaMac ? 'sm:grid-cols-3' : 'sm:grid-cols-2'}`}>
                                                        <Field
                                                            label="Serie *"
                                                            required
                                                            className="min-w-0"
                                                            validationMessage={mostrarErrorSeries ? errores.series : undefined}
                                                            validationState={mostrarErrorSeries && errores.series ? 'error' : undefined}
                                                        >
                                                            <Input
                                                                className="w-full min-w-0"
                                                                value={unidad0.serie}
                                                                onChange={(e) => handleUnidadChange(index, 0, 'serie', e.target.value)}
                                                                placeholder="N° de serie único"
                                                                aria-label="Serie"
                                                            />
                                                        </Field>
                                                        <Field
                                                            label="Código Patrimonial (opcional)"
                                                            className="min-w-0"
                                                            validationMessage={mostrarErrorPatrimonial ? errores.patrimonial : undefined}
                                                            validationState={mostrarErrorPatrimonial && errores.patrimonial ? 'error' : undefined}
                                                        >
                                                            <Input
                                                                className="w-full min-w-0"
                                                                value={unidad0.codigo_patrimonial}
                                                                onChange={(e) => handleUnidadChange(index, 0, 'codigo_patrimonial', e.target.value)}
                                                                placeholder="Ej. P-2026-001"
                                                            />
                                                        </Field>
                                                        {usaMac && (
                                                            <Field label="Dirección MAC (opcional)" className="min-w-0">
                                                                <Input
                                                                    className="w-full min-w-0"
                                                                    value={unidad0.direccion_mac}
                                                                    onChange={(e) => handleUnidadChange(index, 0, 'direccion_mac', e.target.value)}
                                                                    placeholder="Ej. AA:BB:CC:DD:EE:FF"
                                                                />
                                                            </Field>
                                                        )}
                                                    </div>
                                                )}

                                                {esMultiple && (
                                                    <div className="space-y-2">
                                                        {detalle.loteAbierto && (
                                                            <div className="rounded-md border border-gray-200 bg-white p-3">
                                                                <Field
                                                                    label="Pegar series"
                                                                    className="min-w-0"
                                                                    validationMessage={detalle.loteError || undefined}
                                                                    validationState={detalle.loteError ? 'error' : undefined}
                                                                >
                                                                    <Textarea
                                                                        className="w-full min-w-0"
                                                                        value={detalle.loteTexto}
                                                                        onChange={(e) => handleLoteTextoChange(index, e.target.value)}
                                                                        rows={2}
                                                                        placeholder={`Una serie por línea o separadas por coma (${cantidad} en total)`}
                                                                    />
                                                                </Field>
                                                                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                                                                    <span className="text-[11px] text-gray-500">
                                                                        Una serie por línea o separadas por coma.
                                                                    </span>
                                                                    <div className="flex gap-1">
                                                                        <Button
                                                                            appearance="secondary"
                                                                            size="small"
                                                                            onClick={() => toggleLote(index)}
                                                                        >
                                                                            Cancelar
                                                                        </Button>
                                                                        <Button
                                                                            appearance="outline"
                                                                            size="small"
                                                                            onClick={() => aplicarSeriesLote(index)}
                                                                        >
                                                                            Aplicar series
                                                                        </Button>
                                                                    </div>
                                                                </div>
                                                            </div>
                                                        )}

                                                        <div className="divide-y divide-gray-100 overflow-hidden rounded-md border border-gray-200">
                                                            <div className={`hidden gap-2 bg-gray-50 px-3 py-1.5 text-[11px] font-medium uppercase tracking-wide text-slate-500 sm:grid ${gridUnidades}`}>
                                                                <span>#</span>
                                                                <span>Serie *</span>
                                                                <span>Código Patrimonial</span>
                                                                {usaMac && <span>Dirección MAC</span>}
                                                            </div>
                                                            {Array.from({ length: cantidad }, (_, uIdx) => {
                                                                const unidad = detalle.unidades?.[uIdx] || crearUnidad()
                                                                const errorSerieUnidad = mostrarErrores && errores.unidades?.[uIdx]
                                                                return (
                                                                    <div
                                                                        key={uIdx}
                                                                        className={`grid grid-cols-1 gap-2 px-3 py-2 sm:items-center ${gridUnidades}`}
                                                                    >
                                                                        <span className="text-xs font-medium text-slate-400">#{uIdx + 1}</span>
                                                                        <Input
                                                                            size="small"
                                                                            className="w-full min-w-0"
                                                                            value={unidad.serie}
                                                                            onChange={(e) => handleUnidadChange(index, uIdx, 'serie', e.target.value)}
                                                                            placeholder="Serie *"
                                                                            aria-label={`Serie de la unidad ${uIdx + 1}`}
                                                                            style={errorSerieUnidad ? { borderColor: '#dc2626' } : undefined}
                                                                        />
                                                                        <Input
                                                                            size="small"
                                                                            className="w-full min-w-0"
                                                                            value={unidad.codigo_patrimonial}
                                                                            onChange={(e) => handleUnidadChange(index, uIdx, 'codigo_patrimonial', e.target.value)}
                                                                            placeholder="Opcional"
                                                                            aria-label={`Código patrimonial de la unidad ${uIdx + 1}`}
                                                                        />
                                                                        {usaMac && (
                                                                            <Input
                                                                                size="small"
                                                                                className="w-full min-w-0"
                                                                                value={unidad.direccion_mac}
                                                                                onChange={(e) => handleUnidadChange(index, uIdx, 'direccion_mac', e.target.value)}
                                                                                placeholder="Opcional"
                                                                                aria-label={`Dirección MAC de la unidad ${uIdx + 1}`}
                                                                            />
                                                                        )}
                                                                    </div>
                                                                )
                                                            })}
                                                        </div>

                                                        {mostrarErrorSeries && errores.series && (
                                                            <p className="text-xs text-red-600">{errores.series}</p>
                                                        )}
                                                        {mostrarErrorPatrimonial && errores.patrimonial && (
                                                            <p className="text-xs text-red-600">{errores.patrimonial}</p>
                                                        )}
                                                    </div>
                                                )}

                                                {!cantidadValida && (
                                                    <p className="text-xs text-slate-500">
                                                        Ingresa una cantidad válida para configurar los identificadores.
                                                    </p>
                                                )}
                                            </div>

                                            <div className="rounded-lg border border-gray-200 bg-white">
                                                <button
                                                    type="button"
                                                    onClick={() => toggleObservaciones(index)}
                                                    className="flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-sm text-gray-600 hover:bg-gray-50"
                                                    aria-expanded={detalle.obsAbierta}
                                                >
                                                    <span className="font-medium">
                                                        Observaciones del equipo <span className="text-xs font-normal text-gray-400">(opcional)</span>
                                                    </span>
                                                    <span className="flex min-w-0 items-center gap-2">
                                                        {!detalle.obsAbierta && String(detalle.other || '').trim() && (
                                                            <span className="max-w-[280px] truncate text-xs text-gray-400">
                                                                {String(detalle.other).trim()}
                                                            </span>
                                                        )}
                                                        {detalle.obsAbierta ? <ChevronUpRegular /> : <ChevronDownRegular />}
                                                    </span>
                                                </button>
                                                {detalle.obsAbierta && (
                                                    <div className="px-3 pb-3">
                                                        <Textarea
                                                            className="w-full min-w-0"
                                                            value={detalle.other}
                                                            onChange={(e) => handleDetalleChange(index, 'other', e.target.value)}
                                                            rows={2}
                                                            placeholder="Notas adicionales para este equipo..."
                                                        />
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    )}
                                </div>
                            )
                        })}
                    </div>
                </section>
            </DrawerBody>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-200 bg-white p-4">
                <div className="text-xs text-gray-500">
                    <span className="font-medium text-slate-700">
                        {totalUnidades} equipo{totalUnidades !== 1 ? 's' : ''}
                    </span>
                    {' '}en {detalles.length} bloque{detalles.length !== 1 ? 's' : ''}
                    {totalCosto > 0 && (
                        <span className="ml-2 font-medium text-slate-700">
                            · Total: S/ {totalCosto.toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </span>
                    )}
                </div>
                <div className="flex items-center gap-2">
                    <Button appearance="secondary" onClick={handleClose} disabled={isSaving}>
                        Cancelar
                    </Button>
                    <Button appearance="primary" onClick={handleSave} disabled={isSaving}>
                        {isSaving ? 'Guardando...' : 'Registrar Compra'}
                    </Button>
                </div>
            </div>

            <Dialog open={showCloseConfirm} onOpenChange={(_, data) => setShowCloseConfirm(data.open)}>
                <DialogSurface className="border border-gray-200 bg-white shadow-sm">
                    <DialogBody>
                        <DialogTitle className="text-sm font-semibold text-slate-800">¿Descartar cambios?</DialogTitle>
                        <DialogContent className="text-xs text-gray-500">
                            Hay cambios sin guardar. Si cierras ahora, se perderán los datos modificados.
                        </DialogContent>
                        <DialogActions>
                            <Button appearance="secondary" onClick={handleCancelClose} size="small">
                                Seguir editando
                            </Button>
                            <Button appearance="primary" onClick={handleConfirmClose} size="small">
                                Descartar cambios
                            </Button>
                        </DialogActions>
                    </DialogBody>
                </DialogSurface>
            </Dialog>
        </Drawer>
    )
}

export default CompraEquiposDrawer
