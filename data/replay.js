// Variables globales
let scene, camera, renderer, car, backgroundTexture, roadPlane;
let events = [];
let lastYaw = 0;
let bgOffsetX = 0;
let bgOffsetY = 0;
let smoothSpeed = 0;
let serverSessionId = null;

// Variables de control de reproducción
let isPlaying = false;
let isPaused = false;
let playbackSpeed = 1;
let currentAnimationFrame = null;
let replayStep = 0;
let totalReplaySteps = 500;
let targetPitch = 0;
let targetRoll = 0;
let initialRotationX = 0;
let initialRotationZ = 0;
let currentEventData = null; // Guardar datos del evento actual para retroceder/adelantar
let selectedEventData = null; // Evento seleccionado actualmente

// Inicializar
document.addEventListener('DOMContentLoaded', () => {
    checkServerSession();
    init3D();
    setupEventListeners();
});

// Verificar la sesión del servidor
function checkServerSession() {
    fetch("/server-session")
      .then(res => res.json())
      .then(data => {
        serverSessionId = data.sessionStartTime;
        console.log(`Sesión actual del servidor: ${serverSessionId}, eventos: ${data.eventsCount}`);
        
        // Verificar si los eventos almacenados son de la sesión actual
        const savedEvents = JSON.parse(sessionStorage.getItem('sessionEvents') || '[]');
        
        if (savedEvents.length > 0) {
          const firstEvent = savedEvents[0].event;
          const isOldSession = firstEvent && firstEvent.serverSessionId !== serverSessionId;
          
          if (isOldSession) {
            console.log("Detectados eventos de una sesión anterior, limpiando...");
            sessionStorage.removeItem('sessionEvents');
            showNotification("Los eventos de la sesión anterior han sido eliminados");
          }
        }
        
        // Cargar eventos después de verificar la sesión
        loadEvents();
      })
      .catch(err => {
        console.error("Error verificando la sesión del servidor:", err);
        // Intentar cargar eventos de todos modos
        loadEvents();
      });
}

// Función para obtener dimensiones del elemento padre
function parentWidth(elem) {
  return elem.parentElement.clientWidth;
}
function parentHeight(elem) {
  return elem.parentElement.clientHeight;
}

// =============================================
// CONFIGURACIÓN 3D - Igual que en script.js
// =============================================
function init3D() {
  const cubeDiv = document.getElementById("3Dcube");

  scene = new THREE.Scene();
  scene.background = null;

  camera = new THREE.PerspectiveCamera(
    60,
    parentWidth(cubeDiv) / parentHeight(cubeDiv),
    0.1,
    1000
  );

  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setClearColor(0x000000, 0);
  renderer.setSize(parentWidth(cubeDiv), parentHeight(cubeDiv));
  cubeDiv.appendChild(renderer.domElement);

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

  // Crear notificación
  const notification = document.getElementById("notification");
  if (!notification) {
    const notifDiv = document.createElement("div");
    notifDiv.id = "notification";
    notifDiv.className = "notification";
    cubeDiv.appendChild(notifDiv);
  }

  // Cargar el modelo 3D exactamente igual que en script.js
  const loader = new THREE.GLTFLoader();
  loader.load(
    "/models/pickup.glb",
    (gltf) => {
      car = gltf.scene;
      car.scale.set(2.5, 2.5, 2.5);
      car.position.set(0, 0, 0);
      car.rotation.y = Math.PI - Math.PI/6; // Rotate 30 degrees to the right
      scene.add(car);
    },
    (xhr) => {
      console.log((xhr.loaded / xhr.total * 100) + '% loaded');
    },
    (err) => {
      console.error("Error al cargar modelo:", err);
      showNotification("Error al cargar el modelo 3D");
    }
  );

  camera.position.set(0, 4, 10);
  camera.lookAt(0, 1.2, 0);
  animate();
}

