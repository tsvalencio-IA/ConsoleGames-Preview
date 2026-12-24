(() => {
  'use strict';
  const repo = 'OTTHI-World';
  const baseUrl = new URL('./', location.href).href;
  const validRoomIds = ['teste-muse'];
  const savedRoom = (() => {
    try {
      const value = localStorage.getItem('otthi-teste-muse:selected-room') || '';
      return validRoomIds.includes(value) ? value : '';
    } catch { return ''; }
  })();
  window.OTTHI_CONFIG = {
    version: 705,
    build: '705.28.54-teste-muse.21-visual',
    repository: repo,
    baseUrl,
    firebaseRoot: 'otthosWorld',
    testMode: true,
    // The deployed RTDB rules only whitelist the five production rooms;
    // the test build keeps its logical room but transports through a
    // permitted physical room, isolated by sessionTag filtering.
    physicalRoom: 'bairro-montanha',
    sessionTag: 'teste-muse.2',
    storagePrefix: 'otthi-teste-muse:',
    showDisplayNames: true,
    defaultRoom: savedRoom || 'teste-muse',
    rooms: [
      { id:'teste-muse', name:'Sala de teste Muse', icon:'🧪', capacity:10, entry:{x:0,z:8,yaw:0}, bounds:{xMin:-48,xMax:48,zMin:-22,zMax:38}, accent:'#55d8ff' }
    ],
    multiplayer: {
      publishIntervalMs: 250,
      heartbeatMs: 2200,
      abandonedSlotMs: 30000,
      maxPlayersPerRoom: 10,
      interpolationMs: 180
    },
    performance: {
      targetFps: 30,
      downgradeFps: 24,
      recoveryFps: 29,
      sampleIntervalMs: 3000
    },
    childSafety: {
      freeChatEnabled: false,
      approvedPhrasesOnly: true,
      hideRealNames: true
    }
  };
  window.dispatchEvent(new CustomEvent('otthi:config-ready', { detail: window.OTTHI_CONFIG }));
})();
