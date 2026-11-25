// frontend/catalogo.js
//
// Carga el catálogo público y administra el pedido de cotización del cliente.

const WHATSAPP_NUMERO = '5215500000000';
const CART_STORAGE_KEY = 'el-guateque-cart';

// ---------------------------------------------------------------
// CATEGORÍAS DE LA LANDING (los botones/chips de "Explora por categoría")
//
// Cada categoría lista sus "fuentes": de qué SECCIÓN del inventario salen
// los productos y, opcionalmente, de qué GRUPOS de esa sección.
// Las claves de sección son las de la tabla "seccion" de la base de datos:
//   globos     -> Globos (clásicos)        (tabla globo)
//   personajes -> Globos de personajes     (tabla producto)
//   arcos      -> Arcos de globo           (tabla producto)
//   batukada   -> Batukada                 (tabla producto)
//   luz        -> Artículos de luz         (tabla producto)
//   cd5        -> CD-5                     (tabla producto)
//
// Ejemplos:
//   { seccion: 'cd5' }                              -> todo CD-5
//   { seccion: 'arcos', grupos: ['Personajes'] }    -> solo los arcos de esa temática
//                                                      (los nombres ignoran mayúsculas y acentos)
//
// TEMÁTICA es especial ("porTematica: true"): no depende de la sección sino
// de la TEMÁTICA que lleve cada producto (Personajes, Eventos, Equipo de
// fútbol...). Muestra todo lo que tenga una temática asignada, sin importar
// si es de CD-5, de Arcos de globo, de Globos de personajes, etc. Al elegirla
// aparecen botones secundarios para ver una sola temática (ej. "Personajes"
// junta todos los personajes de todas las secciones).
// Una categoría con "fuentes: []" todavía no tiene productos asignados
// (muestra el aviso "Muy pronto...").
// ---------------------------------------------------------------
const CATEGORIAS = {
  tematica:  { titulo: 'Temática',  porTematica: true },
  clasicos:  { titulo: 'Clásicos',  fuentes: [{ seccion: 'globos' }] },
  batucadas: { titulo: 'Batucadas', fuentes: [{ seccion: 'batukada' }] },
  luz:       { titulo: 'Con Luz',   fuentes: [{ seccion: 'luz' }] },
  temporada: { titulo: 'Temporada', fuentes: [] }
};

// Secciones cuyos productos se muestran como UNA SOLA tarjeta con un menú
// desplegable (en vez de una tarjeta por producto). Sirve para secciones que van
// a crecer mucho, como CD-5: con decenas de temas, una tarjeta por tema ocuparía
// demasiado espacio. Para que otra sección se comporte igual, solo se agrega
// su clave aquí (ej. ['cd5', 'batukada']).
const SECCIONES_CON_SELECTOR = ['cd5'];

// Orden en que se muestran las secciones cuando NO hay ninguna categoría elegida ("Ver todo")
const ORDEN_SECCIONES = ['globos', 'batukada', 'cd5', 'personajes', 'luz', 'arcos'];

