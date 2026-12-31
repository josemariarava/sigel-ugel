import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'

export function createActaCargoPdf({ personaNombre, personaApellidos, personaData, bienesPersona }) {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })

    const fechaActual = new Date().toLocaleDateString('es-PE', {
        year: 'numeric', month: 'long', day: 'numeric'
    })

    doc.setFillColor(0, 120, 212)
    doc.rect(0, 0, doc.internal.pageSize.width, 3, 'F')

    doc.setFont('Helvetica', 'bold')
    doc.setFontSize(18)
    doc.setTextColor(32, 31, 30)
    doc.text('CARGO TOTAL DE BIENES ASIGNADOS', 20, 20)

    doc.setFont('Helvetica', 'normal')
    doc.setFontSize(10)
    doc.setTextColor(96, 94, 92)
    doc.text(`Fecha: ${fechaActual}`, 20, 30)

    doc.setFont('Helvetica', 'bold')
    doc.setFontSize(12)
    doc.setTextColor(0, 120, 212)
    doc.text('DATOS DEL SERVIDOR PÚBLICO RESPONSABLE', 20, 45)

    doc.setFont('Helvetica', 'normal')
    doc.setFontSize(10)
    doc.setTextColor(50, 49, 48)
    doc.text(`Nombres: ${personaNombre} ${personaApellidos}`, 20, 55)
    doc.text(`DNI: ${personaData?.dni || '-'}`, 20, 62)
    doc.text(`Cargo: ${personaData?.cargo || '-'}`, 20, 69)
    doc.text(`Correo: ${personaData?.email || '-'}`, 20, 76)

    doc.setFont('Helvetica', 'bold')
    doc.setFontSize(12)
    doc.setTextColor(0, 120, 212)
    doc.text('BIENES ASIGNADOS BAJO SU RESPONSABILIDAD', 20, 90)

    const columnas = [
        { header: 'Tipo de Bien', dataKey: 'tipo' },
        { header: 'Marca/Modelo', dataKey: 'modelo' },
        { header: 'Código Patrimonial', dataKey: 'codigo' },
        { header: 'Serie', dataKey: 'serie' },
        { header: 'Acta origen', dataKey: 'acta' },
        { header: 'Usuario efectivo', dataKey: 'usuario' },
        { header: 'Ubicación', dataKey: 'ubicacion' }
    ]

    const filas = bienesPersona.map(asig => ({
        tipo: asig.bien?.tipo_equipo || '',
        modelo: `${asig.bien?.marca || 'S/M'} ${asig.bien?.modelo || 'S/M'}`,
        codigo: asig.bien?.codigo_patrimonial || '-',
        serie: asig.bien?.serie || '-',
        acta: asig.numero_acta || 'Sin acta',
        usuario: asig.usuario_efectivo || 'Responsable institucional',
        ubicacion: asig.ambiente?.nombre || 'Almacén General'
    }))

    autoTable(doc, {
        columns: columnas,
        body: filas,
        startY: 95,
        theme: 'striped',
        headStyles: { fillColor: [0, 120, 212], textColor: [255, 255, 255], fontSize: 9, fontStyle: 'bold' },
        bodyStyles: { fontSize: 8, cellPadding: 3 }
    })

    const finalY = doc.lastAutoTable.finalY + 20

    doc.line(20, finalY, 80, finalY)
    doc.setFontSize(9)
    doc.setTextColor(96, 94, 92)
    doc.text('Firma del Responsable', 30, finalY + 5)

    doc.setFontSize(8)
    doc.setTextColor(80, 80, 80)
    doc.text(`${personaNombre} ${personaApellidos}`.trim(), 20, finalY + 10)
    if (personaData?.dni) doc.text(`DNI: ${personaData.dni}`, 20, finalY + 15)

    doc.line(130, finalY, 190, finalY)
    doc.text('Huella Digital / Constancia', 145, finalY + 5)

    doc.setFontSize(8)
    doc.setTextColor(150, 150, 150)
    doc.text('Documento de control patrimonial - Copia para el servidor', 20, finalY + 22)
    doc.text(`Total de bienes asignados: ${bienesPersona.length}`, 20, finalY + 29)

    return doc
}

