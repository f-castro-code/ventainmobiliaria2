const API_URL = 'http://localhost:3000/api';
let inmueblesLocales = [];
let adminCredentials = null; // Guardará el usuario y contraseña temporalmente si se loguea

document.addEventListener('DOMContentLoaded', () => {
    cargarInmuebles();
});

// Obtener inmuebles del backend
async function cargarInmuebles() {
    try {
        const response = await fetch(`${API_URL}/inmuebles`);
        inmueblesLocales = await response.json();
        renderizarCatalogo(inmueblesLocales);
    } catch (error) {
        console.error("Error cargando inmuebles:", error);
    }
}

// Inyectar las propiedades en el HTML
function renderizarCatalogo(lista) {
    const contenedor = document.getElementById('catalogoInmuebles');
    contenedor.innerHTML = '';

    if (lista.length === 0) {
        contenedor.innerHTML = '<p style="grid-column: 1/-1; text-align:center; color:#64748b;">No hay inmuebles disponibles que coincidan con la búsqueda.</p>';
        return;
    }

    lista.forEach(item => {
        const card = document.createElement('div');
        card.className = 'card';
        
        // Determinar si mostrar botones de administrador
        let botonesAdminHTML = '';
if (adminCredentials) {
    const itemString = encodeURIComponent(JSON.stringify(item));
    botonesAdminHTML = `
        <div class="admin-actions">
            <button class="btn-edit" onclick="abrirModalEditar('${itemString}')">✏️ Editar</button>
            <button class="btn-delete" onclick="eliminarInmueble('${item.Id || item.ID || item.id}')">🗑️ Eliminar</button>
        </div>
    `;
}

        card.innerHTML = `
            <img src="${item.ImagenUrl || 'https://via.placeholder.com/300'}" alt="${item.Titulo}">
            <div class="card-body">
                <span style="font-size:11px; background:#e2e8f0; padding:2px 8px; border-radius:12px; font-weight:bold; width:fit-content; margin-bottom:5px;">${item.Tipo}</span>
                <h3 class="card-title">${item.Titulo}</h3>
                <p class="card-ubicacion">📍 ${item.Ubicacion}</p>
                <p class="card-desc">${item.Descripcion}</p>
                <p style="font-size:13px; color:#475569; margin-bottom:12px;">🛏️ ${item.Dormitorios} Hab. | 🚿 ${item.Banos} Baños</p>
                <div class="card-footer">
                    <span class="card-precio">${item.Precio} BOB</span>
                    <button class="btn-reserva" onclick="abrirModalReserva('${item.ID}', '${item.Titulo}', '${item.Precio}')">Reservar Cita</button>
                </div>
                ${botonesAdminHTML}
            </div>
        `;
        contenedor.appendChild(card);
    });
}

// Filtrar en tiempo real (Ubicación y Precio)
function filtrarCatalogo() {
    const texto = document.getElementById('filtroUbicacion').value.toLowerCase();
    const precioMax = parseFloat(document.getElementById('filtroPrecio').value) || Infinity;

    const filtrados = inmueblesLocales.filter(item => {
        const cumpleUbicacion = item.Ubicacion.toLowerCase().includes(texto) || item.Titulo.toLowerCase().includes(texto);
        const cumplePrecio = parseFloat(item.Precio) <= precioMax;
        return cumpleUbicacion && cumplePrecio;
    });

    renderizarCatalogo(filtrados);
}

// Control de Vista Admin / Login Efímero con SweetAlert2
async function toggleVistaAdmin() {
    const btn = document.getElementById('btnModoAdmin');
    const vistaUser = document.getElementById('vistaUsuarios');
    const vistaAdmin = document.getElementById('vistaAdmin');
    const filtros = document.getElementById('zonaFiltros');

    if (vistaAdmin.classList.contains('oculto')) {
        // Solicitar Login institucional si no ha iniciado sesión
        if (!adminCredentials) {
            const { value: formValues } = await Swal.fire({
                title: 'Autenticación Requerida',
                html:
                  '<input id="swal-input1" class="swal2-input" placeholder="Usuario administrador">' +
                  '<input id="swal-input2" type="password" class="swal2-input" placeholder="Contraseña">',
                focusConfirm: false,
                showCancelButton: true,
                confirmButtonColor: '#1e3a8a',
                preConfirm: () => {
                  return [
                    document.getElementById('swal-input1').value,
                    document.getElementById('swal-input2').value
                  ]
                }
            });

            if (!formValues) return;

            // Verificar credenciales en backend
            try {
                const response = await fetch(`${API_URL}/admin/login`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ user: formValues[0], password: formValues[1] })
                });
                const resData = await response.json();

                if (response.ok) {
                    // ¡AQUÍ ES DONDE DEBE IR EL REDIBUJADO DE TARJETAS!
                    adminCredentials = { user: formValues[0], pass: formValues[1] };
                    renderizarCatalogo(inmueblesLocales); 
                } else {
                    Swal.fire('Error', resData.error, 'error');
                    return;
                }
            } catch (err) {
                Swal.fire('Error', 'No hay conexión con el servidor', 'error');
                return;
            }
        }

        // Intercambiar formularios
        vistaUser.classList.add('oculto');
        filtros.classList.add('oculto');
        vistaAdmin.classList.remove('oculto');
        btn.innerText = "Ver Catálogo Público";
    } else {
        cerrarVistasAdmin();
    }
}

