// Deshabilitar la restauración automática del scroll del navegador
if ('scrollRestoration' in history) {
  history.scrollRestoration = 'manual';
}

let scene, camera, renderer, car, backgroundTexture, roadPlane;
let rendererFullscreen, cameraFullscreen;
let isFullscreenMode = false;

function getContainerSize(container) {
  if (isFullscreenMode && container.id === '3Dcube-fullscreen') {
    return { width: window.innerWidth, height: window.innerHeight };
  }
  return {
    width: container.parentElement.clientWidth,
    height: container.parentElement.clientHeight
  };
}

// =============================================
// CONFIGURACIÓN 3D
// =============================================
function init3D(containerId, isFullscreen = false) {
  const cubeDiv = document.getElementById(containerId);
  if (!cubeDiv) return null;

  // Compartir la misma escena si ya existe
  if (!scene) {
    scene = new THREE.Scene();
    scene.background = null;

    const ambient = new THREE.AmbientLight(0xffffff, 1.4);
    scene.add(ambient);
    const dirLight = new THREE.DirectionalLight(0xffffff, 2);
    dirLight.position.set(10, 20, 10);
    scene.add(dirLight);

    const textureLoader = new THREE.TextureLoader();
    backgroundTexture = textureLoader.load("/models/road.jpg");
    backgroundTexture.wrapS = THREE.RepeatWrapping;
    backgroundTexture.wrapT = THREE.RepeatWrapping;
    backgroundTexture.repeat.set(4, 4);

    const bgMaterial = new THREE.MeshBasicMaterial({
      map: backgroundTexture,
      side: THREE.DoubleSide,
    });

    const bgGeometry = new THREE.PlaneGeometry(400, 400, 1, 1);
    roadPlane = new THREE.Mesh(bgGeometry, bgMaterial);
    roadPlane.rotation.x = -Math.PI / 2;
    roadPlane.position.y = -1;
    scene.add(roadPlane);

    const loader = new THREE.GLTFLoader();
    loader.load(
      "/models/pickup.glb",
      (gltf) => {
        car = gltf.scene;
        car.scale.set(2.5, 2.5, 2.5);
        car.position.set(0, 0, 0);
        car.rotation.y = Math.PI - Math.PI / 6;
        scene.add(car);
      },
      undefined,
      (err) => console.error("Error al cargar modelo:", err)
    );
  }

  const size = getContainerSize(cubeDiv);
  const cam = new THREE.PerspectiveCamera(60, size.width / size.height, 0.1, 1000);
  cam.position.set(0, 4, 10);
  cam.lookAt(0, 1.2, 0);

  const rend = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  rend.setClearColor(0x000000, 0);
  rend.setSize(size.width, size.height);
  cubeDiv.appendChild(rend.domElement);

  if (isFullscreen) {
    rendererFullscreen = rend;
    cameraFullscreen = cam;
  } else {
    renderer = rend;
    camera = cam;
  }

  return { renderer: rend, camera: cam };
}

let bgOffsetX = 0;
let bgOffsetY = 0;
let smoothSpeed = 0;
let lastYaw = 0;

function animate() {
  requestAnimationFrame(animate);
  if (backgroundTexture) {
    backgroundTexture.offset.x = bgOffsetX % 1;
    backgroundTexture.offset.y = bgOffsetY % 1;
  }
  
  const camY = 3.5 + Math.sin(Date.now() * 0.002) * 0.05;
  
  if (renderer && camera) {
    camera.position.y = camY;
    renderer.render(scene, camera);
  }
  
  if (rendererFullscreen && cameraFullscreen && isFullscreenMode) {
    cameraFullscreen.position.y = camY;
    rendererFullscreen.render(scene, cameraFullscreen);
  }
}

function handleResize() {
  if (renderer && camera) {
    const cubeDiv = document.getElementById("3Dcube");
    if (cubeDiv && cubeDiv.parentElement) {
      const size = getContainerSize(cubeDiv);
      camera.aspect = size.width / size.height;
      camera.updateProjectionMatrix();
      renderer.setSize(size.width, size.height);
    }
  }
  
  if (rendererFullscreen && cameraFullscreen && isFullscreenMode) {
    const cubeDiv = document.getElementById("3Dcube-fullscreen");
    if (cubeDiv) {
      const size = getContainerSize(cubeDiv);
      cameraFullscreen.aspect = size.width / size.height;
      cameraFullscreen.updateProjectionMatrix();
      rendererFullscreen.setSize(size.width, size.height);
    }
  }
}

window.addEventListener("resize", handleResize);

// Inicializar visualizador normal
init3D("3Dcube", false);

// Inicializar visualizador fullscreen (oculto)
init3D("3Dcube-fullscreen", true);

// Iniciar animación
animate();

// 🎬 Abrir ventana de reproducción
document.getElementById("openReplay").addEventListener("click", () => {
  window.open("/replay.html", '_blank');
});

// Abrir ventana de reproducción desde modo fullscreen
const openReplayFullscreenBtn = document.getElementById("openReplayFullscreen");
if (openReplayFullscreenBtn) {
  openReplayFullscreenBtn.addEventListener("click", () => {
    window.open("/replay.html", '_blank');
  });
}