export function createRelacionBienesPdf({ personaData, bienesSeleccionados }) {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
    const pageW = doc.internal.pageSize.width
    const pageH = doc.internal.pageSize.height
    const fechaActual = new Date().toLocaleDateString('es-PE', {
        year: 'numeric', month: 'long', day: 'numeric'
    })

    doc.setFillColor(0, 120, 212)
    doc.rect(0, 0, pageW, 3, 'F')
    doc.setFont('Helvetica', 'bold')
    doc.setFontSize(16)
    doc.setTextColor(32, 31, 30)
    doc.text('RELACIÓN DE BIENES SELECCIONADOS', 15, 18)
    doc.setFont('Helvetica', 'normal')
    doc.setFontSize(9)
    doc.setTextColor(96, 94, 92)
    doc.text(`Fecha de emisión: ${fechaActual}`, 15, 25)
    doc.text('Relación informativa; no reemplaza ni modifica las actas de asignación originales.', 15, 31)

    doc.setFont('Helvetica', 'bold')
    doc.setFontSize(10)
    doc.setTextColor(0, 120, 212)
    doc.text('RESPONSABLE INSTITUCIONAL', 15, 42)
    doc.setFont('Helvetica', 'normal')
    doc.setFontSize(9)
    doc.setTextColor(50, 49, 48)
    doc.text(`Nombre: ${[personaData?.nombres, personaData?.apellidos].filter(Boolean).join(' ') || '-'}`, 15, 49)
    doc.text(`DNI: ${personaData?.dni || '-'}    Cargo: ${personaData?.cargo || '-'}`, 15, 55)

    const rows = bienesSeleccionados.map((asignacion, index) => ({
        numero: String(index + 1),
        acta: asignacion.numero_acta || asignacion.acta?.numero_acta || 'Sin acta',
        fecha: asignacion.fecha_asignacion || '-',
        bien: asignacion.bien?.tipo_equipo || '-',
        modelo: [asignacion.bien?.marca, asignacion.bien?.modelo].filter(Boolean).join(' ') || 'S/M',
        codigo: asignacion.bien?.codigo_patrimonial || '-',
        serie: asignacion.bien?.serie || '-',
        usuario: asignacion.usuario_efectivo || 'Responsable institucional',
        ubicacion: [asignacion.ambiente?.nombre, asignacion.ubicacion_detalle].filter(Boolean).join(' - ') || 'Almacén General'
    }))

    autoTable(doc, {
        columns: [
            { header: 'N°', dataKey: 'numero' },
            { header: 'Acta origen', dataKey: 'acta' },
            { header: 'Fecha asignación', dataKey: 'fecha' },
            { header: 'Tipo de bien', dataKey: 'bien' },
            { header: 'Marca / Modelo', dataKey: 'modelo' },
            { header: 'Código', dataKey: 'codigo' },
            { header: 'Serie', dataKey: 'serie' },
            { header: 'Usuario efectivo', dataKey: 'usuario' },
            { header: 'Ubicación', dataKey: 'ubicacion' }
        ],
        body: rows,
        startY: 62,
        margin: { top: 18, bottom: 16, left: 15, right: 15 },
        theme: 'grid',
        styles: {
            font: 'Helvetica',
            fontSize: 7,
            cellPadding: 2,
            overflow: 'linebreak',
            valign: 'middle',
            lineColor: [190, 198, 205],
            lineWidth: 0.15
        },
        headStyles: {
            fillColor: [0, 120, 212],
            textColor: [255, 255, 255],
            fontStyle: 'bold',
            fontSize: 7
        },
        didDrawPage: () => {
            doc.setFont('Helvetica', 'normal')
            doc.setFontSize(7)
            doc.setTextColor(130, 130, 130)
            doc.text(`Total: ${bienesSeleccionados.length} bien(es)`, 15, pageH - 7)
            doc.text(`Página ${doc.internal.getCurrentPageInfo().pageNumber}`, pageW - 15, pageH - 7, { align: 'right' })
        }
    })

    return doc
}