function animate() {
  requestAnimationFrame(animate);
  if (backgroundTexture) {
    backgroundTexture.offset.x = bgOffsetX % 1;
    backgroundTexture.offset.y = bgOffsetY % 1;
  }
  camera.position.y = 3.5 + Math.sin(Date.now() * 0.002) * 0.05;
  renderer.render(scene, camera);
}

function showNotification(message, duration = 3000) {
  const notification = document.getElementById("notification");
  if (notification) {
    notification.textContent = message;
    notification.style.display = "block";
    
    setTimeout(() => {
      notification.style.display = "none";
    }, duration);
  }
}

window.addEventListener("resize", () => {
  const cubeDiv = document.getElementById("3Dcube");
  if (cubeDiv && camera && renderer) {
    camera.aspect = parentWidth(cubeDiv) / parentHeight(cubeDiv);
    camera.updateProjectionMatrix();
    renderer.setSize(parentWidth(cubeDiv), parentHeight(cubeDiv));
    // Force a render to ensure the scene updates after resize
    renderer.render(scene, camera);
  }
});

// Cargar eventos
function loadEvents() {
  try {
    events = JSON.parse(sessionStorage.getItem('sessionEvents') || '[]');
    displayEvents();
  } catch (error) {
    console.error("Error loading events:", error);
    events = [];
  }
  
  // Cargar eventos del servidor
  fetch("/session-events")
    .then((res) => res.json())
    .then((serverEvents) => {
      if (serverEvents && serverEvents.length > 0) {
        processServerEvents(serverEvents);
      }
      // Removed the "No hay eventos registrados en esta sesión" notification
    })
    .catch(err => {
      console.error("Error cargando eventos:", err);
      showNotification("Error al cargar eventos");
    });
}

function processServerEvents(serverEvents) {
  const allEvents = [...events];
  
  serverEvents.forEach(serverEvent => {
    // Añadir el ID de sesión del servidor si no lo tiene
    if (!serverEvent.serverSessionId) {
      serverEvent.serverSessionId = serverSessionId;
    }
    
    const exists = allEvents.some(e => 
      e.event && e.event.timestamp === serverEvent.timestamp);
    
    if (!exists) {
      allEvents.push({
        id: Date.now() + Math.random(),
        event: serverEvent
      });
    }
  });
  
  // Ordenar por timestamp descendente
  allEvents.sort((a, b) => 
    new Date(b.event.timestamp) - new Date(a.event.timestamp));
  
  events = allEvents;
  sessionStorage.setItem('sessionEvents', JSON.stringify(events));
  displayEvents();
}

function displayEvents() {
  const eventsList = document.getElementById('eventsList');
  const noEventsMsg = document.getElementById('noEventsMessage');
  
  if (!eventsList) {
    console.error("Element #eventsList not found");
    return;
  }
  
  if (events.length === 0) {
    if (noEventsMsg) noEventsMsg.style.display = 'block';
    return;
  } else {
    if (noEventsMsg) noEventsMsg.style.display = 'none';
  }
  
  eventsList.innerHTML = '';
  
  events.forEach(item => {
    const e = item.event;
    const eventItem = document.createElement('div');
    eventItem.className = 'event-item';
    eventItem.dataset.id = item.id;
    
    eventItem.innerHTML = `
        <div class="event-header">
            <span class="event-type">${e.type}</span>
            <span class="event-time">${new Date(e.timestamp).toLocaleTimeString()}</span>
        </div>
        <div class="event-data">
            X: ${e.data.accX.toFixed(2)}, 
            Y: ${e.data.accY.toFixed(2)}, 
            Z: ${e.data.accZ.toFixed(2)}
        </div>
        <button class="replay-button">Reproducir</button>
    `;
    
    eventItem.addEventListener('click', () => {
      selectEvent(item);
      document.querySelectorAll('.event-item').forEach(el => 
        el.classList.remove('selected'));
      eventItem.classList.add('selected');
    });
    
    eventItem.querySelector('.replay-button').addEventListener('click', (evt) => {
      evt.stopPropagation();
      selectedEventData = e; // Actualizar el evento seleccionado
      selectEvent(item); // Seleccionar el evento primero
      replayEvent(e);
    });
    
    eventsList.appendChild(eventItem);
  });
}