function cerrarVistasAdmin() {
    document.getElementById('vistaUsuarios').classList.remove('oculto');
    document.getElementById('zonaFiltros').classList.remove('oculto');
    document.getElementById('vistaAdmin').classList.add('oculto');
    document.getElementById('btnModoAdmin').innerText = "Panel Administrador";
}

// CORREGIDO: Se eliminó la función anidada duplicada
function cerrarSesionAdmin() {
    adminCredentials = null;
    cerrarVistasAdmin();
    renderizarCatalogo(inmueblesLocales); // Borra los botones de admin visualmente
    Swal.fire('Sesión Cerrada', 'Has salido del módulo de administración.', 'info');
}

// Registrar nueva propiedad (Panel Admin)
async function crearPropiedad(e) {
    e.preventDefault();
    
    Swal.fire({ title: 'Subiendo Propiedad...', didOpen: () => Swal.showLoading() });

    const formData = new FormData();
    formData.append('user', adminCredentials.user);
    formData.append('pass', adminCredentials.pass);
    formData.append('titulo', document.getElementById('addTitulo').value);
    formData.append('descripcion', document.getElementById('addDescripcion').value);
    formData.append('ubicacion', document.getElementById('addUbicacion').value);
    formData.append('precio', document.getElementById('addPrecio').value);
    formData.append('imagen', document.getElementById('addImagen').files[0]);
    formData.append('tipo', document.getElementById('addTipo').value);
    formData.append('dormitorios', document.getElementById('addDormitorios').value);
    formData.append('banos', document.getElementById('addBanos').value);

    try {
        const response = await fetch(`${API_URL}/inmuebles`, {
            method: 'POST',
            body: formData
        });

        if (response.ok) {
            Swal.fire('¡Creado!', 'El inmueble se guardó con éxito en Google Sheets.', 'success');
            document.getElementById('formNuevoInmueble').reset();
            cargarInmuebles(); // Recargar catálogo
            cerrarVistasAdmin();
        } else {
            const err = await response.json();
            Swal.fire('Error', err.error, 'error');
        }
    } catch (error) {
        Swal.fire('Error', 'Fallo crítico al conectar con el servidor.', 'error');
    }
}

// --- FUNCIONES DE EDICIÓN Y ELIMINACIÓN ---

function abrirModalEditar(itemEncoded) {
    const item = JSON.parse(decodeURIComponent(itemEncoded));
    
    // AQUÍ ESTÁ EL CAMBIO CLAVE:
    document.getElementById('editId').value = item.Id || item.ID || item.id;
    
    document.getElementById('editImagenActual').value = item.ImagenUrl || '';
    document.getElementById('editTitulo').value = item.Titulo || '';
    document.getElementById('editDescripcion').value = item.Descripcion || '';
    document.getElementById('editUbicacion').value = item.Ubicacion || '';
    document.getElementById('editPrecio').value = item.Precio || '';
    document.getElementById('editTipo').value = item.Tipo || '';
    document.getElementById('editDormitorios').value = item.Dormitorios || '';
    document.getElementById('editBanos').value = item.Banos || '';

    document.getElementById('modalEditar').classList.remove('oculto');
}
function cerrarModalEditar() {
    document.getElementById('modalEditar').classList.add('oculto');
    document.getElementById('formEditarInmueble').reset();
}

