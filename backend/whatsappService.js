import pkg from 'whatsapp-web.js';
const { Client, LocalAuth } = pkg;
import qrcodeTerminal from 'qrcode-terminal';

const client = new Client({
    authStrategy: new LocalAuth(),
    puppeteer: {
        headless: true,
        args: ['--no-sandbox', '--disable-setuid-sandbox']
    }
});

client.on('qr', (qr) => {
    console.log('📱 ESCANEA ESTE QR PARA EMPAREJAR WHATSAPP:');
    qrcodeTerminal.generate(qr, { small: true });
});

client.on('ready', () => {
    console.log('✅ Bot de WhatsApp de la Inmobiliaria conectado con éxito.');
});

client.initialize();

export const sendWhatsAppConfirmation = async (telefono, nombre, tituloInmueble, fecha, hora) => {
    try {
        // Limpieza básica del formato de número para Bolivia (agregar 591 si no tiene)
        let formattedPhone = telefono.replace(/\D/g, '');
        if (!formattedPhone.startsWith('591')) {
            formattedPhone = `591${formattedPhone}`;
        }
        
        const chatId = `${formattedPhone}@c.us`;
        const message = `🏠 *¡Hola ${nombre}!* Tu solicitud de visita ha sido confirmada.\n\n` +
                        `📍 *Inmueble:* ${tituloInmueble}\n` +
                        `📅 *Fecha:* ${fecha}\n` +
                        `⏰ *Hora:* ${hora}\n\n` +
                        `Un asesor se pondrá en contacto contigo al llegar al lugar. ¡Gracias por confiar en nosotros!`;

        await client.sendMessage(chatId, message);
        console.log(`✉️ Mensaje de WhatsApp enviado correctamente a: ${chatId}`);
    } catch (error) {
        console.error('❌ Error al enviar el mensaje por WhatsApp-Web.js:', error);
    }
};