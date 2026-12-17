import { Fragment, useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Accordion,
  AccordionHeader,
  AccordionItem,
  AccordionPanel,
  Badge,
  Body1,
  Button,
  Card,
  CardHeader,
  Caption1,
  Divider,
  MessageBar,
  MessageBarBody,
  MessageBarTitle,
  ProgressBar,
  Skeleton,
  SkeletonItem,
  Subtitle2,
  Title2,
  makeStyles,
  tokens
} from '@fluentui/react-components'
import {
  ArrowRightRegular,
  ArrowSyncRegular,
  CheckmarkCircleRegular,
  ClipboardTaskRegular,
  ClockRegular,
  DesktopRegular,
  DocumentRegular,
  MoneyRegular,
  PeopleRegular
} from '@fluentui/react-icons'
import { supabase } from '../lib/supabaseClient'
import { getFechaLocalISO, TIPOS_TONER } from '../lib/utils'

const ESTADO_BADGE = {
  Pendiente: 'severe',
  'En proceso': 'brand',
  Resuelto: 'success',
  Completado: 'success',
  Cerrado: 'neutral'
}

const ESTADO_BIEN_BADGE = {
  Activo: 'success',
  Disponible: 'success',
  Asignado: 'brand',
  Agotado: 'danger',
  Inactivo: 'warning',
  'Dado de Baja': 'danger'
}

const ESTADO_BIEN_PROGRESS = {
  Activo: 'success',
  Disponible: 'success',
  Asignado: 'brand',
  Agotado: 'error',
  Inactivo: 'warning',
  'Dado de Baja': 'error'
}

const TIPO_ACTIVIDAD = {
  incidencia: 'Incidencia',
  publicacion: 'Publicación',
  correo: 'Correo',
  contrasena: 'Contraseña',
  otra: 'Otra actividad'
}

const ESTADO_ACCORDION_ICON_STYLE = {
  flex: '0 0 auto'
}

const statsIniciales = {
  totalBienes: 0,
  totalPersonas: 0,
  asignacionesActivas: 0,
  atencionesPendientes: 0,
  finalizadasHoy: 0,
  valorTotal: 0
}

const getNombrePersona = (persona) => {
  if (!persona) return 'Sin persona'
  const nombre = [persona.nombres, persona.apellidos].filter(Boolean).join(' ').trim()
  return nombre || 'Sin nombre'
}

const getDetalleActividad = (a) => {
  switch (a.tipo_actividad) {
    case 'publicacion':
      return a.descripcion || a.seccion_publicacion || ''
    case 'correo':
      return a.cuenta_creada || a.descripcion || ''
    case 'contrasena':
      return a.usuario_restablecido || a.descripcion || ''
    case 'otra':
      return a.descripcion || ''
    default:
      return [a.tipo_problema, a.descripcion].filter(Boolean).join(' — ')
  }
}

const formatHora = (fecha) =>
  fecha.toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' })

const formatFechaHora = (valor) => {
  if (!valor) return ''
  const fecha = new Date(valor)
  if (Number.isNaN(fecha.getTime())) return ''
  const dia = fecha.toLocaleDateString('es-PE', { day: '2-digit', month: 'short' })
  const hora = fecha.toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' })
  return `${dia}, ${hora}`
}

