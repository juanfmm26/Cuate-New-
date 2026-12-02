# Cuate — ventas y análisis del mes

Página con contraseña con dos pestañas:

- **Ventas 2026**: el mismo dashboard de ventas de la página anterior (venta real, pedidos, ticket, canales, cobros y divisas, brecha cambiaria, última semana, propinas, alertas).
- **Análisis del mes** (noviembre 2026): estado de resultados, márgenes, costo primo, punto de equilibrio, gasto por categoría, canales, deudas y glosario de términos.

Los datos van **cifrados** en `data.enc.json` (AES-GCM, clave derivada con PBKDF2). Sin la contraseña no se pueden leer, aunque el repositorio sea público. No hay datos sin cifrar ni Excel en este repositorio.

## Archivos de la página
- `index.html`, `app.js`, `tabs.css`: contraseña, descifrado, carga y pestañas.
- `panel.html`, `main.js`, `charts.js`, `calcs.js`: pestaña de ventas.
- `mes.html`, `mes.js`: pestaña del análisis del mes.
- `dash-shim.js`: motor mínimo que reemplaza al del dashboard de Claude.
- `theme.css`, `ui.css`, `ui.js`, `d3.min.js`: estilos, secciones desplegables, tema oscuro y gráficos.

## Actualizar
Desde `pipeline/`, con el Excel de cuadres y, en `pipeline/out/`, los CSV del mes (`gastos_mes.csv`, `ajustes_mes.csv`, `deudas_mes.csv`):

```bash
pip install pandas openpyxl cryptography
CUATE_PW='<contraseña>' ./actualizar.sh /ruta/cuate_ventas.xlsx ..
git add -A && git commit -m "Datos al <fecha>" && git push
```

Las etiquetas de periodos del panel de ventas («ene–nov», «sep–nov») y el mes del análisis están escritos en `pipeline/panel_src.html`, `pipeline/calcs.js` y `pipeline/nov_src.html`: al cerrar un mes nuevo hay que moverlos.