async function guardarEdicion(e) {
    e.preventDefault();
    
    const id = document.getElementById('editId').value;
    console.log("➡️ ID que se intenta editar:", id); // Esto se verá en la consola del navegador (F12)

    if (!id || id === 'undefined') {
        Swal.fire('Error', 'El ID del inmueble está vacío o no es válido.', 'error');
        return;
    }

    Swal.fire({ title: 'Actualizando...', didOpen: () => Swal.showLoading() });

    const formData = new FormData();
    // Enviamos las credenciales
    formData.append('user', adminCredentials.user);
    formData.append('pass', adminCredentials.pass);
    
    // 🔥 SOLUCIÓN TRUCO: Enviamos el ID dentro del cuerpo por si el backend también lo pide ahí
    formData.append('id', id);
    formData.append('ID', id);
    formData.append('Id', id);

    // Adjuntamos el resto de los campos de tu formulario
    formData.append('titulo', document.getElementById('editTitulo').value);
    formData.append('descripcion', document.getElementById('editDescripcion').value);
    formData.append('ubicacion', document.getElementById('editUbicacion').value);
    formData.append('precio', document.getElementById('editPrecio').value);
    formData.append('tipo', document.getElementById('editTipo').value);
    formData.append('dormitorios', document.getElementById('editDormitorios').value);
    formData.append('banos', document.getElementById('editBanos').value);
    formData.append('imagenUrlActual', document.getElementById('editImagenActual').value);

    const archivoFoto = document.getElementById('editImagen').files[0];
    if (archivoFoto) formData.append('imagen', archivoFoto);

    try {
        const urlDestino = `${API_URL}/inmuebles/${id}`;
        console.log("🚀 Enviando petición PUT a:", urlDestino);

        const response = await fetch(urlDestino, { method: 'PUT', body: formData });
        console.log("📊 Código de respuesta del servidor:", response.status);

        if (response.ok) {
            Swal.fire('¡Actualizado!', 'Los cambios se guardaron correctamente.', 'success');
            cerrarModalEditar();
            cargarInmuebles(); 
        } else {
            const err = await response.json();
            console.error("❌ Error devuelto por el backend:", err);
            Swal.fire('Error', err.error || 'No se pudieron salvar los cambios.', 'error');
        }
    } catch (error) {
        console.error("💥 Fallo de red/conexión:", error);
        Swal.fire('Error', 'Fallo al conectar con el servidor.', 'error');
    }
}
async function eliminarInmueble(id) {
    const confirmacion = await Swal.fire({
        title: '¿Estás seguro?',
        text: "¡No podrás revertir esto! Se eliminará el inmueble de la base de datos.",
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#ef4444',
        cancelButtonColor: '#94a3b8',
        confirmButtonText: 'Sí, eliminar',
        cancelButtonText: 'Cancelar'
    });

    if (confirmacion.isConfirmed) {
        Swal.fire({ title: 'Eliminando...', didOpen: () => Swal.showLoading() });
        try {
            const response = await fetch(`${API_URL}/inmuebles/${id}`, {
                method: 'DELETE',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ user: adminCredentials.user, pass: adminCredentials.pass })
            });

            if (response.ok) {
                Swal.fire('¡Eliminado!', 'El inmueble ha sido borrado.', 'success');
                cargarInmuebles();
            } else {
                const err = await response.json();
                Swal.fire('Error', err.error, 'error');
            }
        } catch (error) {
            Swal.fire('Error', 'Fallo al conectar con el servidor.', 'error');
        }
    }
}

// CONTROL DE VENTANA MODAL PARA RESERVAS
let tituloInmuebleActual = '';

function abrirModalReserva(id, titulo, precio) {
    tituloInmuebleActual = titulo;
    document.getElementById('reservaIdInmueble').value = id;
    document.getElementById('modalTituloInmueble').innerText = `Visita para: ${titulo}`;
    document.getElementById('modalDetallePrecio').innerText = `Costo mensual: ${precio} BOB`;
    
    // Bloquear fechas pasadas en el selector de fecha del HTML
    const hoy = new Date().toISOString().split('T')[0];
    document.getElementById('reservaFecha').min = hoy;

    document.getElementById('modalReserva').classList.remove('oculto');
}

function cerrarModal() {
    document.getElementById('modalReserva').classList.add('oculto');
    document.getElementById('formAgendaVisita').reset();
}

// Procesar y enviar la reserva de la cita
async function enviarReserva(e) {
    e.preventDefault();

    Swal.fire({
        title: 'Verificando Disponibilidad...',
        text: 'Consultando agenda en Google Sheets.',
        allowOutsideClick: false,
        didOpen: () => Swal.showLoading()
    });

    const datosReserva = {
        id_inmueble: document.getElementById('reservaIdInmueble').value,
        titulo_inmueble: tituloInmuebleActual,
        nombre: document.getElementById('reservaNombre').value,
        telefono: document.getElementById('reservaTelefono').value,
        fecha: document.getElementById('reservaFecha').value,
        hora: document.getElementById('reservaHora').value,
        correo: document.getElementById('reservaCorreo').value,
        notas: document.getElementById('reservaNotas').value
    };

    try {
        const response = await fetch(`${API_URL}/reservas`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(datosReserva)
        });

        const resData = await response.json();

        if (response.ok) {
            Swal.fire({
                icon: 'success',
                title: '¡Visita Agendada!',
                text: 'Se guardó tu cupo y se envió la confirmación por WhatsApp.',
                confirmButtonColor: '#1e3a8a'
            });
            cerrarModal();
        } else if (response.status === 409) {
            Swal.fire({
                icon: 'warning',
                title: 'Horario Ocupado',
                text: resData.error,
                confirmButtonColor: '#3b82f6'
            });
        } else {
            Swal.fire('Error', resData.error, 'error');
        }
    } catch (error) {
        Swal.fire('Error', 'No se pudo procesar la agenda por fallas en la red.', 'error');
    }
}