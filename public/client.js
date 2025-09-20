let localStream;
let socket;
let peers = {}; // store RTCPeerConnections by peer ID

async function joinMeeting() {
  console.log('Join Meeting Call');

  // Get user media
  localStream = await navigator.mediaDevices.getUserMedia({
    audio: true,
    video: { facingMode: 'user' }
  });

  // Show local video
  const video = document.querySelector('#local-video');
  video.srcObject = localStream;
  video.muted = true;
  video.autoplay = true;
  video.playsInline = true;

  // Connect to socket.io
  socket = io();

  registerSocketEvents();

  // Join meeting
  socket.emit('join-meeting');
}

// Register all socket events
function registerSocketEvents() {
  // Receive existing peers
  socket.on('peers', async (peerIds) => {
    for (let id of peerIds) {
      const pc = makePeerConnection(id);
      await pc.setLocalDescription(await pc.createOffer());
      socket.emit('signal', { to: id, description: pc.localDescription });
    }
  });

  // New peer joined
  socket.on('new-peer', async (id) => {
    const pc = makePeerConnection(id);
  });

  // Handle signaling data
  socket.on('signal', async ({ from, description, candidate }) => {
    const pc = makePeerConnection(from);

    if (description) {
      if (description.type === 'offer') {
        await pc.setRemoteDescription(description);
        await pc.setLocalDescription(await pc.createAnswer());
        socket.emit('signal', { to: from, description: pc.localDescription });
      } else if (description.type === 'answer') {
        await pc.setRemoteDescription(description);
      }
    }

    if (candidate) {
      await pc.addIceCandidate(candidate);
    }
  });

  // Peer left
  socket.on('peer-left', (id) => {
    if (peers[id]) {
      peers[id].close();
      delete peers[id];
    }
    const video = document.getElementById(`video-${id}`);
    if (video) video.remove();
  });
}

// Create or reuse a peer connection
function makePeerConnection(id) {
  if (peers[id]) return peers[id];

  const pc = new RTCPeerConnection({
    iceServers: [{ urls: 'stun:stun.l.google.com:19302' }]
  });

  // Add local tracks
  localStream.getTracks().forEach(track => pc.addTrack(track, localStream));

  // ICE candidates
  pc.onicecandidate = (e) => {
    if (e.candidate) {
      socket.emit('signal', { to: id, candidate: e.candidate });
    }
  };

  // Remote track
  pc.ontrack = (e) => {
    let video = document.getElementById(`video-${id}`);
    if (!video) {
      video = document.createElement('video');
      video.id = `video-${id}`;
      video.autoplay = true;
      video.playsInline = true;
      video.srcObject = e.streams[0];
      document.querySelector('.grid').appendChild(video);
    }
  };

  peers[id] = pc;
  return pc;
}

// Leave meeting
function leaveMeeting() {
  Object.values(peers).forEach(pc => pc.close());
  peers = {};
  document.querySelectorAll('video[id^="video-"]').forEach(v => v.remove());
  if (socket) {
    socket.emit('leave-meeting');
    socket.disconnect();
  }
}
