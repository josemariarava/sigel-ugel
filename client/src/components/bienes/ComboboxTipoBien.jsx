import { useRef, useState } from 'react'
import { Combobox, Option, OptionGroup } from '@fluentui/react-components'
import { GRUPOS_TIPOS, getTipoLabel, normalizeTexto } from '../../lib/bienesTipos'

const POSICIONAMIENTO_TIPO = {
    position: 'below',
    align: 'start',
    fallbackPositions: ['above'],
    autoSize: 'height',
    matchTargetSize: 'width',
    offset: { crossAxis: 0, mainAxis: 2 }
}

const ComboboxTipoBien = ({
    value,
    onChange,
    onCloseWithoutValue,
    onInteraction,
    placeholder = 'Buscar tipo de bien...',
    disabled = false
}) => {
    const [open, setOpen] = useState(false)
    const [inputText, setInputText] = useState('')
    const [hasTyped, setHasTyped] = useState(false)
    const inputRef = useRef(null)
    const selectionMadeRef = useRef(false)

    const selectedLabel = value ? getTipoLabel(value) : ''
    const displayValue = open && hasTyped ? inputText : selectedLabel
    const term = normalizeTexto(open && hasTyped ? inputText : '')

    const gruposFiltrados = GRUPOS_TIPOS
        .map(grupo => ({
            ...grupo,
            options: grupo.options.filter(op =>
                !term ||
                normalizeTexto(op.label).includes(term) ||
                normalizeTexto(op.value).includes(term)
            )
        }))
        .filter(grupo => grupo.options.length > 0)

    const handleOpenChange = (event, data) => {
        if (data.open) {
            selectionMadeRef.current = false
            setOpen(true)
            setHasTyped(false)
            setInputText('')
            onInteraction?.()
            if (event?.type === 'click' || event?.type === 'mousedown') {
                requestAnimationFrame(() => {
                    inputRef.current?.focus()
                    inputRef.current?.select()
                })
            }
            return
        }

        const hadSelection = selectionMadeRef.current
        selectionMadeRef.current = false
        setOpen(false)
        setHasTyped(false)
        setInputText('')

        if (!hadSelection && !value) {
            onCloseWithoutValue?.(event)
        }
    }

    const handleInputChange = (e) => {
        const nextValue = e.target.value
        setHasTyped(true)
        setInputText(nextValue)
        onInteraction?.()
    }

    const handleOptionSelect = (_, data) => {
        if (!data.optionValue) return
        selectionMadeRef.current = true
        onInteraction?.()
        onChange?.(data.optionValue)
        setOpen(false)
        setHasTyped(false)
        setInputText('')
    }

    return (
        <Combobox
            ref={inputRef}
            open={open}
            onOpenChange={handleOpenChange}
            value={displayValue}
            onChange={handleInputChange}
            onOptionSelect={handleOptionSelect}
            placeholder={placeholder}
            disabled={disabled}
            autoComplete="off"
            aria-required="true"
            positioning={POSICIONAMIENTO_TIPO}
            listbox={{ className: 'combobox-tipo-bien__listbox' }}
            style={{ width: '100%' }}
        >
            {gruposFiltrados.map(grupo => (
                <OptionGroup key={grupo.label} label={grupo.label}>
                    {grupo.options.map(op => (
                        <Option key={op.value} value={op.value}>
                            {op.label}
                        </Option>
                    ))}
                </OptionGroup>
            ))}
        </Combobox>
    )
}

export default ComboboxTipoBien
