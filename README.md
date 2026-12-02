# Perón · busto 360 y avatar

Proyecto de Saira y Eko: fotografías de un busto de Perón, reconstrucción fotográfica 3D y una prueba de animación labial sobre el mismo busto.

## Abrir el proyecto

**La opción más sencilla:** descargar el repositorio con **Code → Download ZIP**, extraerlo y abrir `visor/Peron_360_y_avatar.html` con Chrome o Chromium. Ese archivo contiene el visor, el modelo, las fotografías de referencia y el video; funciona sin conexión.

Para trabajar sobre el código editable, desde la carpeta del repositorio:

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Abrir `http://127.0.0.1:8000/web/`. No requiere instalar paquetes ni compilar. El navegador necesita WebGL.

## Qué contiene

| Carpeta | Contenido |
| --- | --- |
| `fotos-originales/` | Las 14 fotografías JPG originales, con su resolución y sus bytes intactos. Se excluyeron dos duplicados de la primera toma. |
| `modelo/` | Modelo fotográfico Gaussian Splat PLY de 52.555 puntos y datos de transformación y orientación. |
| `avatar/` | Video de 8,4 segundos que anima los labios de un render del mismo busto de bronce. |
| `visor/` | Visor completo en un HTML que funciona sin conexión. |
| `web/` | HTML, CSS, JavaScript, bibliotecas y recursos del visor editable. |
| `docs/` | Procedencia, inventario SHA-256 y licencias de las bibliotecas. |

El modelo PLY también está en `web/assets/` para que el visor editable sea autónomo. El video se conserva igualmente en ambas ubicaciones.

## Estado del material

Se comparte la versión del estudio del **3 de noviembre de 2026**, reunida en este repositorio el **1 de diciembre de 2026**. La reconstrucción tiene zonas difusas y cobertura incompleta de la base; no tiene una escala física calibrada y no es una malla cerrada para imprimir.

El avatar es una animación labial de un render del modelo, con cabeza y ojos quietos. La voz es **sintética**; no es una grabación histórica de Perón. La muestra lee un texto breve de prueba que incluye el comienzo de *Don Quijote de la Mancha*. El método de animación tomó como referencia el proyecto [the-other-me](https://github.com/Mar-IA-no/the-other-me).

Las fotos y los modelos originales de trabajo se conservaron. Este repositorio contiene los materiales seleccionados del proyecto y el código del visor, sin historiales de conversación ni configuración de agentes.

## Compartir con CompAII

El repositorio es privado. Para que CompAII pueda acceder:

1. Entrar a **Settings → Collaborators → Add people**.
2. Invitar la cuenta de GitHub que realmente use CompAII para leer repositorios. Si utiliza la cuenta de Nico, invitar esa cuenta.
3. Una vez aceptada la invitación, pasarle el enlace del repositorio.

El enlace por sí solo no otorga acceso. [Instrucciones oficiales de GitHub](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/repository-access-and-collaboration/inviting-collaborators-to-a-personal-repository).

## Bibliotecas

El visor usa Three.js y Spark. Sus avisos de licencia se conservan en `web/vendor/` y `docs/`.
