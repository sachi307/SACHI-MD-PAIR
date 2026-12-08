import express from 'express';
import makeWASocket, { useMultiFileAuthState, fetchLatestBaileysVersion } from '@whiskeysockets/baileys';
import pino from 'pino';
import fs from 'fs';
import path from 'path';

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static('public'));

app.get('/pair', async (req, res) => {
  let number = (req.query.number || '').replace(/\D/g, '');
  if (!number || number.length < 10) {
    return res.json({ error: 'Number eka hariyata dapan - 947xxxxxxxx' });
  }

  const sessionDir = './temp_' + Date.now();
  fs.mkdirSync(sessionDir, { recursive: true });

  try {
    const { state, saveCreds } = await useMultiFileAuthState(sessionDir);
    const { version } = await fetchLatestBaileysVersion();

    const sock = makeWASocket({
      version,
      logger: pino({ level: 'silent' }),
      auth: state,
      browser: ['SACHI-PAIR', 'Chrome', '1.0'],
      printQRInTerminal: false
    });

    sock.ev.on('creds.update', saveCreds);

    setTimeout(async () => {
      try {
        let code = await sock.requestPairingCode(number);
        res.json({ code, number });
        setTimeout(() => {
          try { sock.end(); fs.rmSync(sessionDir, { recursive: true, force: true }); } catch {}
        }, 2000);
      } catch (e) {
        res.json({ error: 'Pair code eka ganna ba. Number eka check karala aye try karapan.' });
        try { fs.rmSync(sessionDir, { recursive: true, force: true }); } catch {}
      }
    }, 3000);

  } catch (e) {
    res.json({ error: e.message });
  }
});

app.get('/', (req, res) => res.sendFile(path.resolve('public/index.html')));

app.listen(PORT, () => console.log('SACHI-PAIR running on', PORT));
