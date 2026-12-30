import { useLayoutEffect, useRef, useState } from 'react'
import {
    Button,
    Menu,
    MenuItem,
    MenuList,
    MenuPopover,
    MenuTrigger,
    Tab,
    TabList
} from '@fluentui/react-components'
import { ChevronDownRegular } from '@fluentui/react-icons'

const TABS_FIJAS = ['estaciones', 'equipos']
const GAP = 4
const ANCHO_SEPARADOR = 1
const ANCHO_MAS = 78

const tabClass = '!min-h-0 !py-1.5 !px-2.5 !text-xs whitespace-nowrap !font-normal [&[aria-selected=\'true\']]:!font-medium'

const ContenidoTab = ({ label, badge }) => (
    <>
        {label}
        {badge !== undefined && (
            <span className="ml-1 text-xs font-normal text-gray-500 tabular-nums">({badge})</span>
        )}
    </>
)

const BienesTabs = ({ tabs = [], activeTab, onSelect }) => {
    const barRef = useRef(null)
    const measureRefs = useRef({})
    const [medidas, setMedidas] = useState({ bar: 0, tabs: {} })

    const signature = tabs
        .map(tab => `${tab.id}:${tab.label}:${tab.badge ?? ''}`)
        .join('|') + `|${activeTab}`

    useLayoutEffect(() => {
        const tabsActuales = tabs
        const medir = () => {
            const bar = barRef.current?.clientWidth || 0
            const anchos = {}
            tabsActuales.forEach(tab => {
                const el = measureRefs.current[tab.id]
                anchos[tab.id] = el ? Math.ceil(el.getBoundingClientRect().width) : 0
            })
            setMedidas(prev => {
                const iguales = prev.bar === bar && tabsActuales.every(tab => prev.tabs[tab.id] === anchos[tab.id])
                return iguales ? prev : { bar, tabs: anchos }
            })
        }

        medir()
        const ro = new ResizeObserver(medir)
        if (barRef.current) ro.observe(barRef.current)
        Object.values(measureRefs.current).forEach(el => {
            if (el) ro.observe(el)
        })
        return () => ro.disconnect()
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [signature])

    const tabsFijas = tabs.filter(tab => TABS_FIJAS.includes(tab.id))
    const tabsCategoria = tabs.filter(tab => !TABS_FIJAS.includes(tab.id))
    const tabActivaCategoria = tabsCategoria.find(tab => tab.id === activeTab)
    const hayMedidas = medidas.bar > 0 && tabs.every(tab => medidas.tabs[tab.id] > 0)

    const idsVisibles = new Set()
    if (tabActivaCategoria) idsVisibles.add(tabActivaCategoria.id)

    const candidatas = tabsCategoria.filter(tab => (
        tab.id !== activeTab && Number(tab.badge || 0) > 0
    ))
    const tabsSinContador = tabsCategoria.filter(tab => (
        tab.id !== activeTab && Number(tab.badge || 0) <= 0
    ))
    const idsOcultas = new Set(tabsSinContador.map(tab => tab.id))

    if (!hayMedidas) {
        candidatas.forEach(tab => idsVisibles.add(tab.id))
    } else {
        const ancho = (id) => medidas.tabs[id] || 0
        const sumaAnchos = (ids) => ids.reduce((total, id) => total + ancho(id), 0)
        const anchoFijas = sumaAnchos(tabsFijas.map(tab => tab.id))

        const costo = (idsCategorias, mostrarMas) => {
            const totalCategorias = idsCategorias.length > 0
                ? GAP + ANCHO_SEPARADOR + GAP + sumaAnchos(idsCategorias)
                : 0
            const totalMas = mostrarMas ? GAP + ANCHO_MAS : 0
            return anchoFijas + totalCategorias + totalMas
        }

        const hayOcultasFijas = idsOcultas.size > 0
        const idsTodasPositivas = [...idsVisibles, ...candidatas.map(tab => tab.id)]

        if (!hayOcultasFijas && costo(idsTodasPositivas, false) <= medidas.bar) {
            candidatas.forEach(tab => idsVisibles.add(tab.id))
        } else {
            let sinEspacio = false
            candidatas.forEach(tab => {
                if (sinEspacio) {
                    idsOcultas.add(tab.id)
                    return
                }
                const idsPrueba = [...idsVisibles, tab.id]
                if (costo(idsPrueba, true) <= medidas.bar) {
                    idsVisibles.add(tab.id)
                } else {
                    sinEspacio = true
                    idsOcultas.add(tab.id)
                }
            })
        }
    }

    const visibles = tabs.filter(tab => TABS_FIJAS.includes(tab.id) || idsVisibles.has(tab.id))
    const ocultas = tabsCategoria.filter(tab => idsOcultas.has(tab.id))

    const fijasVisibles = visibles.filter(tab => TABS_FIJAS.includes(tab.id))
    const categoriasVisibles = visibles.filter(tab => !TABS_FIJAS.includes(tab.id))

    const renderTab = (tab) => (
        <Tab key={tab.id} value={tab.id} className={tabClass}>
            <ContenidoTab label={tab.label} badge={tab.badge} />
        </Tab>
    )

    const handleSelect = (id) => {
        if (id !== activeTab) onSelect?.(id)
    }

    return (
        <div className="relative min-w-0 max-w-full">
            <div
                ref={barRef}
                className="max-w-full overflow-x-auto overscroll-x-contain [scrollbar-width:thin]"
            >
                <div className="flex w-max min-w-full items-center gap-1">
                    <TabList
                        selectedValue={activeTab}
                        onTabSelect={(_, data) => handleSelect(data.value)}
                        className="bienes-tabs flex-nowrap"
                    >
                        {fijasVisibles.map(renderTab)}
                    </TabList>

                    {categoriasVisibles.length > 0 && (
                        <>
                            <span className="h-5 w-px shrink-0 bg-gray-200" aria-hidden="true" />
                            <TabList
                                selectedValue={activeTab}
                                onTabSelect={(_, data) => handleSelect(data.value)}
                                className="bienes-tabs flex-nowrap"
                            >
                                {categoriasVisibles.map(renderTab)}
                            </TabList>
                        </>
                    )}

                    {ocultas.length > 0 && (
                        <Menu>
                            <MenuTrigger disableButtonEnhancement>
                                <Button
                                    appearance="subtle"
                                    size="small"
                                    icon={<ChevronDownRegular />}
                                    iconPosition="after"
                                    className="shrink-0 !px-2.5 !text-xs !font-normal"
                                    aria-label="Más pestañas"
                                >
                                    Más
                                </Button>
                            </MenuTrigger>
                            <MenuPopover>
                                <MenuList>
                                    {ocultas.map(tab => (
                                        <MenuItem
                                            key={tab.id}
                                            onClick={() => handleSelect(tab.id)}
                                            icon={tab.badge !== undefined ? (
                                                <span className="text-xs tabular-nums text-gray-500">
                                                    ({tab.badge})
                                                </span>
                                            ) : undefined}
                                        >
                                            {tab.label}
                                        </MenuItem>
                                    ))}
                                </MenuList>
                            </MenuPopover>
                        </Menu>
                    )}
                </div>
            </div>

            <div
                aria-hidden="true"
                className="pointer-events-none invisible absolute -left-[9999px] top-0 w-max"
            >
                <TabList
                    selectedValue={activeTab}
                    className="bienes-tabs flex-nowrap"
                >
                    {tabs.map(tab => (
                        <Tab
                            key={tab.id}
                            ref={(el) => { measureRefs.current[tab.id] = el }}
                            value={tab.id}
                            className={tabClass}
                            tabIndex={-1}
                        >
                            <ContenidoTab label={tab.label} badge={tab.badge} />
                        </Tab>
                    ))}
                </TabList>
            </div>
        </div>
    )
}

export default BienesTabs