const formatMoneda = (valor) =>
  `S/ ${Number(valor || 0).toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

const obtenerDatosDashboard = async () => {
  const hoy = getFechaLocalISO()

  const [
    bienesCnt, personasCnt, asignacionesCnt,
    pendientesCnt, finalizadasHoyCnt, valorRes,
    recientesRes, bienesEstadoRes
  ] = await Promise.all([
    supabase.from('bienes').select('*', { count: 'exact', head: true }),
    supabase.from('personas').select('*', { count: 'exact', head: true }),
    supabase.from('asignaciones').select('*', { count: 'exact', head: true }).eq('estado_asignacion', 'Activo'),
    supabase.from('bitacora').select('*', { count: 'exact', head: true }).in('estado', ['Pendiente', 'En proceso']),
    supabase.from('bitacora').select('*', { count: 'exact', head: true }).in('estado', ['Resuelto', 'Completado', 'Cerrado']).eq('fecha_cierre', hoy),
    supabase.from('bienes').select('valor_compra'),
    supabase.from('bitacora').select('*, persona:personas(nombres, apellidos)').order('created_at', { ascending: false }).limit(5),
    supabase.from('bienes').select('estado, tipo_equipo')
  ])

  const respuestas = [
    bienesCnt, personasCnt, asignacionesCnt,
    pendientesCnt, finalizadasHoyCnt, valorRes,
    recientesRes, bienesEstadoRes
  ]
  const fallo = respuestas.find((r) => r?.error)
  if (fallo) throw fallo.error

  const sumaValor = (valorRes.data || []).reduce(
    (s, i) => s + (Number(i.valor_compra) || 0),
    0
  )

  const estadoMap = {}
  ;(bienesEstadoRes.data || []).forEach((b) => {
    const estado = b.estado || 'Sin estado'
    const tipo = b.tipo_equipo || 'Sin tipo'
    if (!estadoMap[estado]) estadoMap[estado] = { total: 0, tipos: {} }
    estadoMap[estado].total += 1
    estadoMap[estado].tipos[tipo] = (estadoMap[estado].tipos[tipo] || 0) + 1
  })

  return {
    stats: {
      totalBienes: bienesCnt.count || 0,
      totalPersonas: personasCnt.count || 0,
      asignacionesActivas: asignacionesCnt.count || 0,
      atencionesPendientes: pendientesCnt.count || 0,
      finalizadasHoy: finalizadasHoyCnt.count || 0,
      valorTotal: sumaValor
    },
    recientes: recientesRes.data || [],
    bienesPorEstado: Object.entries(estadoMap)
      .map(([estado, data]) => ({
        estado,
        total: data.total,
        tipos: Object.entries(data.tipos).sort((a, b) => b[1] - a[1])
      }))
      .sort((a, b) => b.total - a.total)
  }
}

const useStyles = makeStyles({
  page: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalL
  },
  header: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: tokens.spacingHorizontalM
  },
  headerText: {
    display: 'flex',
    flexDirection: 'column',
    gap: '2px'
  },
  title: {
    margin: 0,
    color: tokens.colorNeutralForeground1
  },
  subtitle: {
    color: tokens.colorNeutralForeground3
  },
  headerActions: {
    display: 'flex',
    alignItems: 'center',
    gap: tokens.spacingHorizontalM
  },
  updatedAt: {
    color: tokens.colorNeutralForeground3,
    whiteSpace: 'nowrap'
  },
  kpiGrid: {
    display: 'grid',
    gridTemplateColumns: 'minmax(0, 1fr)',
    gap: tokens.spacingHorizontalM,
    '@media (min-width: 640px)': {
      gridTemplateColumns: 'repeat(3, minmax(0, 1fr))'
    }
  },
  kpiCard: {
    padding: 0,
    overflow: 'hidden',
    minWidth: 0,
    transitionProperty: 'box-shadow, border-color',
    transitionDuration: '0.15s',
    transitionTimingFunction: 'ease',
    ':hover': {
      boxShadow: tokens.shadow4,
      borderTopColor: tokens.colorNeutralStroke1,
      borderRightColor: tokens.colorNeutralStroke1,
      borderBottomColor: tokens.colorNeutralStroke1,
      borderLeftColor: tokens.colorNeutralStroke1
    }
  },
  kpiButton: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalXS,
    width: '100%',
    height: '100%',
    minHeight: '112px',
    padding: tokens.spacingHorizontalM,
    margin: 0,
    backgroundColor: 'transparent',
    borderTopStyle: 'none',
    borderRightStyle: 'none',
    borderBottomStyle: 'none',
    borderLeftStyle: 'none',
    textAlign: 'left',
    cursor: 'pointer',
    color: 'inherit',
    fontFamily: 'inherit',
    ':focus-visible': {
      outlineStyle: 'solid',
      outlineWidth: '2px',
      outlineColor: tokens.colorBrandStroke1,
      outlineOffset: '-2px'
    }
  },
  kpiTop: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: tokens.spacingHorizontalS
  },
  kpiIcon: {
    color: tokens.colorNeutralForeground3,
    fontSize: '20px',
    lineHeight: '20px',
    flexShrink: 0
  },
  kpiLabel: {
    color: tokens.colorNeutralForeground2
  },
  kpiValue: {
    color: tokens.colorNeutralForeground1,
    fontSize: tokens.fontSizeBase600,
    lineHeight: tokens.lineHeightBase600,
    fontWeight: tokens.fontWeightSemibold,
    fontVariantNumeric: 'tabular-nums'
  },
  kpiValueWarning: {
    color: tokens.colorStatusDangerForeground1
  },
  kpiHint: {
    color: tokens.colorNeutralForeground3
  },
  summaryCard: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalS
  },
  summaryGrid: {
    display: 'grid',
    gridTemplateColumns: 'minmax(0, 1fr)',
    gap: tokens.spacingHorizontalM,
    '@media (min-width: 768px)': {
      gridTemplateColumns: 'repeat(3, minmax(0, 1fr))'
    }
  },
  summaryItem: {
    display: 'flex',
    alignItems: 'flex-start',
    gap: tokens.spacingHorizontalS,
    minWidth: 0
  },
  summaryIcon: {
    color: tokens.colorNeutralForeground3,
    fontSize: '20px',
    lineHeight: '20px',
    marginTop: '2px',
    flexShrink: 0
  },
  summaryText: {
    display: 'flex',
    flexDirection: 'column',
    gap: '2px',
    minWidth: 0
  },
  summaryLabel: {
    color: tokens.colorNeutralForeground2
  },
  summaryValue: {
    color: tokens.colorNeutralForeground1,
    fontSize: tokens.fontSizeBase500,
    lineHeight: tokens.lineHeightBase500,
    fontWeight: tokens.fontWeightSemibold,
    fontVariantNumeric: 'tabular-nums'
  },
  summaryHint: {
    color: tokens.colorNeutralForeground3
  },
  contentGrid: {
    display: 'grid',
    gridTemplateColumns: 'minmax(0, 1fr)',
    gap: tokens.spacingHorizontalL,
    alignItems: 'start',
    '@media (min-width: 1024px)': {
      gridTemplateColumns: 'minmax(0, 7fr) minmax(0, 5fr)'
    }
  },
  sectionCard: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalS,
    minWidth: 0
  },
  sectionHeader: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: tokens.spacingHorizontalS,
    width: '100%'
  },
  sectionTitle: {
    color: tokens.colorNeutralForeground1
  },
  list: {
    display: 'flex',
    flexDirection: 'column',
    listStyleType: 'none',
    margin: 0,
    padding: 0
  },
  listItem: {
    display: 'flex',
    flexDirection: 'column',
    gap: '2px',
    paddingTop: tokens.spacingVerticalS,
    paddingBottom: tokens.spacingVerticalS,
    borderTopWidth: '1px',
    borderTopStyle: 'solid',
    borderTopColor: tokens.colorNeutralStroke2,
    ':first-child': {
      borderTopWidth: 0,
      paddingTop: 0
    },
    ':last-child': {
      paddingBottom: 0
    }
  },
  rowHeader: {
    display: 'flex',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: tokens.spacingHorizontalS
  },
  rowTitle: {
    color: tokens.colorNeutralForeground1,
    fontWeight: tokens.fontWeightSemibold,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
    minWidth: 0
  },
  rowDetail: {
    display: 'block',
    color: tokens.colorNeutralForeground2,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap'
  },
  rowMeta: {
    display: 'flex',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: '2px 8px',
    color: tokens.colorNeutralForeground3
  },
  estadoDescripcion: {
    color: tokens.colorNeutralForeground3,
    lineHeight: tokens.lineHeightBase300
  },
  estadoTotal: {
    color: tokens.colorNeutralForeground3,
    whiteSpace: 'nowrap'
  },
  estadoAcordeon: {
    display: 'flex',
    flexDirection: 'column',
    width: '100%'
  },
  estadoAccordionHeader: {
    width: '100%'
  },
  estadoAccordionBoton: {
    width: '100%',
    minHeight: '0',
    paddingTop: tokens.spacingVerticalXS,
    paddingBottom: tokens.spacingVerticalXS,
    paddingLeft: 0,
    paddingRight: 0,
    textAlign: 'left'
  },
  estadoAccordionContenido: {
    display: 'flex',
    flexDirection: 'column',
    flexGrow: 1,
    gap: tokens.spacingVerticalS,
    minWidth: 0,
    textAlign: 'left'
  },
  estadoPanel: {
    paddingTop: 0,
    paddingBottom: tokens.spacingVerticalS,
    paddingLeft: 0,
    paddingRight: 0
  },
  estadoItem: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalS
  },
  estadoHeader: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: tokens.spacingHorizontalS
  },
  estadoMeta: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: tokens.spacingHorizontalS
  },
  estadoTiposHint: {
    color: tokens.colorBrandForeground1,
    whiteSpace: 'nowrap'
  },
  estadoTipos: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalS,
    padding: tokens.spacingHorizontalM,
    borderRadius: tokens.borderRadiusMedium,
    backgroundColor: tokens.colorNeutralBackground2
  },
  estadoTiposTitulo: {
    color: tokens.colorNeutralForeground3
  },
  estadoTiposLista: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalXS
  },
  estadoTipo: {
    display: 'flex',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: tokens.spacingHorizontalS
  },
  estadoTipoNombre: {
    color: tokens.colorNeutralForeground1,
    overflowWrap: 'anywhere',
    minWidth: 0
  },
  estadoTipoCantidad: {
    color: tokens.colorNeutralForeground2,
    fontWeight: tokens.fontWeightSemibold,
    fontVariantNumeric: 'tabular-nums',
    whiteSpace: 'nowrap'
  },
  estadoNota: {
    color: tokens.colorNeutralForeground2
  },
  estadoCantidad: {
    display: 'inline-flex',
    alignItems: 'baseline',
    gap: '4px',
    whiteSpace: 'nowrap'
  },
  estadoCount: {
    color: tokens.colorNeutralForeground1,
    fontSize: tokens.fontSizeBase500,
    lineHeight: tokens.lineHeightBase500,
    fontWeight: tokens.fontWeightSemibold,
    fontVariantNumeric: 'tabular-nums'
  },
  estadoUnidad: {
    color: tokens.colorNeutralForeground3
  },
  estadoPercent: {
    color: tokens.colorNeutralForeground3
  },
  emptyState: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: tokens.spacingVerticalXS,
    paddingTop: tokens.spacingVerticalXL,
    paddingBottom: tokens.spacingVerticalXL,
    textAlign: 'center',
    color: tokens.colorNeutralForeground3
  },
  emptyIcon: {
    fontSize: '24px'
  },
  skeletonCard: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalS
  }
})

const Dashboard = () => {
  const styles = useStyles()
  const navigate = useNavigate()

  const [stats, setStats] = useState(statsIniciales)
  const [recientes, setRecientes] = useState([])
  const [bienesPorEstado, setBienesPorEstado] = useState([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState(null)
  const [lastUpdated, setLastUpdated] = useState(null)

  const aplicarDatos = useCallback((data) => {
    setStats(data.stats)
    setRecientes(data.recientes)
    setBienesPorEstado(data.bienesPorEstado)
    setError(null)
    setLastUpdated(new Date())
  }, [])

  const cargarDatos = useCallback(async ({ silencioso = false } = {}) => {
    if (silencioso) setRefreshing(true)
    else setLoading(true)

    try {
      const data = await obtenerDatosDashboard()
      aplicarDatos(data)
    } catch (err) {
      console.error('[Dashboard] Error al cargar datos:', err)
      setError('No se pudieron cargar los datos del panel.')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [aplicarDatos])

  useEffect(() => {
    let activo = true
    const cargarInicial = async () => {
      try {
        const data = await obtenerDatosDashboard()
        if (!activo) return
        aplicarDatos(data)
      } catch (err) {
        if (!activo) return
        console.error('[Dashboard] Error al cargar datos:', err)
        setError('No se pudieron cargar los datos del panel.')
      } finally {
        if (activo) setLoading(false)
      }
    }
    cargarInicial()
    return () => { activo = false }
  }, [aplicarDatos])

  const totalPorEstado = bienesPorEstado.reduce((s, item) => s + item.total, 0)
  const mostrarSkeleton = loading && !lastUpdated
  const ocupado = loading || refreshing

  const kpis = [
    {
      key: 'pendientes',
      label: 'Atenciones pendientes',
      value: stats.atencionesPendientes,
      hint: 'Pendiente + En proceso',
      icon: ClockRegular,
      to: '/bitacora',
      alerta: stats.atencionesPendientes > 0
    },
    {
      key: 'finalizadas',
      label: 'Resueltas / cerradas hoy',
      value: stats.finalizadasHoy,
      hint: 'Resuelto · Completado · Cerrado',
      icon: CheckmarkCircleRegular,
      to: '/bitacora'
    },
    {
      key: 'asignaciones',
      label: 'Asignaciones activas',
      value: stats.asignacionesActivas,
      hint: 'Asignaciones en estado Activo',
      icon: ClipboardTaskRegular,
      to: '/asignaciones'
    }
  ]

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div className={styles.headerText}>
          <Title2 as="h1" className={styles.title}>Dashboard</Title2>
          <Caption1 className={styles.subtitle}>Resumen general del sistema SIGEL</Caption1>
        </div>
        <div className={styles.headerActions}>
          {lastUpdated && (
            <Caption1 className={styles.updatedAt}>
              Actualizado a las {formatHora(lastUpdated)}
            </Caption1>
          )}
          <Button
            appearance="subtle"
            icon={<ArrowSyncRegular />}
            onClick={() => cargarDatos({ silencioso: Boolean(lastUpdated) })}
            disabled={ocupado}
          >
            {refreshing ? 'Actualizando…' : 'Actualizar'}
          </Button>
        </div>
      </header>

      {error && (
        <MessageBar
          intent="error"
          actions={{
            children: (
              <Button
                appearance="transparent"
                size="small"
                onClick={() => cargarDatos({ silencioso: Boolean(lastUpdated) })}
                disabled={ocupado}
              >
                Reintentar
              </Button>
            )
          }}
        >
          <MessageBarBody>
            <MessageBarTitle>No se pudieron cargar los indicadores</MessageBarTitle>
            {lastUpdated
              ? 'Mostrando los últimos datos disponibles. Revisa tu conexión e inténtalo nuevamente.'
              : 'Revisa tu conexión e inténtalo nuevamente.'}
          </MessageBarBody>
        </MessageBar>
      )}

      {mostrarSkeleton ? (
        <>
          <div className={styles.kpiGrid} aria-busy="true">
            {[0, 1, 2].map((i) => (
              <Card key={i} appearance="outline" className={styles.skeletonCard}>
                <Skeleton animation="wave">
                  <SkeletonItem size={16} style={{ width: '45%' }} />
                  <SkeletonItem size={28} style={{ width: '30%', marginTop: '12px' }} />
                  <SkeletonItem size={12} style={{ width: '60%', marginTop: '10px' }} />
                </Skeleton>
              </Card>
            ))}
          </div>
          <Card appearance="outline" className={styles.skeletonCard}>
            <Skeleton animation="wave">
              <SkeletonItem size={16} style={{ width: '25%' }} />
              <SkeletonItem size={20} style={{ width: '70%', marginTop: '12px' }} />
            </Skeleton>
          </Card>
          <div className={styles.contentGrid} aria-busy="true">
            {[0, 1].map((i) => (
              <Card key={i} appearance="outline" className={styles.skeletonCard}>
                <Skeleton animation="wave">
                  <SkeletonItem size={16} style={{ width: '40%' }} />
                  <SkeletonItem size={16} style={{ width: '90%', marginTop: '16px' }} />
                  <SkeletonItem size={16} style={{ width: '80%', marginTop: '10px' }} />
                  <SkeletonItem size={16} style={{ width: '85%', marginTop: '10px' }} />
                </Skeleton>
              </Card>
            ))}
          </div>
        </>
      ) : lastUpdated ? (
        <>
          {stats.atencionesPendientes > 0 && (
            <MessageBar
              intent="warning"
              actions={{
                children: (
                  <Button
                    appearance="transparent"
                    size="small"
                    onClick={() => navigate('/bitacora')}
                  >
                    Ver bitácora
                  </Button>
                )
              }}
            >
              <MessageBarBody>
                <MessageBarTitle>
                  {stats.atencionesPendientes === 1
                    ? '1 atención pendiente'
                    : `${stats.atencionesPendientes} atenciones pendientes`}
                </MessageBarTitle>
                Incluye atenciones en estado Pendiente o En proceso.
              </MessageBarBody>
            </MessageBar>
          )}

          {/* Indicadores operativos */}
          <div className={styles.kpiGrid}>
            {kpis.map((k) => {
              const Icon = k.icon
              return (
                <Card key={k.key} appearance="outline" className={styles.kpiCard}>
                  <button
                    type="button"
                    className={styles.kpiButton}
                    onClick={() => navigate(k.to)}
                  >
                    <span className={styles.kpiTop}>
                      <Caption1 className={styles.kpiLabel}>{k.label}</Caption1>
                      <Icon className={styles.kpiIcon} aria-hidden="true" />
                    </span>
                    <span className={`${styles.kpiValue} ${k.alerta ? styles.kpiValueWarning : ''}`}>
                      {k.value}
                    </span>
                    <Caption1 className={styles.kpiHint}>{k.hint}</Caption1>
                  </button>
                </Card>
              )
            })}
          </div>

          {/* Inventario y padrón */}
          <Card appearance="outline" className={styles.summaryCard}>
            <div className={styles.sectionHeader}>
              <Subtitle2 className={styles.sectionTitle}>Inventario y padrón</Subtitle2>
              <Button
                appearance="transparent"
                size="small"
                icon={<ArrowRightRegular />}
                iconPosition="after"
                onClick={() => navigate('/bienes')}
              >
                Ver bienes
              </Button>
            </div>
            <div className={styles.summaryGrid}>
              <div className={styles.summaryItem}>
                <DesktopRegular className={styles.summaryIcon} aria-hidden="true" />
                <div className={styles.summaryText}>
                  <Caption1 className={styles.summaryLabel}>Bienes registrados</Caption1>
                  <span className={styles.summaryValue}>{stats.totalBienes}</span>
                  <Caption1 className={styles.summaryHint}>Incluye tóners y contenedores</Caption1>
                </div>
              </div>
              <div className={styles.summaryItem}>
                <MoneyRegular className={styles.summaryIcon} aria-hidden="true" />
                <div className={styles.summaryText}>
                  <Caption1 className={styles.summaryLabel}>Valor total</Caption1>
                  <span className={styles.summaryValue}>{formatMoneda(stats.valorTotal)}</span>
                  <Caption1 className={styles.summaryHint}>Suma del valor de compra</Caption1>
                </div>
              </div>
              <div className={styles.summaryItem}>
                <PeopleRegular className={styles.summaryIcon} aria-hidden="true" />
                <div className={styles.summaryText}>
                  <Caption1 className={styles.summaryLabel}>Personas</Caption1>
                  <span className={styles.summaryValue}>{stats.totalPersonas}</span>
                  <Caption1 className={styles.summaryHint}>Personas registradas</Caption1>
                </div>
              </div>
            </div>
          </Card>

          {/* Últimas atenciones + Bienes por estado */}
          <div className={styles.contentGrid}>
            <Card appearance="outline" className={styles.sectionCard}>
              <div className={styles.sectionHeader}>
                <Subtitle2 className={styles.sectionTitle}>Últimas atenciones</Subtitle2>
                <Button
                  appearance="transparent"
                  size="small"
                  icon={<ArrowRightRegular />}
                  iconPosition="after"
                  onClick={() => navigate('/bitacora')}
                >
                  Ver todo
                </Button>
              </div>
              {recientes.length === 0 ? (
                <div className={styles.emptyState}>
                  <DocumentRegular className={styles.emptyIcon} aria-hidden="true" />
                  <span>Sin atenciones registradas</span>
                  <Caption1>Cuando se registre una atención aparecerá aquí.</Caption1>
                </div>
              ) : (
                <ul className={styles.list}>
                  {recientes.map((a) => {
                    const tipo = a.tipo_actividad || 'incidencia'
                    const tipoLabel = TIPO_ACTIVIDAD[tipo] || 'Actividad'
                    const detalle = getDetalleActividad(a)
                    const fecha = a.created_at ? formatFechaHora(a.created_at) : (a.fecha_atencion || '')
                    return (
                      <li key={a.id} className={styles.listItem}>
                        <div className={styles.rowHeader}>
                          <span className={styles.rowTitle}>{getNombrePersona(a.persona)}</span>
                          <Badge
                            appearance="filled"
                            color={ESTADO_BADGE[a.estado] || 'neutral'}
                            size="small"
                          >
                            {a.estado || 'Sin estado'}
                          </Badge>
                        </div>
                        <Caption1
                          className={styles.rowDetail}
                          title={detalle ? `${tipoLabel} · ${detalle}` : tipoLabel}
                        >
                          <strong>{tipoLabel}</strong>{detalle ? ` · ${detalle}` : ''}
                        </Caption1>
                        <div className={styles.rowMeta}>
                          <Caption1>{a.numero_ticket || 'Sin ticket'}</Caption1>
                          {fecha && <Caption1>{fecha}</Caption1>}
                          {a.tipo_actividad === 'incidencia' && a.prioridad === 'Alta' && a.estado !== 'Cerrado' && (
                            <Badge appearance="tint" color="danger" size="small">Prioridad alta</Badge>
                          )}
                        </div>
                      </li>
                    )
                  })}
                </ul>
              )}
            </Card>

            <Card appearance="outline" className={styles.sectionCard}>
              <CardHeader
                header={
                  <div className={styles.sectionHeader}>
                    <Subtitle2 className={styles.sectionTitle}>Bienes por estado</Subtitle2>
                    <Caption1 className={styles.estadoTotal}>
                      Total: {totalPorEstado} {totalPorEstado === 1 ? 'bien' : 'bienes'}
                    </Caption1>
                  </div>
                }
                description={
                  <Caption1 className={styles.estadoDescripcion}>
                    Distribución de los bienes registrados (equipos y consumibles) según su estado actual.
                    Cada bien se cuenta una sola vez; las barras y porcentajes son aproximados sobre el total.
                  </Caption1>
                }
              />
              {bienesPorEstado.length === 0 ? (
                <div className={styles.emptyState}>
                  <DesktopRegular className={styles.emptyIcon} aria-hidden="true" />
                  <span>Sin bienes registrados</span>
                  <Caption1>Los bienes aparecerán aquí cuando se registren.</Caption1>
                </div>
              ) : (
                <Accordion multiple collapsible className={styles.estadoAcordeon}>
                  {bienesPorEstado.map(({ estado, total, tipos }, index) => {
                    const porcentaje = totalPorEstado > 0
                      ? Math.round((total / totalPorEstado) * 100)
                      : 0
                    const porcentajeTexto = total > 0 && porcentaje === 0 ? '<1%' : `${porcentaje}%`
                    const porcentajeAria = porcentajeTexto === '<1%'
                      ? 'menos del 1% del total'
                      : `${porcentajeTexto} del total`
                    const tonersAsignados = estado === 'Asignado'
                      ? tipos.reduce((s, [tipo, cantidad]) => (
                          TIPOS_TONER.includes(tipo) ? s + cantidad : s
                        ), 0)
                      : 0
                    const equiposAsignados = estado === 'Asignado' ? total - tonersAsignados : 0
                    const notaAsignado = []
                    if (equiposAsignados > 0) {
                      notaAsignado.push(`${equiposAsignados} ${equiposAsignados === 1 ? 'equipo' : 'equipos'}`)
                    }
                    if (tonersAsignados > 0) {
                      notaAsignado.push(`${tonersAsignados} ${tonersAsignados === 1 ? 'tóner' : 'tóners'}`)
                    }
                    return (
                      <Fragment key={estado}>
                        {index > 0 && <Divider appearance="subtle" />}
                        <AccordionItem value={estado}>
                          <AccordionHeader
                            expandIconPosition="end"
                            expandIcon={{ style: ESTADO_ACCORDION_ICON_STYLE }}
                            className={styles.estadoAccordionHeader}
                            button={{ className: styles.estadoAccordionBoton }}
                          >
                            <div className={styles.estadoAccordionContenido}>
                              <div className={styles.estadoHeader}>
                                <Badge
                                  appearance="tint"
                                  color={ESTADO_BIEN_BADGE[estado] || 'subtle'}
                                  size="small"
                                >
                                  {estado}
                                </Badge>
                                <span className={styles.estadoCantidad}>
                                  <span className={styles.estadoCount}>{total}</span>
                                  <Caption1 className={styles.estadoUnidad}>
                                    {total === 1 ? 'bien' : 'bienes'}
                                  </Caption1>
                                </span>
                              </div>
                              <ProgressBar
                                value={total}
                                max={totalPorEstado}
                                thickness="large"
                                color={ESTADO_BIEN_PROGRESS[estado] || 'brand'}
                                aria-label={`${estado}: ${total} de ${totalPorEstado} bienes, ${porcentajeAria}`}
                              />
                              <div className={styles.estadoMeta}>
                                <Caption1 className={styles.estadoPercent}>
                                  {porcentajeTexto} del total
                                </Caption1>
                                <Caption1 className={styles.estadoTiposHint}>
                                  Ver {tipos.length} {tipos.length === 1 ? 'tipo' : 'tipos'}
                                </Caption1>
                              </div>
                            </div>
                          </AccordionHeader>
                          <AccordionPanel className={styles.estadoPanel}>
                            <div className={styles.estadoTipos}>
                              <Caption1 className={styles.estadoTiposTitulo}>
                                Tipos de bien en este estado
                              </Caption1>
                              <div className={styles.estadoTiposLista}>
                                {tipos.map(([tipo, cantidad]) => (
                                  <div key={tipo} className={styles.estadoTipo}>
                                    <Body1 className={styles.estadoTipoNombre}>{tipo}</Body1>
                                    <Caption1 className={styles.estadoTipoCantidad}>
                                      {cantidad} {cantidad === 1 ? 'bien' : 'bienes'}
                                    </Caption1>
                                  </div>
                                ))}
                              </div>
                              {estado === 'Asignado' && notaAsignado.length > 0 && (
                                <Caption1 className={styles.estadoNota}>
                                  Incluye {notaAsignado.join(' y ')} con asignación activa.
                                </Caption1>
                              )}
                            </div>
                          </AccordionPanel>
                        </AccordionItem>
                      </Fragment>
                    )
                  })}
                </Accordion>
              )}
            </Card>
          </div>
        </>
      ) : null}
    </div>
  )
}

export default Dashboard
