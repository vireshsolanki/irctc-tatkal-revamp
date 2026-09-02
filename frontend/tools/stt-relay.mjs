/**
 * Speech-to-Text (STT) Relay Sidecar for Platform 10
 *
 * Purpose:
 *   Bridges browser WebSocket clients to Sarvam AI's realtime STT WebSocket API
 *   (wss://api.sarvam.ai/speech-to-text-realtime/ws), keeping the SARVAM_API_KEY
 *   securely on the server and out of client-side code.
 *
 * Start command:
 *   cd frontend && node --env-file=.env.local tools/stt-relay.mjs
 *
 * Client wiring:
 *   Configure NEXT_PUBLIC_STT_WS=ws://localhost:3002 in .env.local (or production relay URI).
 *   Browser connects to: ws://localhost:3002?language=hi (or ?language=gu, ?language=en).
 *
 * Browser-side expectations:
 *   - Audio capture via AudioWorklet processor.
 *   - Audio formatted as raw PCM16 (linear16) mono, 16,000 Hz sample rate.
 *   - Streamed as binary WebSocket frames of ~100 ms chunks (~3,200 bytes per chunk).
 *   - Send text JSON frame `{"type":"stop"}` to signal end of speech.
 *   - Receives JSON text events: `transcript.partial`, `transcript.final`, `vad.*`, `error`, `upstream.closed`.
 */

import http from 'node:http';
import crypto from 'node:crypto';
import { Buffer } from 'node:buffer';

const PORT = Number(process.env.STT_RELAY_PORT ?? 3002);
const MAX_CONCURRENT_CLIENTS = 20;
const MAX_AUDIO_SECONDS = 120;
const BYTES_PER_SECOND = 32000; // 16000 samples/sec * 2 bytes/sample (PCM16 mono)
const MAX_AUDIO_BYTES = MAX_AUDIO_SECONDS * BYTES_PER_SECOND; // 3,840,000 bytes
const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

let activeClients = 0;
let nextClientId = 1;

function mapLanguage(lang) {
  if (!lang) return 'unknown';
  const normalized = lang.trim().toLowerCase();
  if (normalized === 'hi' || normalized === 'hi-in') return 'hi-IN';
  if (normalized === 'gu' || normalized === 'gu-in') return 'gu-IN';
  if (normalized === 'en' || normalized === 'en-in') return 'en-IN';
  return 'unknown';
}