document.addEventListener('DOMContentLoaded', async () => {
  const grid = document.getElementById('product-grid');
  const quoteButton = document.getElementById('floating-quote');
  const cartCount = document.getElementById('cart-count');
  const cartToggle = document.getElementById('cart-toggle');
  const cartPanel = document.getElementById('cart-panel');
  const cartClose = document.getElementById('cart-close');
  const cartItems = document.getElementById('cart-items');
  const cartEmpty = document.getElementById('cart-empty');
  const cartQuote = document.getElementById('cart-quote');
  const imageDialog = document.getElementById('product-image-dialog');
  const largeImage = document.getElementById('product-image-large');
  const imageCaption = document.getElementById('product-image-caption');
  const closeImageButton = document.getElementById('product-image-close');
  if (!grid) return;

  const carrito = cargarCarrito();

  function actualizarCotizacion() {
    const productos = Array.from(carrito, ([id, producto]) => ({ id, ...producto }));
    const cantidad = productos.reduce((total, producto) => total + producto.cantidad, 0);
    const detalle = productos
    .map((producto) => `- ${producto.nombre} (cantidad: ${producto.cantidad})`)
    .join('\n');
    const mensaje = productos.length
    ? `Hola, me gustaría cotizar estos productos:\n${detalle}`
    : 'Hola, me gustaría cotizar un pedido.';

    quoteButton.href = `https://wa.me/${WHATSAPP_NUMERO}?text=${encodeURIComponent(mensaje)}`;
    quoteButton.setAttribute(
      'aria-label',
      cantidad ? `Cotizar pedido con ${cantidad} ${cantidad === 1 ? 'producto' : 'productos'}` : 'Cotizar pedido'
    );
    cartCount.textContent = cantidad;
    cartToggle.setAttribute(
      'aria-label',
      cantidad ? `Ver lista de artículos, ${cantidad} ${cantidad === 1 ? 'producto' : 'productos'}` : 'Ver lista de artículos vacía'
    );
    cartQuote.href = quoteButton.href;
    actualizarControlesCantidad();
    renderizarListaCarrito(productos);
  }

  function actualizarCantidad(id, nombre, cambio) {
    const controlActivo = document.activeElement?.closest('.quantity-control');
    const contextoActivo = controlActivo?.closest('.floating-cart-item') ? 'lista' : 'catalogo';
    const accionActiva = document.activeElement?.dataset.action;
    const producto = carrito.get(id);
    const cantidad = (producto?.cantidad || 0) + cambio;
    if (cantidad <= 0) {
      carrito.delete(id);
    } else {
      carrito.set(id, { nombre, cantidad });
    }
    guardarCarrito(carrito);
    actualizarCotizacion();

    if (controlActivo && accionActiva) {
      const controles = Array.from(document.querySelectorAll('.quantity-control'))
      .filter((control) => control.dataset.productId === id);
      const controlDestino =
      controles.find((control) => Boolean(control.closest('.floating-cart-item')) === (contextoActivo === 'lista')) ||
      controles[0];
      controlDestino?.querySelector(`[data-action="${accionActiva}"]`)?.focus();
    }
  }

  function crearControlCantidad(id, nombre) {
    const control = document.createElement('div');
    control.className = 'quantity-control';
    control.dataset.productId = id;

    const botonMenos = document.createElement('button');
    botonMenos.className = 'quantity-control-button';
    botonMenos.type = 'button';
    botonMenos.dataset.action = 'remove';
    botonMenos.setAttribute('aria-label', `Quitar una unidad de ${nombre}`);
    botonMenos.textContent = '-';
    botonMenos.addEventListener('click', () => actualizarCantidad(id, nombre, -1));

    const cantidad = document.createElement('span');
    cantidad.className = 'quantity-control-value';
    cantidad.textContent = carrito.get(id)?.cantidad || 'Agregar';

    const botonMas = document.createElement('button');
    botonMas.className = 'quantity-control-button';
    botonMas.type = 'button';
    botonMas.dataset.action = 'add';
    botonMas.setAttribute('aria-label', `Agregar ${nombre} al pedido`);
    botonMas.textContent = '+';
    botonMas.addEventListener('click', () => actualizarCantidad(id, nombre, 1));

    control.append(botonMenos, cantidad, botonMas);
    botonMenos.disabled = !carrito.has(id);
    return control;
  }

  function actualizarControlesCantidad() {
    document.querySelectorAll('.quantity-control').forEach((control) => {
      const producto = carrito.get(control.dataset.productId);
      const cantidad = producto?.cantidad || 0;
      const textoCantidad = control.querySelector('.quantity-control-value');
      const botonMenos = control.querySelector('[data-action="remove"]');
      textoCantidad.textContent = cantidad || 'Agregar';
      botonMenos.disabled = cantidad === 0;
      botonMenos.setAttribute(
        'aria-label',
        cantidad ? `Quitar una unidad de ${producto.nombre}` : 'No hay unidades para quitar'
      );
    });
  }

  function renderizarListaCarrito(productos) {
    cartItems.replaceChildren();
    cartEmpty.hidden = productos.length > 0;
    cartQuote.setAttribute('aria-label', productos.length ? 'Cotizar artículos de la lista por WhatsApp' : 'Cotizar pedido por WhatsApp');

    productos.forEach((producto) => {
      const elemento = document.createElement('li');
      elemento.className = 'floating-cart-item';

      const nombre = document.createElement('span');
      nombre.className = 'floating-cart-item-name';
      nombre.textContent = producto.nombre;

      elemento.append(nombre, crearControlCantidad(producto.id, producto.nombre));
      cartItems.appendChild(elemento);
    });
  }

  function alternarListaCarrito(abierta) {
    cartPanel.hidden = !abierta;
    cartToggle.setAttribute('aria-expanded', String(abierta));
    if (abierta) cartClose.focus();
  }

  cartToggle.addEventListener('click', () => alternarListaCarrito(cartPanel.hidden));
  cartClose.addEventListener('click', () => {
    alternarListaCarrito(false);
    cartToggle.focus();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !cartPanel.hidden) {
      alternarListaCarrito(false);
      cartToggle.focus();
    }
  });
  // Cierra la lista al tocar fuera del área flotante (botones + panel).
  // Se usa event.composedPath() en lugar de event.target.closest(...) porque
  // al tocar "+" o "-" dentro de la lista, la lista se vuelve a dibujar y el
  // botón tocado ya no está en la página cuando este listener se ejecuta:
  // closest() no encontraba su contenedor y cerraba la lista por error.
  // composedPath() se calcula al momento del clic, antes de que cambie el DOM.
  const areaFlotante = cartPanel.closest('.floating-actions');
  document.addEventListener('click', (event) => {
    if (!cartPanel.hidden && !event.composedPath().includes(areaFlotante)) {
      alternarListaCarrito(false);
    }
  });

  function ampliarImagen(src, nombre) {
    if (!imageDialog || !largeImage) return;
    largeImage.src = src;
    largeImage.alt = nombre;
    imageCaption.textContent = nombre;
    imageDialog.showModal();
  }

  closeImageButton?.addEventListener('click', () => imageDialog.close());
  imageDialog?.addEventListener('click', (event) => {
    if (event.target === imageDialog) imageDialog.close();
  });

    actualizarCotizacion();

    // ---- Estado del catálogo (se llena al cargar los datos) ----
    let globos = [];            // globos clásicos (tabla globo)
let productosNuevos = [];   // productos de las demás secciones (tabla producto)
let stockPorGlobo = {};     // piezas totales por id_globo, o null si no se pudo consultar
let stockPorProducto = {};  // piezas totales por id_producto, o null si no se pudo consultar
let categoriaActiva = null; // clave de CATEGORIAS, o null = mostrar todo
let tematicaActiva = null;  // id_grupo elegido dentro de Temática, o null = todas las temáticas

// Convierte un globo clásico en el formato que entiende crearTarjeta
function normalizarGlobo(globo) {
  const marca = globo.Marca ? globo.Marca.nombre : '';
  const estilo = globo.Estilo ? globo.Estilo.estilo : '';
  const tamano = globo.Tamano ? globo.Tamano.tamano : '';
  const color = globo.Color ? globo.Color.color : '';
  const nombre = `${marca} ${estilo} ${tamano ? tamano + '"' : ''} ${color}`.replace(/\s+/g, ' ').trim();
  return {
    // El prefijo "g-" evita que el id de un globo choque con el de un producto
    // (ambos empiezan en 1) dentro de la lista de cotización.
    id: `g-${globo.id_globo}`,
    nombre,
    nombreCotizacion: nombre,
    detalle: '',
    foto_url: globo.foto_url,
    stock: stockPorGlobo ? (stockPorGlobo[globo.id_globo] || 0) : null
  };
}

// Convierte un producto de las secciones nuevas (Batukada, CD-5...) al mismo formato.
// mostrarSeccion = true cuando se mezclan secciones (vista Temática): la tarjeta
// aclara de dónde es ("CD-5", "Arcos de globo"), porque dos productos de secciones
// distintas pueden llamarse igual (ej. "Snoopy" en CD-5 y en Arcos).
function normalizarProducto(producto, mostrarSeccion = false) {
  const seccion = producto.Seccion ? producto.Seccion.nombre : '';
  const paquete = producto.piezas_por_paquete > 1 ? `Paquete de ${producto.piezas_por_paquete} piezas` : '';
  return {
    id: `p-${producto.id_producto}`,
    nombre: producto.nombre,
    // En la lista de cotización / WhatsApp se aclara la sección: "CD-5 Snoopy"
    nombreCotizacion: `${seccion} ${producto.nombre}`.trim(),
                          detalle: [mostrarSeccion ? seccion : '', paquete].filter(Boolean).join(' · '),
                          foto_url: producto.foto_url,
                          stock: stockPorProducto ? (stockPorProducto[producto.id_producto] || 0) : null
  };
}

// Arma el bloque de UNA sección que se muestra con menú desplegable (ej. CD-5):
// una sola tarjeta cuyas opciones son todos sus productos, agrupados por temática.
// Regresa null si la sección no tiene productos en este momento.
function construirBloqueSelector(productosSeccion) {
  if (productosSeccion.length === 0) return null;

  const primero = productosSeccion[0];
  const nombreSeccion = primero.Seccion ? primero.Seccion.nombre : 'Productos';

  // Opciones ordenadas por temática (en el orden en que se crearon) y luego alfabéticas
  const opciones = productosSeccion
  .slice()
  .sort((a, b) =>
  (a.Grupo ? a.Grupo.id_grupo : Infinity) - (b.Grupo ? b.Grupo.id_grupo : Infinity) ||
  String(a.nombre).localeCompare(String(b.nombre), 'es', { sensitivity: 'base' }))
  .map((p) => ({ ...normalizarProducto(p), tematica: p.Grupo ? p.Grupo.nombre : 'Otros' }));

  // Si hay una sola temática elegida (filtro de Temática), se aclara en el título
  const tematicas = new Set(opciones.map((o) => o.tematica));
  const titulo = tematicaActiva !== null && tematicas.size === 1
  ? `${nombreSeccion} · ${Array.from(tematicas)[0]}`
  : nombreSeccion;

  return {
    titulo,
    selector: {
      titulo: nombreSeccion,
      detalle: primero.piezas_por_paquete > 1 ? `Paquete de ${primero.piezas_por_paquete} piezas` : '',
      opciones
    }
  };
}

// Dibuja las tarjetas según la categoría elegida (o todo si no hay ninguna)
function renderizarCatalogo() {
  const categoria = categoriaActiva ? CATEGORIAS[categoriaActiva] : null;
  // Cada bloque es un título + su grilla de tarjetas
  const bloques = [];

  if (categoria?.porTematica) {
    // TEMÁTICA: todo producto con temática asignada, de cualquier sección,
    // agrupado por temática (Personajes, Eventos, Equipo de fútbol...).
    const conTematica = productosNuevos.filter((p) =>
    p.Grupo && (tematicaActiva === null || p.Grupo.id_grupo === tematicaActiva));
    const porSeccion = (p) => {
      const posicion = ORDEN_SECCIONES.indexOf(p.Seccion?.clave);
      return posicion === -1 ? ORDEN_SECCIONES.length : posicion;
    };
    // Las secciones con menú desplegable (CD-5) van primero, cada una como UNA tarjeta
    // con todas sus temáticas (o solo la temática elegida en los botones secundarios).
    SECCIONES_CON_SELECTOR.forEach((clave) => {
      const bloqueSelector = construirBloqueSelector(
        conTematica.filter((p) => p.Seccion?.clave === clave));
      if (bloqueSelector) bloques.push(bloqueSelector);
    });

      // El resto de las secciones (arcos, globos de personajes...) se agrupa por temática
      const restoConTematica = conTematica.filter((p) => !SECCIONES_CON_SELECTOR.includes(p.Seccion?.clave));
      agruparPorTematica(restoConTematica).forEach((bloque) => {
        // Dentro de cada temática: primero por sección y luego en orden alfabético
        const ordenados = bloque.productos.sort((a, b) =>
        porSeccion(a) - porSeccion(b) ||
        String(a.nombre).localeCompare(String(b.nombre), 'es', { sensitivity: 'base' }));
        bloques.push({ titulo: bloque.titulo, items: ordenados.map((p) => normalizarProducto(p, true)) });
      });
  }

  // Sin categoría elegida ("Ver todo") se muestran todas las secciones completas
  const fuentes = categoria
  ? (categoria.fuentes || [])
  : ORDEN_SECCIONES.map((seccion) => ({ seccion }));

  fuentes.forEach((fuente) => {
    if (fuente.seccion === 'globos') {
      agruparPorMarca(globos).forEach(({ nombre, productos: globosMarca }) => {
        bloques.push({ titulo: nombre, items: globosMarca.map(normalizarGlobo) });
      });
      return;
    }

    // Productos de la sección y, si la fuente lo pide, solo de ciertos grupos
    const productosFuente = productosNuevos.filter((producto) => {
      if (producto.Seccion?.clave !== fuente.seccion) return false;
      if (!fuente.grupos) return true;
      const nombreGrupo = normalizarNombreMarca(producto.Grupo?.nombre || '');
      return fuente.grupos.some((grupo) => normalizarNombreMarca(grupo) === nombreGrupo);
    });

    // Sección con menú desplegable (CD-5): una sola tarjeta con todos sus productos
    if (SECCIONES_CON_SELECTOR.includes(fuente.seccion)) {
      const bloqueSelector = construirBloqueSelector(productosFuente);
      if (bloqueSelector) bloques.push(bloqueSelector);
      return;
    }

    agruparProductos(productosFuente).forEach((bloque) => {
      bloques.push({ titulo: bloque.titulo, items: bloque.productos.map(normalizarProducto) });
    });
  });

  grid.replaceChildren();
  if (bloques.length === 0) {
    const aviso = document.createElement('p');
    aviso.className = 'product-grid-loading';
    aviso.textContent = categoria
    ? `Muy pronto agregaremos productos en ${categoria.titulo}.`
    : 'Muy pronto agregaremos productos aquí.';
    grid.appendChild(aviso);
    return;
  }

  bloques.forEach(({ titulo, items, selector }) => {
    const seccion = document.createElement('section');
    seccion.className = 'product-brand-section';

    const tituloSeccion = document.createElement('h4');
    tituloSeccion.className = 'product-brand-title';
    tituloSeccion.textContent = titulo;

    const grilla = document.createElement('div');
    grilla.className = 'brand-product-grid';
    if (selector) {
      grilla.appendChild(crearTarjetaConSelector(selector, crearControlCantidad, ampliarImagen));
    } else {
      items.forEach((item) => grilla.appendChild(crearTarjeta(item, crearControlCantidad, ampliarImagen)));
    }

    seccion.append(tituloSeccion, grilla);
    grid.appendChild(seccion);
  });
}

// Marca el chip activo y vuelve a dibujar el catálogo.
// clave = null muestra todo ("Ver todo").
function seleccionarCategoria(clave) {
  categoriaActiva = clave && CATEGORIAS[clave] ? clave : null;
  tematicaActiva = null; // al cambiar de categoría se vuelve a "todas las temáticas"
  document.querySelectorAll('.chip[data-categoria]').forEach((chip) => {
    const activo = chip.dataset.categoria === categoriaActiva;
    chip.classList.toggle('active', activo);
    chip.setAttribute('aria-pressed', String(activo));
  });
  renderizarSubcategorias();
  renderizarCatalogo();
}

// Botones secundarios de Temática: "Todas" + una por cada temática que tenga productos.
// Solo se ven cuando Temática está activa. El contenedor (#subcategorias) está en index.html.
function renderizarSubcategorias() {
  const contenedor = document.getElementById('subcategorias');
  if (!contenedor) return;

  contenedor.replaceChildren();
  const visible = !!CATEGORIAS[categoriaActiva]?.porTematica;
  contenedor.hidden = !visible;
  if (!visible) return;

  // Temáticas que de verdad tienen productos, en el orden en que se crearon
  const tematicas = new Map();
  productosNuevos.forEach((p) => {
    if (p.Grupo) tematicas.set(p.Grupo.id_grupo, p.Grupo.nombre);
  });
    const opciones = [{ id: null, nombre: 'Todas' }]
    .concat(Array.from(tematicas, ([id, nombre]) => ({ id, nombre })).sort((a, b) => a.id - b.id));

    opciones.forEach((opcion) => {
      const boton = document.createElement('button');
      boton.type = 'button';
      boton.className = 'chip chip-sub';
      boton.textContent = opcion.nombre;
      const activo = opcion.id === tematicaActiva;
      boton.classList.toggle('active', activo);
      boton.setAttribute('aria-pressed', String(activo));
      boton.addEventListener('click', () => {
        // Tocar de nuevo la temática activa regresa a "Todas"
        tematicaActiva = opcion.id !== null && tematicaActiva === opcion.id ? null : opcion.id;
        renderizarSubcategorias();
        renderizarCatalogo();
      });
      contenedor.appendChild(boton);
    });
}

// Botones de categoría (chips) y enlaces con data-categoria (ej. "Temáticas" del menú)
document.querySelectorAll('[data-categoria]').forEach((elemento) => {
  elemento.addEventListener('click', () => {
    const clave = elemento.dataset.categoria;
    // Un chip activo que se vuelve a tocar quita el filtro; los enlaces del menú solo lo activan.
    const esChip = elemento.classList.contains('chip');
    seleccionarCategoria(esChip && categoriaActiva === clave ? null : clave);
  });
});

// "Ver todo" quita el filtro
document.getElementById('ver-todo')?.addEventListener('click', (event) => {
  event.preventDefault();
  seleccionarCategoria(null);
});

// Suma el stock por producto a partir de las filas del inventario (una por ubicación)
function sumarStock(filas, campoId, campoStock) {
  const total = {};
  filas.forEach((fila) => {
    // parseFloat porque Postgres puede regresar los números como texto (ej. "12.00")
    const existencia = parseFloat(fila[campoStock]);
    if (!Number.isFinite(existencia)) return;
    total[fila[campoId]] = (total[fila[campoId]] || 0) + existencia;
  });
  return total;
}

// Lee una respuesta opcional: si falla, se avisa en consola y se sigue sin esos datos
async function leerOpcional(resultado, nombre) {
  if (resultado.status === 'rejected') {
    console.error(`No se pudo cargar ${nombre}:`, resultado.reason);
    return null;
  }
  if (!resultado.value.ok) {
    console.error(`${nombre} respondió con error HTTP ${resultado.value.status}`);
    return null;
  }
  try {
    const datos = await resultado.value.json();
    if (!Array.isArray(datos)) throw new Error('formato inesperado');
    return datos;
  } catch (err) {
    console.error(`No se pudo interpretar ${nombre}:`, err);
    return null;
  }
}

try {
  const [resGlobos, resInventario, resProductos, resInventarioProductos] = await Promise.allSettled([
    fetch('/api/v1/globo'),
                                                                                                    fetch('/api/v1/inventario'),
                                                                                                    fetch('/api/v1/producto'),
                                                                                                    fetch('/api/v1/inventario-producto')
  ]);

  // Los globos clásicos son obligatorios: sin ellos se muestra el error
  if (resGlobos.status === 'rejected') {
    throw new Error(`No se pudo conectar con el catálogo: ${resGlobos.reason.message}`);
  }
  if (!resGlobos.value.ok) {
    throw new Error(`El catálogo respondió con error HTTP ${resGlobos.value.status}`);
  }
  globos = await resGlobos.value.json();
  if (!Array.isArray(globos)) {
    throw new Error('La respuesta del catálogo no tiene el formato esperado');
  }

  // Lo demás es opcional: si falla, se muestran los productos sin ese dato
  const filasInventario = await leerOpcional(resInventario, 'el inventario');
  stockPorGlobo = filasInventario ? sumarStock(filasInventario, 'id_globo', 'stock') : null;

  productosNuevos = (await leerOpcional(resProductos, 'los productos de las secciones')) || [];

  const filasInventarioProductos = await leerOpcional(resInventarioProductos, 'el inventario de las secciones');
  stockPorProducto = filasInventarioProductos
  ? sumarStock(filasInventarioProductos, 'id_producto', 'piezas')
  : null;

  renderizarSubcategorias(); // por si Temática ya estaba elegida antes de terminar la carga
  renderizarCatalogo();
} catch (err) {
  console.error('Error al cargar el catálogo:', err);
  const mensajeError = document.createElement('p');
  mensajeError.className = 'product-grid-loading';
  mensajeError.textContent = `No se pudo cargar el catálogo. ${err.message}`;
  grid.replaceChildren(mensajeError);
}
});