export async function createActaAsignacionPdf({
    asignacion,
    acta: actaData,
    personaAsignada,
    personaOrigenFetch
}) {
    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' })
    const pageW = doc.internal.pageSize.width
    const pageH = doc.internal.pageSize.height

    try {
        const [regResp, boldResp] = await Promise.all([
            fetch('/fonts/Outfit-Regular.ttf'),
            fetch('/fonts/Outfit-Bold.ttf')
        ])
        if (!regResp.ok || !boldResp.ok) throw new Error('No se encontraron las fuentes Outfit')
        const [regBuf, boldBuf] = await Promise.all([
            regResp.arrayBuffer(),
            boldResp.arrayBuffer()
        ])
        const toB64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf)))
        doc.addFileToVFS('Outfit-Regular.ttf', toB64(regBuf))
        doc.addFont('Outfit-Regular.ttf', 'Outfit', 'normal')
        doc.addFileToVFS('Outfit-Bold.ttf', toB64(boldBuf))
        doc.addFont('Outfit-Bold.ttf', 'Outfit', 'bold')
    } catch {
        console.warn('No se pudo cargar Outfit, usando Helvetica')
    }

    let logoImg = null
    try {
        logoImg = new Image()
        logoImg.src = '/images/logo-ugel.png'
        await logoImg.decode()
    } catch {
        logoImg = null
        console.warn('No se pudo cargar el logo')
    }

    const FONT = doc.getFontList().Outfit ? 'Outfit' : 'Helvetica'
    const acta = actaData || {}
    const asignacionBase = asignacion || {}
    const rawItems = acta.items?.length ? acta.items : [asignacionBase]
    const items = rawItems.map(item => ({
        source: item,
        bien: item.bien_snapshot || item.bien || {},
        asignacion: item.asignacion_snapshot || item
    }))
    const firstItem = items[0] || { source: asignacionBase, bien: asignacionBase.bien || {}, asignacion: asignacionBase }
    const persona = acta.persona_snapshot || personaAsignada || asignacionBase.persona || {}
    const entregador = acta.persona_origen_snapshot || personaOrigenFetch || asignacionBase.persona_origen || {}
    const firstNonEmpty = (...values) => values.find(value =>
        value !== null && value !== undefined && String(value).trim() !== ''
    )
    const fechaAsignacion = firstNonEmpty(
        acta.fecha_asignacion,
        firstItem.asignacion.fecha_asignacion,
        asignacionBase.fecha_asignacion
    ) || new Date().toISOString().slice(0, 10)
    const fechaEmisionRaw = firstNonEmpty(acta.fecha_emision) || new Date().toISOString().slice(0, 10)
    const formatDate = value => new Date(`${String(value).slice(0, 10)}T00:00:00`).toLocaleDateString('es-PE', {
        year: 'numeric',
        month: 'long',
        day: 'numeric'
    })
    const fechaAsignacionFormateada = formatDate(fechaAsignacion)
    const fechaEmision = formatDate(fechaEmisionRaw)
    const numeroActa = acta.numero_acta || asignacionBase.numero_acta || 'PENDIENTE'
    const bien = firstItem.bien
    const ambienteNombre = firstNonEmpty(
        firstItem.asignacion.ambiente_nombre,
        firstItem.source.ambiente?.nombre,
        asignacionBase.ambiente?.nombre
    ) || 'Almacén General'
    const pisoNombre = firstNonEmpty(
        firstItem.asignacion.piso_nombre,
        firstItem.source.ambiente?.piso?.nombre,
        asignacionBase.ambiente?.piso?.nombre,
        firstItem.source.ambiente?.piso?.numero ? `Piso ${firstItem.source.ambiente.piso.numero}` : '',
        asignacionBase.ambiente?.piso?.numero ? `Piso ${asignacionBase.ambiente.piso.numero}` : ''
    ) || '-'
    const ubicacionDetalle = firstNonEmpty(
        acta.ubicacion_detalle,
        firstItem.asignacion.ubicacion_detalle,
        firstItem.source.ubicacion_detalle,
        asignacionBase.ubicacion_detalle
    )
    const ubicacion = [ambienteNombre, ubicacionDetalle].filter(Boolean).join(' - ')
    const usuarioEfectivo = firstNonEmpty(
        firstItem.asignacion.usuario_efectivo,
        firstItem.source.usuario_efectivo,
        asignacionBase.usuario_efectivo
    )
    const observaciones = firstNonEmpty(
        acta.observaciones,
        firstItem.asignacion.observaciones,
        firstItem.source.observaciones,
        asignacionBase.observaciones
    ) || 'Ninguna'
    const documentoReferencia = firstNonEmpty(
        acta.documento_referencia,
        firstItem.asignacion.documento_referencia,
        firstItem.source.documento_referencia,
        asignacionBase.documento_referencia
    )
    const condiciones = items.map(item => String(item.bien.condicion || '-').trim() || '-')
    const condicionComun = new Set(condiciones.map(value => value.toLocaleLowerCase('es-PE'))).size === 1
    const usuariosEfectivos = items.map(item =>
        String(item.asignacion.usuario_efectivo || item.source.usuario_efectivo || '').trim()
    )
    const usuariosEfectivosDistintos = new Set(usuariosEfectivos.map(value => value.toLocaleLowerCase('es-PE')))
    const usuarioEfectivoComun = usuariosEfectivosDistintos.size === 1
    const usuarioEfectivoVaría = !usuarioEfectivoComun && usuariosEfectivos.some(Boolean)
    const cantidadBienes = items.length
    const esUnBien = cantidadBienes === 1

    const copyWidth = 130
    const copyLeft = 10
    const copyRight = pageW - copyLeft - copyWidth
    const contentMargin = 5
    const contentWidth = copyWidth - contentMargin * 2
    const centerSpacer = copyRight - (copyLeft + copyWidth)
    const responsableRows = [
        `Nombres: ${persona.nombres || ''} ${persona.apellidos || ''}`.trim(),
        `DNI: ${persona.dni || '-'}`,
        `Cargo: ${persona.cargo || '-'}`
    ]
    const fechaEnIntroduccion = esUnBien ? `el ${fechaAsignacionFormateada}, ` : ''
    const detalleBien = acta.detalle_bien_label ? ` ${acta.detalle_bien_label}.` : ''
    const textoIntroduccion = `En la ciudad de Cajamarca, ${fechaEnIntroduccion}reunidos en la sede de la Unidad de Gestión Educativa Local de Cajamarca, ubicada en el Jr. Pisagua N° 466, se procede a la ENTREGA - RECEPCIÓN ${esUnBien ? 'del siguiente bien:' : 'de los siguientes bienes:'}${detalleBien}`
    const sharedFields = [
        { label: 'Ubicación', value: ubicacion },
        { label: 'Piso', value: pisoNombre },
        { label: 'Fecha Asignación', value: fechaAsignacionFormateada },
        ...(!esUnBien && condicionComun ? [{ label: 'Condición', value: condiciones[0] }] : [])
    ]
    const sharedRows = []
    if (!esUnBien) {
        for (let index = 0; index < sharedFields.length; index += 2) {
            sharedRows.push(sharedFields.slice(index, index + 2))
        }
        if (usuarioEfectivoComun && usuariosEfectivos[0]) {
            sharedRows.push([{ label: 'Usuario efectivo', value: usuariosEfectivos[0] }])
        }
        const observationValue = documentoReferencia
            ? `${observaciones} | Documento ref.: ${documentoReferencia}`
            : observaciones
        sharedRows.push([{ label: 'Observaciones', value: observationValue }])
    }
    const sharedConditionInTable = !esUnBien && !condicionComun

    doc.setFont(FONT, 'normal')
    doc.setFontSize(9)
    const introLines = doc.splitTextToSize(textoIntroduccion, contentWidth)
    doc.setFontSize(8)
    const recipientLines = responsableRows.map(line => doc.splitTextToSize(line, contentWidth))
    doc.setFontSize(7.5)
    const sharedValueWidths = sharedRows.map(row => row.length === 2 ? [42, 38] : [contentWidth - 28])
    const sharedValueLines = sharedRows.map((row, rowIndex) =>
        row.map((field, fieldIndex) => doc.splitTextToSize(field.value, sharedValueWidths[rowIndex][fieldIndex]))
    )

    let tableStartY = 33 + introLines.length * 4.2 + 3 + 5.5
    recipientLines.forEach(lines => { tableStartY += lines.length * 4.5 })
    tableStartY += esUnBien ? 10 : 6
    if (esUnBien) {
        tableStartY += 2
    } else {
        tableStartY += 5.5
        sharedValueLines.forEach(lines => {
            tableStartY += Math.max(...lines.map(value => value.length), 1) * 3.5 + 0.8
        })
        tableStartY += 3
    }

    const copyTitles = {
        original: esUnBien ? 'ACTA DE ASIGNACIÓN DE BIEN' : 'ACTA DE ASIGNACIÓN DE BIENES',
        cargo: 'CARGO DE ASIGNACIÓN'
    }
    const drawBrandHeader = (x, label, title) => {
        doc.setFillColor(0, 120, 212)
        doc.roundedRect(x, 0, copyWidth, 3, 1, 1, 'F')

        const rightEdge = x + copyWidth - contentMargin
        if (logoImg) doc.addImage(logoImg, 'PNG', rightEdge - 22, 4, 22, 22)

        doc.setFont(FONT, 'bold')
        doc.setFontSize(9)
        doc.setTextColor(0, 120, 212)
        doc.text(label, x + contentMargin, 6)

        doc.setFontSize(13)
        doc.setTextColor(32, 31, 30)
        doc.text(title, x + contentMargin, 15)

        doc.setFont(FONT, 'normal')
        doc.setFontSize(9)
        doc.setTextColor(96, 94, 92)
        doc.text(`Acta N°: ${numeroActa}`, x + contentMargin, 22)

        doc.setDrawColor(200, 200, 200)
        doc.line(x + contentMargin, 28, rightEdge, 28)
    }
    const drawCopyTop = (x, label, title) => {
        drawBrandHeader(x, label, title)
        let y = 33
        doc.setFont(FONT, 'normal')
        doc.setFontSize(9)
        doc.setTextColor(100, 100, 100)
        doc.text(introLines, x + contentMargin, y)

        y += introLines.length * 4.2 + 3
        doc.setFont(FONT, 'bold')
        doc.setFontSize(9)
        doc.setTextColor(0, 120, 212)
        doc.text('DATOS DEL RESPONSABLE', x + contentMargin, y)

        y += 5.5
        doc.setFont(FONT, 'normal')
        doc.setFontSize(8)
        doc.setTextColor(50, 49, 48)
        recipientLines.forEach(lines => {
            doc.text(lines, x + contentMargin, y)
            y += lines.length * 4.5
        })

        y += esUnBien ? 10 : 6
        doc.setFont(FONT, 'bold')
        doc.setFontSize(9)
        doc.setTextColor(0, 120, 212)
        if (esUnBien) {
            doc.text('BIEN ASIGNADO', x + contentMargin, y)
            return
        }

        doc.text('DATOS DE LA ASIGNACIÓN', x + contentMargin, y)
        y += 5.5
        sharedRows.forEach((row, rowIndex) => {
            row.forEach((field, fieldIndex) => {
                const isPaired = row.length === 2
                const labelX = x + contentMargin + (isPaired && fieldIndex === 1 ? 68 : 0)
                const valueX = labelX + (isPaired ? (fieldIndex === 0 ? 24 : 14) : 28)
                doc.setFont(FONT, 'bold')
                doc.setFontSize(7.5)
                doc.setTextColor(50, 49, 48)
                doc.text(`${field.label}:`, labelX, y)
                doc.setFont(FONT, 'normal')
                doc.setFontSize(7.5)
                doc.text(sharedValueLines[rowIndex][fieldIndex], valueX, y)
            })
            y += Math.max(...sharedValueLines[rowIndex].map(value => value.length), 1) * 3.5 + 0.8
        })
    }
    const drawContinuationHeader = (x, label, title) => {
        drawBrandHeader(x, label, title)
        doc.setFont(FONT, 'normal')
        doc.setFontSize(8)
        doc.setTextColor(80, 80, 80)
        const responsable = `${persona.apellidos || ''}, ${persona.nombres || ''}`.replace(/^, |, $/g, '')
        doc.text(`Responsable: ${responsable || '-'}`, x + contentMargin, 35)
        if (esUnBien) {
            doc.setFont(FONT, 'bold')
            doc.setFontSize(8)
            doc.setTextColor(0, 120, 212)
            doc.text('BIEN ASIGNADO', x + contentMargin, 42)
        } else {
            doc.setFont(FONT, 'normal')
            doc.setFontSize(7)
            doc.setTextColor(130, 130, 130)
            doc.text('Continuación del acta', x + contentMargin, 42)
        }
    }

    const drawPageHeader = pageNumber => {
        const drawCopy = (x, label, title) => {
            if (pageNumber === 1) {
                drawCopyTop(x, label, title)
            } else {
                drawContinuationHeader(x, label, title)
            }
        }
        drawCopy(copyLeft, 'ORIGINAL - Área de Informática', copyTitles.original)
        drawCopy(copyRight, 'CARGO - Servidor Público', copyTitles.cargo)
    }

    const drawPageFooter = pageNumber => {
        doc.setDrawColor(180, 190, 200)
        doc.setLineDashPattern([3, 3], 0)
        doc.line(pageW / 2, 0, pageW / 2, pageH)
        doc.setLineDashPattern([], 0)

        doc.setFont(FONT, 'normal')
        doc.setFontSize(6.5)
        doc.setTextColor(130, 130, 130)
        doc.text(`Página ${pageNumber}`, pageW - contentMargin, pageH - 4, { align: 'right' })
    }

    const signatureWidth = 54
    const signatureGap = 12
    const signatureOffset = signatureWidth + signatureGap
    const drawSignature = (lineX, label, signer, signatureY) => {
        const lineWidth = signatureWidth
        doc.setDrawColor(50, 49, 48)
        doc.line(lineX, signatureY, lineX + lineWidth, signatureY)
        doc.setFont(FONT, 'bold')
        doc.setFontSize(8)
        doc.setTextColor(50, 49, 48)
        doc.text(label, lineX, signatureY + 4.5)

        const name = `${signer.apellidos || ''}, ${signer.nombres || ''}`.replace(/^, |, $/g, '') || '-'
        const entries = [
            name,
            `DNI: ${signer.dni || '-'}`,
            `Cargo: ${signer.cargo || '-'}`
        ]
        let textY = signatureY + 10
        doc.setFont(FONT, 'normal')
        doc.setFontSize(7)
        doc.setTextColor(80, 80, 80)
        entries.forEach(entry => {
            const lines = doc.splitTextToSize(entry, lineWidth)
            doc.text(lines, lineX, textY)
            textY += lines.length * 3.2 + 0.6
        })
    }

    const drawSignaturesAndEmission = finalY => {
        doc.setFont(FONT, 'normal')
        doc.setFontSize(7)
        const footerY = pageH - 7
        const signatureTextHeight = Math.max(
            ...[entregador, persona].map(signer => {
                const name = `${signer.apellidos || ''}, ${signer.nombres || ''}`.replace(/^, |, $/g, '') || '-'
                return [name, `DNI: ${signer.dni || '-'}`, `Cargo: ${signer.cargo || '-'}`]
                    .reduce((height, entry) => height + doc.splitTextToSize(entry, signatureWidth).length * 3.2 + 0.6, 10)
            })
        )
        const signatureY = Math.min(finalY + (esUnBien ? 22 : 18), footerY - signatureTextHeight - 5)
        const separatorY = finalY + 5

        doc.setDrawColor(200, 200, 200)
        doc.line(copyLeft + contentMargin, separatorY, copyLeft + copyWidth - contentMargin, separatorY)
        doc.line(copyRight + contentMargin, separatorY, copyRight + copyWidth - contentMargin, separatorY)
        const leftSignatureX = copyLeft + contentMargin
        const rightSignatureX = copyRight + contentMargin
        const signatures = [
            [leftSignatureX, entregador, 'ENTREGÓ CONFORME'],
            [leftSignatureX + signatureOffset, persona, 'RECIBÍ CONFORME'],
            [rightSignatureX, entregador, 'ENTREGÓ CONFORME'],
            [rightSignatureX + signatureOffset, persona, 'RECIBÍ CONFORME']
        ]
        signatures.forEach(([x, signer, label]) => drawSignature(x, label, signer, signatureY))

        doc.setFont(FONT, 'normal')
        doc.setFontSize(7)
        doc.setTextColor(130, 130, 130)
        doc.text(`Fecha de emisión: ${fechaEmision}`, copyLeft + contentMargin, footerY)
        doc.text(`Fecha de emisión: ${fechaEmision}`, copyRight + contentMargin, footerY)
    }

    const pageHooks = {
        willDrawPage: data => drawPageHeader(data.pageNumber),
        didDrawPage: data => drawPageFooter(data.pageNumber)
    }

    if (esUnBien) {
        const singleRows = [
            ['Tipo', bien.tipo_equipo || '-'],
            ['Marca / Modelo', [bien.marca, bien.modelo].filter(Boolean).join(' ') || 'S/M'],
            ['Código Patrimonial', bien.codigo_patrimonial || '-'],
            ['Serie', bien.serie || '-'],
            ['Condición', bien.condicion || '-'],
            ...(usuarioEfectivo ? [['Usuario efectivo', usuarioEfectivo]] : []),
            ['Ubicación', ubicacion],
            ['Piso', pisoNombre],
            ['Fecha Asignación', fechaAsignacion],
            ...(documentoReferencia ? [['Documento de referencia', documentoReferencia]] : []),
            ['Observaciones', observaciones]
        ]
        const singleWidths = [42, 78, centerSpacer + 10, 42, 78]

        autoTable(doc, {
            body: singleRows.map(([label, value]) => [label, value, '', label, value]),
            startY: tableStartY,
            margin: { top: 48, bottom: 52, left: 15, right: 15 },
            theme: 'plain',
            styles: {
                font: FONT,
                fontSize: 8,
                cellPadding: { top: 1.8, bottom: 1.8, left: 0, right: 0 },
                overflow: 'linebreak',
                valign: 'middle'
            },
            columnStyles: Object.fromEntries(singleWidths.map((width, index) => [
                index,
                index === 2
                    ? {
                        cellWidth: width,
                        fillColor: [255, 255, 255],
                        textColor: [255, 255, 255],
                        lineColor: [255, 255, 255],
                        lineWidth: 0,
                        cellPadding: 0
                    }
                    : {
                        cellWidth: width,
                        ...(index === 0 || index === 3 ? { fontStyle: 'bold' } : {})
                    }
            ])),
            ...pageHooks
        })
    } else {
        const sharedUserInTable = !usuarioEfectivoComun && usuarioEfectivoVaría
        const copyColumnWidths = sharedConditionInTable && sharedUserInTable
            ? [8, 18, 24, 42, 17, 21]
            : sharedConditionInTable
                ? [8, 22, 29, 53, 18]
                : sharedUserInTable
                    ? [8, 21, 31, 48, 22]
                    : [8, 22, 32, 68]
        const copyColumnCount = copyColumnWidths.length
        const spacerIndex = copyColumnCount
        const rightCopyStart = copyColumnCount + 1
        const tableColumnWidths = [...copyColumnWidths, centerSpacer, ...copyColumnWidths]
        const tableHeaders = [
            'N°',
            'TIPO DE BIEN',
            'MARCA / MODELO',
            'CÓDIGO PATRIMONIAL /\nSERIE',
            ...(sharedConditionInTable ? ['CONDICIÓN'] : []),
            ...(sharedUserInTable ? ['USUARIO EFECTIVO'] : [])
        ]
        const rows = items.map((item, index) => {
            const row = [
                String(index + 1),
                item.bien.tipo_equipo || '-',
                [item.bien.marca, item.bien.modelo].filter(Boolean).join(' ') || 'S/M',
                `${item.bien.codigo_patrimonial || '-'}\nSerie: ${item.bien.serie || '-'}`
            ]
            if (sharedConditionInTable) row.push(condiciones[index])
            if (sharedUserInTable) row.push(usuariosEfectivos[index] || 'Responsable')
            return row
        })
        const codeColumns = [3, rightCopyStart + 3]
        const spacerStyle = {
            cellWidth: centerSpacer,
            fillColor: [255, 255, 255],
            textColor: [255, 255, 255],
            lineColor: [255, 255, 255],
            lineWidth: 0,
            cellPadding: 0
        }

        autoTable(doc, {
            head: [[...tableHeaders, '', ...tableHeaders]],
            body: rows.map(row => [...row, '', ...row]),
            startY: tableStartY,
            margin: { top: 48, bottom: 42, left: copyLeft, right: copyLeft },
            theme: 'grid',
            styles: {
                font: FONT,
                fontSize: 7.3,
                cellPadding: { top: 1.8, bottom: 1.8, left: 2, right: 2 },
                overflow: 'linebreak',
                valign: 'middle',
                lineColor: [190, 198, 205],
                lineWidth: 0.15
            },
            headStyles: {
                fillColor: [0, 120, 212],
                textColor: [255, 255, 255],
                fontStyle: 'bold',
                fontSize: 6.7,
                halign: 'center',
                valign: 'middle',
                cellPadding: { top: 2, bottom: 2, left: 1.5, right: 1.5 }
            },
            columnStyles: Object.fromEntries(
                tableColumnWidths.map((width, index) => [
                    index,
                    index === spacerIndex
                        ? spacerStyle
                        : { cellWidth: width }
                ])
            ),
            willDrawCell: data => {
                if (data.section === 'body' && codeColumns.includes(data.column.index)) {
                    data.cell.text = []
                }
            },
            didDrawCell: data => {
                if (data.section !== 'body' || !codeColumns.includes(data.column.index)) return

                const textX = data.cell.x + 2
                const maxWidth = data.cell.width - 4
                const [codigoPatrimonial = '-', ...serieParts] = String(data.cell.raw || '').split('\n')
                const codeLines = doc.splitTextToSize(codigoPatrimonial || '-', maxWidth)
                const seriesLines = doc.splitTextToSize(serieParts.join(' ') || 'Serie: -', maxWidth)
                const codeY = data.cell.y + 3

                doc.setFont(FONT, 'normal')
                doc.setFontSize(7.3)
                doc.setLineHeightFactor(1.3)
                doc.setTextColor(50, 49, 48)
                doc.text(codeLines, textX, codeY)

                doc.setFontSize(6.3)
                doc.setTextColor(115, 115, 115)
                doc.text(seriesLines, textX, codeY + codeLines.length * 3.2)
            },
            ...pageHooks
        })
    }

    drawSignaturesAndEmission(doc.lastAutoTable.finalY)
    return doc
}

