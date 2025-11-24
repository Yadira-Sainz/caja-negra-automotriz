// Dependencias
require("dotenv").config(); // Cargar variables de entorno desde .env
const express = require("express");
const bodyParser = require("body-parser");
const { WebSocketServer } = require("ws");
const path = require("path");
const fs = require("fs");

const app = express();
app.use(bodyParser.json());

// Servir archivos estáticos (frontend)
app.use(express.static(path.join(__dirname, "data")));
app.use(express.static(path.join(__dirname, "public")));

app.get("/", (_req, res) => {
  res.sendFile(path.join(__dirname, "data", "index.html"));
});

// =============================================
// VARIABLES GLOBALES
// =============================================
let latestData = {};
let sessionEvents = []; // Eventos solo de la sesión actual
let serverStartTime = new Date().toISOString(); // Timestamp de inicio del servidor
let recordingEvent = null; // Evento que se está grabando actualmente
let recordingEndTime = null; // Timestamp de cuándo termina la grabación
const RECORDING_DURATION_MS = 3000; // Duración de grabación después del evento (3 segundos)

// =============================================
// POST desde el ESP32 (nuevos datos)
// =============================================
app.post("/data", (req, res) => {
  latestData = req.body || {};
  const { accX = 0, accY = 0, accZ = 0 } = latestData;
  const now = new Date();

  const totalAcc = Math.sqrt(accX ** 2 + accY ** 2 + accZ ** 2);

  // Si estamos grabando un evento, guardar estos datos también
  if (recordingEvent && now < recordingEndTime) {
    recordingEvent.dataPoints = recordingEvent.dataPoints || [];
    recordingEvent.dataPoints.push({
      timestamp: now.toISOString(),
      data: { ...latestData }
    });
  }

  // Si terminó el período de grabación, finalizar el evento
  if (recordingEvent && now >= recordingEndTime) {
    console.log(`Grabación completada para evento. Total de puntos: ${recordingEvent.dataPoints?.length || 0}`);
    recordingEvent = null;
    recordingEndTime = null;
  }

  if (totalAcc > 15) {
    // Evitar duplicados consecutivos idénticos
    const lastEvent = sessionEvents[sessionEvents.length - 1];
    if (
      !lastEvent ||
      Math.abs(now - new Date(lastEvent.timestamp)) > 1000
    ) {
      // Crear nuevo evento con grabación continua
      const event = {
        timestamp: now.toISOString(),
        type: "Impacto o frenada brusca",
        data: latestData,
        sessionId: serverStartTime,
        dataPoints: [{ timestamp: now.toISOString(), data: { ...latestData } }] // Incluir el punto inicial
      };

      sessionEvents.push(event);
      console.log("Evento crítico detectado, iniciando grabación de 3 segundos:", event.timestamp);

      // Iniciar modo de grabación
      recordingEvent = event;
      recordingEndTime = new Date(now.getTime() + RECORDING_DURATION_MS);

      // Notificar al cliente (alerta visual)
      broadcast(JSON.stringify({ type: "critical", event }));
    }
  } else {
    broadcast(JSON.stringify(latestData));
  }

  res.sendStatus(200);
});

// =============================================
// Ruta GET para obtener eventos guardados (solo de la sesión actual)
// =============================================
app.get("/events", (_req, res) => {
  res.json(sessionEvents);
});

// Añadir un endpoint específico para eventos de sesión
app.get("/session-events", (_req, res) => {
  res.json(sessionEvents);
});

// Nuevo endpoint para verificar si el servidor ha reiniciado
app.get("/server-session", (_req, res) => {
  res.json({
    sessionStartTime: serverStartTime,
    eventsCount: sessionEvents.length,
  });
});

// Nuevo endpoint para limpiar eventos manualmente (opcional)
app.post("/clear-events", (_req, res) => {
  sessionEvents = [];
  console.log("Eventos limpiados manualmente");
  broadcast(JSON.stringify({ type: "clear-events" }));
  res.json({ success: true, message: "Eventos eliminados" });
});

// =============================================
// Iniciar servidor HTTP y WebSocket
// =============================================
const PORT = process.env.PORT || 3000;
const server = app.listen(PORT, () => {
  console.log(`Servidor corriendo en http://localhost:${PORT}`);
  console.log(`Sesión iniciada: ${serverStartTime}`);
});

const wss = new WebSocketServer({ server });

function broadcast(msg) {
  wss.clients.forEach((client) => {
    if (client.readyState === 1) client.send(msg);
  });
}

// Notificar a todos los clientes cuando se conectan sobre el inicio de sesión
wss.on("connection", (ws) => {
  ws.send(
    JSON.stringify({
      type: "session-info",
      sessionStartTime: serverStartTime,
    })
  );
});
