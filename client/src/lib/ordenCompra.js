const PREFIJO_OC = /^(?:orden\s+de\s+compra|o\s*[/.]\s*c|o\.?c)(?![a-záéíóúüñ])\s*[:#.\-–—]?\s*/i

export const limpiarCodigoOC = (valor) => {
    let codigo = String(valor ?? '').trim()
    let anterior = null
    while (codigo && codigo !== anterior) {
        anterior = codigo
        codigo = codigo.replace(PREFIJO_OC, '').trim()
    }
    return codigo
}

export const formatearCodigoOC = (valor) => {
    const codigo = limpiarCodigoOC(valor)
    return codigo ? `OC ${codigo}` : 'OC s/código'
}
