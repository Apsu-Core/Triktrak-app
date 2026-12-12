// Samen spelen in de buurt: rechtstreekse verbinding tussen 2 toestellen (WebRTC), zonder eigen server.
// De verbindingsgegevens gaan via QR-codes heen en weer. Op hetzelfde wifi of de hotspot van een telefoon.
// Om de QR-code klein te houden sturen we alleen wat nodig is (ufrag, pwd, vingerafdruk, adressen) en bouwen de rest weer op.

const STUN = [{ urls: 'stun:stun.l.google.com:19302' }]; // alleen als hulp bij gewoon wifi; zonder internet werkt het via lokale adressen

function b64(bytes) { let s = ''; for (const b of bytes) s += String.fromCharCode(b); return btoa(s).replace(/=+$/, ''); }
function unb64(str) { const s = atob(str); return Array.from(s, (c) => c.charCodeAt(0)); }

// SDP (lange tekst) -> kort pakketje
export function pack(desc) {
  const L = desc.sdp.split(/\r?\n/), get = (k) => (L.find((l) => l.startsWith('a=' + k + ':')) || '').slice(k.length + 3).trim();
  const fp = get('fingerprint').split(' ')[1] || '';
  const c = [];
  for (const l of L) {
    if (!l.startsWith('a=candidate:')) continue;
    const f = l.slice(12).split(' ');
    if ((f[2] || '').toLowerCase() !== 'udp' || f[1] !== '1') continue; // alleen udp, component 1
    const typ = f[7];
    if (typ !== 'host' && typ !== 'srflx') continue;
    if (!c.some((x) => x[0] === f[4] && x[1] === +f[5])) c.push([f[4], +f[5], typ === 'host' ? 'h' : 's']);
  }
  return { t: desc.type === 'offer' ? 'o' : 'a', u: get('ice-ufrag'), p: get('ice-pwd'), f: b64(fp.split(':').map((h) => parseInt(h, 16))), s: get('setup'), c: c.slice(0, 6) };
}

// kort pakketje -> SDP
export function unpack(o) {
  const fp = unb64(o.f).map((b) => b.toString(16).padStart(2, '0').toUpperCase()).join(':');
  let sdp = 'v=0\r\no=- 4611731400430051336 2 IN IP4 127.0.0.1\r\ns=-\r\nt=0 0\r\na=group:BUNDLE 0\r\na=msid-semantic: WMS\r\n';
  sdp += 'm=application 9 UDP/DTLS/SCTP webrtc-datachannel\r\nc=IN IP4 0.0.0.0\r\n';
  o.c.forEach(([ip, port, typ], i) => {
    const prio = typ === 'h' ? 2122260223 - i : 1686052607 - i;
    sdp += `a=candidate:${i + 1} 1 udp ${prio} ${ip} ${port} typ ${typ === 'h' ? 'host' : 'srflx raddr 0.0.0.0 rport 0'} generation 0\r\n`;
  });
  sdp += `a=ice-ufrag:${o.u}\r\na=ice-pwd:${o.p}\r\na=ice-options:trickle\r\na=fingerprint:sha-256 ${fp}\r\na=setup:${o.s}\r\na=mid:0\r\na=sctp-port:5000\r\na=max-message-size:262144\r\n`;
  return { type: o.t === 'o' ? 'offer' : 'answer', sdp };
}

export const encode = (o) => 'TT1' + JSON.stringify(o);
export function decode(text) {
  const s = String(text || '').trim();
  if (!s.startsWith('TT1')) throw new Error('geen Tric Trac-code');
  return JSON.parse(s.slice(3));
}

function gathered(pc, ms = 3000) {
  return new Promise((res) => {
    if (pc.iceGatheringState === 'complete') return res();
    const t = setTimeout(res, ms);
    pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); res(); } });
  });
}

// Maker van het spel: maakt de uitnodiging (QR 1) en wacht op het antwoord (QR 2)
export async function host(onOpen) {
  const pc = new RTCPeerConnection({ iceServers: STUN });
  const ch = pc.createDataChannel('tt', { ordered: true });
  ch.onopen = () => onOpen(ch, pc);
  await pc.setLocalDescription(await pc.createOffer());
  await gathered(pc);
  return { pc, code: encode(pack(pc.localDescription)), accept: (text) => pc.setRemoteDescription(unpack(decode(text))) };
}

// Meedoen: leest de uitnodiging en maakt het antwoord (QR 2)
export async function join(text, onOpen) {
  const pc = new RTCPeerConnection({ iceServers: STUN });
  pc.ondatachannel = (e) => { const ch = e.channel; if (ch.readyState === 'open') onOpen(ch, pc); else ch.onopen = () => onOpen(ch, pc); };
  await pc.setRemoteDescription(unpack(decode(text)));
  await pc.setLocalDescription(await pc.createAnswer());
  await gathered(pc);
  return { pc, code: encode(pack(pc.localDescription)) };
}

// Gedeelde stenen: beide toestellen geven een willekeurig getal; samen bepalen ze alle worpen
export function sharedDice(seedA, seedB) {
  let s = (seedA ^ Math.imul(seedB, 2654435761)) >>> 0;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return 1 + Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * 6); };
}

// QR-code tekenen (bibliotheek wordt pas geladen als het nodig is)
export async function drawQR(canvas, text) {
  const qrcode = (await import('https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/+esm')).default;
  const qr = qrcode(0, 'L'); qr.addData(text); qr.make();
  const n = qr.getModuleCount(), size = Math.min(320, Math.max(220, n * 4)), cell = size / (n + 8);
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, size, size); g.fillStyle = '#000';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) g.fillRect(Math.floor((c + 4) * cell), Math.floor((r + 4) * cell), Math.ceil(cell), Math.ceil(cell));
}

// QR-code scannen met de camera; roept onCode aan met de tekst
export async function scanQR(video, onCode) {
  const jsQR = (await import('https://cdn.jsdelivr.net/npm/jsqr@1.4.0/+esm')).default;
  const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
  video.srcObject = stream; video.setAttribute('playsinline', ''); await video.play();
  const cv = document.createElement('canvas'), g = cv.getContext('2d', { willReadFrequently: true });
  let stop = false;
  const end = () => { stop = true; stream.getTracks().forEach((t) => t.stop()); video.srcObject = null; };
  const tick = () => {
    if (stop) return;
    if (video.readyState >= 2) {
      const w = video.videoWidth, h = video.videoHeight, k = Math.min(1, 640 / Math.max(w, h));
      cv.width = Math.round(w * k); cv.height = Math.round(h * k); g.drawImage(video, 0, 0, cv.width, cv.height);
      const r = jsQR(g.getImageData(0, 0, cv.width, cv.height).data, cv.width, cv.height, { inversionAttempts: 'dontInvert' });
      if (r && r.data && r.data.startsWith('TT1')) { end(); onCode(r.data); return; }
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  return end;
}