function selectEvent(item) {
  // Guardar el evento seleccionado
  selectedEventData = item.event;
  
  displayEventDetails(item.event);
  
  // Habilitar controles para el evento seleccionado
  const playPauseBtn = document.getElementById('playPauseBtn');
  const stopBtn = document.getElementById('stopBtn');
  const replaySlider = document.getElementById('replaySlider');
  const playPauseIcon = document.getElementById('playPauseIcon');
  
  if (playPauseBtn) playPauseBtn.disabled = false;
  if (stopBtn) stopBtn.disabled = false;
  if (replaySlider) {
    replaySlider.disabled = false;
    replaySlider.max = totalReplaySteps;
    replaySlider.value = 0;
  }
  if (playPauseIcon) {
    playPauseIcon.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>';
  }
  
  // Detener cualquier reproducción anterior
  stopReplay();
  
  // Scroll the event details container to the top
  const detailsContainer = document.querySelector('.event-details');
  if (detailsContainer) {
    detailsContainer.scrollTop = 0;
  }
  
  // For mobile: close sidebar when an event is selected
  if (window.innerWidth <= 768) {
    const sidebar = document.getElementById('sidebar');
    const sidebarToggle = document.getElementById('sidebarToggle');
    
    if (sidebar && sidebarToggle) {
      sidebar.classList.add('collapsed');
      sidebarToggle.textContent = 'Menu';
    }
  }
}

function displayEventDetails(event) {
  const detailsDiv = document.getElementById('selectedEventDetails');
  
  if (!detailsDiv) {
    console.error("Element #selectedEventDetails not found");
    return;
  }
  
  detailsDiv.innerHTML = `
    <p><strong>Tipo:</strong> <span class="event-type">${event.type}</span></p>
    <p><strong>Fecha:</strong> ${new Date(event.timestamp).toLocaleString()}</p>
    <p><strong>Aceleración:</strong></p>
    <p>X: ${event.data.accX.toFixed(2)} m/s²</p>
    <p>Y: ${event.data.accY.toFixed(2)} m/s²</p>
    <p>Z: ${event.data.accZ.toFixed(2)} m/s²</p>
    <p><strong>Intensidad total:</strong> 
       ${Math.sqrt(event.data.accX**2 + event.data.accY**2 + event.data.accZ**2).toFixed(2)} m/s²</p>
    <button id="replaySelected" class="replay-button">Reproducir</button>
  `;
  
  document.getElementById('replaySelected').addEventListener('click', () => {
    selectedEventData = event; // Actualizar el evento seleccionado
    replayEvent(event);
  });
}

// =============================================
// REPRODUCIR EVENTO EN 3D CON CONTROLES
// =============================================
function replayEvent(eventData) {
  if (!car) {
    showNotification("Esperando a que se cargue el modelo 3D");
    setTimeout(() => replayEvent(eventData), 500);
    return;
  }

  // Detener reproducción anterior si existe
  stopReplay();

  // Guardar datos del evento actual
  currentEventData = eventData;

  const { accX, accY, accZ } = eventData.data;
  const pitch = (Math.atan2(accY, accZ) * 180) / Math.PI;
  const roll = (Math.atan2(-accX, accZ) * 180) / Math.PI;

  targetPitch = THREE.MathUtils.degToRad(pitch);
  targetRoll = THREE.MathUtils.degToRad(roll);

  console.log(`Reproduciendo evento: Pitch=${pitch.toFixed(2)}°, Roll=${roll.toFixed(2)}°`);

  // Guardar posición inicial
  initialRotationX = car.rotation.x;
  initialRotationZ = car.rotation.z;

  // Resetear posición
  car.rotation.x = 0;
  car.rotation.z = 0;
  
  // Resetear variables de reproducción
  replayStep = 0;
  isPlaying = true;
  isPaused = false;

  // Habilitar controles
  const playPauseBtn = document.getElementById('playPauseBtn');
  const stopBtn = document.getElementById('stopBtn');
  const replaySlider = document.getElementById('replaySlider');
  const playPauseIcon = document.getElementById('playPauseIcon');
  
  if (playPauseBtn) playPauseBtn.disabled = false;
  if (stopBtn) stopBtn.disabled = false;
  if (replaySlider) {
    replaySlider.disabled = false;
    replaySlider.max = totalReplaySteps;
    replaySlider.value = 0;
  }
  if (playPauseIcon) {
    playPauseIcon.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M6 4h4v16H6V4zm8 0h4v16h-4V4z"/></svg>';
  }

  // Actualizar slider y posición inicial
  updateSlider();
  updateCarPosition();

  // Iniciar animación
  animateReplay();
}