// =============================================
// TOGGLE MODO PANTALLA COMPLETA
// =============================================
const toggleFullscreenBtn = document.getElementById("toggleFullscreen");
const exitFullscreenBtn = document.getElementById("exitFullscreen");
const fullscreenVisualizer = document.getElementById("fullscreenVisualizer");
const pageShell = document.querySelector(".page-shell");
const visualizerSection = document.getElementById("visualizerSection");

function enterFullscreenMode() {
  isFullscreenMode = true;
  document.body.classList.add("fullscreen-mode");
  fullscreenVisualizer.classList.add("active");
  if (pageShell) pageShell.style.display = "none";
  
  // Ajustar tamaño del renderer fullscreen
  if (rendererFullscreen && cameraFullscreen) {
    const width = window.innerWidth;
    const height = window.innerHeight;
    cameraFullscreen.aspect = width / height;
    cameraFullscreen.updateProjectionMatrix();
    rendererFullscreen.setSize(width, height);
  }
}

function exitFullscreenMode() {
  isFullscreenMode = false;
  document.body.classList.remove("fullscreen-mode");
  fullscreenVisualizer.classList.remove("active");
  if (pageShell) pageShell.style.display = "";
  
  // Hacer scroll hasta la sección del simulador después de un pequeño delay para asegurar que el DOM esté actualizado
  // Solo en la misma sesión, sin recargar la página
  setTimeout(() => {
    if (visualizerSection) {
      const rect = visualizerSection.getBoundingClientRect();
      const scrollTop = window.pageYOffset || document.documentElement.scrollTop;
      const targetPosition = rect.top + scrollTop - 20; // 20px de offset para mejor visualización
      
      window.scrollTo({
        top: targetPosition,
        behavior: 'smooth'
      });
    }
  }, 50);
  
  // Ajustar tamaño del renderer normal
  if (renderer && camera) {
    const cubeDiv = document.getElementById("3Dcube");
    if (cubeDiv && cubeDiv.parentElement) {
      const size = getContainerSize(cubeDiv);
      camera.aspect = size.width / size.height;
      camera.updateProjectionMatrix();
      renderer.setSize(size.width, size.height);
    }
  }
}

if (toggleFullscreenBtn) {
  toggleFullscreenBtn.addEventListener("click", enterFullscreenMode);
}

if (exitFullscreenBtn) {
  exitFullscreenBtn.addEventListener("click", exitFullscreenMode);
}

// =============================================
// WEBSOCKET + HISTORIAL
// =============================================
const socket = new WebSocket("ws://localhost:3000");
const alertAudio = new Audio("https://actions.google.com/sounds/v1/alarms/beep_short.ogg");
const topnav = document.querySelector(".topnav");
let defaultTopnavBg = null;
if (topnav) {
  const computedStyle = getComputedStyle(topnav);
  defaultTopnavBg = computedStyle.background || computedStyle.backgroundColor || "linear-gradient(120deg, rgba(7, 16, 32, 0.95), rgba(7, 32, 56, 0.95))";
}
let serverSessionId = null;

socket.onopen = () => {
  console.log("Conectado al servidor WebSocket");
};

