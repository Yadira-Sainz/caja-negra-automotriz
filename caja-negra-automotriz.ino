#include <WiFi.h>
#include <HTTPClient.h>
#include <Adafruit_MPU6050.h>
#include <Adafruit_Sensor.h>
#include <ArduinoJson.h>
#include "secrets.h"  // Credenciales y configuración

Adafruit_MPU6050 mpu;

// Variables del filtro complementario
float pitch = 0.0, roll = 0.0, yaw = 0.0;
unsigned long lastTime = 0;
const float alpha = 0.96;  // equilibrio entre suavidad y respuesta (0.90-0.98 ideal)

// Config WiFi y sensor
void setup() {
  Serial.begin(115200);
  WiFi.begin(ssid, password);
  Serial.print("Conectando a WiFi...");
  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
  }
  Serial.println("\nWiFi conectado");
  Serial.print("IP ESP32: ");
  Serial.println(WiFi.localIP());

  Wire.begin(21, 18);  // SDA, SCL

  if (!mpu.begin()) {
    Serial.println("Error al iniciar MPU6050");
    while (1) delay(10);
  }

  // Ajuste de rango para lecturas más suaves
  mpu.setAccelerometerRange(MPU6050_RANGE_8_G);
  mpu.setGyroRange(MPU6050_RANGE_500_DEG);
  mpu.setFilterBandwidth(MPU6050_BAND_21_HZ);

  Serial.println("MPU6050 listo");
  lastTime = micros();
}

void loop() {
  sensors_event_t a, g, temp;
  mpu.getEvent(&a, &g, &temp);

  // Calcular dt (tiempo entre lecturas)
  unsigned long currentTime = micros();
  float dt = (currentTime - lastTime) / 1000000.0;
  lastTime = currentTime;

  // ======================================================
  // Calcular ángulos con el acelerómetro (en grados)
  // ======================================================
  float accPitch = atan2(a.acceleration.y, sqrt(a.acceleration.x * a.acceleration.x + a.acceleration.z * a.acceleration.z)) * 180.0 / PI;
  float accRoll  = atan2(-a.acceleration.x, a.acceleration.z) * 180.0 / PI;

  // ======================================================
  // Integrar giroscopio (en grados/s) y aplicar filtro complementario
  // ======================================================
  pitch = alpha * (pitch + g.gyro.x * dt * 57.2958) + (1 - alpha) * accPitch;
  roll  = alpha * (roll  + g.gyro.y * dt * 57.2958) + (1 - alpha) * accRoll;
  yaw   += g.gyro.z * dt * 57.2958;  // yaw solo con giroscopio

  // ======================================================
  // Corrección de ejes (USB = parte trasera del vehículo)
  // ======================================================
  float correctedPitch = pitch;   // Frente ↔ atrás
  float correctedRoll  = roll;    // Izquierda ↔ derecha
  float correctedYaw   = yaw;     // Giro horizontal

  // ======================================================
  // Aceleraciones corregidas (para visualización)
  // ======================================================
  float accX = a.acceleration.x;
  float accY = a.acceleration.y;
  float accZ = a.acceleration.z;

  // ======================================================
  // Crear JSON con todos los datos
  // ======================================================
  StaticJsonDocument<256> doc;
  doc["pitch"] = correctedPitch;
  doc["roll"]  = correctedRoll;
  doc["yaw"]   = correctedYaw;

  // Acelerómetro en m/s² (valores reales)
  doc["accX"]  = accX;
  doc["accY"]  = accY;
  doc["accZ"]  = accZ;

  doc["temp"]  = temp.temperature;

  String json;
  serializeJson(doc, json);

  // ======================================================
  // Enviar datos al servidor
  // ======================================================
  if (WiFi.status() == WL_CONNECTED) {
    HTTPClient http;
    http.begin(serverUrl);
    http.addHeader("Content-Type", "application/json");
    int code = http.POST(json);
    http.end();
    Serial.printf("Enviado (%d): %s\n", code, json.c_str());
  } else {
    Serial.println("WiFi desconectado");
  }

  delay(50);  // 20 lecturas/seg → fluido y en tiempo real
}