// Función para actualizar la posición del carro basándose en el step actual
function updateCarPosition(updateBackground = true) {
  if (!car || !currentEventData) return;
  
  // Calcular el progreso (0 a 1)
  const progress = Math.min(replayStep / totalReplaySteps, 1);
  
  // Usar una función de easing para suavizar la animación
  const easedProgress = progress < 0.5 
    ? 2 * progress * progress 
    : 1 - Math.pow(-2 * progress + 2, 2) / 2;
  
  // Interpolar entre posición inicial (0) y posición objetivo
  car.rotation.x = THREE.MathUtils.lerp(0, targetPitch, easedProgress);
  car.rotation.z = THREE.MathUtils.lerp(0, targetRoll, easedProgress);
  
  // Make sure we maintain the 30-degree rotation to the right
  if (Math.abs(car.rotation.y - (Math.PI - Math.PI/6)) > 0.1) {
    car.rotation.y = THREE.MathUtils.lerp(car.rotation.y, Math.PI - Math.PI/6, 0.2);
  }
  
  // Simular movimiento del fondo solo durante la reproducción normal (no al retroceder/adelantar)
  if (updateBackground && !isPaused) {
    const yawDelta = 0;
    const moveY = Math.sin(targetPitch) * 0.1 * playbackSpeed;
    const moveX = Math.sin(targetRoll) * 0.08 * playbackSpeed;
    const dirX = moveY * Math.sin(car.rotation.y) + moveX * Math.cos(car.rotation.y);
    const dirY = moveY * Math.cos(car.rotation.y) - moveX * Math.sin(car.rotation.y);
    bgOffsetX += dirX + yawDelta * 0.3;
    bgOffsetY += dirY + smoothSpeed;
  }
}

function animateReplay() {
  if (!isPlaying || !car) {
    return;
  }

  if (replayStep < totalReplaySteps) {
    if (!isPaused) {
      // Avanzar el step
      replayStep += playbackSpeed;
      
      // Asegurar que no exceda el total
      if (replayStep > totalReplaySteps) {
        replayStep = totalReplaySteps;
      }
    }
    
    // Actualizar posición basándose en el step actual
    updateCarPosition();
    
    // Actualizar slider
    updateSlider();
    
    // Continuar el loop de animación incluso cuando está pausado para mantener el renderizado
    currentAnimationFrame = requestAnimationFrame(animateReplay);
  } else {
    // Reproducción completada
    isPlaying = false;
    isPaused = false;
    const playPauseBtn = document.getElementById('playPauseBtn');
    const stopBtn = document.getElementById('stopBtn');
    const replaySlider = document.getElementById('replaySlider');
    const playPauseIcon = document.getElementById('playPauseIcon');
    
    // Mantener los botones habilitados para poder reproducir de nuevo
    if (playPauseIcon) {
      playPauseIcon.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>';
    }
    
    // Actualizar slider al final
    updateSlider();

    // Volver a posición normal después de un tiempo
    setTimeout(() => {
      resetToInitialPosition();
    }, 1000);
  }
}

