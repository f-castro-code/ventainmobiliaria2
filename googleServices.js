import { google } from 'googleapis';
import path from 'path';
import dotenv from 'dotenv';

dotenv.config();

const auth = new google.auth.GoogleAuth({
    keyFile: path.join(process.cwd(), 'credentials.json'),
    scopes: ['https://www.googleapis.com/auth/spreadsheets'],
});

const sheets = google.sheets({ version: 'v4', auth });
const spreadsheetId = process.env.SPREADSHEET_ID;

// Obtener todas las filas de una pestaña
async function getSheetRows(range) {
    const response = await sheets.spreadsheets.values.get({
        spreadsheetId,
        range,
    });
    return response.data.values || [];
}

// Obtener lista estructurada de Inmuebles (Rango ampliado a J para Estado)
export async function getInmuebles() {
    const rows = await getSheetRows('Inmuebles!A:J');
    if (rows.length <= 1) return [];

    const headers = rows[0];
    return rows.slice(1).map(row => {
        let item = {};
        headers.forEach((header, index) => {
            // Si es la columna de Estado y está vacía, ponemos Disponible por defecto
            if (header.toLowerCase() === 'estado') {
                item[header] = row[index] || 'Disponible';
            } else {
                item[header] = row[index] || '';
            }
        });
        return item;
    });
}

// Guardar un nuevo inmueble
export async function saveInmueble(inmuebleData) {
    const nextId = Date.now().toString();

    const newRow = [
        nextId,
        inmuebleData.titulo,
        inmuebleData.descripcion,
        inmuebleData.ubicacion,
        Number(inmuebleData.precio),
        inmuebleData.imagenUrl,
        inmuebleData.tipo,
        inmuebleData.dormitorios,
        inmuebleData.banos,
        inmuebleData.estado || 'Disponible' // Nueva columna J
    ];

    await sheets.spreadsheets.values.append({
        spreadsheetId,
        range: 'Inmuebles!A:J',
        valueInputOption: 'USER_ENTERED',
        resource: { values: [newRow] },
    });
    return nextId;
}

// Buscar el índice de la fila por ID (Método ultra-seguro)
async function getRowIndexById(id) {
    const rows = await getSheetRows('Inmuebles!A:A');
    const idBuscado = String(id).trim();

    for (let i = 0; i < rows.length; i++) {
        const idEnHoja = String(rows[i][0] || '').trim();
        if (idEnHoja === idBuscado) {
            return i + 1; // Retorna la fila real de Google Sheets
        }
    }
    return null;
}

// Editar un inmueble existente
export async function updateInmueble(id, data) {
    const rowIndex = await getRowIndexById(id);
    
    if (!rowIndex) {
        console.error("❌ Error: No se encontró el inmueble con ID:", id);
        throw new Error("Inmueble no encontrado");
    }

    const updateRow = [
        String(id).trim(), 
        data.titulo,
        data.descripcion,
        data.ubicacion,
        Number(data.precio),
        data.imagenUrl,
        data.tipo,
        data.dormitorios,
        data.banos,
        data.estado || 'Disponible' // Mantiene el estado
    ];

    await sheets.spreadsheets.values.update({
        spreadsheetId,
        range: `Inmuebles!A${rowIndex}:J${rowIndex}`,
        valueInputOption: 'USER_ENTERED',
        resource: { values: [updateRow] },
    });

    return { success: true };
}

// Eliminar un inmueble
export async function deleteInmueble(id) {
    const rowIndex = await getRowIndexById(id);
    if (!rowIndex) throw new Error("Inmueble no encontrado");

    const spreadsheet = await sheets.spreadsheets.get({ spreadsheetId });
    const sheetId = spreadsheet.data.sheets.find(s => s.properties.title === 'Inmuebles').properties.sheetId;

    await sheets.spreadsheets.batchUpdate({
        spreadsheetId,
        requestBody: {
            requests: [{
                deleteDimension: {
                    range: {
                        sheetId: sheetId,
                        dimension: 'ROWS',
                        startIndex: rowIndex - 1,
                        endIndex: rowIndex
                    }
                }
            }]
        }
    });
}

// Verificar disponibilidad para reservas
export async function verificarDisponibilidad(idInmueble, fecha, hora) {
    const rows = await getSheetRows('Reservas!A:G');
    if (rows.length <= 1) return true;

    const idBuscado = String(idInmueble).trim();
    const conflicto = rows.slice(1).some(row => 
        String(row[0] || '').trim() === idBuscado && row[4] === fecha && row[5] === hora
    );

    return !conflicto;
}

// Guardar nueva reserva
export async function saveReserva(reservaData) {
    const newRow = [
        reservaData.id_inmueble,
        reservaData.nombre,
        reservaData.telefono,
        reservaData.correo,
        reservaData.fecha,
        reservaData.hora,
        reservaData.notas
    ];

    await sheets.spreadsheets.values.append({
        spreadsheetId,
        range: 'Reservas!A:G',
        valueInputOption: 'USER_ENTERED',
        resource: { values: [newRow] },
    });
}