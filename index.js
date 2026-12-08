const express = require('express');
const { default: makeWASocket, useMultiFileAuthState, fetchLatestBaileysVersion } = require('@whiskeysockets/baileys');
const QRCode = require('qrcode');
const path = require('path');
const fs = require('fs');

const app = express();
app.use(express.json());
app.use(express.static('public'));

app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// PAIR CODE
app.post('/pair', async (req, res) => {
    let { number } = req.body;
    if (!number) return res.json({ error: 'Number eka dapan!' });
    number = number.replace(/[^0-9]/g, '');
    const sessionId = 'sachi_' + number;
    const sessionPath = path.join(__dirname, 'sessions', sessionId);
    if (fs.existsSync(sessionPath)) fs.rmSync(sessionPath, { recursive: true, force: true });

    try {
        const { state, saveCreds } = await useMultiFileAuthState(sessionPath);
        const { version } = await fetchLatestBaileysVersion();
        const sock = makeWASocket({
            version, auth: state, printQRInTerminal: false,
            browser: ['SACHI-MD', 'Chrome', '1.0'],
        });
        sock.ev.on('creds.update', saveCreds);
        if (!sock.authState.creds.registered) {
            setTimeout(async () => {
                try {
                    const code = await sock.requestPairingCode(number);
                    res.json({ code: code });
                } catch (e) { res.json({ error: 'Pair code ganna ba: ' + e.message }); }
            }, 3000);
        }
        sock.ev.on('connection.update', async (update) => {
            if (update.connection === 'open') {
                setTimeout(() => { try { sock.end(); } catch(e){} }, 2000);
            }
        });
    } catch (e) { res.json({ error: e.message }); }
});

// QR CODE
app.get('/qr', async (req, res) => {
    const sessionPath = path.join(__dirname, 'sessions', 'sachi_qr_' + Date.now());
    try {
        const { state, saveCreds } = await useMultiFileAuthState(sessionPath);
        const { version } = await fetchLatestBaileysVersion();
        const sock = makeWASocket({
            version, auth: state, printQRInTerminal: false,
            browser: ['SACHI-MD', 'Chrome', '1.0'],
        });
        sock.ev.on('creds.update', saveCreds);
        sock.ev.on('connection.update', async (update) => {
            const { qr, connection } = update;
            if (qr) {
                const qrImage = await QRCode.toDataURL(qr);
                res.json({ qr: qrImage });
            }
            if (connection === 'open') {
                setTimeout(() => { try { sock.end(); } catch(e){} }, 2000);
            }
        });
    } catch (e) { res.json({ error: e.message }); }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log('SACHI-PAIR running on ' + PORT));
