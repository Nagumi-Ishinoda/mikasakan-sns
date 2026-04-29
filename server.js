const express = require('express');
const { WebSocketServer } = require('ws');
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = 3000;
const DATA_DIR = path.join(__dirname, 'data');
const DATA_FILE = path.join(DATA_DIR, 'matrix.json');

const app = express();
const server = http.createServer(app);
const wss = new WebSocketServer({ server });

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

function loadState() {
  try {
    if (fs.existsSync(DATA_FILE)) {
      return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
    }
  } catch (e) {
    console.error('State load error:', e.message);
  }
  return null;
}

function saveState(state) {
  try {
    fs.writeFileSync(DATA_FILE, JSON.stringify(state, null, 2), 'utf8');
  } catch (e) {
    console.error('State save error:', e.message);
  }
}

function broadcast(msg, exclude) {
  const data = JSON.stringify(msg);
  for (const client of wss.clients) {
    if (client !== exclude && client.readyState === 1) {
      client.send(data);
    }
  }
}

function broadcastUserCount() {
  const count = wss.clients.size;
  const data = JSON.stringify({ type: 'users', count });
  for (const client of wss.clients) {
    if (client.readyState === 1) client.send(data);
  }
}

let currentState = loadState();

app.use(express.static(path.join(__dirname, 'public')));

wss.on('connection', (ws) => {
  console.log(`Client connected. Total: ${wss.clients.size}`);

  ws.send(JSON.stringify({ type: 'init', state: currentState }));
  broadcastUserCount();

  ws.on('message', (raw) => {
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }

    if (msg.type === 'update' && msg.state) {
      currentState = msg.state;
      saveState(currentState);
      broadcast({ type: 'state', state: currentState }, ws);
    } else if (msg.type === 'reset') {
      currentState = null;
      try { fs.unlinkSync(DATA_FILE); } catch {}
      broadcast({ type: 'reset' }, null);
      ws.send(JSON.stringify({ type: 'reset' }));
    }
  });

  ws.on('close', () => {
    console.log(`Client disconnected. Total: ${wss.clients.size}`);
    broadcastUserCount();
  });

  ws.on('error', (err) => {
    console.error('WebSocket error:', err.message);
  });
});

server.listen(PORT, () => {
  console.log(`三笠館 SNS Matrix サーバー起動`);
  console.log(`http://localhost:${PORT} でアクセスできます`);
});
