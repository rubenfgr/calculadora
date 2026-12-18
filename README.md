# Calculadora

Calculadora sencilla hecha como **PWA** (Progressive Web App) con HTML, CSS y JavaScript puro,
sin dependencias ni paso de compilación. Diseño minimalista, funciona sin conexión y se puede
instalar en el móvil o en el escritorio.

## Funciones

- Operaciones básicas: suma, resta, multiplicación y división (cálculo encadenado de izquierda a derecha).
- Porcentaje (`%`), cambio de signo (`±`) y borrar el último dígito (`⌫`).
- Soporte de teclado físico (ver atajos abajo).
- Historial de operaciones: se guarda en el navegador y al pulsar una entrada se recupera su resultado.
- Tema claro / oscuro (por defecto sigue la preferencia del sistema; la elección se recuerda).
- Funciona sin conexión gracias al service worker.
- Instalable como aplicación (“Añadir a pantalla de inicio” / “Instalar aplicación”).

### Atajos de teclado

| Tecla                     | Acción               |
|---------------------------|----------------------|
| `0` – `9`                 | Escribir dígito      |
| `.` o `,`                 | Coma decimal         |
| `+` `-` `*` `/` (`x`)     | Operadores           |
| `Enter` o `=`             | Calcular resultado   |
| `Backspace`               | Borrar último dígito |
| `Escape` o `Supr`         | Borrar todo (C)      |
| `%`                       | Porcentaje           |
| `F9`                      | Cambiar signo (±)    |

## Probar en local

El service worker solo funciona en HTTPS o en `localhost`, así que no basta con abrir el
`index.html` con doble clic. Desde la carpeta del proyecto:

```bash
python3 -m http.server 8000
```

y abre <http://localhost:8000> en el navegador.

## Tests

Los tests del motor de cálculo usan solo Node (sin dependencias):

```bash
node tests/calculator.test.mjs
```

## Publicar en GitHub Pages

1. Crea un repositorio nuevo en GitHub, por ejemplo `calculadora`.
2. Sube el código a la rama `main`:

   ```bash
   git add .
   git commit -m "Calculadora PWA"
   git remote add origin https://github.com/USUARIO/calculadora.git
   git push -u origin main
   ```

3. En el repositorio ve a **Settings → Pages**.
4. En **Build and deployment → Source** elige **Deploy from a branch**.
5. Selecciona la rama **main** y la carpeta **/ (root)** y pulsa **Save**.
6. En uno o dos minutos estará disponible en `https://USUARIO.github.io/calculadora/`.

Todas las rutas del proyecto son relativas (`./...`), por lo que funciona en esa subruta sin
cambios. El archivo `.nojekyll` evita que GitHub Pages procese el sitio con Jekyll.

> **Importante al actualizar:** el service worker guarda la app en caché. Cada vez que cambies
> algún archivo, sube la versión de la caché en `sw.js` (por ejemplo `calc-v1` → `calc-v2`).
> Si no, los usuarios que ya la tengan seguirán viendo la versión antigua.

## Estructura de archivos

```
calculadora/
├── index.html              Estructura de la página
├── manifest.webmanifest    Manifiesto de la PWA (nombre, colores, iconos)
├── sw.js                   Service worker (caché y modo sin conexión)
├── css/
│   └── styles.css          Estilos y temas claro/oscuro
├── js/
│   ├── calculator.js       Motor de cálculo (sin DOM)
│   └── app.js              Interfaz, teclado, historial y tema
├── icons/
│   ├── icon.svg
│   ├── icon-192.png
│   ├── icon-512.png
│   ├── icon-maskable-512.png
│   └── apple-touch-icon.png
├── tests/
│   └── calculator.test.mjs Tests del motor de cálculo
├── .nojekyll
└── README.md
```