function resetToInitialPosition() {
  let resetStep = 0;
  const resetAnimation = () => {
    if (resetStep > 20 || (Math.abs(car.rotation.x) < 0.01 && Math.abs(car.rotation.z) < 0.01)) {
      car.rotation.x = 0;
      car.rotation.z = 0;
      return;
    }
    
    car.rotation.x = THREE.MathUtils.lerp(car.rotation.x, 0, 0.2);
    car.rotation.z = THREE.MathUtils.lerp(car.rotation.z, 0, 0.2);
    
    resetStep++;
    requestAnimationFrame(resetAnimation);
  };
  resetAnimation();
}

function pauseReplay() {
  if (isPlaying && !isPaused) {
    isPaused = true;
    const playPauseIcon = document.getElementById('playPauseIcon');
    if (playPauseIcon) {
      playPauseIcon.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>';
    }
  }
}

function resumeReplay() {
  if (isPlaying && isPaused) {
    isPaused = false;
    const playPauseIcon = document.getElementById('playPauseIcon');
    if (playPauseIcon) {
      playPauseIcon.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M6 4h4v16H6V4zm8 0h4v16h-4V4z"/></svg>';
    }
    animateReplay();
  }
}

function stopReplay() {
  isPlaying = false;
  isPaused = false;
  wasPlayingBeforeDrag = false;
  
  if (currentAnimationFrame) {
    cancelAnimationFrame(currentAnimationFrame);
    currentAnimationFrame = null;
  }
  
  const playPauseIcon = document.getElementById('playPauseIcon');
  
  // Mantener los botones habilitados si hay un evento seleccionado
  if (playPauseIcon) {
    playPauseIcon.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>';
  }
  
  // Resetear a posición inicial
  if (car) {
    car.rotation.x = initialRotationX;
    car.rotation.z = initialRotationZ;
  }
  
  // Resetear step y slider
  replayStep = 0;
  currentEventData = null;
  updateSlider();
}

// Función para actualizar el slider basándose en el replayStep actual
function updateSlider() {
  const replaySlider = document.getElementById('replaySlider');
  const sliderValue = document.getElementById('sliderValue');
  
  if (replaySlider && currentEventData) {
    replaySlider.value = replayStep;
    const percentage = Math.round((replayStep / totalReplaySteps) * 100);
    if (sliderValue) {
      sliderValue.textContent = `${percentage}%`;
    }
  } else if (replaySlider) {
    replaySlider.value = 0;
    if (sliderValue) {
      sliderValue.textContent = '0%';
    }
  }
}

// Variable para rastrear si estaba reproduciéndose antes de arrastrar el slider
let wasPlayingBeforeDrag = false;

// Función para manejar el cambio del slider
function onSliderChange() {
  if (!currentEventData) return;
  
  const replaySlider = document.getElementById('replaySlider');
  if (!replaySlider) return;
  
  // Si está reproduciéndose y no está pausado, pausar temporalmente
  if (isPlaying && !isPaused) {
    wasPlayingBeforeDrag = true;
    pauseReplay();
  }
  
  // Actualizar replayStep basándose en el valor del slider
  replayStep = parseInt(replaySlider.value);
  
  // Asegurar que esté dentro del rango válido
  replayStep = Math.max(0, Math.min(totalReplaySteps, replayStep));
  
  // Actualizar posición del carro inmediatamente
  updateCarPosition(false);
  
  // Actualizar el texto del porcentaje
  const sliderValue = document.getElementById('sliderValue');
  if (sliderValue) {
    const percentage = Math.round((replayStep / totalReplaySteps) * 100);
    sliderValue.textContent = `${percentage}%`;
  }
}

