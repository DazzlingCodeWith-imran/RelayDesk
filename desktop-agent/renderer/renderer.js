/* global io */
const joinCard = document.getElementById('joinCard');
const sessionCard = document.getElementById('sessionCard');
const joinForm = document.getElementById('joinForm');
const serverUrlInput = document.getElementById('serverUrl');
const sessionCodeInput = document.getElementById('sessionCode');
const customerNameInput = document.getElementById('customerName');
const screenSelect = document.getElementById('screenSelect');
const refreshScreensBtn = document.getElementById('refreshScreensBtn');
const consentCheckbox = document.getElementById('consentCheckbox');
const connectBtn = document.getElementById('connectBtn');
const joinError = document.getElementById('joinError');
const connectionPill = document.getElementById('connectionPill');

const sessionTitleLabel = document.getElementById('sessionTitleLabel');
const sessionCodeLabel = document.getElementById('sessionCodeLabel');
const waitingNotice = document.getElementById('waitingNotice');
const controlRequestBox = document.getElementById('controlRequestBox');
const requestEngineerName = document.getElementById('requestEngineerName');
const allowControlBtn = document.getElementById('allowControlBtn');
const denyControlBtn = document.getElementById('denyControlBtn');
const controlActiveBox = document.getElementById('controlActiveBox');
const revokeControlBtn = document.getElementById('revokeControlBtn');
const disconnectBtn = document.getElementById('disconnectBtn');
const localPreview = document.getElementById('localPreview');

let sourcesCache = [];
let socket = null;
let pc = null;
let localStream = null;
let activeToken = null;
let activeServerUrl = '';
let activeSessionId = null;

function showError(msg) {
  joinError.textContent = msg;
  joinError.classList.remove('hidden');
}

function clearError() {
  joinError.textContent = '';
  joinError.classList.add('hidden');
}

function ensureSocketIoLoaded(serverUrl) {
  if (typeof window.io === 'function') {
    return Promise.resolve(window.io);
  }
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = `${serverUrl}/socket.io/socket.io.js`;
    script.async = true;
    script.onload = () => {
      if (typeof window.io === 'function') {
        resolve(window.io);
      } else {
        reject(new Error('Socket.IO client loaded but io() is unavailable.'));
      }
    };
    script.onerror = () => {
      reject(new Error('Failed to load Socket.IO client library. Run npm install first.'));
    };
    document.head.appendChild(script);
  });
}

async function loadScreens() {
  try {
    sourcesCache = await window.relayDeskAgent.getSources();
    screenSelect.innerHTML = '';
    sourcesCache.forEach((src, index) => {
      const opt = document.createElement('option');
      opt.value = src.id;
      opt.textContent = `${src.name} (${src.bounds.width}x${src.bounds.height})`;
      if (index === 0) opt.selected = true;
      screenSelect.appendChild(opt);
    });
  } catch (err) {
    showError('Unable to list displays. Please verify screen recording permissions.');
  }
}

async function init() {
  const cfg = await window.relayDeskAgent.getConfig();
  serverUrlInput.value = cfg.serverUrl || 'http://localhost:3000';
  await loadScreens();

  window.relayDeskAgent.onEmergencyRevoke(() => {
    if (socket && socket.connected) {
      socket.emit('control:respond', { granted: false });
    }
    controlActiveBox.classList.add('hidden');
  });
}

refreshScreensBtn.addEventListener('click', loadScreens);

async function setupPeerConnection(iceServers) {
  if (pc) pc.close();
  pc = new RTCPeerConnection({ iceServers });

  pc.onicecandidate = (event) => {
    if (event.candidate && socket && socket.connected) {
      socket.emit('webrtc:ice-candidate', { candidate: event.candidate.toJSON() });
    }
  };

  pc.onnegotiationneeded = async () => {
    if (!socket || !socket.connected) return;
    try {
      await pc.setLocalDescription();
      if (pc.localDescription) {
        socket.emit('webrtc:offer', { sdp: pc.localDescription.toJSON() });
      }
    } catch (err) {
      console.error('Negotiation error:', err);
    }
  };

  if (localStream) {
    const track = localStream.getVideoTracks()[0];
    if (track) {
      if ('contentHint' in track) track.contentHint = 'detail';
      pc.addTrack(track, localStream);
    }
  }
}

async function cleanupSession() {
  await window.relayDeskAgent.setControlConsent(false);
  if (localStream) {
    localStream.getTracks().forEach((t) => t.stop());
    localStream = null;
  }
  if (pc) {
    pc.close();
    pc = null;
  }
  if (socket) {
    socket.disconnect();
    socket = null;
  }
  localPreview.srcObject = null;
  controlRequestBox.classList.add('hidden');
  controlActiveBox.classList.add('hidden');
  sessionCard.classList.add('hidden');
  joinCard.classList.remove('hidden');
  connectionPill.textContent = 'Not Connected';
  activeToken = null;
  activeSessionId = null;
}

joinForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  clearError();

  const serverUrl = serverUrlInput.value.trim().replace(/\/$/, '');
  const sessionCode = sessionCodeInput.value.trim();
  const customerName = customerNameInput.value.trim();
  const sourceId = screenSelect.value;

  if (!/^\d{6}$/.test(sessionCode)) {
    showError('Please enter a valid 6-digit session code.');
    return;
  }
  if (!consentCheckbox.checked) {
    showError('Please accept the screen sharing consent checkbox.');
    return;
  }

  const chosenSource = sourcesCache.find((s) => s.id === sourceId) || sourcesCache[0];
  if (!chosenSource) {
    showError('No display source available to share.');
    return;
  }

  connectBtn.disabled = true;
  connectBtn.textContent = 'Connecting...';

  try {
    // 1. Capture native Electron desktop stream
    localStream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        mandatory: {
          chromeMediaSource: 'desktop',
          chromeMediaSourceId: chosenSource.id,
          maxFrameRate: 30,
        },
      },
    });
    await window.relayDeskAgent.setActiveDisplay(chosenSource.bounds);

    // 2. Authenticate session code via RelayDesk REST API
    const joinRes = await fetch(`${serverUrl}/api/sessions/join`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sessionCode,
        customerName,
        acceptedTerms: true,
        clientType: 'desktop-agent',
      }),
    });
    const joinData = await joinRes.json();
    if (!joinRes.ok) {
      throw new Error(joinData.error || 'Failed to verify session code.');
    }

    activeToken = joinData.token;
    activeServerUrl = serverUrl;
    activeSessionId = joinData.session.id;

    // 3. Fetch STUN/TURN ICE config
    const iceRes = await fetch(`${serverUrl}/api/webrtc/ice-config`, {
      headers: { Authorization: `Bearer ${activeToken}` },
    });
    const iceData = await iceRes.json();
    const iceServers = iceData.iceServers || [{ urls: 'stun:stun.l.google.com:19302' }];

    // 4. Switch UI to live session mode
    localPreview.srcObject = localStream;
    sessionTitleLabel.textContent = joinData.session.title || 'Live Support Session';
    sessionCodeLabel.textContent = `Code: ${sessionCode}`;
    joinCard.classList.add('hidden');
    sessionCard.classList.remove('hidden');
    connectionPill.textContent = `Connected (${sessionCode})`;

    await setupPeerConnection(iceServers);

    // 5. Connect authenticated Socket.IO signaling + Remote Control
    const ioClient = await ensureSocketIoLoaded(serverUrl);
    socket = ioClient(serverUrl, {
      auth: { token: activeToken },
      transports: ['websocket', 'polling'],
    });

    socket.on('connect', () => {
      socket.emit('session:join', { sessionCode, clientType: 'desktop-agent' });
      socket.emit('participant:media-state', { isScreenSharing: true });
    });

    socket.on('room:peer-joined', async () => {
      await setupPeerConnection(iceServers);
    });

    socket.on('session:state', (payload) => {
      const engineerOnline = (payload.participants || []).some(
        (p) => p.role === 'engineer' && p.connectionState === 'connected'
      );
      waitingNotice.classList.toggle('hidden', engineerOnline);
    });

    socket.on('webrtc:offer', async ({ sdp }) => {
      if (!pc) return;
      await pc.setRemoteDescription(new RTCSessionDescription(sdp));
      await pc.setLocalDescription();
      if (pc.localDescription) {
        socket.emit('webrtc:answer', { sdp: pc.localDescription.toJSON() });
      }
    });

    socket.on('webrtc:answer', async ({ sdp }) => {
      if (!pc) return;
      await pc.setRemoteDescription(new RTCSessionDescription(sdp));
    });

    socket.on('webrtc:ice-candidate', async ({ candidate }) => {
      if (!pc) return;
      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch {}
    });

    socket.on('control:requested', ({ engineerName }) => {
      requestEngineerName.textContent = engineerName || 'Support Engineer';
      controlRequestBox.classList.remove('hidden');
    });

    socket.on('control:status', async ({ granted }) => {
      await window.relayDeskAgent.setControlConsent(Boolean(granted));
      controlRequestBox.classList.add('hidden');
      controlActiveBox.classList.toggle('hidden', !granted);
    });

    socket.on('control:input', (evt) => {
      window.relayDeskAgent.executeInput(evt);
    });

    socket.on('session:ended', async () => {
      await cleanupSession();
    });

    socket.on('session:error', async ({ message }) => {
      await cleanupSession();
      showError(message || 'Session error occurred.');
    });
  } catch (err) {
    if (localStream) {
      localStream.getTracks().forEach((t) => t.stop());
      localStream = null;
    }
    showError(err.message || 'Unable to start desktop session.');
  } finally {
    connectBtn.disabled = false;
    connectBtn.textContent = 'Connect & Start Sharing';
  }
});

allowControlBtn.addEventListener('click', async () => {
  await window.relayDeskAgent.setControlConsent(true);
  controlRequestBox.classList.add('hidden');
  controlActiveBox.classList.remove('hidden');
  socket?.emit('control:respond', { granted: true });
});

denyControlBtn.addEventListener('click', async () => {
  await window.relayDeskAgent.setControlConsent(false);
  controlRequestBox.classList.add('hidden');
  socket?.emit('control:respond', { granted: false });
});

revokeControlBtn.addEventListener('click', async () => {
  await window.relayDeskAgent.setControlConsent(false);
  controlActiveBox.classList.add('hidden');
  socket?.emit('control:respond', { granted: false });
});

disconnectBtn.addEventListener('click', async () => {
  if (activeSessionId && activeToken) {
    try {
      await fetch(`${activeServerUrl}/api/sessions/${activeSessionId}/end`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${activeToken}` },
      });
    } catch {}
  }
  await cleanupSession();
});

init();