function makeFrame(opcode, payload) {
  const len = payload.length;
  let header;
  if (len <= 125) {
    header = Buffer.alloc(2);
    header[0] = 0x80 | (opcode & 0x0f);
    header[1] = len;
  } else if (len <= 0xffff) {
    header = Buffer.alloc(4);
    header[0] = 0x80 | (opcode & 0x0f);
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x80 | (opcode & 0x0f);
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([header, payload]);
}

function makeTextFrame(text) {
  return makeFrame(0x1, Buffer.from(text, 'utf8'));
}

function makePongFrame(payload = Buffer.alloc(0)) {
  return makeFrame(0xa, payload);
}

function makeCloseFrame(code = 1000, reason = '') {
  const reasonBuf = Buffer.from(reason, 'utf8');
  const payload = Buffer.alloc(2 + reasonBuf.length);
  payload.writeUInt16BE(code, 0);
  reasonBuf.copy(payload, 2);
  return makeFrame(0x8, payload);
}

function rejectUpgrade(socket, statusCode, statusText) {
  try {
    const body = `${statusCode} ${statusText}\n`;
    socket.write(
      `HTTP/1.1 ${statusCode} ${statusText}\r\n` +
        'Content-Type: text/plain; charset=utf-8\r\n' +
        'Connection: close\r\n' +
        `Content-Length: ${Buffer.byteLength(body)}\r\n\r\n` +
        body
    );
  } catch {}
  socket.destroy();
}

const server = http.createServer((req, res) => {
  if (req.method === 'GET' && req.url === '/healthz') {
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('ok');
    return;
  }
  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('not found');
});

server.on('upgrade', (req, socket, head) => {
  const isSttDisabled = process.env.STT_DISABLED === '1';
  const apiKey = process.env.SARVAM_API_KEY;

  if (isSttDisabled || !apiKey) {
    rejectUpgrade(socket, 503, 'Service Unavailable');
    return;
  }

  if (activeClients >= MAX_CONCURRENT_CLIENTS) {
    rejectUpgrade(socket, 503, 'Too Many Connections');
    return;
  }

  const secKey = req.headers['sec-websocket-key'];
  if (!secKey) {
    rejectUpgrade(socket, 400, 'Bad Request');
    return;
  }

  const clientId = nextClientId++;
  activeClients++;
  const startTime = Date.now();
  let audioBytesTotal = 0;
  let isClosed = false;

  // Read language parameter from request URL
  let resolvedLang = 'unknown';
  try {
    const reqUrl = new URL(req.url || '/', 'http://localhost');
    resolvedLang = mapLanguage(reqUrl.searchParams.get('language'));
  } catch {}

  console.log(`[stt-relay] open id=${clientId} lang=${resolvedLang} active=${activeClients}`);

  // Build upstream Sarvam URL
  const upstreamUrl = new URL('wss://api.sarvam.ai/speech-to-text-realtime/ws');
  upstreamUrl.searchParams.set('model', 'saaras:v3-realtime');
  upstreamUrl.searchParams.set('language_code', resolvedLang);
  upstreamUrl.searchParams.set('stream_type', 'fast');
  upstreamUrl.searchParams.set('endpointing', 'vad');
  upstreamUrl.searchParams.set('threshold', '0.3');
  upstreamUrl.searchParams.set('silence_duration_ms', '600');
  upstreamUrl.searchParams.set('min_speech_duration_ms', '250');
  upstreamUrl.searchParams.set('encoding', 'linear16');
  upstreamUrl.searchParams.set('sample_rate', '16000');

  // Connect upstream using global WebSocket (Node 24 / undici)
  let upstream;
  try {
    upstream = new WebSocket(upstreamUrl.toString(), {
      headers: { 'api-subscription-key': apiKey },
    });
  } catch {
    upstream = new WebSocket(upstreamUrl.toString(), [
      'api-subscription-key.' + apiKey,
    ]);
  }

  const pendingUpstreamMessages = [];

  function sendUpstream(message) {
    if (!upstream) return;
    if (upstream.readyState === WebSocket.OPEN) {
      upstream.send(message);
    } else if (upstream.readyState === WebSocket.CONNECTING) {
      pendingUpstreamMessages.push(message);
    }
  }

  function sendClientRaw(buffer) {
    if (isClosed || socket.destroyed || !socket.writable) return;
    try {
      socket.write(buffer);
    } catch {}
  }

  function sendClientText(text) {
    sendClientRaw(makeTextFrame(text));
  }

  function closeConnection(code = 1000, reason = '') {
    if (isClosed) return;
    isClosed = true;

    try {
      if (socket.writable) {
        socket.write(makeCloseFrame(code, reason), () => {
          socket.end();
        });
      } else {
        socket.destroy();
      }
    } catch {
      socket.destroy();
    }

    try {
      if (upstream && (upstream.readyState === WebSocket.OPEN || upstream.readyState === WebSocket.CONNECTING)) {
        upstream.close();
      }
    } catch {}
  }

  upstream.addEventListener('open', () => {
    while (pendingUpstreamMessages.length > 0) {
      const msg = pendingUpstreamMessages.shift();
      try {
        upstream.send(msg);
      } catch {}
    }
  });

  upstream.addEventListener('message', (event) => {
    if (isClosed) return;
    try {
      const rawText = typeof event.data === 'string' ? event.data : event.data.toString();
      const parsed = JSON.parse(rawText);
      const eventType = parsed.event || parsed.type;
      if (
        eventType === 'transcript.partial' ||
        eventType === 'transcript.final' ||
        (typeof eventType === 'string' && eventType.startsWith('vad.')) ||
        eventType === 'error'
      ) {
        sendClientText(rawText);
      }
    } catch {}
  });

  upstream.addEventListener('close', (event) => {
    if (!isClosed) {
      sendClientText(JSON.stringify({ type: 'upstream.closed', code: event.code ?? 1000 }));
      closeConnection(1000, 'Upstream closed');
    }
  });

  upstream.addEventListener('error', () => {
    if (!isClosed) {
      sendClientText(JSON.stringify({ type: 'upstream.closed', code: 1011 }));
      closeConnection(1011, 'Upstream error');
    }
  });

  // Complete RFC 6455 handshake
  const acceptKey = crypto
    .createHash('sha1')
    .update(secKey + WS_GUID)
    .digest('base64');

  socket.write(
    'HTTP/1.1 101 Switching Protocols\r\n' +
      'Upgrade: websocket\r\n' +
      'Connection: Upgrade\r\n' +
      `Sec-WebSocket-Accept: ${acceptKey}\r\n\r\n`
  );

  // Client frame parsing state
  let frameBuffer = head && head.length > 0 ? Buffer.from(head) : Buffer.alloc(0);
  let fragmentOpcode = 0;
  let fragmentBuffers = [];

  function handleCompleteMessage(opcode, payloadBuffer) {
    if (opcode === 0x1) {
      // Text frame
      try {
        const text = payloadBuffer.toString('utf8');
        const json = JSON.parse(text);
        if (json.type === 'stop') {
          // Forward end/flush events and close upstream after brief delay
          try {
            sendUpstream(JSON.stringify({ event: 'flush' }));
            sendUpstream(JSON.stringify({ event: 'end' }));
          } catch {}
          setTimeout(() => {
            try {
              if (upstream) upstream.close();
            } catch {}
          }, 500);
        }
      } catch {}
    } else if (opcode === 0x2) {
      // Binary frame: PCM16 mono 16 kHz audio chunk
      audioBytesTotal += payloadBuffer.length;
      if (audioBytesTotal > MAX_AUDIO_BYTES) {
        sendClientText(JSON.stringify({ type: 'limit' }));
        closeConnection(1008, 'Audio limit reached');
        return;
      }

      const audioMessage = JSON.stringify({
        event: 'audio_input',
        audio: payloadBuffer.toString('base64'),
        sample_rate: 16000,
      });
      sendUpstream(audioMessage);
    }
  }

  function processFrames() {
    while (true) {
      if (frameBuffer.length < 2) break;

      const byte0 = frameBuffer[0];
      const byte1 = frameBuffer[1];

      const fin = (byte0 & 0x80) !== 0;
      const opcode = byte0 & 0x0f;
      const masked = (byte1 & 0x80) !== 0;
      let payloadLen = byte1 & 0x7f;
      let headerLen = 2;

      if (payloadLen === 126) {
        if (frameBuffer.length < 4) break;
        payloadLen = frameBuffer.readUInt16BE(2);
        headerLen = 4;
      } else if (payloadLen === 127) {
        if (frameBuffer.length < 10) break;
        const bigLen = frameBuffer.readBigUInt64BE(2);
        if (bigLen > BigInt(Number.MAX_SAFE_INTEGER)) {
          closeConnection(1009, 'Frame too large');
          return;
        }
        payloadLen = Number(bigLen);
        headerLen = 10;
      }

      const maskLen = masked ? 4 : 0;
      const totalFrameLen = headerLen + maskLen + payloadLen;

      if (frameBuffer.length < totalFrameLen) {
        break; // Wait for full frame
      }

      let payload = frameBuffer.subarray(headerLen + maskLen, totalFrameLen);
      if (masked) {
        const mask = frameBuffer.subarray(headerLen, headerLen + 4);
        const unmasked = Buffer.allocUnsafe(payloadLen);
        for (let i = 0; i < payloadLen; i++) {
          unmasked[i] = payload[i] ^ mask[i % 4];
        }
        payload = unmasked;
      }

      frameBuffer = frameBuffer.subarray(totalFrameLen);

      // Handle control frames
      if (opcode === 0x8) {
        closeConnection(1000, 'Client closed');
        return;
      }
      if (opcode === 0x9) {
        sendClientRaw(makePongFrame(payload));
        continue;
      }
      if (opcode === 0xa) {
        continue;
      }

      // Handle data / continuation frames
      if (opcode === 0x1 || opcode === 0x2) {
        if (!fin) {
          fragmentOpcode = opcode;
          fragmentBuffers = [payload];
        } else {
          handleCompleteMessage(opcode, payload);
        }
      } else if (opcode === 0x0) {
        if (fragmentOpcode === 0) {
          closeConnection(1002, 'Unexpected continuation frame');
          return;
        }
        fragmentBuffers.push(payload);
        if (fin) {
          const fullMessage = Buffer.concat(fragmentBuffers);
          const origOpcode = fragmentOpcode;
          fragmentOpcode = 0;
          fragmentBuffers = [];
          handleCompleteMessage(origOpcode, fullMessage);
        }
      }
    }
  }

  socket.on('data', (chunk) => {
    frameBuffer = Buffer.concat([frameBuffer, chunk]);
    processFrames();
  });

  const cleanup = () => {
    if (isClosed) return;
    isClosed = true;
    activeClients = Math.max(0, activeClients - 1);
    const duration = ((Date.now() - startTime) / 1000).toFixed(2);
    console.log(
      `[stt-relay] close id=${clientId} duration=${duration}s audioBytes=${audioBytesTotal} active=${activeClients}`
    );
    try {
      if (upstream && (upstream.readyState === WebSocket.OPEN || upstream.readyState === WebSocket.CONNECTING)) {
        upstream.close();
      }
    } catch {}
  };

  socket.on('close', cleanup);
  socket.on('end', cleanup);
  socket.on('error', () => {
    cleanup();
  });

  if (frameBuffer.length >= 2) {
    processFrames();
  }
});

server.listen(PORT, () => {
  console.log(`[stt-relay] listening on port ${PORT}`);
});