// Función para manejar cuando el usuario suelta el slider
function onSliderRelease() {
  // Si estaba reproduciéndose antes de arrastrar, reanudar
  if (wasPlayingBeforeDrag && isPaused) {
    wasPlayingBeforeDrag = false;
    resumeReplay();
  }
}

function setPlaybackSpeed(speed) {
  playbackSpeed = parseFloat(speed);
  const currentSpeedEl = document.getElementById('currentSpeed');
  if (currentSpeedEl) currentSpeedEl.textContent = `${playbackSpeed}x`;
  
  // Actualizar botones de velocidad
  document.querySelectorAll('.speed-btn').forEach(btn => {
    btn.classList.remove('active');
    if (parseFloat(btn.dataset.speed) === playbackSpeed) {
      btn.classList.add('active');
    }
  });
}

function setupEventListeners() {
  // Botón de volver a principal
  document.getElementById('backToMain').addEventListener('click', () => {
    window.location.href = '/';
  });

  // Controles de reproducción
  const playPauseBtn = document.getElementById('playPauseBtn');
  const stopBtn = document.getElementById('stopBtn');
  const replaySlider = document.getElementById('replaySlider');
  const speedButtons = document.querySelectorAll('.speed-btn');

  if (playPauseBtn) {
    playPauseBtn.addEventListener('click', () => {
      if (isPaused) {
        resumeReplay();
      } else if (isPlaying) {
        pauseReplay();
      } else if (selectedEventData) {
        // Si no hay reproducción activa pero hay un evento seleccionado, reproducirlo
        replayEvent(selectedEventData);
      }
    });
  }

  if (stopBtn) {
    stopBtn.addEventListener('click', () => {
      stopReplay();
    });
  }

  if (replaySlider) {
    // Actualizar cuando el usuario arrastra el slider
    replaySlider.addEventListener('input', onSliderChange);
    // Cuando suelta el slider, reanudar si estaba reproduciéndose
    replaySlider.addEventListener('mouseup', onSliderRelease);
    replaySlider.addEventListener('touchend', onSliderRelease);
    // También actualizar cuando cambia (para compatibilidad)
    replaySlider.addEventListener('change', () => {
      onSliderChange();
      onSliderRelease();
    });
  }

  // Botones de velocidad
  speedButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      const speed = btn.dataset.speed;
      setPlaybackSpeed(speed);
    });
  });
  
  // WebSocket para eventos en tiempo real
  try {
    const socket = new WebSocket("ws://localhost:3000");
    
    socket.onopen = () => {
      console.log("WebSocket connected");
    };
    
    socket.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        
        // Nueva información de sesión
        if (msg.type === "session-info") {
          console.log("Información de sesión recibida:", msg.sessionStartTime);
          
          if (serverSessionId !== null && serverSessionId !== msg.sessionStartTime) {
            console.log("La sesión del servidor ha cambiado, limpiando eventos locales");
            sessionStorage.removeItem('sessionEvents');
            events = [];
            displayEvents();
            showNotification("La sesión del servidor ha sido reiniciada, eventos anteriores eliminados");
          }
          
          serverSessionId = msg.sessionStartTime;
          return;
        }
        
        // Comando para limpiar eventos
        if (msg.type === "clear-events") {
          sessionStorage.removeItem('sessionEvents');
          events = [];
          displayEvents();
          showNotification("Los eventos han sido eliminados");
          return;
        }
        
        if (msg.type === "critical") {
          showNotification("¡Nuevo evento crítico recibido!");
          
          // Añadir ID de sesión al evento
          msg.event.serverSessionId = serverSessionId;
          
          const newEvent = {
            id: Date.now(),
            event: msg.event
          };
          
          events.unshift(newEvent);
          sessionStorage.setItem('sessionEvents', JSON.stringify(events));
          displayEvents();
        }
      } catch (e) {
        console.error("WebSocket message error:", e);
      }
    };
    
    socket.onclose = () => {
      console.log("WebSocket desconectado");
    };
  } catch (e) {
    console.error("WebSocket setup error:", e);
  }
}
