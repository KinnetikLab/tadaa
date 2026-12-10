# TADAA! · App nativa (iOS y Android)

App en React Native con Expo, conectada a la plataforma real (`https://tadaa.1wp.site`). No carga el sitio web: cada pantalla es nativa y consume la API `/api/v2`.

## Qué hace

- **Inicio**: tu próximo plan con acceso directo al QR, Now! abierto, populares y categorías.
- **Cartelera**: búsqueda, categorías y eventos agrupados por día.
- **Evento**: zonas y precios, mapa de asientos, extras (combos y merch), Golden Ticket, favoritos, compartir y compra.
- **Pago**: Clip en una hoja segura del sistema que regresa a la app (`tadaa://pago`); en modo de pruebas usa el simulador interno del servidor.
- **Wallet y pase**: boletos con QR firmado que se renueva cada minuto, brillo al máximo mientras se muestra, extras incluidos y pases provisionales.
- **Golden Ticket**: revelación del premio.
- **Now!**: inscripción, cuenta regresiva y compra cuando abre.
- **Cuenta**: foto de perfil, nivel y badges, membresía (convenio, pagada o regalo) con historial de pagos, datos (bloqueados por convenio), intereses, privacidad, notificaciones y eliminación de cuenta.
- **Avisos y push**: los avisos del servidor llegan como notificación push y abren la pantalla correcta.
- **App de staff**: escáner de QR con la cámara, linterna y búsqueda por folio o nombre.

## Sesión

La app no usa cookies: al entrar manda `x-tadaa-client: app`, el servidor devuelve un token que se guarda en el llavero del teléfono (SecureStore) y viaja como `Authorization: Bearer`. Los cambios llevan además el token CSRF.

## Desarrollo

```bash
npm install
cp .env.example .env      # apunta a la plataforma
npx expo start            # Expo Go o development build
```

## Builds y envío a las tiendas (EAS)

```bash
npx eas-cli login                       # cuenta kinnetik-dev
npm run build:preview                   # APK e IPA internos para probar
npm run build:prod                      # builds de tienda (la versión de compilación sube sola)
npm run submit:ios                      # sube el último build a App Store Connect / TestFlight
npm run submit:android                  # sube el último build a Google Play (pista interna, borrador)
```

Identificador en ambas tiendas: `com.tadaa.app`.
