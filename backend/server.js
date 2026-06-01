import express from 'express';
import cors from 'cors';
import multer from 'multer';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';

import { sendWhatsAppConfirmation } from './whatsappService.js';
import { getInmuebles, saveInmueble, verificarDisponibilidad, saveReserva, updateInmueble, deleteInmueble } from './googleServices.js';

dotenv.config();
const app = express();

app.use(cors());
app.use(express.json());
// FUNDAMENTAL para recibir datos del formulario cuando usas multer/fetch
app.use(express.urlencoded({ extended: true })); 

// Crear directorio uploads si no existe físicamente
const uploadDir = './uploads';
if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir);
}

// Configurar almacenamiento local de fotos de inmuebles
const storage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, 'uploads/'),
    filename: (req, file, cb) => {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
        cb(null, 'propiedad-' + uniqueSuffix + path.extname(file.originalname));
    }
});
const upload = multer({ storage: storage });

app.use('/uploads', express.static('uploads'));

// --- ENDPOINTS ---

// Obtener catálogo completo
app.get('/api/inmuebles', async (req, res) => {
    try {
        const lista = await getInmuebles();
        res.status(200).json(lista);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Error al obtener inmuebles desde Google Sheets' });
    }
});

// Editar inmueble
app.put('/api/inmuebles/:id', upload.single('imagen'), async (req, res) => {
    try {
        const { user, pass, titulo, descripcion, ubicacion, precio, tipo, dormitorios, banos, imagenUrlActual, estado } = req.body;
        
        if (user !== process.env.ADMIN_USER || pass !== process.env.ADMIN_PASS) {
            return res.status(401).json({ error: 'No autorizado.' });
        }

        let imagenUrl = imagenUrlActual;
        if (req.file) {
            imagenUrl = `http://localhost:${process.env.PORT || 3000}/uploads/${req.file.filename}`;
        }

        await updateInmueble(req.params.id, { titulo, descripcion, ubicacion, precio, imagenUrl, tipo, dormitorios, banos, estado });
        res.status(200).json({ success: true, message: 'Inmueble actualizado' });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Error al actualizar el inmueble.' });
    }
});

// NUEVA RUTA: Cambiar SOLO el estado (Disponible / Vendido)
app.patch('/api/inmuebles/:id/estado', async (req, res) => {
    try {
        const { user, pass, estado } = req.body;
        
        if (user !== process.env.ADMIN_USER || pass !== process.env.ADMIN_PASS) {
            return res.status(401).json({ error: 'No autorizado.' });
        }

        // Obtener datos actuales para no sobreescribirlos con vacío
        const lista = await getInmuebles();
        const inmuebleActual = lista.find(item => String(item.Id || item.id).trim() === String(req.params.id).trim());

        if (!inmuebleActual) return res.status(404).json({ error: 'Inmueble no encontrado' });

        // Actualizamos usando la info vieja + el nuevo estado
        const dataActualizada = {
            titulo: inmuebleActual.Titulo,
            descripcion: inmuebleActual.Descripcion,
            ubicacion: inmuebleActual.Ubicacion,
            precio: inmuebleActual.Precio,
            imagenUrl: inmuebleActual.ImagenUrl,
            tipo: inmuebleActual.Tipo,
            dormitorios: inmuebleActual.Dormitorios,
            banos: inmuebleActual.Banos,
            estado: estado 
        };

        await updateInmueble(req.params.id, dataActualizada);
        res.status(200).json({ success: true, message: `Estado cambiado a ${estado}` });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Error al cambiar el estado.' });
    }
});

// Eliminar inmueble
app.delete('/api/inmuebles/:id', async (req, res) => {
    try {
        // En un DELETE, los datos de body a veces no se procesan bien, usamos headers o body
        const user = req.body.user || req.headers.user;
        const pass = req.body.pass || req.headers.pass;

        if (user !== process.env.ADMIN_USER || pass !== process.env.ADMIN_PASS) {
            return res.status(401).json({ error: 'No autorizado.' });
        }

        await deleteInmueble(req.params.id);
        res.status(200).json({ success: true, message: 'Inmueble eliminado' });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Error al eliminar el inmueble.' });
    }
});

// Ruta para crear inmueble 
app.post('/api/inmuebles', upload.single('imagen'), async (req, res) => {
    try {
        const { user, pass, titulo, descripcion, ubicacion, precio, tipo, dormitorios, banos, estado } = req.body;
        
        if (user !== process.env.ADMIN_USER || pass !== process.env.ADMIN_PASS) {
            return res.status(401).json({ error: 'No autorizado.' });
        }
        if (!req.file) {
            return res.status(400).json({ error: 'La imagen es obligatoria.' });
        }

        const imagenUrl = `http://localhost:${process.env.PORT || 3000}/uploads/${req.file.filename}`;
        
        const nuevoId = await saveInmueble({ titulo, descripcion, ubicacion, precio, imagenUrl, tipo, dormitorios, banos, estado });
        res.status(201).json({ success: true, id: nuevoId });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Error al insertar inmueble.' });
    }
});

// Ruta para registrar reservas
app.post('/api/reservas', async (req, res) => {
    try {
        const { id_inmueble, nombre, telefono, correo, fecha, hora, notas, titulo_inmueble } = req.body;

        if (!id_inmueble || !nombre || !telefono || !correo || !fecha || !hora) {
            return res.status(400).json({ error: 'Campos obligatorios faltantes.' });
        }

        const disponible = await verificarDisponibilidad(id_inmueble, fecha, hora);
        if (!disponible) {
            return res.status(409).json({ error: 'Este horario ya está reservado.' });
        }

        await saveReserva({ id_inmueble, nombre, telefono, correo, fecha, hora, notas });
        sendWhatsAppConfirmation(telefono, nombre, titulo_inmueble, fecha, hora);

        res.status(200).json({ success: true, message: 'Reserva registrada.' });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Error interno al procesar la reserva.' });
    }
});

// Validar login administrativo en el Frontend
app.post('/api/admin/login', (req, res) => {
    const { user, password } = req.body;
    if (user === process.env.ADMIN_USER && password === process.env.ADMIN_PASS) {
        res.status(200).json({ success: true, token: "session-allow-2026" });
    } else {
        res.status(401).json({ success: false, error: "Credenciales de administrador incorrectas" });
    }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`🏠 Inmobiliaria activa en http://localhost:${PORT}`));