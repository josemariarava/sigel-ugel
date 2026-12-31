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
    doc.text('ACTA DE ASIGNACIÓN Y CARGO DE BIENES', 20, 20)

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
        { header: 'Ubicación', dataKey: 'ubicacion' }
    ]

    const filas = bienesPersona.map(asig => ({
        tipo: asig.bien?.tipo_equipo || '',
        modelo: `${asig.bien?.marca || 'S/M'} ${asig.bien?.modelo || 'S/M'}`,
        codigo: asig.bien?.codigo_patrimonial || '-',
        serie: asig.bien?.serie || '-',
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
    const fechaAsignacion = acta.fecha_asignacion || asignacion.fecha_asignacion || new Date().toISOString().slice(0, 10)
    const fechaAsignacionFormateada = new Date(`${fechaAsignacion}T00:00:00`).toLocaleDateString('es-PE', {
        year: 'numeric',
        month: 'long',
        day: 'numeric'
    })
    const hoy = new Date()
    const fechaEmisionRaw = acta.fecha_emision || [
        hoy.getFullYear(),
        String(hoy.getMonth() + 1).padStart(2, '0'),
        String(hoy.getDate()).padStart(2, '0')
    ].join('-')
    const fechaEmision = new Date(`${fechaEmisionRaw}T00:00:00`).toLocaleDateString('es-PE', {
        year: 'numeric',
        month: 'long',
        day: 'numeric'
    })
    const numeroActa = acta.numero_acta || asignacion.numero_acta || 'PENDIENTE'
    const persona = acta.persona_snapshot || personaAsignada || asignacion.persona || {}
    const entregador = acta.persona_origen_snapshot || personaOrigenFetch || asignacion.persona_origen || {}
    const items = acta.items?.length ? acta.items : [asignacion]

    const rows = items.map(item => {
        const bien = item.bien_snapshot || item.bien || {}
        const snapshot = item.asignacion_snapshot || item
        const ubicacion = [
            snapshot.ambiente_nombre || item.ambiente?.nombre || 'Almacén General',
            snapshot.piso_nombre || item.ambiente?.piso?.nombre,
            snapshot.ubicacion_detalle || item.ubicacion_detalle,
            snapshot.observaciones || item.observaciones
        ].filter(Boolean).join('\n')
        return [
            `${bien.tipo_equipo || '-'}\n${[bien.marca, bien.modelo].filter(Boolean).join(' ') || 'S/M'}`,
            `${bien.codigo_patrimonial || '-'}\nSerie: ${bien.serie || '-'}`,
            bien.condicion || '-',
            ubicacion || '-'
        ]
    })
    const duplicatedRows = rows.map(row => [...row, ...row])
    const halfWidth = pageW / 2
    const horizontalMargin = 7.5
    const columnWidths = [37, 36, 24, 44]

    doc.setFont(FONT, 'normal')
    doc.setFontSize(7.5)
    const headerLines = [
        `Responsable: ${persona.apellidos || ''}, ${persona.nombres || ''}`.trim(),
        `DNI: ${persona.dni || '-'} | Cargo: ${persona.cargo || '-'}`,
        `Entrega: ${entregador.apellidos || ''}, ${entregador.nombres || ''}`.trim(),
        `DNI: ${entregador.dni || '-'} | Cargo: ${entregador.cargo || '-'}`
    ].map(line => doc.splitTextToSize(line, halfWidth - 10))
    const tableStartY = 29 + headerLines.reduce((height, lines) => height + lines.length * 3.5 + 0.8, 0) + 2

    const drawHeader = (x, label, pageNumber) => {
        doc.setFillColor(0, 120, 212)
        doc.rect(x, 0, halfWidth, 2.5, 'F')

        if (logoImg) doc.addImage(logoImg, 'PNG', x + 5, 5, 14, 14)

        doc.setFont(FONT, 'bold')
        doc.setFontSize(8.5)
        doc.setTextColor(0, 120, 212)
        doc.text('UNIDAD DE GESTIÓN EDUCATIVA LOCAL DE CAJAMARCA', x + 22, 8)

        doc.setFontSize(7)
        doc.setTextColor(80, 80, 80)
        doc.text(label, x + 22, 13)

        doc.setFontSize(9)
        doc.setTextColor(32, 31, 30)
        doc.text('ACTA DE ASIGNACIÓN DE BIENES', x + 5, 22)

        doc.setFont(FONT, 'normal')
        doc.setFontSize(7.5)
        doc.setTextColor(80, 80, 80)
        doc.text(`Acta N°: ${numeroActa}`, x + 5, 27)
        doc.text(`Asignación: ${fechaAsignacionFormateada}`, x + halfWidth - 5, 27, { align: 'right' })

        let y = 29
        headerLines.forEach(lines => {
            doc.text(lines, x + 5, y)
            y += lines.length * 3.5 + 0.8
        })

        doc.setFontSize(6.5)
        doc.setTextColor(130, 130, 130)
        doc.text(`Página ${pageNumber}`, x + halfWidth - 5, pageH - 4, { align: 'right' })
    }

    autoTable(doc, {
        head: [[
            'BIEN / MARCA / MODELO', 'CÓDIGO PATRIMONIAL / SERIE', 'CONDICIÓN', 'UBICACIÓN / OBSERVACIONES',
            'BIEN / MARCA / MODELO', 'CÓDIGO PATRIMONIAL / SERIE', 'CONDICIÓN', 'UBICACIÓN / OBSERVACIONES'
        ]],
        body: duplicatedRows,
        startY: tableStartY,
        margin: { top: tableStartY, bottom: 39, left: horizontalMargin, right: horizontalMargin },
        theme: 'grid',
        styles: {
            font: FONT,
            fontSize: 6.5,
            cellPadding: 1.8,
            overflow: 'linebreak',
            valign: 'middle',
            lineColor: [180, 190, 200],
            lineWidth: 0.15
        },
        headStyles: {
            fillColor: [0, 120, 212],
            textColor: [255, 255, 255],
            fontStyle: 'bold',
            fontSize: 6,
            halign: 'center'
        },
        columnStyles: Object.fromEntries(
            Array.from({ length: 8 }, (_, index) => [
                index,
                { cellWidth: columnWidths[index % 4] }
            ])
        ),
        willDrawPage: () => {
            const pageNumber = doc.internal.getCurrentPageInfo().pageNumber
            drawHeader(0, 'ORIGINAL - Área de Informática', pageNumber)
            drawHeader(halfWidth, 'CARGO - Servidor Público', pageNumber)
        },
        didDrawPage: () => {
            doc.setDrawColor(180, 180, 180)
            doc.setLineDashPattern([2, 2], 0)
            doc.line(halfWidth, 0, halfWidth, pageH)
            doc.setLineDashPattern([], 0)
        }
    })

    const signatureY = doc.lastAutoTable.finalY + 7
    const drawSignature = (x, label, signer) => {
        const lineWidth = 59
        doc.setDrawColor(50, 49, 48)
        doc.line(x, signatureY, x + lineWidth, signatureY)
        doc.setFont(FONT, 'bold')
        doc.setFontSize(6.5)
        doc.setTextColor(50, 49, 48)
        doc.text(label, x, signatureY + 3.5)

        doc.setFont(FONT, 'normal')
        doc.setFontSize(6.2)
        doc.setTextColor(80, 80, 80)
        const nombre = `${signer.apellidos || ''}, ${signer.nombres || ''}`.replace(/^, |, $/g, '')
        const nombreLines = doc.splitTextToSize(nombre || '-', lineWidth)
        doc.text(nombreLines, x, signatureY + 7)
        const metaLines = doc.splitTextToSize(
            `DNI: ${signer.dni || '-'} | Cargo: ${signer.cargo || '-'}`,
            lineWidth
        )
        doc.text(metaLines, x, signatureY + 7 + nombreLines.length * 2.8)
    }
    const drawSignatures = (x) => {
        drawSignature(x + 5, 'ENTREGÓ CONFORME', entregador)
        drawSignature(x + halfWidth - 64, 'RECIBÍ CONFORME', persona)
        doc.setFont(FONT, 'normal')
        doc.setFontSize(6.2)
        doc.setTextColor(130, 130, 130)
        doc.text(`Emisión: ${fechaEmision}`, x + 5, signatureY + 26)
    }

    drawSignatures(0)
    drawSignatures(halfWidth)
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
