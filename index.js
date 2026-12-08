const express = require('express');
const { default: makeWASocket, useMultiFileAuthState, fetchLatestBaileysVersion } = require('@whiskeysockets/baileys');
const QRCode = require('qrcode');
const path = require('path');
const fs = require('fs');

const app = express();
app.use(express.json());
app.use(express.static('public'));

// sessions folder eka hadanawa - naththan QR / Pair wada karanne na
const sessionsDir = path.join(__dirname, 'sessions');
if (!fs.existsSync(sessionsDir)) fs.mkdirSync(sessionsDir, { recursive: true });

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
                console.log('Pair Connected: ' + number);
                setTimeout(() => { try { sock.end(); } catch(e){} }, 2000);
            }
        });
    } catch (e) {
        console.log('Pair Error:', e);
        res.json({ error: e.message });
    }
});

// QR CODE - FIXED
app.get('/qr', async (req, res) => {
    const sessionPath = path.join(sessionsDir, 'sachi_qr_' + Date.now());
    console.log('QR request received');
    try {
        const { state, saveCreds } = await useMultiFileAuthState(sessionPath);
        const { version } = await fetchLatestBaileysVersion();
        const sock = makeWASocket({
            version, auth: state, printQRInTerminal: true,
            browser: ['SACHI-MD', 'Chrome', '1.0'],
        });
        sock.ev.on('creds.update', saveCreds);

        let sent = false;
        const timeout = setTimeout(() => {
            if (!sent) {
                sent = true;
                res.json({ error: 'QR timeout - aye try karapan' });
                try { sock.end(); } catch(e){}
            }
        }, 20000);

        sock.ev.on('connection.update', async (update) => {
            console.log('Connection update:', update);
            const { qr, connection } = update;
            if (qr && !sent) {
                sent = true;
                clearTimeout(timeout);
                const qrImage = await QRCode.toDataURL(qr);
                res.json({ qr: qrImage });
            }
            if (connection === 'open') {
                clearTimeout(timeout);
                console.log('QR Connected!');
                setTimeout(() => { try { sock.end(); } catch(e){} }, 2000);
            }
            if (connection === 'close' && !sent) {
                sent = true;
                clearTimeout(timeout);
                res.json({ error: 'Connection close una - aye try karapan' });
            }
        });
    } catch (e) {
        console.log('QR Error:', e);
        res.json({ error: e.message });
    }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log('SACHI-PAIR running on ' + PORT));
