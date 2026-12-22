import http from 'http';
import { WebSocketServer } from 'ws';
import { WebcastPushConnection } from 'tiktok-live-connector';

const PORT = process.env.PORT || 8080;
const TIKTOK_USERNAME = (process.env.TIKTOK_USERNAME || 'jackson.pereira96').replace(/^@/, '');

const server = http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end(`Relay Arena DK ativo | Live: @${TIKTOK_USERNAME}\n`);
});

const wss = new WebSocketServer({ server });

function broadcast(obj) {
  const msg = JSON.stringify(obj);
  for (const client of wss.clients) {
    if (client.readyState === 1) client.send(msg);
  }
}

wss.on('connection', (ws) => {
  ws.send(JSON.stringify({ type: 'ping', ts: Date.now() }));
});

setInterval(() => {
  broadcast({ type: 'ping', ts: Date.now() });
}, 25000);

function connectTikTok() {
  if (!TIKTOK_USERNAME) {
    console.log('Defina TIKTOK_USERNAME.');
    return;
  }

  const tiktok = new WebcastPushConnection(TIKTOK_USERNAME, {
    processInitialData: false,
    enableExtendedGiftInfo: true
  });

  tiktok.connect()
    .then((state) => console.log(`Conectado na live de @${TIKTOK_USERNAME} (roomId: ${state.roomId})`))
    .catch((err) => {
      console.error('Erro ao conectar no TikTok, tentando de novo em 15s:', err?.message || err);
      setTimeout(connectTikTok, 15000);
    });

  tiktok.on('gift', (data) => {
    if (data.giftType === 1 && !data.repeatEnd) return;

    const repeatCount = Math.max(1, Number(data.repeatCount || 1));
    const unitCoins = Number(data.diamondCount || 1);
    const totalCoins = unitCoins * repeatCount;

    broadcast({
      type: 'arena:gift',
      payload: {
        user: data.nickname || data.uniqueId || 'Viewer',
        giftName: data.giftName || '',
        coins: totalCoins,
        comboKey: `${data.giftId || data.giftName}-${data.groupId || Date.now()}`
      }
    });
  });

  tiktok.on('disconnected', () => {
    console.log('Live desconectada. Reconectando em 15s...');
    setTimeout(connectTikTok, 15000);
  });
}

server.listen(PORT, () => {
  console.log(`Relay rodando na porta ${PORT}`);
  connectTikTok();
});