export async function createActaDevolucionPdf({ asignacion, personaDevuelve, motivoDevolucion, fechaDevolucion }) {
    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' })
    const pageW = doc.internal.pageSize.width
    const pageH = doc.internal.pageSize.height

    const loadFonts = async () => {
        try {
            const [regResp, boldResp] = await Promise.all([
                fetch('/fonts/Outfit-Regular.ttf'),
                fetch('/fonts/Outfit-Bold.ttf')
            ])
            const [regBuf, boldBuf] = await Promise.all([
                regResp.arrayBuffer(),
                boldResp.arrayBuffer()
            ])
            const toB64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf)))
            doc.addFileToVFS('Outfit-Regular.ttf', toB64(regBuf))
            doc.addFont('Outfit-Regular.ttf', 'Outfit', 'normal')
            doc.addFileToVFS('Outfit-Bold.ttf', toB64(boldBuf))
            doc.addFont('Outfit-Bold.ttf', 'Outfit', 'bold')
        } catch {
            console.warn('No se pudo cargar Outfit, usando Helvetica')
        }
    }
    await loadFonts()

    let logoImg = null
    try {
        logoImg = new Image()
        logoImg.src = '/images/logo-ugel.png'
        await logoImg.decode()
    } catch {
        console.warn('No se pudo cargar el logo')
    }

    const LOGO_SIZE = 22
    const FONT = (doc.getFontList()['Outfit']) ? 'Outfit' : 'Helvetica'

    const fechaDevStr = fechaDevolucion || asignacion.fecha_actualizacion || asignacion.fecha_asignacion || new Date().toISOString().split('T')[0]
    const fechaActual = new Date(fechaDevStr + 'T00:00:00').toLocaleDateString('es-PE', {
        year: 'numeric', month: 'long', day: 'numeric'
    })

    const bien = asignacion.bien || {}
    const persona = personaDevuelve || {}
    const personaOrigen = asignacion.persona_origen || {}

    const bienData = [
        ['Tipo', bien.tipo_equipo || '-'],
        ['Marca / Modelo', `${bien.marca || 'S/M'} ${bien.modelo || 'S/M'}`],
        ['Código Patrimonial', bien.codigo_patrimonial || '-'],
        ['Serie', bien.serie || '-'],
        ['Condición', bien.condicion || '-'],
        ['Ubicación', asignacion.ambiente?.nombre || 'Almacén General'],
        ['Piso', asignacion.ambiente?.piso?.nombre || '-'],
        ['Fecha Asignación', asignacion.fecha_asignacion || '-'],
        ['Fecha Devolución', fechaActual],
        ...(motivoDevolucion ? [['Motivo Devolución', motivoDevolucion]] : []),
        ...(asignacion.documento_referencia ? [['Documento Ref.', asignacion.documento_referencia]] : []),
        ['Observaciones', asignacion.observaciones || 'Ninguna']
    ]

    const renderCopy = (x0, label, title) => {
        const margin = 5
        const col1X = x0 + margin
        const copyW = 130
        const rightEdge = x0 + copyW - margin

        doc.setFillColor(0, 120, 212)
        doc.rect(x0, 0, copyW, 3, 'F')

        let y = 6

        if (logoImg) {
            doc.addImage(logoImg, 'PNG', rightEdge - LOGO_SIZE, 4, LOGO_SIZE, LOGO_SIZE)
        }

        doc.setFont(FONT, 'bold')
        doc.setFontSize(9)
        doc.setTextColor(0, 120, 212)
        doc.text(label, col1X, y)

        y += 9
        doc.setFont(FONT, 'bold')
        doc.setFontSize(13)
        doc.setTextColor(32, 31, 30)
        doc.text(title, col1X, y)

        y += 7
        doc.setFont(FONT, 'normal')
        doc.setFontSize(9)
        doc.setTextColor(96, 94, 92)
        doc.text(`Acta N°: ${asignacion.numero_acta_devolucion || asignacion.numero_acta || 'PENDIENTE'}`, col1X, y)

        y += 6
        doc.setDrawColor(200, 200, 200)
        doc.line(col1X, y, rightEdge, y)
        y += 5

        doc.setFont(FONT, 'normal')
        doc.setFontSize(9)
        doc.setTextColor(100, 100, 100)

        const textoIntroduccion = `En la ciudad de Cajamarca, el ${fechaActual}, en la sede de la Unidad de Gestión Educativa Local de Cajamarca, ubicada en el Jr. Pisagua N° 466, se procede a la DEVOLUCIÓN del siguiente bien:`

        const maxTextWidth = copyW - (margin * 2)
        const lineasIntro = doc.splitTextToSize(textoIntroduccion, maxTextWidth)
        doc.text(lineasIntro, col1X, y)

        y += (lineasIntro.length * 4.2) + 3

        doc.setFont(FONT, 'bold')
        doc.setFontSize(9)
        doc.setTextColor(0, 120, 212)
        doc.text('DATOS DEL RESPONSABLE QUE DEVUELVE', col1X, y)

        y += 5.5
        doc.setFont(FONT, 'normal')
        doc.setFontSize(8)
        doc.setTextColor(50, 49, 48)
        doc.text(`Nombres: ${persona.nombres || ''} ${persona.apellidos || ''}`, col1X, y)
        y += 4.5
        doc.text(`DNI: ${persona.dni || '-'}`, col1X, y)
        y += 4.5
        doc.text(`Cargo: ${persona.cargo || '-'}`, col1X, y)

        y += 10
        doc.setFont(FONT, 'bold')
        doc.setFontSize(9)
        doc.setTextColor(0, 120, 212)
        doc.text('BIEN DEVUELTO', col1X, y)

        y += 2
        autoTable(doc, {
            body: bienData.map(([label, value]) => [label, value]),
            startY: y,
            theme: 'plain',
            styles: { font: FONT },
            bodyStyles: { fontSize: 8, cellPadding: { top: 1.8, bottom: 1.8, left: 0, right: 0 } },
            columnStyles: {
                0: { cellWidth: 42, fontStyle: 'bold', fontSize: 8 },
                1: { cellWidth: copyW - margin * 2 - 42, fontSize: 8 }
            },
            margin: { left: col1X, right: pageW - rightEdge },
            tableLineColor: 200,
            tableLineWidth: 0
        })

        y = doc.lastAutoTable.finalY + 5
        doc.setDrawColor(200, 200, 200)
        doc.line(col1X, y, rightEdge, y)
        y += 18

        const sigLeft = col1X
        const sigRight = rightEdge - 42
        const sigWidth = 42

        doc.setDrawColor(50, 49, 48)
        doc.line(sigLeft, y, sigLeft + sigWidth, y)
        doc.setFont(FONT, 'bold')
        doc.setFontSize(8)
        doc.setTextColor(50, 49, 48)
        doc.text('ENTREGÓ CONFORME', sigLeft, y + 4.5)

        doc.line(sigRight, y, sigRight + sigWidth, y)
        doc.text('RECIBIÓ CONFORME', sigRight, y + 4.5)

        doc.setFont(FONT, 'normal')
        doc.setFontSize(7)
        doc.setTextColor(80, 80, 80)
        doc.text(`${persona.apellidos || ''} ${persona.nombres || ''}`.trim(), sigLeft, y + 11)
        if (persona?.dni) doc.text(`DNI: ${persona.dni}`, sigLeft, y + 16)

        const recibe = personaOrigen
        doc.text(recibe ? `${recibe.apellidos}, ${recibe.nombres}` : 'Área de Informática', sigRight, y + 11)
        if (recibe?.dni) doc.text(`DNI: ${recibe.dni}`, sigRight, y + 16)

        y += 48
        doc.setFont(FONT, 'normal')
        doc.setFontSize(7)
        doc.setTextColor(150, 150, 150)
        doc.text(`Fecha de emisión: ${fechaActual}`, col1X, y)
    }

    renderCopy(10, 'ORIGINAL - Área de Informática', 'ACTA DE DEVOLUCIÓN DE BIEN')

    doc.setDrawColor(180, 180, 180)
    doc.setLineDashPattern([3, 3], 0)
    doc.line(pageW / 2, 0, pageW / 2, pageH)
    doc.setLineDashPattern([], 0)

    renderCopy(157, 'COPIA - Servidor Público', 'COPIA DE DEVOLUCIÓN')

    return doc
}
