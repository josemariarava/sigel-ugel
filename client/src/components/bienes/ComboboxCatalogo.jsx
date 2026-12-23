import { Combobox, Option } from '@fluentui/react-components'
import { normalizeTexto } from '../../lib/bienesTipos'

const ComboboxCatalogo = ({
    name,
    value,
    onChange,
    options = [],
    placeholder = '',
    disabled = false
}) => {
    const clean = String(value || '').trim()
    const coincideExacto = clean && options.some(op => op.nombre === clean)
    const term = normalizeTexto(clean)
    const filtradas = (!clean || coincideExacto)
        ? options
        : options.filter(op => normalizeTexto(op.nombre).includes(term))

    return (
        <Combobox
            freeform
            name={name}
            value={value || ''}
            onChange={(e) => onChange({ target: { name, value: e.target.value } })}
            onOptionSelect={(_, data) => {
                if (data.optionValue) {
                    onChange({ target: { name, value: data.optionValue } })
                }
            }}
            placeholder={placeholder}
            disabled={disabled}
            autoComplete="off"
            style={{ width: '100%' }}
        >
            {filtradas.map(op => (
                <Option key={op.id} value={op.nombre}>
                    {op.nombre}
                </Option>
            ))}
        </Combobox>
    )
}

export default ComboboxCatalogo