// =============================================
// RECEPCIÓN DE DATOS EN TIEMPO REAL
// =============================================
socket.onmessage = (event) => {
  const msg = JSON.parse(event.data);

  // Información de sesión del servidor
  if (msg.type === "session-info") {
    console.log("Nueva sesión del servidor:", msg.sessionStartTime);
    
    // Si el ID de sesión ha cambiado, limpiar eventos almacenados
    if (serverSessionId !== null && serverSessionId !== msg.sessionStartTime) {
      console.log("La sesión del servidor ha cambiado, limpiando eventos locales");
      sessionStorage.removeItem('sessionEvents');
    }
    
    serverSessionId = msg.sessionStartTime;
    return;
  }
  
  // Borrar eventos por comando del servidor
  if (msg.type === "clear-events") {
    sessionStorage.removeItem('sessionEvents');
    console.log("Eventos limpiados por servidor");
    return;
  }

  // Evento crítico recibido
  if (msg.type === "critical") {
    const e = msg.event;
    saveEventToSessionStorage(e);
    flashAlert();
    alertAudio.play().catch(() => {});
    return;
  }

  // Datos normales - actualizar en modo normal
  const gyroXEl = document.getElementById("gyroX");
  const gyroYEl = document.getElementById("gyroY");
  const gyroZEl = document.getElementById("gyroZ");
  const accXEl = document.getElementById("accX");
  const accYEl = document.getElementById("accY");
  const accZEl = document.getElementById("accZ");
  const tempEl = document.getElementById("temp");

  const gyroXVal = (msg.pitch ?? 0).toFixed(2);
  const gyroYVal = (msg.roll ?? 0).toFixed(2);
  const gyroZVal = (msg.yaw ?? 0).toFixed(2);
  const accXVal = (msg.accX ?? 0).toFixed(2);
  const accYVal = (msg.accY ?? 0).toFixed(2);
  const accZVal = (msg.accZ ?? 0).toFixed(2);
  const tempVal = (msg.temp ?? 0).toFixed(2);

  if (gyroXEl) gyroXEl.textContent = gyroXVal;
  if (gyroYEl) gyroYEl.textContent = gyroYVal;
  if (gyroZEl) gyroZEl.textContent = gyroZVal;
  if (accXEl) accXEl.textContent = accXVal;
  if (accYEl) accYEl.textContent = accYVal;
  if (accZEl) accZEl.textContent = accZVal;
  if (tempEl) tempEl.textContent = tempVal;

  // Actualizar también en modo fullscreen
  const gyroXFs = document.getElementById("gyroX-fs");
  const gyroYFs = document.getElementById("gyroY-fs");
  const gyroZFs = document.getElementById("gyroZ-fs");
  const accXFs = document.getElementById("accX-fs");
  const accYFs = document.getElementById("accY-fs");
  const accZFs = document.getElementById("accZ-fs");
  const tempFs = document.getElementById("temp-fs");

  if (gyroXFs) gyroXFs.textContent = gyroXVal;
  if (gyroYFs) gyroYFs.textContent = gyroYVal;
  if (gyroZFs) gyroZFs.textContent = gyroZVal;
  if (accXFs) accXFs.textContent = accXVal;
  if (accYFs) accYFs.textContent = accYVal;
  if (accZFs) accZFs.textContent = accZVal;
  if (tempFs) tempFs.textContent = tempVal;

  if (car) {
    const pitch = THREE.MathUtils.degToRad(msg.pitch ?? 0);
    const roll = THREE.MathUtils.degToRad(msg.roll ?? 0);
    const yaw = THREE.MathUtils.degToRad(msg.yaw ?? 0);

    car.rotation.x = THREE.MathUtils.lerp(car.rotation.x, pitch, 0.2);
    car.rotation.y = THREE.MathUtils.lerp(car.rotation.y, (Math.PI - Math.PI/6) + yaw, 0.2); // Update base rotation
    car.rotation.z = THREE.MathUtils.lerp(car.rotation.z, roll, 0.2);

    const yawDelta = yaw - lastYaw;
    lastYaw = yaw;

    const moveY = Math.sin(pitch) * 0.1;
    const moveX = Math.sin(roll) * 0.08;

    const dirX = moveY * Math.sin(yaw) + moveX * Math.cos(yaw);
    const dirY = moveY * Math.cos(yaw) - moveX * Math.sin(yaw);

    bgOffsetX += dirX + yawDelta * 0.3;
    bgOffsetY += dirY + smoothSpeed;

    const motionIntensity =
      Math.abs(msg.accX) + Math.abs(msg.accY) + Math.abs(msg.accZ - 9.8);
    const targetSpeed = Math.min(motionIntensity * 0.0025, 0.06);
    smoothSpeed = THREE.MathUtils.lerp(smoothSpeed, targetSpeed, 0.1);
  }
};

// =============================================
// FUNCIONES AUXILIARES
// =============================================
function flashAlert() {
  const flashOverlay = document.getElementById('eventFlashOverlay');
  if (flashOverlay) {
    flashOverlay.classList.add('active');
    setTimeout(() => {
      flashOverlay.classList.remove('active');
    }, 600);
  }
}

// Guardar evento crítico en sessionStorage
function saveEventToSessionStorage(event) {
  // Añadir el ID de sesión del servidor al evento
  event.serverSessionId = serverSessionId;
  
  // Obtener eventos existentes
  const savedEvents = JSON.parse(sessionStorage.getItem('sessionEvents') || '[]');
  
  // Agregar nuevo evento al principio
  savedEvents.unshift({
    id: Date.now(),
    event: event
  });
  
  // Limitar a 50 eventos para no sobrecargar sessionStorage
  if (savedEvents.length > 50) {
    savedEvents.pop();
  }
  
  // Guardar eventos actualizados
  sessionStorage.setItem('sessionEvents', JSON.stringify(savedEvents));
}

// Verificar la sesión del servidor al cargar la página
window.addEventListener('load', () => {
  fetch("/server-session")
    .then(res => res.json())
    .then(data => {
      serverSessionId = data.sessionStartTime;
      console.log(`Sesión actual del servidor: ${serverSessionId}, eventos: ${data.eventsCount}`);
      
      // Comprobar si los eventos almacenados son de la sesión actual
      const savedEvents = JSON.parse(sessionStorage.getItem('sessionEvents') || '[]');
      const isOldSession = savedEvents.length > 0 && 
                           savedEvents[0].event?.serverSessionId !== serverSessionId;
      
      if (isOldSession) {
        console.log("Detectados eventos de una sesión anterior, limpiando...");
        sessionStorage.removeItem('sessionEvents');
      }
    })
    .catch(err => console.error("Error verificando la sesión del servidor:", err));
});

// Manejar posición del scroll al cargar la página - siempre ir al inicio
window.addEventListener('load', () => {
  // Siempre ir al inicio cuando se carga la página
  window.scrollTo({
    top: 0,
    behavior: 'instant'
  });
});