function cargarCarrito() {
  try {
    const guardado = JSON.parse(localStorage.getItem(CART_STORAGE_KEY) || '[]');
    if (!Array.isArray(guardado)) throw new Error('El formato del carrito guardado no es válido');

    return new Map(
      guardado
      .filter((producto) =>
      producto &&
      typeof producto.id === 'string' &&
      typeof producto.nombre === 'string' &&
      Number.isInteger(producto.cantidad) &&
      producto.cantidad > 0
      )
      // Los carritos guardados antes de las secciones nuevas usaban solo el número
      // del globo ("7"); se convierten a "g-7" para no confundirlos con productos.
      .map((producto) => [
        /^\d+$/.test(producto.id) ? `g-${producto.id}` : producto.id,
           { nombre: producto.nombre, cantidad: producto.cantidad }
      ])
    );
  } catch (err) {
    console.error('No se pudo recuperar el carrito guardado:', err);
    return new Map();
  }
}

function guardarCarrito(carrito) {
  try {
    localStorage.setItem(
      CART_STORAGE_KEY,
      JSON.stringify(Array.from(carrito, ([id, producto]) => ({ id, ...producto })))
    );
  } catch (err) {
    console.error('No se pudo guardar el carrito:', err);
  }
}

function agruparPorMarca(productos) {
  const marcas = new Map();

  productos.forEach((producto) => {
    const nombreMarca = producto.Marca?.nombre || 'Otras marcas';
    const claveMarca = esQKing(nombreMarca)
    ? 'qking'
    : normalizarNombreMarca(nombreMarca).replace(/[’‘`´]/g, "'").replace(/\s+/g, ' ');
    if (!marcas.has(claveMarca)) marcas.set(claveMarca, { nombre: nombreMarca, productos: [] });
    marcas.get(claveMarca).productos.push(producto);
  });

  return Array.from(marcas.values(), ({ nombre, productos: productosMarca }) => ({
    nombre,
    productos: productosMarca.sort(compararProductosPorTamano)
  })).sort((marcaA, marcaB) => {
    const prioridadQKing = Number(!esQKing(marcaA.nombre)) - Number(!esQKing(marcaB.nombre));
    return prioridadQKing || marcaA.nombre.localeCompare(marcaB.nombre, 'es', { sensitivity: 'base' });
  });
}

// Agrupa productos de CUALQUIER sección por su temática (Personajes, Eventos...).
// Cada bloque lleva como título el nombre de la temática. Las temáticas salen en el
// orden en que se crearon.
function agruparPorTematica(productos) {
  const tematicas = new Map();
  productos.forEach((producto) => {
    const { id_grupo: id, nombre } = producto.Grupo;
    if (!tematicas.has(id)) tematicas.set(id, { id, titulo: nombre, productos: [] });
    tematicas.get(id).productos.push(producto);
  });
  return Array.from(tematicas.values()).sort((a, b) => a.id - b.id);
}

// Agrupa los productos de UNA sección por su grupo. Ejemplo CD-5:
//   "CD-5 · Personajes", "CD-5 · Eventos", "CD-5 · Equipo de fútbol".
// Una sección sin grupos (Batukada) queda como un solo bloque con su nombre.
function agruparProductos(productos) {
  const grupos = new Map();

  productos.forEach((producto) => {
    const idGrupo = producto.Grupo ? producto.Grupo.id_grupo : 0;
    if (!grupos.has(idGrupo)) {
      const seccion = producto.Seccion ? producto.Seccion.nombre : 'Otros';
      grupos.set(idGrupo, {
        idGrupo,
        titulo: producto.Grupo ? `${seccion} · ${producto.Grupo.nombre}` : seccion,
        productos: []
      });
    }
    grupos.get(idGrupo).productos.push(producto);
  });

  // Los grupos salen en el orden en que se crearon (Personajes, Eventos, Equipo de fútbol);
  // dentro de cada grupo, los productos van en orden alfabético.
  return Array.from(grupos.values())
  .sort((a, b) => a.idGrupo - b.idGrupo)
  .map((grupo) => ({
    ...grupo,
    productos: grupo.productos.sort((a, b) =>
    String(a.nombre).localeCompare(String(b.nombre), 'es', { sensitivity: 'base' }))
  }));
}

function compararProductosPorTamano(productoA, productoB) {
  const tamanoA = Number(productoA.Tamano?.tamano);
  const tamanoB = Number(productoB.Tamano?.tamano);
  const tieneTamanoA = Number.isFinite(tamanoA);
  const tieneTamanoB = Number.isFinite(tamanoB);

  if (tieneTamanoA !== tieneTamanoB) return tieneTamanoA ? -1 : 1;
  if (tieneTamanoA && tamanoA !== tamanoB) return tamanoA - tamanoB;

  const estiloA = productoA.Estilo?.estilo || '';
  const estiloB = productoB.Estilo?.estilo || '';
  const porEstilo = estiloA.localeCompare(estiloB, 'es', { sensitivity: 'base' });
  if (porEstilo) return porEstilo;

  const colorA = productoA.Color?.color || '';
  const colorB = productoB.Color?.color || '';
  return colorA.localeCompare(colorB, 'es', { sensitivity: 'base' });
}

function esQKing(nombreMarca) {
  return normalizarNombreMarca(nombreMarca)
  .replace(/['’\s]/g, '') === 'qking';
}

function normalizarNombreMarca(nombreMarca) {
  return nombreMarca
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLowerCase()
  .trim();
}

/**
 * Crea el recuadro de la imagen de una tarjeta: la foto (con botón para ampliarla)
 * o un globo de relleno si no tiene foto, y la insignia "Agotado" si no hay existencias.
 * @param {object} item - { nombre, nombreCotizacion, foto_url, stock }
 */
function crearContenedorImagen(item, ampliarImagen) {
  const { nombre, nombreCotizacion, foto_url: fotoUrl, stock } = item;
  const agotado = stock !== null && stock !== undefined && stock <= 0;

  const contenedorImagen = document.createElement('div');
  contenedorImagen.className = 'product-tile-image';
  if (fotoUrl) {
    const botonImagen = document.createElement('button');
    botonImagen.className = 'product-image-trigger';
    botonImagen.type = 'button';
    botonImagen.setAttribute('aria-label', `Ampliar foto de ${nombre}`);

    const imagen = document.createElement('img');
    imagen.src = fotoUrl;
    imagen.alt = nombre;
    imagen.loading = 'lazy';
    botonImagen.appendChild(imagen);
    const indicadorZoom = document.createElement('span');
    indicadorZoom.className = 'product-image-zoom';
    indicadorZoom.setAttribute('aria-hidden', 'true');
    indicadorZoom.innerHTML = `
    <svg viewBox="0 0 24 24" focusable="false">
    <circle cx="10.8" cy="10.8" r="6.8" />
    <path d="m16 16 5 5M10.8 7.8v6M7.8 10.8h6" />
    </svg>
    `;
    botonImagen.appendChild(indicadorZoom);
    botonImagen.addEventListener('click', () => ampliarImagen(fotoUrl, nombreCotizacion || nombre));
    contenedorImagen.appendChild(botonImagen);
  } else {
    const placeholder = document.createElement('div');
    placeholder.className = 'product-tile-placeholder';
    placeholder.setAttribute('aria-hidden', 'true');
    placeholder.textContent = '🎈';
    contenedorImagen.appendChild(placeholder);
  }

  if (agotado) {
    const insignia = document.createElement('span');
    insignia.className = 'product-tile-badge';
    insignia.textContent = 'Agotado';
    contenedorImagen.appendChild(insignia);
  }

  return contenedorImagen;
}

/**
 * Crea una tarjeta y conecta sus acciones de agregar al pedido y ampliar foto.
 * @param {object} item - Producto ya normalizado (ver normalizarGlobo / normalizarProducto):
 *   { id, nombre, nombreCotizacion, detalle, foto_url, stock }
 *   stock = existencias sumadas, o null si no se pudo consultar el inventario.
 */
function crearTarjeta(item, crearControlCantidad, ampliarImagen) {
  const { nombre, nombreCotizacion, stock } = item;
  const agotado = stock !== null && stock <= 0;

  const tarjeta = document.createElement('article');
  tarjeta.className = agotado ? 'product-tile product-tile-agotado' : 'product-tile';

  const contenedorImagen = crearContenedorImagen(item, ampliarImagen);

  const cuerpo = document.createElement('div');
  cuerpo.className = 'product-tile-body';

  const nombreProducto = document.createElement('span');
  nombreProducto.className = 'product-tile-name';
  nombreProducto.textContent = nombre;

  const controlCantidad = crearControlCantidad(item.id, nombreCotizacion);

  // Línea pequeña bajo el nombre (ej. "Paquete de 5 piezas"), solo si el producto la tiene
  cuerpo.append(nombreProducto);
  if (item.detalle) {
    const detalle = document.createElement('span');
    detalle.className = 'product-tile-detail';
    detalle.textContent = item.detalle;
    cuerpo.append(detalle);
  }
  cuerpo.append(controlCantidad);
  tarjeta.append(contenedorImagen, cuerpo);
  return tarjeta;
}

/**
 * Crea UNA tarjeta con un menú desplegable para elegir entre muchos productos
 * (ej. los temas de CD-5). Al elegir una opción, la tarjeta cambia su foto, su
 * nombre y su insignia "Agotado", y muestra los botones para agregar ESA opción
 * a la lista de cotización. Así CD-5 puede crecer sin llenar la pantalla.
 * @param {object} config - { titulo, detalle, opciones }
 *   opciones = lista de items normalizados (ver crearTarjeta) con "tematica" (texto)
 */
function crearTarjetaConSelector(config, crearControlCantidad, ampliarImagen) {
  const { titulo, detalle, opciones } = config;

  const tarjeta = document.createElement('article');
  tarjeta.className = 'product-tile';

  // Sin opción elegida: globo de relleno
  let contenedorImagen = crearContenedorImagen({ nombre: titulo, foto_url: null, stock: null }, ampliarImagen);

  const cuerpo = document.createElement('div');
  cuerpo.className = 'product-tile-body';

  const nombreProducto = document.createElement('span');
  nombreProducto.className = 'product-tile-name';
  nombreProducto.textContent = titulo;
  cuerpo.append(nombreProducto);

  if (detalle) {
    const detalleTexto = document.createElement('span');
    detalleTexto.className = 'product-tile-detail';
    detalleTexto.textContent = detalle;
    cuerpo.append(detalleTexto);
  }

  // Menú desplegable. Si hay varias temáticas, las opciones salen agrupadas por temática.
  const menu = document.createElement('select');
  menu.className = 'product-tile-select';
  menu.setAttribute('aria-label', `Elige una opción de ${titulo}`);

  const opcionVacia = document.createElement('option');
  opcionVacia.value = '';
  opcionVacia.textContent = `Elige una opción de ${titulo}`;
  menu.appendChild(opcionVacia);

  const tematicas = Array.from(new Set(opciones.map((o) => o.tematica)));
  tematicas.forEach((tematica) => {
    const contenedorOpciones = tematicas.length > 1 ? document.createElement('optgroup') : menu;
    if (tematicas.length > 1) contenedorOpciones.label = tematica;
    opciones.filter((o) => o.tematica === tematica).forEach((opcion) => {
      const elemento = document.createElement('option');
      elemento.value = opcion.id;
      const agotada = opcion.stock !== null && opcion.stock <= 0;
      elemento.textContent = agotada ? `${opcion.nombre} (agotado)` : opcion.nombre;
      contenedorOpciones.appendChild(elemento);
    });
    if (tematicas.length > 1) menu.appendChild(contenedorOpciones);
  });
    cuerpo.append(menu);

    // Zona de los botones de cantidad: cambia según la opción elegida
    const zonaControl = document.createElement('div');
    zonaControl.className = 'product-tile-control';

    function pintarBotonDeshabilitado() {
      const boton = document.createElement('button');
      boton.type = 'button';
      boton.className = 'product-tile-cta';
      boton.disabled = true;
      boton.textContent = 'Elige una opción';
      zonaControl.replaceChildren(boton);
    }
    pintarBotonDeshabilitado();
    cuerpo.append(zonaControl);

    menu.addEventListener('change', () => {
      const opcion = opciones.find((o) => o.id === menu.value);

      // Foto e insignia de la opción elegida (o el globo de relleno si se quita la elección)
      const nuevaImagen = opcion
      ? crearContenedorImagen(opcion, ampliarImagen)
      : crearContenedorImagen({ nombre: titulo, foto_url: null, stock: null }, ampliarImagen);
      tarjeta.replaceChild(nuevaImagen, contenedorImagen);
      contenedorImagen = nuevaImagen;

      const agotado = Boolean(opcion) && opcion.stock !== null && opcion.stock <= 0;
      tarjeta.classList.toggle('product-tile-agotado', agotado);
      nombreProducto.textContent = opcion ? opcion.nombreCotizacion : titulo;

      if (opcion) {
        zonaControl.replaceChildren(crearControlCantidad(opcion.id, opcion.nombreCotizacion));
      } else {
        pintarBotonDeshabilitado();
      }
    });

    tarjeta.append(contenedorImagen, cuerpo);
    return tarjeta;
}
