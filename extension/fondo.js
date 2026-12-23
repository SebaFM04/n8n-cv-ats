// Al tocar el ícono (o "Usar este texto para mi CV" en el menú del botón derecho) abre el panel y lee la oferta de esa pestaña.
// El permiso para leer (activeTab) lo da ese clic y vale solo para esa pestaña.
const api = globalThis.browser || globalThis.chrome;
let ultima = null; // la última lectura, por si el panel termina de abrirse después

if (api.sidePanel) api.sidePanel.setPanelBehavior({ openPanelOnActionClick: false }); // si no, el navegador no da permiso para leer la pestaña

// Va primero y sin esperar nada antes: el navegador solo deja abrir el panel como respuesta directa a un clic
function abrirPanel(tab) {
  const abierto = api.sidePanel ? api.sidePanel.open({ windowId: tab.windowId }) : api.sidebarAction ? api.sidebarAction.open() : null;
  if (abierto) return abierto.catch(() => enPestana());
  return enPestana();
}
// Navegadores sin panel lateral: el mismo panel en una pestaña
async function enPestana() {
  const url = api.runtime.getURL('panel.html');
  const [ya] = api.runtime.getContexts ? await api.runtime.getContexts({ contextTypes: ['TAB'], documentUrls: [url] }) : [];
  if (ya) await api.tabs.update(ya.tabId, { active: true }); else await api.tabs.create({ url });
}

async function leer(tab, info) {
  let r;
  try {
    const [x] = await api.scripting.executeScript({ target: { tabId: tab.id }, files: ['extraer.js'] });
    r = x.result || { ok: false, motivo: 'pagina' };
  } catch { r = { ok: false, motivo: 'pagina' }; } // páginas del navegador, tiendas de extensiones, PDF
  // Texto seleccionado dentro de un formulario embebido de otro sitio: ahí no se puede leer, pero el menú trae la selección
  const elegido = String((info && info.selectionText) || '').trim();
  if (elegido.length >= 80 && r.modo !== 'seleccion') {
    const marco = info.frameUrl && info.frameUrl !== info.pageUrl ? [{ t: 'iframe', u: info.frameUrl.split(/[?#]/)[0], p: 0 }] : [];
    r = { puesto: '', empresa: '', ...(r.ok ? r : {}), ok: true, modo: 'seleccion', url: r.url || String(info.pageUrl || '').split(/[?#]/)[0], texto: elegido.slice(0, 15000),
      senales: [...marco, ...(r.senales || [])].slice(0, 100), revisar: false };
  }
  ultima = { ...r, n: Date.now() };
  api.runtime.sendMessage({ tipo: 'lectura', lectura: ultima }).catch(() => {}); // el panel puede no estar listo: después la pide
}

async function usar(tab, info) {
  const abriendo = abrirPanel(tab);
  await leer(tab, info);
  await abriendo;
}
api.action.onClicked.addListener(tab => usar(tab));
api.contextMenus.onClicked.addListener((info, tab) => { if (tab) usar(tab, info); });
api.runtime.onInstalled.addListener(() => api.contextMenus.create({ id: 'usar-texto', title: 'Usar este texto para mi CV', contexts: ['selection'] }));
api.runtime.onMessage.addListener((m, quien, responder) => { if (m && m.tipo === 'ultima') responder(ultima); });
api.runtime.onConnect.addListener(puerto => puerto.onDisconnect.addListener(actualizarse));

// Chrome, Edge, Brave y Opera cargan la carpeta del programa, que se actualiza al abrir iniciar_n8n.bat, pero no se enteran de que cambió.
// Al cerrar el panel se compara la versión en uso con la del disco y, si hay una más nueva, la extensión se recarga. Con el panel abierto
// no, porque recargar lo cierra. Firefox no usa esto: se actualiza con update_url.
async function actualizarse() {
  await new Promise(r => setTimeout(r, 500)); // el panel termina de cerrarse
  try {
    const enDisco = (await (await fetch(api.runtime.getURL('manifest.json'), { cache: 'no-store' })).json()).version;
    const abiertos = await api.runtime.getContexts({ documentUrls: [api.runtime.getURL('panel.html')] });
    if (!abiertos.length && esMenor(api.runtime.getManifest().version, enDisco)) api.runtime.reload();
  } catch { /* archivos a medio copiar: se vuelve a mirar la próxima vez */ }
}
const esMenor = (a, b) => {
  const [x, y] = [a, b].map(v => v.split('.').map(Number));
  const i = [0, 1, 2].find(n => (x[n] || 0) !== (y[n] || 0));
  return i !== undefined && (x[i] || 0) < (y[i] || 0);
};
