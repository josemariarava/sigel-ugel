import { useState } from 'react'
import { Combobox, Option, OptionGroup } from '@fluentui/react-components'
import { GRUPOS_TIPOS, getTipoLabel, normalizeTexto } from '../../lib/bienesTipos'

const ComboboxTipoBien = ({ value, onChange, placeholder = 'Buscar tipo de bien...', disabled = false }) => {
    const [open, setOpen] = useState(false)
    const [query, setQuery] = useState('')

    const selectedLabel = value ? getTipoLabel(value) : ''
    const term = normalizeTexto(query)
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

    return (
        <Combobox
            open={open}
            onOpenChange={(_, data) => {
                setOpen(data.open)
                if (data.open) {
                    setQuery('')
                } else {
                    setQuery('')
                }
            }}
            value={open ? query : selectedLabel}
            onChange={(e) => setQuery(e.target.value)}
            onOptionSelect={(_, data) => {
                if (data.optionValue) {
                    onChange(data.optionValue)
                }
                setOpen(false)
                setQuery('')
            }}
            placeholder={placeholder}
            disabled={disabled}
            autoComplete="off"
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
