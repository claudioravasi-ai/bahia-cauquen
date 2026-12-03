/* =========================================================
   Gestor de ventanas, arranque y lo que es de toda la app
   (bienvenida, avisos, SOS, tema).

   La navegación es una PILA de ventanas, como en ASHA:
     abrir('visitas')       apila una ventana a la derecha
     volverA(i)             vuelve a la ventana i (cierra las de la derecha)
     cerrarVentana()        cierra la última (también el Atrás del celular)
   Cada ventana se declara en R: { titulo, sub, icon, color, ancha, render(param) }.

   Las ventanas de atrás quedan como LOMOS en el lateral izquierdo: se ve de
   qué son y se vuelve tocándolos. Además, toda ventana apilada tiene una
   flecha "Volver" en su cabecera, y en el celular se puede volver con un
   deslizamiento desde el borde izquierdo.
   ========================================================= */
const PILA = [];
/* Volver a "Tu cuenta" al cerrar lo que se abrió desde ahí (ver más abajo, junto a volverALaPizarra). */
const Cuenta = {
  volver:false, enSub:false,
  VENTANAS:new Set(['abrir', 'abrir-manual', 'abrir-ayuda']),
  HOJAS:new Set(['mis-datos', 'cambiar-clave', 'cambiar-email']),
};
let ventanaNueva = false;

/* La profundidad de la pila se refleja en el historial del navegador para que
   el botón Atrás del celular cierre la última ventana en vez de salir de la
   app. Se sincroniza siempre contra PILA.length: nunca se confía en que el
   estado del historial exista (en la PWA puede venir vacío). */
function sincronizarHistorial(){
  const n = PILA.length;
  const actual = (history.state && history.state.n) || 0;
  if (actual === n) return;
  if (actual === 0) history.replaceState({ n }, '');
  else if (n > actual) for (let i = actual; i < n; i++) history.pushState({ n:i + 1 }, '');
}

/* =========================================================
   LA GARITA VE SOLO LO SUYO
   La cuenta de la garita no es un vecino ni la Administración: tiene su
   propia lista de ventanas. Lo que no está acá (expensas, contabilidad,
   votaciones, mensajes entre vecinos, los datos de un lote…)
   no se abre desde la garita, ni por un enlace ni por un aviso.
   Y antes de trabajar, cada turno se anota: hasta que no dice quiénes
   están de guardia, la única ventana es la de abrir el turno.
   ========================================================= */
/* El vecino se comunica con la garita por mensaje privado o por peticiones.
   (El chat vecinal, que la garita ya no veía desde el 26-09, se sacó de la
   app el 29-09-2026.) */
const VENTANAS_GARITA = new Set(['garita', 'bitacora', 'turnos', 'peticiones', 'privado', 'vecinos', 'pizarron',
  'obras', 'proveedores', 'agenda', 'emergencias', 'cruceros', 'vuelos', 'recoleccion', 'mensajeria', 'ushuaia', 'documentos', 'sismos', 'frecuentes', 'alertas', 'municipio', 'legal', 'ayuda', 'manual',
  /* "Estoy bien": la garita ve solo a los vecinos que la eligieron como contacto (27-09). */
  'estoy-bien', 'salidas',
  /* 13-10: el mapa del barrio en pantalla completa (el botón "Grande" no abría) */
  'mapa',
  /* 14-10: el personal de mantenimiento del barrio (js/mantenimiento.js) */
  'mantenimiento',
  /* 15-10: la bitácora de mantenimiento, aparte de la de la garita (js/mant-vivo.js) */
  'mant-bitacora',
  /* 03-11: lo que los vecinos le agradecen a quien trabaja (js/gracias.js) */
  'gracias']);
/* El hotel ve solo lo suyo y lo público de la ciudad (ver js/v-hotel.js).
   Emergencias (la de los vecinos) no: tiene el pedido del DEA y los SOS del
   día; el hotel tiene la suya. */
const VENTANAS_HOTEL = new Set(['hotel', 'hotel-traslados', 'hotel-huespedes', 'hotel-eventos', 'hotel-proveedores', 'hotel-promos', 'hotel-emergencias',
  'hotel-ficha', 'hotel-convenio', 'privado', 'agenda', 'cruceros', 'vuelos', 'ushuaia', 'municipio', 'sismos', 'documentos', 'legal', 'manual', 'recoleccion',
  /* 28-09: las expensas de las 6 UF del hotel (js/v-expensas.js, expensasHotel) */
  'expensas']);
/* EL SUPERVISOR DE LA GUARDIA (07-10-2026): la garita vista en vivo, sin
   tocar nada (ver js/v-supervisor.js). Sin huéspedes del hotel, sin "Estoy
   bien", sin los mensajes de los vecinos ni nada de expensas. */
const VENTANAS_SUPERVISOR = new Set(['supervisor', 'garita', 'bitacora', 'turnos', 'peticiones', 'privado', 'alertas',
  'hotel-vivo', 'hotel-traslados', 'hotel-eventos', 'obras', 'proveedores', 'vuelos', 'cruceros', 'agenda', 'documentos',
  'recoleccion', 'mensajeria', 'sismos', 'ushuaia', 'municipio', 'manual', 'legal', 'informe-servicio',
  /* 08-10: buscar un vecino (lote, dirección y teléfonos), igual que la garita */
  'vecinos',
  /* 12-10: los ingresos frecuentes, solo para mirar (sin el código ni el QR) */
  'frecuentes',
  /* 13-10: el mapa del barrio en pantalla completa */
  'mapa',
  /* 03-11: los agradecimientos de los vecinos a la guardia (js/gracias.js) */
  'gracias']);
/* EL PROPIETARIO A DISTANCIA (07-10-2026): su lote está alquilado (o no vive
   en el barrio). Ve lo que le toca como dueño; el día a día es del inquilino
   (ver esPropDistancia en core.js). */
const VENTANAS_PROPIETARIO = new Set(['inicio', 'expensas', 'votaciones', 'tablero', 'documentos', 'privado', 'dm', 'infracciones', 'perfil',
  'manual', 'ayuda', 'legal', 'aporte', 'descargas',
  /* 03-11: las decisiones, obras y compras del Consejo (js/v-consejo.js) */
  'consejo']);
VENTANAS_HOTEL.add('aporte');
/* 08-10-2026: el hotel ve las direcciones del barrio (lote y calle, sin nombres). */
VENTANAS_HOTEL.add('vecinos');
/* 12-10-2026: los traslados automatizados y el tablero de vuelos para las vans
   (js/v-hotel.js). Los automatizados los miran también la garita y la
   supervisión (solo los edita el hotel). */
['hotel-rutinas', 'hotel-vuelos'].forEach(v => VENTANAS_HOTEL.add(v));
VENTANAS_SUPERVISOR.add('hotel-rutinas');
['hotel-vivo', 'hotel-traslados', 'hotel-rutinas', 'hotel-huespedes', 'hotel-eventos', 'hotel-proveedores', 'hotel-emergencias', 'hotel-convenio', 'hotel-ficha'].forEach(v => VENTANAS_GARITA.add(v));
/* 15-10-2026: los empleados del hotel con su credencial (js/v-hotel.js): los
   carga el hotel; la garita marca sus entradas y salidas. La Administración
   y la supervisión no los ven (tienen el DNI). */
VENTANAS_HOTEL.add('hotel-empleados'); VENTANAS_GARITA.add('hotel-empleados');
/* 20-10-2026: la agenda inteligente y la bitácora del hotel (js/hotel-diario.js): el hotel y la garita. */
['hotel-agenda', 'hotel-bitacora'].forEach(v => { VENTANAS_HOTEL.add(v); VENTANAS_GARITA.add(v); });
const ventanaPermitida = id => esHotel() ? VENTANAS_HOTEL.has(id) : esSupervisor() ? VENTANAS_SUPERVISOR.has(id) : esPropDistancia() ? VENTANAS_PROPIETARIO.has(id) : (!esGuardia() || (VENTANAS_GARITA.has(id) && (id === 'garita' || turnoListo())));
function abrir(id, param = ''){
  if (!R[id]){ console.warn('Ventana desconocida:', id); toast('Esa sección todavía no está disponible', 'alert'); return; }
  if (!hayPaquetes() && PAUSA_PAQUETES.ventanas.has(id)){ paqueteEnPausa(); return; }
  if (!ventanaPermitida(id)){ toast(esHotel() ? 'Esa sección no es del hotel' : esSupervisor() ? 'Esa sección no es de la supervisión' : esPropDistancia() ? 'Eso es del día a día del lote: lo maneja quien vive ahí' : VENTANAS_GARITA.has(id) ? 'Primero anotá quiénes están de turno' : 'Esa sección no es de la garita', 'lock'); return; }
  /* Una ventana nunca se abre DEBAJO de una hoja: antes, tocar un aviso en
     la pizarra abría la ventana detrás y la hoja la seguía tapando. Si la
     hoja era la pizarra, se anota para volver a ella al cerrar la ventana.
     Va antes de mirar si la ventana ya estaba abierta: si no, un aviso que
     lleva a una ventana de atrás (la portada) cerraba la pizarra, la volvía
     a abrir y parecía que "destellaba" sin hacer nada. */
  const alVolver = (typeof Pizarra !== 'undefined' && Pizarra.volver ? 'pizarra' : '') || (Cuenta.volver ? 'cuenta' : '');
  if (typeof Pizarra !== 'undefined') Pizarra.volver = false;
  Cuenta.volver = false; Cuenta.enSub = false;   /* antes de cerrar la hoja: si no, la hoja de Tu cuenta volvería a abrirse ya */
  if (hojaAbierta()) cerrarHoja();
  const ya = PILA.findIndex(v => v.id === id);
  if (ya >= 0){
    PILA[ya].param = param;
    if (alVolver === 'cuenta' && ya > 0) PILA[ya].alVolver = 'cuenta';
    const cerrar = PILA.length - 1 - ya;
    PILA.length = ya + 1;
    if (cerrar > 0){ saltando = true; history.go(-cerrar); }
    pintar();
    return;
  }
  guardarScroll();
  PILA.push({ id, param, alVolver });
  history.pushState({ n: PILA.length }, '');
  ventanaNueva = true;
  pintar();
}
let saltando = false;
function volverA(i){
  const cerrar = PILA.length - 1 - i;
  if (cerrar <= 0){ $('#cuerpo')?.scrollTo({ top:0, behavior:'smooth' }); return; }
  const top = PILA[PILA.length - 1];
  PILA.length = i + 1;
  saltando = true;
  history.go(-cerrar);
  pintar();
  if (cerrar === 1) volverALaPizarra(top);
}
/* Si la ventana que se cierra se abrió desde la pizarra, se vuelve a la
   pizarra abierta, para seguir leyendo donde se estaba. */
function volverALaPizarra(cerrada){
  if (cerrada && cerrada.alVolver === 'pizarra' && typeof A['pizarra-toda'] === 'function') setTimeout(() => A['pizarra-toda'](), 60);
  if (cerrada && cerrada.alVolver === 'cuenta') setTimeout(() => { if (yo()) A['mi-cuenta'](); }, 60);
}
/* =========================================================
   VOLVER A "TU CUENTA" (pedido de Claudio, 28-09-2026)
   Desde Tu cuenta se abren otras cosas: ventanas (Manual, Preguntas
   frecuentes, Mi casa) u otras hojas (Mis datos personales, Cambiar mi
   contraseña, Cambiar mi correo). Antes, al cerrarlas, la persona caía en la
   portada. Ahora vuelve a Tu cuenta:
     · una VENTANA abierta desde Tu cuenta lleva alVolver:'cuenta' en la pila
       y, al cerrarla, se reabre Tu cuenta (como hace la pizarra);
     · una HOJA abierta desde Tu cuenta, al cerrarse (con la X, tocando
       afuera, con Atrás o al terminar lo que se hizo), reabre Tu cuenta.
   Lo que se resuelve adentro de Tu cuenta (modo de pantalla, avisos,
   sonido, asistente) no se toca; cambiar de modo, actualizar la app y
   cerrar sesión salen de ahí a propósito.
   ========================================================= */
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('#hojaCuerpo [data-a]'); if (!b) return;
  const d = $('#hoja'), a = b.dataset.a, desdeCuenta = d && d.dataset.origen === 'cuenta';
  if (!desdeCuenta && !Cuenta.enSub) return;
  if (Cuenta.VENTANAS.has(a)) Cuenta.volver = true;
  else if (desdeCuenta && Cuenta.HOJAS.has(a)) Cuenta.enSub = true;
}, true);
/* La hoja (<dialog id="hoja">) ya está en index.html antes de los scripts. */
(() => { const engancha = () => { const d = document.getElementById('hoja'); if (!d || d.dataset.cuentaOk) return; d.dataset.cuentaOk = '1';
  d.addEventListener('close', () => { const box = document.getElementById('toasts'); if (box && box.parentNode === d) document.body.appendChild(box); });
  d.addEventListener('close', () => { if (!Cuenta.enSub) return; Cuenta.enSub = false; setTimeout(() => { if (yo() && !hojaAbierta()) A['mi-cuenta'](); }, 60); }); };
  engancha(); document.addEventListener('DOMContentLoaded', engancha); })();
/* =========================================================
   VOLVER AL MISMO LUGAR
   Al abrir una ventana se anota por dónde iba la de atrás; al volver, la
   app la deja exactamente ahí. Antes, entrar a "Tu casa" desde "Por dónde
   seguir" y volver tiraba a la persona arriba de todo, a la foto.
   ========================================================= */
function guardarScroll(){
  const top = PILA[PILA.length - 1], c = $('#cuerpo');
  if (top && c) top.scroll = Math.max(c.scrollTop, document.scrollingElement?.scrollTop || 0);
}
let scrollPendiente = null;
function reponerScroll(){
  const y = scrollPendiente; scrollPendiente = null;
  if (y == null) return;
  const poner = () => { const c = $('#cuerpo'); if (c) c.scrollTop = y; if (document.scrollingElement) document.scrollingElement.scrollTop = y; };
  poner(); requestAnimationFrame(poner); setTimeout(poner, 120);
}
function cerrarVentana(){ if (PILA.length > 1) volverA(PILA.length - 2); }
window.addEventListener('popstate', e => {
  if (saltando){ saltando = false; return; }
  const d = $('#hoja');
  if (d && d.open){ d.close(); history.pushState({ n: PILA.length }, ''); return; }
  const n = (e.state && e.state.n) || 1;
  if (PILA.length > n){ const top = PILA[PILA.length - 1], una = PILA.length - Math.max(1, n) === 1; PILA.length = Math.max(1, n); pintar(); if (una) volverALaPizarra(top); }
  else sincronizarHistorial();
});

/* Deslizar desde el borde izquierdo vuelve atrás, como en el sistema. */
let gesto = null;
document.addEventListener('touchstart', e => {
  const t = e.touches[0];
  gesto = (PILA.length > 1 && t.clientX < 28) ? { x:t.clientX, y:t.clientY, t:Date.now() } : null;
}, { passive:true });
document.addEventListener('touchend', e => {
  if (!gesto) return;
  const t = e.changedTouches[0], dx = t.clientX - gesto.x, dy = Math.abs(t.clientY - gesto.y);
  gesto = null;
  if (dx > 70 && dy < 60) cerrarVentana();
}, { passive:true });

/* =========================================================
   ESTIRAR PARA ACTUALIZAR (sosteniendo un segundo)
   Arriba de todo de una ventana, arrastrar hacia abajo "estira" la
   ventana. Antes alcanzaba con llegar arriba de todo y seguir un poco:
   cualquiera que subía rápido la página terminaba actualizando sin
   querer. Ahora hay que ESTIRAR Y SOSTENER: pasados unos 90 px, un
   anillo se llena durante un segundo; recién cuando está lleno dice
   "Soltá para actualizar". Si se suelta antes, no pasa nada.
   El gesto tiene que EMPEZAR con la ventana ya arriba de todo: el envión
   de una subida rápida no cuenta.
   En la computadora es lo mismo con la rueda o el panel táctil: un tirón
   hacia arriba sostenido más de un segundo, empezando arriba de todo.
   Al actualizar se pide TODO de nuevo: la base del barrio (se reconecta),
   el clima, los vuelos, los cruceros, los sismos y la versión de la app.
   ========================================================= */
const Estirar = {
  UMBRAL: 90, SOSTENER: 1000, y0: null, x0: 0, d: 0, girando: false, el: null,
  listoDesde: 0, armado: false, reloj: null, rueda: 0, ruedaT: 0, ruedaIni: 0, ruedaVale: false,
  indicador(){
    if (this.el && this.el.isConnected) return this.el;
    this.el = document.createElement('div');
    this.el.className = 'estirar'; this.el.setAttribute('aria-live', 'polite');
    this.el.innerHTML = `<span class="estirar-ic">${I('refresh')}</span><b></b>`;
    document.body.appendChild(this.el);
    return this.el;
  },
  /* Cuánto falta del segundo sostenido (0 a 1). */
  progreso(){ return this.armado ? 1 : this.listoDesde ? Math.min(1, (Date.now() - this.listoDesde) / this.SOSTENER) : 0; },
  mostrar(d){
    const el = this.indicador(), llego = d >= this.UMBRAL;
    if (llego && !this.listoDesde && !this.armado){
      this.listoDesde = Date.now();
      clearTimeout(this.reloj);
      this.reloj = setTimeout(() => { if (this.listoDesde){ this.armado = true; this.mostrar(this.d || this.UMBRAL); } }, this.SOSTENER);
      clearInterval(this.anillo);
      this.anillo = setInterval(() => { if (!this.listoDesde || this.armado) return clearInterval(this.anillo); el.style.setProperty('--sostener', this.progreso().toFixed(2)); }, 50);
    }
    if (!llego && !this.armado) this.cancelarEspera();
    el.classList.add('ver'); el.classList.toggle('listo', this.armado); el.classList.toggle('sosteniendo', llego && !this.armado);
    el.style.setProperty('--estirar', Math.min(d, 120) + 'px');
    el.style.setProperty('--giro', Math.round(d * 3) + 'deg');
    el.style.setProperty('--sostener', this.progreso().toFixed(2));
    el.querySelector('b').textContent = this.armado ? 'Soltá para actualizar' : llego ? 'Sostené un segundo…' : 'Estirá y sostené para actualizar';
    const v = $('.ventana'); if (v){ v.style.transition = 'none'; v.style.transform = `translateY(${Math.round(Math.min(d, 120) * .5)}px)`; }
  },
  cancelarEspera(){ this.listoDesde = 0; clearTimeout(this.reloj); clearInterval(this.anillo); },
  /* Se soltó: actualiza solo si llegó a sostener el segundo entero. */
  terminar(){
    const vale = this.armado;
    this.cancelarEspera(); this.armado = false;
    this.soltar();
    if (vale) this.actualizar(); else this.esconder();
  },
  soltar(){
    const v = $('.ventana'); if (v){ v.style.transition = 'transform .28s cubic-bezier(.2,.9,.3,1.2)'; v.style.transform = ''; }
  },
  esconder(demora = 0){
    setTimeout(() => { if (this.el){ this.el.classList.remove('ver', 'listo', 'sosteniendo', 'girando', 'hecho'); } }, demora);
  },
  arriba(){ const c = $('#cuerpo'); return !!c && c.scrollTop <= 0 && (document.scrollingElement?.scrollTop || 0) <= 0; },
  /* DESLIZAR PARA ACTUALIZAR, SIN TRABARSE (11-10-2026, "a veces se queda
     bloqueada la actualización"): si algo fallaba después de empezar (por
     ejemplo, el teléfono sin lugar para guardar), el indicador quedaba
     girando para siempre y los siguientes tirones no hacían nada. Ahora pase
     lo que pase se suelta (finally), y como mucho a los 8 segundos. Si entra
     una versión nueva de la app mientras tanto, lo dice antes de recargar. */
  async actualizar(){
    if (this.girando) return;
    this.girando = true;
    try { await this.actualizarTodo(); }
    catch(e){ console.warn('Actualizar', e); }
    finally { this.girando = false; this.esconder(1400); }
  },
  async actualizarTodo(){
    const el = this.indicador();
    el.classList.add('ver', 'girando'); el.classList.remove('listo', 'sosteniendo');
    el.style.setProperty('--estirar', '64px');
    el.querySelector('b').textContent = 'Actualizando…';
    const tareas = [];
    try { if (typeof Clima !== 'undefined'){ if (Clima.d) Clima.d.t = 0; tareas.push(Clima.pedir()); } } catch(e){}
    try { if (typeof Vuelos !== 'undefined') tareas.push(Vuelos.pedir(true)); } catch(e){}
    try { if (typeof Cruceros !== 'undefined') tareas.push(Cruceros.pedir(true)); } catch(e){}
    try { if (typeof Sismos !== 'undefined') tareas.push(Sismos.pedir(true)); } catch(e){}
    try {
      if (typeof Nube !== 'undefined' && Nube.activa() && Nube.db){
        /* Cortar y volver a conectar hace que Firebase pida todo de nuevo
           al servidor: si alguna escucha había quedado dormida (el celular
           estuvo en el bolsillo), se despierta. */
        Nube.db.goOffline(); Nube.db.goOnline();
        tareas.push(Nube.db.ref('barrio/config/nombre').get());
      }
    } catch(e){}
    try { if ('serviceWorker' in navigator) tareas.push(navigator.serviceWorker.getRegistration().then(r => r && r.update())); } catch(e){}
    await Promise.race([Promise.allSettled(tareas), new Promise(ok => setTimeout(ok, 8000))]);
    try { refrescar(); } catch(e){}
    try { Store.sesion.actualizadoAt = Date.now(); Store.guardarSesion(); } catch(e){}
    el.classList.remove('girando'); el.classList.add('hecho');
    el.querySelector('b').textContent = `Todo al día · ${new Date().toLocaleTimeString('es-AR', { hourCycle:'h23' })}`;
  },
};
document.addEventListener('touchstart', e => {
  Estirar.y0 = null; Estirar.d = 0; Estirar.cancelarEspera(); Estirar.armado = false;
  if (Estirar.girando || e.touches.length !== 1 || hojaAbierta()) return;
  const c = $('#cuerpo'), t = e.touches[0];
  if (!c || !c.contains(e.target) || !Estirar.arriba() || t.clientX < 28) return;
  Estirar.y0 = t.clientY; Estirar.x0 = t.clientX;
}, { passive:true });
document.addEventListener('touchmove', e => {
  if (Estirar.y0 == null) return;
  const t = e.touches[0], dy = t.clientY - Estirar.y0, dx = Math.abs(t.clientX - Estirar.x0);
  if (dy <= 0 || !Estirar.arriba() || (dx > dy && Estirar.d < 10)){ if (Estirar.d){ Estirar.cancelarEspera(); Estirar.armado = false; Estirar.soltar(); Estirar.esconder(); } Estirar.y0 = null; Estirar.d = 0; return; }
  /* Resistencia: cuanto más se estira, más cuesta, como una goma. */
  Estirar.d = Math.round(dy * .5);
  if (Estirar.d > 6) Estirar.mostrar(Estirar.d);
}, { passive:true });
['touchend', 'touchcancel'].forEach(ev => document.addEventListener(ev, () => {
  if (Estirar.y0 == null) return;
  Estirar.y0 = null; Estirar.d = 0;
  Estirar.terminar();
}, { passive:true }));
document.addEventListener('wheel', e => {
  const c = $('#cuerpo'), ahora = Date.now();
  /* Un gesto nuevo empieza después de un respiro de la rueda. Solo vale si
     empieza con la ventana ya arriba de todo: el envión de una subida
     rápida que llega arriba no cuenta. */
  if (ahora - Estirar.ruedaT > 450){ Estirar.rueda = 0; Estirar.ruedaIni = ahora; Estirar.ruedaVale = Estirar.arriba() && e.deltaY < 0; }
  Estirar.ruedaT = ahora;
  if (!Estirar.ruedaVale || Estirar.girando || hojaAbierta() || !c || !c.contains(e.target)) return;
  if (e.deltaY > 0 || !Estirar.arriba()){ Estirar.ruedaVale = false; Estirar.rueda = 0; Estirar.cancelarEspera(); Estirar.armado = false; Estirar.soltar(); Estirar.esconder(); return; }
  Estirar.rueda += -e.deltaY;
  Estirar.d = Math.min(120, Estirar.rueda / 4);
  Estirar.mostrar(Estirar.d);
  clearTimeout(Estirar.ruedaFin);
  Estirar.ruedaFin = setTimeout(() => { Estirar.rueda = 0; Estirar.d = 0; Estirar.ruedaVale = false; Estirar.terminar(); }, 300);
}, { passive:true });

const inicioId = () => esGuardia() ? 'garita' : esHotel() ? 'hotel' : esSupervisor() ? 'supervisor' : 'inicio';
const titulo = (def, p) => typeof def.titulo === 'function' ? def.titulo(p) : def.titulo;

/* =========================================================
   EL SALUDO DEL ESCUDO (pedido de Claudio, 26-09-2026)
   Tocar el escudo del barrio, arriba a la izquierda, además de volver a la
   portada, saluda en voz alta con una voz femenina de España, de corrido:
     "Hola, Mónica, que tengas un buen día. ¿En qué te puedo ayudar hoy?
      Ahora son las 19 y 8, y hace 4 grados."
   Hora en formato de 24 h. Mañana (hasta las 12): buen día; tarde (hasta
   las 20): buena tarde; después: buena noche. Usa la voz del propio equipo
   (speechSynthesis): no manda nada a ningún servidor (ni el nombre). Suena
   más real con una voz "mejorada" o "natural" instalada en el equipo, que
   se elige primero. Tocar de nuevo mientras habla, lo calla.
   ========================================================= */
const Saludo = {
  /* Voces femeninas de España, de las más naturales a las demás. Las
     "mejoradas", "premium", "naturales" u "online" son grabaciones de voz
     real (neuronales): suenan de corrido, no a robot. Si el equipo no tiene
     ninguna de España, sirve una femenina en castellano de otro país. */
  FEMENINAS: /(m[oó]nica|marisol|elvira|helena|laura|lucia|luc[ií]a|paloma|ximena|sabina|paulina|dalia|elena|isabela|camila|valeria|renata|google espa|female|mujer)/i,
  MASCULINAS: /(jorge|diego|juan|carlos|pablo|enrique|[aá]lvaro|alvaro|tom[aá]s|ra[uú]l|male\b|hombre|eddy|reed|rocko|grandpa|grandma|bells|bubbles|jester|organ|trinoids|whisper|zarvox|bad news|good news|boing|cellos|superstar|wobble|bahh|albert|fred|junior|ralph|kathy|flo\b|sandy|shelley)/i,
  NATURAL: /(mejorad|enhanced|premium|natural|neural|online|siri)/i,
  voz(){
    if (!('speechSynthesis' in window)) return null;
    const vs = speechSynthesis.getVoices().filter(v => /^es/i.test(v.lang));
    const puntaje = v => (/es[-_]ES/i.test(v.lang) ? 40 : /es[-_](AR|US|MX|419)/i.test(v.lang) ? 20 : 10)
      + (this.FEMENINAS.test(v.name) ? 60 : 0) - (this.MASCULINAS.test(v.name) ? 100 : 0) + (this.NATURAL.test(v.name) ? 30 : 0);
    return vs.sort((a, b) => puntaje(b) - puntaje(a))[0] || null;
  },
  /* La frase, pensada para decirse de corrido: puntos y comas donde una
     persona respira, y la hora en formato de 24 h ("son las 19 y 8"). */
  texto(){
    const u = yo() || {}, d = new Date(), h = d.getHours(), m = d.getMinutes();
    const nombre = u.rol === 'guardia' ? 'equipo de la garita' : u.rol === 'hotel' ? 'equipo del hotel' : String(u.nombre || '').trim().split(/\s+/)[0] || '';
    const parte = h < 12 ? 'que tengas un buen día' : h < 20 ? 'que tengas una buena tarde' : 'que tengas una buena noche';
    const hora_ = `${h === 1 ? 'es la 1' : 'son las ' + h}${m === 0 ? ' en punto' : ' y ' + m}`;
    const t = typeof Clima !== 'undefined' && Clima.d && Clima.d.c ? Math.round(Clima.d.c.temperature_2m) : null;
    const temp = t == null ? '' : `, y hace ${Math.abs(t)} ${Math.abs(t) === 1 ? 'grado' : 'grados'}${t < 0 ? ' bajo cero' : ''}`;
    return `Hola${nombre ? ', ' + nombre : ''}, ${parte}. ¿En qué te puedo ayudar hoy? Ahora ${hora_}${temp}.`;
  },
  decir(){
    if (!('speechSynthesis' in window)) return;
    try {
      if (speechSynthesis.speaking){ speechSynthesis.cancel(); return; }
      /* LA GARITA, SIN ESPERAR (10-10-2026: "tarda unos 15 segundos en
         activarse"). No era el wifi: el micrófono se abría recién después
         del saludo entero (hola, la hora y la temperatura, unos 8 s) y, si
         el teléfono no avisaba que había terminado de hablar, a los 12 s.
         En la garita dice solo "Hola, te escucho" (pedido de Claudio,
         10-10-2026) y abre el micrófono enseguida; a los vecinos los sigue
         saludando con la hora y el clima. Y el tope de espera ahora es el
         largo de la frase, no 12 s fijos. */
      const frase = esGuardia() ? 'Hola, te escucho.' : this.texto();
      const d = new SpeechSynthesisUtterance(frase), v = this.voz();
      if (v){ d.voice = v; d.lang = v.lang; } else d.lang = 'es-ES';
      /* Velocidad y tono naturales: cambiarlos es lo que la hacía sonar a robot. */
      d.rate = 1; d.pitch = 1; d.volume = 1;
      /* Al terminar el saludo, el asistente por voz abre el micrófono
         (solo para vecinos y con su permiso: ver js/asistente.js). */
      let listo = false; const despues = () => { if (listo) return; listo = true; if (typeof Asistente !== 'undefined') Asistente.alSaludar(); };
      d.onend = despues; setTimeout(despues, Math.min(12000, 900 + frase.length * 70));
      speechSynthesis.speak(d);
    } catch(e){}
  },
};
/* Algunos navegadores cargan las voces un rato después de abrir. */
try { if ('speechSynthesis' in window){ speechSynthesis.getVoices(); speechSynthesis.addEventListener?.('voiceschanged', () => speechSynthesis.getVoices()); } } catch(e){}
document.addEventListener('click', e => { if (e.target.closest && e.target.closest('.top .logo')) Saludo.decir(); });

/* =========================================================
   DIBUJAR SIN QUE LA PANTALLA TITILE  (13-10-2026)
   -------------------------------------------------------
   Por qué titilaba. La app es "en vivo": cada cosa que cambia en el barrio
   (un vecino que escribe, una visita que entra, el camión, una expensa, la
   presencia de quien abre la app) le llega a TODOS los equipos, y cada vez
   la app volvía a escribir la pantalla entera de cero:

       cuerpo.innerHTML = ...

   El navegador, con eso, tira TODO lo que había y lo construye de nuevo:
   vuelve a cargar las fotos, rearranca las animaciones, redibuja los dibujos.
   Eso es el parpadeo. Y pasaba "de a ratos sí, de a ratos no" porque depende
   de cuánta gente esté usando la app en ese momento: con el barrio tranquilo
   no llega nada y no titila; con varios vecinos adentro, llega algo cada
   pocos segundos y titila seguido.

   Cómo se arregla. En vez de rehacer la pantalla, se COMPARA lo nuevo con lo
   que ya está en pantalla y se retoca SOLO lo distinto: si una tarjeta no
   cambió, no se toca (ni su foto, ni su animación, ni el texto que estabas
   escribiendo adentro). Es la misma técnica que usan las apps grandes. La
   pantalla queda quieta y, de paso, la app va más liviana: el navegador
   trabaja mucho menos.

   Qué se cuida especialmente:
     · las fotos ya bajadas (data-foto + data-ok) no se vuelven a pedir;
     · los QR ya dibujados se dejan como están;
     · lo que la persona está escribiendo o eligiendo no se pisa;
     · los desplegables quedan como los dejó;
     · las marcas que pone la app al vuelo (la foto chica, una tira en pausa,
       un lote elegido, un guardia saludando) no se borran.
   Si algo saliera mal, se vuelve al modo viejo (rehacer todo) para que la
   pantalla nunca quede a medias.
   ========================================================= */
/* Marcas que pone la app después de dibujar: no se borran al retocar. */
const MORF_PROPIAS = new Set(['data-ok', 'data-enganchada', 'data-qr-pintado', 'open', 'style']);
const MORF_CLASES = ['solo-mini', 'quieta', 'salta', 'elegido', 'on'];
/* Dos nodos son "el mismo lugar" si son de la misma clase de cosa. */
const morfarMismo = (a, b) => a.nodeType === b.nodeType && (a.nodeType !== 1 ||
  (a.nodeName === b.nodeName && (a.id || '') === (b.id || '') &&
   (a.dataset && a.dataset.k || '') === (b.dataset && b.dataset.k || '') &&
   (a.dataset && a.dataset.id || '') === (b.dataset && b.dataset.id || '')));
/* Lo que la app rellena DESPUÉS de dibujar y no hay que volver a tocar. */
function morfarIntacto(a, b){
  const d = a.dataset || {}, n = b.dataset || {};
  if (a.tagName === 'CANVAS' || a.tagName === 'IFRAME' || a.tagName === 'VIDEO' || a.tagName === 'AUDIO') return true;
  if (d.qr != null) return d.qr === n.qr;                 /* el QR ya dibujado adentro */
  if (d.qrRonda != null) return d.qrRonda === n.qrRonda;
  if (d.foto != null && d.ok) return d.foto === n.foto;   /* la foto ya bajada del equipo */
  if (d.fijo != null) return d.fijo === n.fijo;           /* lo que se está escribiendo a mano (la frase del día) */
  return false;
}
function morfarAtributos(a, b, marcas){
  const escribiendo = document.activeElement === a;
  const nb = b.attributes;
  for (let i = nb.length - 1; i >= 0; i--){
    const at = nb[i];
    if (at.name === 'open') continue;                                  /* el desplegable queda como lo dejaron */
    if (escribiendo && (at.name === 'value' || at.name === 'checked')) continue;
    if (a.getAttribute(at.name) !== at.value) a.setAttribute(at.name, at.value);
  }
  const na = a.attributes;
  for (let i = na.length - 1; i >= 0; i--){
    const at = na[i];
    if (!b.hasAttribute(at.name) && !MORF_PROPIAS.has(at.name)) a.removeAttribute(at.name);
  }
  /* Las marcas que puso la app al vuelo vuelven a su lugar. */
  if (marcas && marcas.length) a.classList.add(...marcas);
}
function morfarNodo(a, b){
  if (a.nodeType !== 1){ if (a.nodeValue !== b.nodeValue) a.nodeValue = b.nodeValue; return; }
  if (a.isEqualNode(b)) return;          /* igualito: no se toca (acá es donde se deja de titilar) */
  if (morfarIntacto(a, b)) return;
  /* Una pestaña o un filtro (aria-selected / aria-pressed) dice en el dibujo
     nuevo si está elegido: ahí "on" no se conserva. Antes se conservaba y,
     al tocar otra pestaña, quedaban las dos marcadas (pedido de Claudio,
     20-10-2026: "se ponen en negro y quedan todos marcados"). */
  const conEstado = b.hasAttribute('aria-selected') || b.hasAttribute('aria-pressed');
  morfarAtributos(a, b, MORF_CLASES.filter(c => a.classList.contains(c) && !(conEstado && c === 'on')));
  morfarHijos(a, b);
}
function morfarHijos(viejo, nuevo){
  let a = viejo.firstChild, b = nuevo.firstChild;
  while (b){
    const sigB = b.nextSibling;
    if (!a){ viejo.appendChild(document.importNode(b, true)); b = sigB; continue; }
    if (morfarMismo(a, b)){ morfarNodo(a, b); a = a.nextSibling; b = sigB; continue; }
    /* ¿Desapareció algo del medio? Se busca más adelante al compañero del nuevo. */
    let c = a.nextSibling;
    while (c && !morfarMismo(c, b)) c = c.nextSibling;
    if (c){ while (a !== c){ const s = a.nextSibling; viejo.removeChild(a); a = s; } morfarNodo(a, b); a = a.nextSibling; b = sigB; continue; }
    viejo.insertBefore(document.importNode(b, true), a);   /* esto es nuevo: entra acá */
    b = sigB;
  }
  while (a){ const s = a.nextSibling; viejo.removeChild(a); a = s; }   /* lo que sobra se va */
}
/* Pone `html` adentro de `destino` tocando solo lo que cambió. */
function morfar(destino, html){
  if (!destino) return;
  const molde = document.createElement('template');
  molde.innerHTML = html == null ? '' : html;
  try { morfarHijos(destino, molde.content); }
  catch(err){ console.warn('No se pudo retocar la pantalla, se rehace', err); destino.innerHTML = html == null ? '' : html; }
}

/* ---------------- dibujo ---------------- */
function pintarTop(){
  const u = yo(); if (!u) return;
  const nl = noLeidas().length + sosEnCampanita().length;
  const modo = modoActivo();
  const rol = { vecino:'Vecino/a', admin:'Administración', guardia:'Guardia', hotel:'Hotel', supervisor:'Supervisión' }[modo] || '';
  $('#top').classList.toggle('con-modo', puedeAdministrar());
  $('#top').classList.toggle('con-manual', !MODO_MANUAL);
  /* Se retoca, no se rehace: si no, el logo, la foto de la cuenta y el
     puntito de "quién está en la app" parpadean cada vez que un vecino abre
     o cierra la app (que es todo el tiempo). */
  morfar($('#top'), `
    <div class="marca">
      <button class="marca-ir" data-a="volver" data-i="0" aria-label="Ir al inicio"><span class="logo">${LOGO}</span></button>
      <span class="marca-txt"><button class="marca-ir marca-nom" data-a="volver" data-i="0" tabindex="-1" aria-hidden="true"><b><span class="marca-pre">Barrio </span>${esc(Store.s.config.nombre)}</b>
        <small><span class="en-vivo ${Conexion.estado}" title="${Conexion.texto()}"></span><span class="marca-quien">${esc(u.nombre.split(' ')[0])}</span>${modo === 'vecino' ? `<span class="casa"> · ${esc(u.casa)}${esPropDistancia() ? ' · propietario/a' : ''}</span>`
          : `${rol === u.nombre.split(' ')[0] ? '' : `<span class="rol-chip">${rol}</span>`}${u.rol === 'supervisor' || u.casa === u.nombre.split(' ')[0] ? '' : `<span class="casa"> · ${esc(u.casa)}</span>`}`}</small></button>
        ${MODO_MANUAL ? '' : `<button class="manual-link" data-a="manual-interactivo" aria-label="Abrir el manual de uso interactivo">${I('book')}<span>Manual de uso interactivo</span><i aria-hidden="true">›</i></button>`}</span>
    </div>
    ${esHotel() || esSupervisor() || esPropDistancia() ? '' : Presencia.chip()}
    ${puedeAdministrar() ? `<button class="modo-btn ${modo}" data-a="cambiar-modo" aria-label="Cambiar de modo">${I(modo === 'admin' ? 'sliders' : 'home')}<span>${modo === 'admin' ? 'Admin' : 'Vecino'}</span></button>` : ''}
    <button class="icon-btn" data-a="notifs" aria-label="Avisos">${I('bell')}${nl ? `<span class="dot-badge">${nl > 9 ? '9+' : nl}</span>` : ''}</button>
    <button class="icon-btn" data-a="mi-cuenta" aria-label="Mi cuenta">${avatar(u, 'sm')}</button>
    ${esHotel() ? `<button class="sos-btn" data-a="hotel-urgente" aria-label="Urgencia: avisar a la garita">${I('siren')}<span>Garita</span></button>`
      /* La garita no lleva SOS (pedido de Claudio, 27-09): es la que RECIBE
         los SOS. Si la garita misma está en peligro, usa "Aviso urgente"
         (le llega a todo el barrio) y llama al 911/101. */
      /* El supervisor tampoco: mira la garita, no es vecino del barrio. */
      /* El propietario a distancia tampoco: no está en el barrio. */
      : esGuardia() || esSupervisor() || esPropDistancia() ? '' : `<button class="sos-btn" id="sosBtn" aria-label="SOS: pedir ayuda">${I('siren')}<span>SOS</span></button>`}`);
}

function pintar(){
  aplicarTema();
  /* El QR de un punto de ronda abre su pantallita aunque el teléfono tenga
     una sesión abierta: nada la tapa hasta que se cierra. */
  if (/^#\/(punto|ronda|qr|pedir|cal|mant|van)\//.test(location.hash)){ rutaPublica(); return; }
  const u = yo();
  if (!u){ PILA.length = 0; return pintarBienvenida(); }
  if (!$('#lienzo')){
    $('#app').innerHTML = `<header class="top" id="top"></header><div class="lienzo" id="lienzo"></div><div id="alarmas"></div>`;
  }
  if (!PILA.length || PILA[0].id !== inicioId()){ PILA.length = 0; PILA.push({ id: inicioId(), param:'' }); }
  /* Los botones de los correos abren su ventana (02-11-2026): #/vista/parámetro. */
  const irA = /^#\/([a-z][a-z0-9-]*)(?:\/([\w-]+))?$/.exec(location.hash);
  if (irA && R[irA[1]]){ history.replaceState(null, '', location.pathname + location.search); PILA.push({ id:irA[1], param:irA[2] || '' }); }
  /* Una ventana que ya no existe (por un enlace viejo o un cambio de rol) no
     puede dejar la app en blanco: se descarta y se vuelve al inicio. */
  while (PILA.length > 1 && (!R[PILA[PILA.length - 1].id] || !ventanaPermitida(PILA[PILA.length - 1].id))) PILA.pop();
  sincronizarHistorial();
  /* La barra de arriba se dibuja aparte y con red: si algo de ahí falla (un
     aviso mal formado, por ejemplo), antes se caía `pintar()` entero y la
     app dejaba de responder a todo. Un encabezado incompleto se aguanta;
     una app muda, no. */
  try { pintarTop(); } catch(err){ console.error('Falló el encabezado', err); avisarFalla(err, 'encabezado'); }
  const lienzo = $('#lienzo');
  const activa = PILA[PILA.length - 1];
  const def = R[activa.id] || R[inicioId()];
  const lomos = PILA.slice(0, -1).map((v, i) => {
    const d = R[v.id] || {};
    const t = titulo(d, v.param) || 'Atrás';
    return `<button class="lomo ${i === PILA.length - 2 ? 'ultimo' : ''}" data-a="volver" data-i="${i}" aria-label="Volver a ${esc(t)}" title="Volver a ${esc(t)}">
      <span class="lomo-flecha">${I('left')}</span>${I(d.icon || 'home')}<b>${esc(t)}</b></button>`;
  }).join('');
  const cab = PILA.length > 1 ? `<header>
      <button class="volver-btn" data-a="cerrar-ventana" aria-label="Volver a ${esc(titulo(R[PILA[PILA.length - 2].id] || {}, PILA[PILA.length - 2].param) || 'atrás')}">${I('left')}</button>
      <span class="ic ic-${def.color || 'brand'}">${I(def.icon || 'grid')}</span>
      <div class="tit"><h2>${esc(titulo(def, activa.param))}</h2>${def.sub ? `<div class="sub">${esc(typeof def.sub === 'function' ? def.sub(activa.param) : def.sub)}</div>` : ''}</div>
      <span class="cab-accion" id="cabAccion"></span>${/* (03-11-2026) Con una sola pantalla abierta la ✕ hacía lo mismo que la flecha: solo aparece si hay pantallas en el medio. */ PILA.length > 2 ? `<button class="cerrar" data-a="volver" data-i="0" aria-label="Cerrar todo e ir al inicio" title="Cerrar todo e ir al inicio">${I('x')}</button>` : ''}</header>` : '';
  let html;
  if (typeof accionCabecera !== 'undefined') accionCabecera = '';
  try { html = def.render(activa.param); }
  catch(err){ console.error(err); html = panelDeError(err); }
  lienzo.innerHTML = `<div class="lomos">${lomos}</div>` + `<section class="ventana ${PILA.length === 1 ? 'inicio' : ''} ${def.ancha ? 'ancha' : ''} ${ventanaNueva ? 'entra' : ''}" data-id="${activa.id}">${cab}<div class="cuerpo" id="cuerpo">${html}</div></section>`;
  lienzo.classList.toggle('apilado', PILA.length > 1);
  { const ca = $('#cabAccion'); if (ca && typeof accionCabecera !== 'undefined') ca.innerHTML = accionCabecera; }   /* ventana recién abierta: va entera */
  if (!ventanaNueva && activa.scroll != null && pintar.ultimaPila > PILA.length) scrollPendiente = activa.scroll;
  pintar.ultimaPila = PILA.length;
  ventanaNueva = false;
  reponerScroll();
  conRed('después de pintar', despuesDePintar);
  conRed('alarmas', pintarAlarmas);
  conRed('comunicados', mostrarComunicado);
}
/* Corre algo que adorna la pantalla sin dejar que se lleve puesto el resto. */
function conRed(qué, fn){ try { fn(); } catch(err){ console.error('Falló ' + qué, err); avisarFalla(err, qué); } }
const panelDeError = err => `<div class="aviso a-danger">${I('alert')}<div class="txt"><b>Esta ventana tuvo un problema</b>${esc(err.message)}
  <div class="acciones"><button class="btn btn-xs btn-sec" data-a="volver" data-i="0">Volver al inicio</button></div></div></div>`;

/* Redibuja solo el cuerpo de la ventana activa sin perder lo que se
   estaba escribiendo ni la posición del scroll. Se usa cuando llega un
   cambio de otra pestaña o de otro vecino. */
function refrescar(){
  const u = yo();
  if (!u || !$('#cuerpo')) return pintar();
  if (!PILA.length) return pintar();
  const activa = PILA[PILA.length - 1];
  const def = R[activa.id];
  if (!def) return pintar();
  if (def.noRefrescar) { pintarTop(); pintarAlarmas(); return; }
  const cuerpo = $('#cuerpo');
  const y = cuerpo.scrollTop;
  chatAbajo.abrir = chatEstabaAbajo();
  const act = document.activeElement;
  const foco = act && cuerpo.contains(act) && act.id ? act.id : null;
  const sel = foco && 'selectionStart' in act ? [act.selectionStart, act.selectionEnd] : null;
  const valores = {};
  $$('input[id],textarea[id],select[id]', cuerpo).forEach(el => { if (el.type !== 'file') valores[el.id] = el.type === 'checkbox' ? el.checked : el.value; });
  /* La foto grande del inicio se conserva entre redibujos. Si se rehace el
     nodo, el navegador vuelve a pintar la imagen y se ve un parpadeo cada
     vez que llega un dato (el clima, un aviso, el motor). */
  const fotoVieja = cuerpo.querySelector('.hero .foto');
  /* Los desplegables con nombre (data-k) quedan como los dejó la persona:
     antes, cada dato que llegaba los volvía a cerrar o a abrir. */
  const plegados = {}; $$('details[data-k]', cuerpo).forEach(d => { plegados[d.dataset.k] = d.open; });
  if (typeof accionCabecera !== 'undefined') accionCabecera = '';
  let nuevo; try { nuevo = def.render(activa.param); } catch(err){ console.error(err); nuevo = panelDeError(err); }
  /* ACÁ ESTÁ LA CLAVE: se retoca solo lo que cambió (ver "DIBUJAR SIN QUE LA
     PANTALLA TITILE"). Antes se rehacía todo el cuerpo y eso parpadeaba. */
  morfar(cuerpo, nuevo);
  { const ca = $('#cabAccion'); if (ca && typeof accionCabecera !== 'undefined') morfar(ca, accionCabecera); }
  $$('details[data-k]', cuerpo).forEach(d => { if (d.dataset.k in plegados) d.open = plegados[d.dataset.k]; });
  const fotoNueva = cuerpo.querySelector('.hero .foto');
  /* Al retocar, la foto grande suele ser el MISMO nodo de antes y no hace
     falta hacer nada; solo se repone si de verdad se rehizo. */
  if (fotoVieja && fotoNueva && fotoVieja !== fotoNueva && fotoVieja.style.backgroundImage === fotoNueva.style.backgroundImage)
    fotoNueva.replaceWith(fotoVieja);
  /* Redes de seguridad: lo que se estaba escribiendo y dónde estaba el cursor.
     Con el retoque casi nunca hace falta (los campos ni se tocan), pero si
     una ventana se rehizo entera, esto lo deja como estaba. */
  for (const id in valores){ const el = document.getElementById(id); if (el && el !== document.activeElement){ if (el.type === 'checkbox'){ if (el.checked !== valores[id]) el.checked = valores[id]; } else if (el.value !== valores[id]) el.value = valores[id]; } }
  if (foco && document.activeElement !== document.getElementById(foco)){ const el = document.getElementById(foco); if (el){ el.focus({ preventScroll:true }); if (sel) try { el.setSelectionRange(sel[0], sel[1]); } catch(e){} } }
  cuerpo.scrollTop = y;
  conRed('encabezado', pintarTop);
  conRed('después de pintar', despuesDePintar);
  conRed('alarmas', pintarAlarmas);
  conRed('comunicados', mostrarComunicado);
}

/* =========================================================
   CUÁNDO SE PUEDE REDIBUJAR, Y CUÁNDO NO
   -------------------------------------------------------
   Acá estaba la causa de que la app "no respondiera al tocar".

   Al conectar con la base del barrio llegan más de veinte colecciones, una
   por una, durante varios segundos. Antes, cada una redibujaba la ventana
   entera. Y un toque en el celular son DOS cosas separadas en el tiempo: el
   dedo que baja (pointerdown) y el toque que se confirma (click), con 100 a
   300 ms en el medio. Si justo en ese ratito llega un dato y se rehace el
   HTML, el botón que tocaste **deja de existir** antes de que el toque se
   confirme: el navegador no dispara el click y no pasa nada. Tocás de nuevo,
   y de nuevo nada. Con buena conexión no se nota; con la conexión de un
   celular, pasa todo el tiempo.

   Tres reglas, entonces:
     1. mientras el dedo está apoyado, NO se redibuja;
     2. lo que llega se junta y se dibuja UNA vez, cuando dejó de llegar;
     3. con una hoja abierta tampoco: redibujar lo de atrás no sirve y puede
        cerrarla.
   Lo que queda pendiente se dibuja apenas se suelta el dedo.
   ========================================================= */
let refrescoPedido = false, refrescoTimer = null, tocando = false, tocandoDesde = 0;

document.addEventListener('pointerdown', () => { tocando = true; tocandoDesde = Date.now(); }, true);
['pointerup','pointercancel','click'].forEach(ev =>
  document.addEventListener(ev, () => {
    /* Un respiro después de soltar, para que el click llegue a destino. */
    setTimeout(() => { tocando = false; if (refrescoPedido) refrescarPronto(); }, 140);
  }, true));
/* Red de seguridad: si nunca llega el pointerup (el dedo se fue de la
   pantalla, la app pasó a segundo plano), no puede quedar trabado. */
setInterval(() => { if (tocando && Date.now() - tocandoDesde > 3000){ tocando = false; if (refrescoPedido) refrescarPronto(); } }, 1000);

const hojaAbierta = () => { const d = $('#hoja'); return !!(d && d.open); };

function refrescarPronto(){
  refrescoPedido = true;
  if (refrescoTimer) clearTimeout(refrescoTimer);
  refrescoTimer = setTimeout(() => {
    refrescoTimer = null;
    /* Las alarmas (SOS, pedido del DEA) no esperan: van en su propia capa y
       se dibujan aunque haya una hoja abierta. Antes, una garita con una hoja
       abierta no veía el SOS hasta cerrarla. */
    if (!tocando && hojaAbierta() && yo()) conRed('alarmas', pintarAlarmas);
    if (tocando || hojaAbierta()) return;     /* se reintenta al soltar o al cerrar */
    refrescoPedido = false;
    if (yo()) refrescar();
  }, 220);
}
/* Al cerrar una hoja se pone al día lo que quedó esperando. */
document.addEventListener('close', e => { if (e.target && e.target.id === 'hoja' && refrescoPedido) refrescarPronto(); }, true);

/* =========================================================
   TIRAS QUE AVANZAN SOLAS
   Las tiras de "Ushuaia hoy", las promociones del hotel y las secciones
   van pasando solas para que se vea todo sin tener que entrar. Se frenan
   cuando la persona las toca, cuando la app está en segundo plano y
   cuando el equipo pide menos movimiento. No es un cartel que parpadea:
   avanza despacio y con desplazamiento suave.
   ========================================================= */
const Tiras = {
  arrancar(){
    $$('[data-marq]').forEach(m => {
      this.acomodar(m);
      if (m.dataset.enganchada) return;
      m.dataset.enganchada = '1';
      const pausa = v => m.classList.toggle('quieta', v);
      ['pointerenter','focusin','touchstart','pointerdown'].forEach(ev => m.addEventListener(ev, () => pausa(true), { passive:true }));
      ['pointerleave','focusout','touchend','touchcancel'].forEach(ev => m.addEventListener(ev, () => setTimeout(() => pausa(false), 2500), { passive:true }));
    });
  },

  /* EL BUCLE SIN SALTO
     -------------------------------------------------------
     La cinta es el contenido repetido, y la animación lo corre exactamente
     el ancho de UNA copia: cuando termina, la copia siguiente está justo
     donde arrancó la primera y no se nota el corte.

     Eso sólo funciona si la cinta es MÁS ANCHA que su ventana. Con pocas
     propuestas y una pantalla grande, dos copias no alcanzan: al final queda
     un hueco vacío a la derecha y la vuelta al principio se ve como un
     salto. Acá se mide después de dibujar y se agregan copias hasta que
     sobre, y el paso se fija en píxeles exactos (no en 50 %, que depende de
     cuántas copias haya). La velocidad se mantiene pareja, unos 55 px por
     segundo, así una cinta larga no sale disparada. */
  acomodar(m){
    const pista = m.querySelector('.marq-pista'); if (!pista) return;
    const grupo = pista.querySelector('.marq-grupo'); if (!grupo) return;
    const ancho = grupo.getBoundingClientRect().width;
    if (!ancho) return;                       /* todavía no se dibujó */
    const copias = Math.max(2, Math.ceil((m.clientWidth + ancho) / ancho) + 1);
    for (let i = pista.children.length; i < copias; i++){
      const c = grupo.cloneNode(true);
      c.setAttribute('aria-hidden', 'true');
      pista.appendChild(c);
    }
    pista.style.setProperty('--marq-paso', ancho + 'px');
    pista.style.setProperty('--marq-dur', Math.max(14, Math.round(ancho / 55)) + 's');
  },
};
/* Si cambia el ancho de la ventana, las cintas se vuelven a medir. */
addEventListener('resize', () => { clearTimeout(Tiras._t); Tiras._t = setTimeout(() => $$('[data-marq]').forEach(m => Tiras.acomodar(m)), 200); });

/* =========================================================
   CUÁNTOS HAY EN LA APP AHORA
   Al lado del nombre va, en tiempo real: vecinos con la app abierta
   ahora / vecinos con cuenta aprobada / lotes del barrio (152). Cada app
   abierta se anota en barrio/presencia/<uid>/<equipo> y Firebase la borra
   sola cuando esa app se cierra o pierde la conexión (onDisconnect). Una
   persona con la app en el celular y en la computadora cuenta una vez;
   "en pantalla" quiere decir que no la tiene en segundo plano.
   ========================================================= */
const Presencia = {
  d: null,
  poner(v){ this.d = v || {}; if (yo() && $('#top')) conRed('encabezado', pintarTop); },
  /* Sin nube (modo local) la única app abierta es esta. */
  personas(){ return this.d ? Object.keys(this.d).filter(k => this.d[k] && typeof this.d[k] === 'object').length : 1; },
  enPantalla(){ return this.d ? Object.values(this.d).filter(eqs => eqs && typeof eqs === 'object' && Object.values(eqs).some(e => e && e.activa)).length : 1; },
  equipos(){ return this.d ? Object.values(this.d).reduce((n, eqs) => n + (eqs && typeof eqs === 'object' ? Object.keys(eqs).length : 0), 0) : 1; },
  inscriptos(){ return aLista(Store.s.users).filter(x => x && x.estado === 'aprobado' && x.casa !== 'Garita' && !esCorreoGarita(x.email)).length; },
  lotes(){ return +Store.s.config.casas || 152; },
  chip(){
    const n = this.personas(), ins = this.inscriptos(), lot = this.lotes();
    return `<button class="presencia" data-a="ver-presencia" aria-label="${n} con la app abierta, ${ins} vecinos con cuenta, ${lot} lotes" title="Con la app abierta ahora / vecinos con cuenta / lotes">
      <span class="pr-arriba"><i></i><b>${n}</b><span>/${ins}</span></span><span class="pr-lotes"><span class="pr-bar">/</span>${lot}<span class="pr-lt"> lotes</span></span></button>`;
  },
};
A['ver-presencia'] = () => {
  const P = Presencia, lotesCon = casasRegistradas();
  const fila = (n, t, x) => `<div class="it"><b class="pr-n">${n}</b><div class="txt"><b>${t}</b><span>${x}</span></div></div>`;
  hoja('Quiénes están en la app', `<div class="card lista">
    ${fila(P.personas(), 'Con la app abierta ahora', `${plural(P.enPantalla(), 'la tiene', 'la tienen')} en pantalla${P.equipos() > P.personas() ? ` · ${P.equipos()} equipos en total` : ''}`)}
    ${fila(P.inscriptos(), 'Vecinos con cuenta aprobada', `de ${plural(lotesCon, 'lote distinto', 'lotes distintos')}`)}
    ${fila(P.lotes(), 'Lotes del barrio', `${Math.max(0, P.lotes() - lotesCon)} todavía sin nadie en la app`)}</div>
    <p class="muted small" style="margin:10px 2px 0">Se actualiza solo. Una app cuenta como abierta mientras está conectada con el barrio; al cerrarla sale de la cuenta en unos segundos.</p>
    ${typeof Nube !== 'undefined' && Nube.activa() ? '' : `<p class="muted tiny" style="margin:6px 2px 0">Estás en modo local: la única app que se cuenta es esta.</p>`}`);
};

/* Estado de la conexión con la base del barrio: el puntito verde del
   encabezado deja de ser decorativo y dice la verdad. */
const Conexion = {
  estado: 'local',   /* local | conectando | vivo | caido */
  poner(e){ if (this.estado === e) return; this.estado = e; if (yo() && $('#top')) pintarTop(); },
  texto(){ return { local:'Modo local: los datos quedan en este equipo', conectando:'Conectando con la base del barrio…',
    vivo:'Conectado con el barrio', caido:'Sin conexión con el barrio: se reintenta solo' }[this.estado] || ''; },
};

/* =========================================================
   EL CHAT SE ABRE EN EL ÚLTIMO MENSAJE (pedido de Claudio, 10-10-2026:
   "que siempre se abra en el último mensaje y no en cualquier parte")
   Antes se bajaba solo #cuerpo, pero en el teléfono lo que se desliza
   muchas veces es la página entera, y además "volver al mismo lugar"
   (reponerScroll, a los 120 ms) lo devolvía a cualquier parte. Ahora, en
   toda ventana con un chat (garita, Administración, hotel, vecinos,
   supervisión), se baja al final al abrirla, varias veces mientras termina
   de acomodarse. Cuando llega un mensaje nuevo, baja solo si la persona ya
   estaba abajo (si subió a leer algo viejo, no se la mueve).
   ========================================================= */
const chatAbajo = { abrir:true };
function chatAlFinal(){
  const c = $('#cuerpo'); if (!c || !c.querySelector('.chat')) return;
  const bajar = () => { const cc = $('#cuerpo'); if (!cc || !cc.querySelector('.chat')) return; cc.scrollTop = cc.scrollHeight;
    const d = document.scrollingElement; if (d) d.scrollTop = d.scrollHeight; };
  scrollPendiente = null; bajar(); requestAnimationFrame(bajar); [150, 400, 900].forEach(t => setTimeout(bajar, t));
}
function chatEstabaAbajo(){
  const c = $('#cuerpo'), d = document.scrollingElement; if (!c || !c.querySelector('.chat')) return false;
  /* Se mira el que de verdad se desliza: #cuerpo o, en el teléfono, la página. */
  const resto = el => el && el.scrollHeight > el.clientHeight + 10 ? el.scrollHeight - el.clientHeight - el.scrollTop : 1e9;
  const lejos = Math.min(resto(c), resto(d));
  if (lejos === 1e9) return true;
  return lejos < 160;
}
function despuesDePintar(){
  if (chatAbajo.abrir) chatAlFinal(); chatAbajo.abrir = true;
  /* El buscador del "Más" de la garita sigue filtrando después de un redibujo. */
  if (typeof filtrarMas === 'function' && typeof masQ !== 'undefined' && masQ && document.getElementById('masBuscar')) filtrarMas();
  Fotos.hidratar($('#cuerpo') || document);
  $$('[data-qr]').forEach(el => pintarQR(el, el.dataset.qr));
  Tiras.arrancar();
  if (typeof Reloj !== 'undefined') Reloj.arrancar();
  const def = R[PILA[PILA.length - 1]?.id];
  if (def && def.alPintar) def.alPintar(PILA[PILA.length - 1].param);
  if (typeof Servicio !== 'undefined') conRed('servicio', () => Servicio.despues());
  /* El recorrido de bienvenida, la primera vez (js/recorrido.js). */
  if (typeof Recorrido !== 'undefined') conRed('recorrido', () => Recorrido.quizas());
  /* La frase del día: la perspectiva del acrílico y el tamaño de la letra (js/frase.js). */
  if (typeof Frase !== 'undefined') conRed('frase del día', () => Frase.despues());
}

/* =========================================================
   SONIDO
   Los navegadores no dejan sonar si el audio no se "despertó" antes con un
   toque de la persona. Por eso hay un solo AudioContext, que se despierta
   con el primer toque de la sesión y queda listo: así, cuando llega una
   alerta de otro equipo (que no es un toque), suena de verdad. Sin esto el
   SOS llegaba mudo a las demás terminales.
   ========================================================= */
const Sonido = {
  ctx: null,
  despertar(){
    try {
      if (!this.ctx) this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      if (this.ctx.state === 'suspended') this.ctx.resume();
    } catch(e){}
    return this.ctx;
  },
  /* notas: [frecuencia, cuándo empieza, cuánto dura] */
  /* `forzar`: lo que no puede pasar desapercibido (alguien esperando en la garita) suena igual. */
  tocar(notas, tipo = 'sine', vol = .18, forzar = false){
    if (Store.sesion?.sinSonido && !forzar) return;
    const ctx = this.despertar(); if (!ctx || ctx.state !== 'running') return;
    notas.forEach(([f, t, d = .5]) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = tipo; o.frequency.value = f;
      g.gain.setValueAtTime(0, ctx.currentTime + t);
      g.gain.linearRampToValueAtTime(vol, ctx.currentTime + t + .02);
      g.gain.exponentialRampToValueAtTime(.001, ctx.currentTime + t + d);
      o.connect(g); g.connect(ctx.destination);
      o.start(ctx.currentTime + t); o.stop(ctx.currentTime + t + d + .05);
    });
  },
  vibrar(patron){ try { if (navigator.vibrate) navigator.vibrate(patron); } catch(e){} },
};
['pointerdown','keydown','touchstart'].forEach(ev =>
  document.addEventListener(ev, () => Sonido.despertar(), { once:false, passive:true }));

/* =========================================================
   ALARMA SOS
   Cuando un vecino aprieta el SOS, en TODAS las terminales del barrio que
   estén abiertas en ese momento salta la pantalla roja titilante, suena UNA
   vez y dice qué pasa, en qué lote y quién la pidió.

   Lo que NO tiene que pasar (y pasaba): que alguien abra la app doce horas
   después y le salte una alerta vieja como si fuera nueva. Por eso:
     · a un vecino la pantalla roja le salta sólo si la alerta llega EN VIVO
       (creada hace menos de SOS_EN_VIVO) y este equipo todavía no la mostró;
     · una alerta vieja no salta ni suena: queda en la campanita;
     · en la campanita de cada app queda hasta que el vecino que la pidió
       marca "Ya está solucionado" (o, si no puede, la guardia la cierra).
   La guardia y la Administración siguen viendo la ficha completa mientras
   la alerta esté abierta: atenderla es su trabajo.
   ========================================================= */
const SOS_EN_VIVO = 3 * 60e3;          /* cuánto dura "recién llegada" */
const SOS_EN_CAMPANITA = 24 * 3600e3;  /* los vecinos dejan de verla pasado un día */
const SOS_ESTADO = { activa:'Activa', en_camino:'La guardia va en camino', atendida:'Atendida por la guardia · falta que el vecino confirme' };
/* Lo que ya saltó en este equipo se recuerda aunque se recargue la app. */
const sosMemoria = (clave) => {
  let ids = [];
  try { ids = JSON.parse(localStorage.getItem(clave) || '[]'); } catch(e){}
  const set = new Set(Array.isArray(ids) ? ids : []);
  const guardar = () => { try { localStorage.setItem(clave, JSON.stringify([...set].slice(-60))); } catch(e){} };
  return { has: id => set.has(id), add(id){ if (!set.has(id)){ set.add(id); guardar(); } }, delete(id){ if (set.delete(id)) guardar(); } };
};
const sosAvisadas = sosMemoria('bhc.sosAvisadas');   /* ya sonó y saltó acá */
const sosOcultas = sosMemoria('bhc.sosOcultas');     /* la sacaron de la pantalla con "Entendido" */
const sosEnPantalla = new Set();                      /* vecinos: las que saltaron en esta sesión */

/* Los pedidos del DEA viajan por el mismo canal (staff/sos, tipo 'dea') pero
   NO son un SOS para todo el barrio: los atiende la garita (ver PEDIDO DEL DEA). */
const sosAbiertas = () => aLista(Store.s.sos).filter(x => x && x.estado !== 'resuelta' && x.tipo !== 'dea');
/* Las que van en la campanita de quien mira. */
const sosEnCampanita = () => {
  const u = yo(); if (!u) return [];
  return sosAbiertas().filter(x => veGarita() || x.userId === u.id || Date.now() - x.at < SOS_EN_CAMPANITA)
    .sort((a, b) => b.at - a.at);
};
const sosQueVeo = () => {
  const u = yo(); if (!u) return [];
  return sosAbiertas().filter(x => !sosOcultas.has(x.id)).filter(x => {
    if (x.userId === u.id) return true;
    if (veGarita()) return x.estado !== 'atendida';
    return sosEnPantalla.has(x.id);
  });
};
function pintarAlarmas(){
  const box = $('#alarmas'); if (!box) return;
  const u = yo();
  if (!u){ box.innerHTML = ''; Dea.silencio(); return; }
  /* El propietario a distancia no está en el barrio: las alarmas de los
     vecinos (SOS, DEA) no le saltan. */
  if (esPropDistancia(u)){ box.innerHTML = ''; return; }
  /* La garita: un pedido del DEA tapa todo hasta que alguien sale con él. */
  if (Dea.pintarEnGarita(box)) return;
  /* Los vecinos del equipo de salud: la garita salió con el DEA y los
     necesita (js/v-cuidados.js, Respondedores). */
  if (typeof Respondedores !== 'undefined' && Respondedores.pintar(box)) return;
  /* Las que llegan en vivo y este equipo todavía no mostró: saltan y suenan una vez. */
  const recien = sosAbiertas().filter(x => x.userId !== u.id && x.estado !== 'atendida' && !sosAvisadas.has(x.id) && Date.now() - x.at < SOS_EN_VIVO);
  recien.forEach(x => { sosAvisadas.add(x.id); sosEnPantalla.add(x.id); sosOcultas.delete(x.id); });
  if (recien.length){
    /* La hoja es un diálogo modal y queda por encima de todo: se cierra para que se vea la alerta. */
    if (hojaAbierta()) cerrarHoja();
    Sonido.tocar([[988, 0, .35], [988, .28, .35], [988, .56, .5]], 'square', .16);
    Sonido.vibrar([400, 160, 400, 160, 400]);
    sosAvisoDelSistema(recien[0]);
  }
  /* A la guardia, una alerta vieja se le muestra (tiene que atenderla) pero
     no le suena de nuevo cada vez que abre la app. */
  sosAbiertas().forEach(x => sosAvisadas.add(x.id));
  const act = sosQueVeo();
  if (!act.length){ box.innerHTML = ''; return; }
  const s0 = act[0], t = TIPOS_SOS[s0.tipo] || TIPOS_SOS.otra;
  /* Retocado: la alerta en pantalla no parpadea mientras llegan datos. */
  morfar(box, `<div class="sos-pantalla" role="alertdialog" aria-label="Alerta SOS"><div class="sos-caja">
    ${s0.userId === u.id ? sosPanelMio(s0, t) : veGarita() ? sosPanelStaff(s0, t, act.length) : sosPanelVecino(s0, t)}
  </div></div>`);
  Fotos.hidratar(box);
}
/* Si la app está abierta pero en segundo plano, el aviso del sistema. */
function sosAvisoDelSistema(x){
  try {
    if (!('Notification' in window) || Notification.permission !== 'granted' || !document.hidden) return;
    const v = usuario(x.userId) || {}, t = TIPOS_SOS[x.tipo] || TIPOS_SOS.otra;
    new Notification(`SOS · ${t.nombre}`, { body:`${v.casa || ''} · ${v.nombre || ''}`, icon:'icons/icon-192.png', tag:'sos-' + x.id, requireInteraction:true });
  } catch(e){}
}
function sosPanelStaff(s0, t, cuantas){
  const u = usuario(s0.userId) || {};
  const punto = s0.coords || u.ubicacion;
  const mapa = punto ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(punto)}`
    : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent((Store.s.config.domicilio || '') + ' ' + (u.casa || ''))}`;
  const L = u.casa && typeof LOTES !== 'undefined' ? LOTES.find(l => 'Lote ' + l.lote === u.casa) : null;
  return `<div class="sos-cab">${I('siren')}<div><b>SOS · ${esc(t.nombre)}</b><span>${hace(s0.at)}${cuantas > 1 ? ` · y ${cuantas - 1} más` : ''}</span></div></div>
    <div class="sos-vecino">
      ${u.fotoCasa ? fotoHTML(u.fotoCasa, 'casa-foto grande') : `<span class="casa-foto grande vacia">${I('home')}</span>`}
      <div class="grow"><b>${esc(u.nombre || 'Vecino/a')}</b>
        <div class="sos-lote">${esc(u.casa || '')}${L ? ' · UF ' + L.uf : ''}</div>
        ${u.direccion ? `<div class="sos-dato">${esc(u.direccion)}</div>` : ''}
        ${u.integrantes ? `<div class="sos-dato">${I('users')} ${esc(u.integrantes)}</div>` : ''}
        ${s0.estado === 'en_camino' ? `<div class="sos-dato">${I('check')} Va en camino ${esc(nombreDe(s0.atiende))}</div>` : ''}</div></div>
    <div class="sos-botones">
      <a class="btn btn-block sos-b-claro" href="${mapa}" target="_blank" rel="noopener">${I('pin')}Cómo llegar${s0.coords ? ' (GPS de la alerta)' : u.ubicacion ? ' (ubicación del lote)' : ''}</a>
      ${u.tel ? `<a class="btn btn-block sos-b-tenue" href="${telLink(u.tel)}">${I('phone')}Llamar a ${esc((u.nombre || '').split(' ')[0])}</a>` : ''}
      ${esGuardia() ? `<div class="btns">
        ${s0.estado === 'activa' ? `<button class="btn btn-ok" data-a="sos-voy" data-id="${s0.id}">${I('check')}Voy en camino</button>` : ''}
        <button class="btn btn-sec" data-a="sos-atendida" data-id="${s0.id}">Ya la atendimos</button>
        <button class="btn btn-sec" data-a="sos-repetir" data-id="${s0.id}">${I('volume')}Repetir sonido</button>
      </div>
      ${s0.tipo === 'medica' && typeof cuentaHotel === 'function' && cuentaHotel() && typeof hotelInfo === 'function' && (hotelInfo().dea || hotelInfo().auxilios) ? `<button class="btn btn-block sos-b-tenue" data-a="sos-pedir-hotel" data-id="${s0.id}">${I('heart')}Pedir ayuda al hotel (${hotelInfo().dea ? 'DEA' : ''}${hotelInfo().dea && hotelInfo().auxilios ? ' y ' : ''}${hotelInfo().auxilios ? 'primeros auxilios' : ''})</button>` : ''}` : `<div class="btns"><button class="btn btn-sec grow" data-a="sos-entendido" data-id="${s0.id}">${I('check')}Entendido</button>
        <button class="btn btn-sec" data-a="sos-repetir" data-id="${s0.id}">${I('volume')}Repetir sonido</button></div>
      <p class="sos-nota">La atiende la garita. ${esSupervisor() ? 'Vos la seguís en vivo desde la supervisión; para coordinar, escribile a la garita.' : 'La Administración la sigue en vivo.'}</p>`}
      <a class="btn btn-block sos-b-oscuro" href="tel:${t.llamar}">${I('siren')}Llamar al ${t.llamar}</a>
    </div>`;
}
/* Lo que ve el resto del barrio: qué pasa, en qué lote y quién la pidió. */
function sosPanelVecino(s0, t){
  const u = usuario(s0.userId) || {};
  const medicaRespondedor = s0.tipo === 'medica' && yo()?.respondedor;
  return `<div class="sos-cab">${I('siren')}<div><b>SOS · ${esc(t.nombre)}</b><span>${hace(s0.at)}</span></div></div>
    <div class="sos-vecino">
      <div class="grow"><b>${esc(u.nombre || 'Un vecino')}</b>
        <div class="sos-lote">${esc(u.casa || 'Lote sin dato')}</div>
        ${s0.estado === 'en_camino' ? `<div class="sos-dato">${I('check')} La guardia va en camino</div>` : ''}</div></div>
    <div class="sos-texto">${medicaRespondedor
      ? 'Marcaste que sabés primeros auxilios. Si podés, acercate. La guardia ya fue avisada.'
      : s0.tipo === 'incendio' ? 'Alejate de la zona, no bloquees las calles y dejá paso a los bomberos. La guardia y la Administración ya fueron avisadas.'
      : s0.tipo === 'seguridad' ? 'Quedate adentro, cerrá con llave y no salgas a mirar. La guardia y la Administración ya fueron avisadas.'
      : s0.tipo === 'medica' ? 'La guardia ya fue avisada y está yendo. No bloquees la calle: puede venir una ambulancia.'
      : 'La guardia y la Administración ya fueron avisadas.'}</div>
    <div class="sos-botones">
      ${medicaRespondedor ? `<a class="btn btn-block sos-b-claro" href="tel:107">${I('heart')}Llamar al 107</a>` : ''}
      ${(() => { const punto = s0.coords || u.ubicacion;
        return punto ? `<a class="btn btn-block sos-b-claro" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(punto)}" target="_blank" rel="noopener">${I('pin')}Dónde está pasando${s0.coords ? ' (GPS de la alerta)' : ' (ubicación del lote)'}</a>` : ''; })()}
      <div class="btns"><button class="btn btn-sec grow" data-a="sos-entendido" data-id="${s0.id}">${I('check')}Entendido</button></div>
      <a class="btn btn-block sos-b-oscuro" href="tel:${t.llamar}">${I('phone')}Emergencias ${t.llamar}</a>
      <p class="sos-nota">Queda en tu campanita hasta que ${esc((u.nombre || 'el vecino').split(' ')[0])} avise que ya está solucionado.</p>
    </div>`;
}
function sosPanelMio(s0, t){
  return `<div class="sos-cab">${I('siren')}<div><b>Tu alerta está activa</b><span>${esc(t.nombre)} · ${hace(s0.at)}</span></div></div>
    <div class="sos-texto">${s0.estado === 'en_camino' ? `La guardia va en camino (${esc(nombreDe(s0.atiende))}). Quedate en un lugar seguro.`
      : s0.estado === 'atendida' ? 'La guardia la dio por atendida. Si ya está todo bien, confirmalo: así deja de figurar como emergencia en las apps del barrio.'
      : 'La guardia, la Administración y los vecinos ya la recibieron. Quedate en un lugar seguro.'}</div>
    <div class="sos-botones">
      <a class="btn btn-block sos-b-claro" href="tel:${t.llamar}">${I('phone')}Llamar al ${t.llamar}</a>
      ${Store.s.config.garitaTel ? `<a class="btn btn-block sos-b-tenue" href="${telLink(Store.s.config.garitaTel)}">${I('gate')}Llamar a la garita</a>` : ''}
      <div class="btns"><button class="btn btn-ok grow" data-a="sos-cancelar" data-id="${s0.id}">${I('check')}Ya está solucionado</button>
        <button class="btn btn-sec" data-a="sos-entendido" data-id="${s0.id}">Ocultar</button></div>
      <p class="sos-nota">"Ocultar" la saca de tu pantalla pero la alerta sigue abierta: la encontrás en la campanita.</p>
    </div>`;
}
/* Cómo se ve una alerta abierta dentro de la campanita. */
function sosEnLista(x){
  const u = yo(), v = usuario(x.userId) || {}, t = TIPOS_SOS[x.tipo] || TIPOS_SOS.otra, mia = x.userId === u.id;
  return `<div class="notif-sos">
    <span class="ic">${I('siren')}</span>
    <div class="txt"><b>SOS · ${esc(t.nombre)}</b>
      <span>${mia ? 'Tu alerta' : `${esc(v.casa || '')} · ${esc(v.nombre || 'Vecino/a')}`} · ${hace(x.at)}</span>
      <small>${SOS_ESTADO[x.estado] || ''}</small>
      <div class="btns">
        ${mia ? `<button class="btn btn-xs btn-ok" data-a="sos-cancelar" data-id="${x.id}">${I('check')}Ya está solucionado</button>` : ''}
        <button class="btn btn-xs btn-sec" data-a="sos-ver" data-id="${x.id}">Ver la alerta</button>
        ${!mia && esGuardia() ? `<button class="btn btn-xs btn-danger-soft" data-a="sos-cerrar" data-id="${x.id}">Cerrarla</button>` : ''}
      </div></div></div>`;
}
A['sos-repetir'] = () => { Sonido.tocar([[988, 0, .35], [988, .28, .35], [988, .56, .5]], 'square', .16); Sonido.vibrar([400, 160, 400]); };
/* "Entendido" saca el cartel de la pantalla de este vecino; la alerta sigue
   en su campanita hasta que quien la pidió avise que está solucionada. */
A['sos-entendido'] = el => { sosOcultas.add(el.dataset.id); sosEnPantalla.delete(el.dataset.id); pintarAlarmas(); pintarTop(); };
A['sos-ver'] = el => { cerrarHoja(); sosOcultas.delete(el.dataset.id); sosEnPantalla.add(el.dataset.id); pintarAlarmas(); };

/* =========================================================
   PEDIDO DEL DEA (pedido de Claudio, 25-09-2026)
   En Emergencias, al lado del corazón que late, el botón verde
   "SOLICITARLO". Para que no salga por un toque sin querer: hay que
   mantenerlo apretado 2 segundos y después contestar SÍ en una ventana
   grande ("ESTÁ POR SOLICITAR EL DEA. ¿ES UNA EMERGENCIA?"). NO = no pasó
   nada. SÍ = a la garita le salta la pantalla roja titilante con el lote y
   el apellido, "Llamar al 911" y "Voy en camino con el DEA", y suena sin
   parar (más aviso push con sonido) hasta que tocan "Voy en camino con el
   DEA". Ahí se le va la alarma y al vecino le llega que el DEA va en camino.
   Viaja en staff/sos con tipo 'dea' (esa carpeta ya la pueden escribir
   todos los vecinos y la lee la garita): no depende de reglas nuevas.
   ========================================================= */
const DEA_ESPERA = 2000, DEA_VIGENCIA = 6 * 3600e3;
const TIPO_DEA = { nombre:'Pedido del DEA', icon:'heart', llamar:'911' };
const apellidoDe = n => { const p = String(n || '').trim().split(/\s+/); return p.length > 1 ? p[p.length - 1] : p[0] || ''; };
const Dea = {
  timer: null, cuenta: null, bucle: null,
  pedidos: () => aLista(Store.s.sos).filter(x => x && x.tipo === 'dea' && x.estado === 'activa' && Date.now() - x.at < DEA_VIGENCIA).sort((a, b) => a.at - b.at),
  mio: () => { const u = yo(); return u ? aLista(Store.s.sos).filter(x => x && x.tipo === 'dea' && x.userId === u.id && x.estado !== 'resuelta' && Date.now() - x.at < 2 * 3600e3).sort((a, b) => b.at - a.at)[0] : null; },
  sonar(){ Sonido.tocar([[1175, 0, .3], [880, .32, .3], [1175, .64, .3], [880, .96, .4]], 'square', .2); Sonido.vibrar([500, 150, 500, 150, 500]); },
  silencio(){ if (this.bucle){ clearInterval(this.bucle); this.bucle = null; } },
  pintarEnGarita(box){
    const lista = esGuardia() ? this.pedidos() : [];
    if (!lista.length){ this.silencio(); return false; }
    const x = lista[0], v = usuario(x.userId) || {};
    if (!this.bucle){ this.sonar(); this.bucle = setInterval(() => this.sonar(), 2600); this.avisoDelSistema(x, v); }
    if (hojaAbierta()) cerrarHoja();   /* la hoja (diálogo modal) taparía la alarma */
    const L = v.casa && typeof LOTES !== 'undefined' ? LOTES.find(l => 'Lote ' + l.lote === v.casa) : null;
    const mapa = x.coords ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(x.coords)}` : '';
    box.innerHTML = `<div class="sos-pantalla dea-pantalla" role="alertdialog" aria-label="Emergencia: piden el DEA"><div class="sos-caja">
      <div class="sos-cab">${I('heart')}<div><b>EMERGENCIA · PIDEN EL DEA</b><span>${hace(x.at)}${lista.length > 1 ? ` · y ${lista.length - 1} pedido más` : ''}</span></div></div>
      <div class="sos-vecino">${v.fotoCasa ? fotoHTML(v.fotoCasa, 'casa-foto grande') : `<span class="casa-foto grande vacia">${I('home')}</span>`}
        <div class="grow"><b class="dea-apellido">${esc(apellidoDe(v.nombre) || 'Vecino/a').toUpperCase()}</b><div class="sos-dato">${esc(v.nombre || '')}</div>
          <div class="sos-lote">${esc(v.casa || 'Lote sin dato')}${L ? ' · UF ' + L.uf : ''}</div>
          ${v.direccion ? `<div class="sos-dato">${esc(v.direccion)}</div>` : ''}</div></div>
      <div class="sos-botones">
        <a class="btn btn-block sos-b-claro dea-911" href="tel:911">${I('phone')}LLAMAR AL 911</a>
        <button class="btn btn-block dea-voy" data-a="dea-voy" data-id="${x.id}">${I('heart')}VOY EN CAMINO CON EL DEA</button>
        ${mapa ? `<a class="btn btn-block sos-b-tenue" href="${mapa}" target="_blank" rel="noopener">${I('pin')}Dónde está (GPS del pedido)</a>` : ''}
        ${v.tel ? `<a class="btn btn-block sos-b-tenue" href="${telLink(v.tel)}">${I('phone')}Llamar a ${esc((v.nombre || '').split(' ')[0])}</a>` : ''}
        <p class="sos-nota">La alarma suena hasta que alguien de la garita toca "Voy en camino con el DEA".</p>
      </div></div></div>`;
    Fotos.hidratar(box);
    return true;
  },
  avisoDelSistema(x, v){
    try { if (!('Notification' in window) || Notification.permission !== 'granted' || !document.hidden) return;
      new Notification('🚨 EMERGENCIA · Piden el DEA', { body:`${v.casa || ''} · ${apellidoDe(v.nombre)}`, icon:'icons/icon-192.png', tag:'dea-' + x.id, requireInteraction:true }); } catch(e){}
  },
  /* El botón verde se mantiene apretado 2 segundos. */
  apretar(e){
    const b = e.target.closest && e.target.closest('#deaBtn'); if (!b) return;
    e.preventDefault(); if (Dea.timer) return;
    /* 13-11-2026: el ancho queda fijo al apretar; si no, al cambiar "SOLICITARLO" por "Mantené… 2" el botón se angostaba en vez de agrandarse. */
    b.style.minWidth = b.offsetWidth + 'px';
    Sonido.despertar(); b.classList.add('cargando'); Sonido.vibrar(40);
    const desde = Date.now(), txt = b.querySelector('span');
    let seg = 0;   /* 13-11-2026: vibra cada segundo mientras se mantiene, como el SOS */
    Dea.cuenta = setInterval(() => { const p = Math.min(1, (Date.now() - desde) / DEA_ESPERA), sg = Math.floor((Date.now() - desde) / 1000);
      if (sg > seg && p < 1){ seg = sg; Sonido.vibrar(30); }
      b.style.setProperty('--dea-carga', (p * 100).toFixed(1) + '%'); if (txt) txt.textContent = p < 1 ? `Mantené… ${Math.ceil((DEA_ESPERA - (Date.now() - desde)) / 1000)}` : 'SOLICITARLO'; }, 50);
    Dea.timer = setTimeout(() => { Dea.soltar(false); Sonido.vibrar([90, 60, 90]); Dea.preguntar(); }, DEA_ESPERA);
  },
  soltar(cancelado = true){
    const b = $('#deaBtn');
    if (Dea.timer){ clearTimeout(Dea.timer); Dea.timer = null; }
    if (Dea.cuenta){ clearInterval(Dea.cuenta); Dea.cuenta = null; }
    if (!b) return;
    const estaba = b.classList.contains('cargando');
    b.classList.remove('cargando'); b.style.removeProperty('--dea-carga'); b.style.removeProperty('min-width');
    const txt = b.querySelector('span'); if (txt) txt.textContent = 'SOLICITARLO';
    if (cancelado && estaba) toast('Para pedir el DEA, mantené apretado el botón 2 segundos', 'heart');
  },
  preguntar(){
    hoja('¿Es una emergencia?', `<div class="dea-pregunta">${I('heart')}<p>ESTÁ POR SOLICITAR EL DEA,<br>¿ES UNA EMERGENCIA?</p></div>
      <div class="dea-sino"><button class="btn dea-si" data-a="dea-si">SÍ</button><button class="btn btn-sec dea-no" data-a="dea-no">NO</button></div>
      <p class="muted small" style="margin:12px 0 0;text-align:center">SÍ: a la garita le salta la alarma con tu lote y tu apellido. NO: no se manda nada.</p>`);
  },
};
document.addEventListener('pointerdown', e => Dea.apretar(e));
['pointerup','pointercancel'].forEach(t => document.addEventListener(t, () => { if (Dea.timer) Dea.soltar(true); }));
document.addEventListener('pointermove', e => {
  if (!Dea.timer) return; const b = $('#deaBtn'); if (!b) return; const r = b.getBoundingClientRect();
  if (e.clientX < r.left - 24 || e.clientX > r.right + 24 || e.clientY < r.top - 24 || e.clientY > r.bottom + 24) Dea.soltar(true);
});
document.addEventListener('click', e => { if (e.target.closest && e.target.closest('#deaBtn')) e.preventDefault(); });
window.addEventListener('blur', () => { if (Dea.timer) Dea.soltar(false); });
A['dea-no'] = () => { cerrarHoja(); toast('No se mandó nada', 'check'); };
A['dea-si'] = () => {
  const u = yo(); if (!u) return;
  if (Dea.mio()){ cerrarHoja(); toast('Tu pedido del DEA ya está en la garita', 'heart'); return; }
  const id = uid(), apellido = apellidoDe(u.nombre);
  Store.cambiar(s => {
    s.sos.unshift({ id, userId:u.id, tipo:'dea', at:Date.now(), estado:'activa' });
    s.bitacora.unshift({ id:uid(), autor:'sistema', tipo:'incidente', texto:`Pedido del DEA desde ${u.casa} (${u.nombre}).`, at:Date.now() });
    notificar(s, { para:'rol:admin', titulo:'Emergencia: piden el DEA', texto:`${u.casa} · ${apellido}`, icon:'heart', color:'danger', link:'emergencias', urgente:true });
  });
  if (navigator.geolocation) navigator.geolocation.getCurrentPosition(pos => {
    const coords = `${pos.coords.latitude.toFixed(5)},${pos.coords.longitude.toFixed(5)}`;
    Store.cambiar(s => { const x = s.sos.find(o => o.id === id); if (x) x.coords = coords; });
  }, () => {}, { enableHighAccuracy:true, timeout:8000 });
  if (typeof Push !== 'undefined') Push.enviar({ para:['rol:guardia', 'rol:supervisor'], titulo:'🚨 EMERGENCIA · Piden el DEA', texto:`${u.casa} · ${apellido}`, tag:'dea-' + id, urgente:true, sonido:'sos', link:'garita' });
  const g = Store.s.config.garitaTel || contactoTel('Garita');
  hoja('Pedido enviado a la garita', `<div class="aviso a-danger latido">${I('heart')}<div class="txt"><b>La garita ya recibió tu pedido del DEA</b>Mientras llega, llamá al 911 y, si sabés, empezá la reanimación (RCP).</div></div>
    <div class="btns" style="margin-top:6px"><a class="btn btn-danger" href="tel:911">${I('phone')}Llamar al 911</a>
      ${g ? `<a class="btn btn-sec" href="${telLink(g)}">${I('gate')}Llamar a la garita</a>` : ''}</div>
    <p class="muted small" style="margin:14px 0 0">Cuando alguien de la garita salga con el DEA, te llega un aviso.</p>`);
};
/* "Voy en camino con el DEA" hace dos cosas (pedido de Claudio, 27-09):
   le avisa al vecino que pidió el DEA y, con el mismo toque, a los vecinos
   del equipo de salud o con RCP (Respondedores, en js/v-cuidados.js). */
A['dea-voy'] = el => {
  Dea.silencio();
  let x = null, quienes = [];
  Store.cambiar(s => {
    x = s.sos.find(o => o.id === el.dataset.id); if (!x) return;
    x.estado = 'en_camino'; x.atiende = yo().id; x.enCaminoAt = Date.now();
    s.bitacora.unshift({ id:uid(), autor:yo().id, tipo:'incidente', texto:`Sale el DEA hacia ${usuario(x.userId)?.casa || ''}.`, at:Date.now() });
    notificar(s, { para:x.userId, titulo:'El DEA va en camino', texto:'La garita salió con el desfibrilador.', icon:'heart', color:'ok', urgente:true, sonido:true });
    notificar(s, { para:'rol:admin', titulo:'El DEA va en camino', texto:usuario(x.userId)?.casa || '', icon:'heart', color:'ok' });
    if (typeof Respondedores !== 'undefined'){
      quienes = Respondedores.alertar(s, x);
      if (quienes.length) s.bitacora.unshift({ id:uid(), autor:yo().id, tipo:'incidente', texto:`Aviso a ${plural(quienes.length, 'vecino del equipo de salud', 'vecinos del equipo de salud')} por el DEA a ${usuario(x.userId)?.casa || ''}.`, at:Date.now() });
    }
  });
  if (x && quienes.length) Respondedores.empujar(x, quienes);
  toast(quienes.length ? `Avisamos al vecino y a ${plural(quienes.length, 'vecino del equipo de salud', 'vecinos del equipo de salud')}` : 'Avisamos al vecino: el DEA va en camino', 'heart');
};
A['dea-listo'] = el => {
  Store.cambiar(s => { const x = s.sos.find(o => o.id === el.dataset.id); if (!x) return; x.estado = 'resuelta'; x.resueltaAt = Date.now(); x.resuelve = yo().id; });
  toast('Listo, pedido cerrado', 'check');
};

function pitido(){ Sonido.tocar([[880, 0, .22], [880, .35, .22], [880, .7, .22]], 'square', .1); Sonido.vibrar([300, 150, 300, 150, 300]); }

/* ---------------- modo día y modo noche ----------------
   En automático manda el sol de Ushuaia, no el reloj del equipo ni el
   ajuste del sistema: de día la app va clara y de noche, oscura. En
   invierno eso significa que a las 17:30 ya cambia sola. */
function aplicarTema(){
  const t = Store.sesion?.tema || 'auto';
  const modo = t === 'auto' ? (Clima.esDeDia() ? 'light' : 'dark') : t;
  document.documentElement.setAttribute('data-theme', modo);
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', modo === 'dark' ? '#0a1315' : '#0b3c47');
}
const modoActual = () => document.documentElement.getAttribute('data-theme') === 'dark' ? 'noche' : 'día';

/* ---------------- bienvenida (sin sesión) ---------------- */
function pintarBienvenida(modo = 'inicio'){
  const pend = Store.sesion.pendienteEmail && Store.s.users.find(u => u.email === Store.sesion.pendienteEmail);
  const nube = Nube.activa();
  const c = Store.s.config;
  const grupo = (t, campos, ayuda = '') => `<section class="grupo"><h3>${t}</h3>${campos}${ayuda ? `<p class="grupo-ayuda">${ayuda}</p>` : ''}</section>`;
  const campo = (label, input, ancho = '') => `<div class="field ${ancho}"><label>${label}</label>${input}</div>`;
  /* 07-10: quien supervisa la guardia no vive en el barrio: elige "Supervisión" (la Administración lo habilita). */
  const selectLote = (sel = '') => `<select name="casa" required><option value="">Elegí tu lote…</option>${LOTES.map(l => `<option value="Lote ${l.lote}" ${'Lote ' + l.lote === sel ? 'selected' : ''}>${esc(nombreLote(l))}</option>`).join('')}
    <optgroup label="No vivo en el barrio"><option value="Supervisión" ${sel === 'Supervisión' ? 'selected' : ''}>Supervisión de la guardia</option></optgroup></select>`;

  let titulo, bajada, cuerpo, pie = '';

  if (modo === 'entrar'){
    titulo = 'Entrar';
    bajada = 'Con el correo y la clave de tu cuenta.';
    cuerpo = `<form data-f="entrar">
      ${grupo('Tu acceso',
        campo('Correo', `<input name="email" type="email" required autocomplete="username" inputmode="email" placeholder="tucorreo@mail.com" value="${esc(Store.sesion.pendienteEmail || '')}">`) +
        campo(nube ? 'Contraseña' : 'Clave de vecino', `<input name="clave" type="${nube ? 'password' : 'text'}" required autocomplete="current-password" placeholder="${nube ? '••••••••' : 'VEC-XXXX'}" ${nube ? '' : 'style="text-transform:uppercase;letter-spacing:2px"'}>`))}
      <button class="btn btn-pri btn-block btn-grande">${I('login')}Entrar</button>
      ${nube ? `<button type="button" class="btn btn-sec btn-block" data-a="olvide">Olvidé mi contraseña</button>` : ''}
      ${nube && typeof Push !== 'undefined' && Push.esIOS() && !Push.instalada() ? `<p class="tiny" style="opacity:.85;margin:12px 0 0;line-height:1.5">${I('smartphone')} <b>En iPhone, instalá la app</b> para no tener que volver a entrar: Safari → Compartir → "Agregar a inicio". Si se usa desde Safari y pasa una semana sin abrirla, Safari borra la sesión (es una regla de Apple). Tampoco la abras desde un enlace de WhatsApp o del correo: se abre en otro navegador, sin tu sesión.</p>` : ''}
    </form>`;
    pie = `<button class="enlace" data-a="bienvenida" data-v="inicio">${I('left')}Volver</button>
           <button class="enlace" data-a="bienvenida" data-v="registro">Todavía no tengo cuenta</button>`;
  }

  else if (modo === 'registro'){
    titulo = 'Inscribite';
    bajada = 'La Administración revisa el pedido y te habilita.';
    cuerpo = `<form data-f="registro">
      ${grupo('Quién sos',
        campo('Nombre y apellido', `<input name="nombre" required maxlength="60" autocomplete="name" placeholder="Como figura en la escritura">`) +
        `<div class="grid2">${campo('DNI', `<input name="dni" required inputmode="numeric" pattern="[0-9.]{7,11}" maxlength="11" placeholder="Sin puntos">`)}
          ${campo('Tu lote', selectLote())}</div>` +
        /* 07-10-2026: decide quién maneja el lote si está alquilado (ver esPropDistancia en core.js). */
        campo('¿Qué sos del lote?', `<select name="relacion"><option value="propietario">Propietario/a</option><option value="cotitular">Cotitular</option><option value="inquilino">Inquilino/a (lo alquilo)</option><option value="familiar">Familiar o conviviente</option></select>`),
        `El barrio tiene ${lotesVecinos().length} lotes de vecinos. Si no encontrás el tuyo, escribinos. Si alquilás, elegí Inquilino/a: el día a día del lote pasa a ser tuyo y el propietario ve solo lo de dueño.`)}
      ${grupo('Cómo te contactamos',
        campo('Correo', `<input name="email" type="email" required maxlength="80" autocomplete="email" inputmode="email" placeholder="tucorreo@mail.com">`) +
        campo('Teléfono o WhatsApp', `<input name="tel" inputmode="tel" maxlength="20" autocomplete="tel" placeholder="549 2901 …">`),
        'Al correo te llega el estado de tu inscripción.')}
      ${grupo('Tu profesión u oficio (opcional)',
        campo('A qué te dedicás', `<input name="profesion" maxlength="60" placeholder="Médico, electricista, abogada, clases de inglés…">`) +
        `<label class="check"><input type="checkbox" name="publicar"><span>Publicarlo en <b>El barrio → Profesionales y oficios</b>, con mi teléfono, para que los vecinos me puedan contactar.</span></label>`,
        'Lo podés cambiar cuando quieras desde Mi casa.')}
      ${nube ? grupo('Tu contraseña', campo('Elegila', `<input name="clave" type="password" required minlength="6" autocomplete="new-password" placeholder="Mínimo 6 caracteres">`), 'Es personal. Si en tu casa hay más de un vecino, cada uno tiene la suya.') : ''}
      ${grupo('Privacidad',
        `<label class="check"><input type="checkbox" name="acepto" required><span>Acepto que la Administración use estos datos solo para la vida del barrio y el control de acceso (Ley 25.326). Puedo pedir verlos, corregirlos o borrarlos.</span></label>
         <label class="check"><input type="checkbox" name="aceptoTerminos" required><span>Leí y acepto los <button type="button" class="link" data-a="ver-legal">Términos de uso y el deslinde de responsabilidad</button>.</span></label>`)}
      <button class="btn btn-pri btn-block btn-grande">${I('send')}Enviar mi inscripción</button>
    </form>`;
    pie = `<button class="enlace" data-a="bienvenida" data-v="inicio">${I('left')}Volver</button>
           <button class="enlace" data-a="bienvenida" data-v="entrar">Ya tengo cuenta</button>`;
  }

  else if (modo === 'completar'){
    titulo = Nube.libre ? 'Sos la primera cuenta' : 'Completá tu ficha';
    bajada = Nube.libre ? 'Con estos datos quedás como Administración del barrio.' : 'Tu cuenta existe pero le falta la ficha de vecino.';
    cuerpo = `<form data-f="completar">
      ${grupo('Quién sos',
        campo('Nombre y apellido', `<input name="nombre" required maxlength="60" autocomplete="name">`) +
        `<div class="grid2">${campo('DNI', `<input name="dni" required inputmode="numeric" maxlength="11" placeholder="Sin puntos">`)}
          ${campo('Tu lote', selectLote())}</div>`)}
      ${grupo('Contacto', campo('Teléfono o WhatsApp', `<input name="tel" inputmode="tel" maxlength="20" autocomplete="tel">`))}
      <button class="btn btn-pri btn-block btn-grande">${I('check')}Completar mi ficha</button>
    </form>`;
    pie = `<button class="enlace" data-a="salir-espera">Salir</button>`;
  }

  else if (modo === 'espera'){
    titulo = 'Inscripción enviada';
    bajada = 'La Administración la revisa y te avisa por correo.';
    cuerpo = `<div class="aviso a-warn">${I('clock')}<div class="txt"><b>En revisión</b>Podés cerrar la app: cuando te habiliten, entrás con tu correo y tu contraseña.</div></div>`;
    pie = `<button class="enlace" data-a="salir-espera">Salir</button>`;
  }

  else {
    titulo = 'Bienvenido al barrio';
    bajada = 'Tus visitas pasan con un QR, la guardia te avisa al instante y el resto está a un toque: las expensas, los mensajes privados con tus vecinos, las votaciones, el clima y los vuelos de Ushuaia, y todo lo que pasa entre vecinos.';
    cuerpo = `
      ${pend && pend.estado === 'pendiente' ? `<div class="aviso a-warn">${I('clock')}<div class="txt"><b>Tu inscripción está en revisión</b>Cuando la aprueben te llega un correo.${pend.token ? `<div class="acciones"><button class="btn btn-xs btn-sec" data-a="ver-inscripcion" data-v="${pend.token}">Ver mi inscripción</button></div>` : ''}</div></div>` : ''}
      ${pend && pend.estado === 'rechazado' ? `<div class="aviso a-danger">${I('x')}<div class="txt"><b>Tu pedido no fue aprobado</b>Comunicate con la Administración.</div></div>` : ''}
      <div class="portal-acciones">
        <button class="btn btn-pri btn-block btn-grande" data-a="bienvenida" data-v="entrar">${I('login')}Entrar</button>
        <button class="btn btn-sec btn-block btn-grande" data-a="bienvenida" data-v="registro">${I('user')}Soy vecino nuevo</button>
      </div>
      ${nube ? '' : MODO_MANUAL ? `<p class="grupo-ayuda">Elegí una función en el menú del manual: la guía entra por vos con la cuenta que corresponde.</p>` : `<section class="grupo"><h3>Probar la demo</h3><div class="demo">
        <button data-a="demo" data-v="u_claudio">Claudio · Lote 148</button>
        <button data-a="demo" data-v="u_lucia">Lucía · Lote 42</button>
        <button data-a="demo" data-v="u_diego">Diego · Lote 18</button>
        <button data-a="demo" data-v="u_garita">Guardia</button>
        <button data-a="demo" data-v="u_admin">Administración</button>
        <button data-a="demo" data-v="u_super">Supervisión</button></div>
        <p class="grupo-ayuda">Datos inventados, solo para mirar cómo funciona.</p></section>`}`;
  }

  $('#app').innerHTML = `
    <div class="portal">
      <div class="portal-foto" style="background-image:url('${Clima.portada()}')"></div>
      <div class="portal-contenido">
        <header class="portal-marca"><span class="logo">${LOGO}</span>
          <div><b>Barrio ${esc(c.nombre)}</b><small>${esc(c.ciudad)}</small></div></header>
        <div class="portal-lema"><h1>El barrio inteligente<br>del fin del mundo</h1>
          ${(() => { const cl = Clima.d?.c; if (!cl) return '';
            const [desc, ico] = Clima.cod(cl.weather_code);
            return `<div class="portal-clima">${I(ico)}<b>${Math.round(cl.temperature_2m)}°</b><span>${esc(desc)} · ráfagas ${Math.round(cl.wind_gusts_10m)} km/h</span></div>`; })()}
          ${typeof Agua !== 'undefined' ? `<div class="portal-clima portal-agua" id="portalAgua" title="${esc(Agua.FUENTE)}" ${Agua.html() ? '' : 'hidden'}>${Agua.html()}</div>` : ''}</div>
        <div class="portal-caja">
          <header class="portal-cab"><h2>${esc(titulo)}</h2><p>${esc(bajada)}</p></header>
          ${cuerpo}
          ${pie ? `<nav class="portal-enlaces">${pie}</nav>` : ''}
        </div>
        <footer class="portal-pie">
          <a href="tel:911">${I('phone')}Emergencias 911</a>
          ${c.garitaTel ? `<a href="${telLink(c.garitaTel)}">${I('gate')}Garita</a>` : ''}
          <span class="version">v${esc(window.VERSION || 'sin sellar')}</span>
        </footer>
      </div>
    </div>`;
}

/* ¿La persona está escribiendo en el portal? Si Firebase tarda y contesta
   tarde que la sesión seguía abierta, no se le borra de un plumazo lo que
   estaba tecleando: se le avisa y decide ella. */
function portalEnUso(){
  const portal = $('.portal'); if (!portal) return false;
  return $$('input', portal).some(i => i.type !== 'checkbox' && String(i.value || '').trim().length > 1);
}
function avisarSesionAbierta(){
  const u = yo(); if (!u) return;
  if ($('#sesionAbierta')) return;
  const bar = document.createElement('div');
  bar.id = 'sesionAbierta';
  bar.className = 'barra-sesion';
  bar.innerHTML = `<div class="txt"><b>Tu sesión ya estaba abierta</b><span>Entraste antes como ${esc(u.email || u.nombre)}.</span></div>
    <button class="btn btn-xs btn-pri" data-a="seguir-sesion">Seguir</button>
    <button class="btn btn-xs btn-sec" data-a="salir-y-entrar">Otra cuenta</button>`;
  document.body.appendChild(bar);
}
A['seguir-sesion'] = () => { $('#sesionAbierta')?.remove(); pintar(); };
A['salir-y-entrar'] = async () => { $('#sesionAbierta')?.remove(); await Nube.salir(); Store.sesion.userId = null; Store.guardarSesion(); pintarBienvenida('entrar'); };

/* En la inscripción: si el correo es el de la garita, no se piden lote ni DNI. */
document.addEventListener('input', e => {
  const i = e.target; if (i.name !== 'email' || !i.closest('form[data-f="registro"]')) return;
  const f = i.form, g = esCorreoGarita(i.value);
  ['nombre', 'dni', 'casa'].forEach(n => { const el = f.elements[n]; if (!el) return; el.required = !g; const c = el.closest('.field'); if (c) c.hidden = g; });
  let nota = f.querySelector('.nota-garita');
  if (g && !nota){ nota = document.createElement('div'); nota.className = 'aviso a-info nota-garita';
    nota.innerHTML = `${I('shield')}<div class="txt"><b>Cuenta de la garita</b>Es una sola para todos los turnos. Cuando la Administración la apruebe, entra con este correo y ve solamente lo de la garita.</div>`;
    i.closest('.grupo')?.after(nota); }
  if (!g && nota) nota.remove();
});

/* ---------------- avisos ----------------
   La campanita muestra SOLO lo que todavía no viste. Cada aviso que abrís
   desaparece de la lista y resta del número; "Marcar todos como vistos"
   la deja vacía. Lo único que no se va con un toque es un SOS abierto:
   queda arriba de todo hasta que el vecino que lo pidió avisa que ya está
   solucionado. */
function abrirNotifs(){
  const sos = sosEnCampanita();
  const ns = noLeidas().slice(0, 80);
  if (!sos.length && !ns.length)
    return hoja('Avisos', `<div class="vacio">${I('bell')}<b>No tenés avisos nuevos</b><span class="muted small">Cuando llegue uno, lo vas a ver con un número en la campanita.</span></div>`);
  hoja('Avisos', `
    ${sos.map(sosEnLista).join('')}
    ${ns.length ? `<div class="notifs-cab"><span>${plural(ns.length, 'aviso sin ver', 'avisos sin ver')}</span>
      <button class="btn btn-xs btn-sec" data-a="notifs-leidas">${I('check')}Marcar todos como vistos</button></div>
    ${ns.map(n => `<button class="notif nueva" data-a="notif" data-id="${n.id}">
      <span class="ic ic-${n.color || 'brand'}">${I(n.icon || 'bell')}</span>
      <span class="txt"><b>${esc(n.titulo)}</b>${n.texto ? `<span>${esc(n.texto)}</span>` : ''}<time>${hace(n.at)}</time></span>${I('right')}</button>`).join('')}` : ''}`);
}
/* Abrir un aviso da por vistos también sus repetidos (mismo título, texto
   y ventana): en la campanita se muestran como uno solo. */
const marcarVistoAviso = (n, u) => {
  const k = claveAviso(n);
  [n, ...noLeidasTodas().filter(x => x !== n && claveAviso(x) === k)].forEach(x => { const l = listaDe(x, 'leidas'); if (!l.includes(u.id)) l.push(u.id); });
};
A['notifs'] = abrirNotifs;
A['notifs-leidas'] = () => { const u = yo(); Store.cambiar(() => noLeidasTodas().forEach(n => marcarVistoAviso(n, u))); pintarTop(); abrirNotifs(); };
/* Abrir un aviso lo da por visto: si lleva a una ventana, va ahí; si no,
   se lee entero en la hoja y al cerrarla ya no está en la lista. */
A['notif'] = el => {
  const u = yo(); const n = aLista(Store.s.notifs).find(x => x.id === el.dataset.id); if (!n) return;
  Store.cambiar(() => marcarVistoAviso(n, u));
  pintarTop();
  /* Los avisos del tiempo van a "Ushuaia hoy"; uno que "lleva" a la
     portada (donde ya se está) se lee acá, en vez de no hacer nada. */
  const link = typeof ICONOS_CLIMA !== 'undefined' && ICONOS_CLIMA.includes(n.icon) && (!n.link || n.link === 'inicio') ? 'ushuaia' : n.link;
  if (link && R[link.split(':')[0]] && link.split(':')[0] !== inicioId() && ventanaPermitida(link.split(':')[0])){ cerrarHoja(); const [id, p] = link.split(':'); abrir(id, p || ''); return; }
  const quedan = noLeidas().length + sosEnCampanita().length;
  /* "En la garita: … ¿Lo dejamos pasar?" se contesta desde el mismo aviso
     (10-10-2026: Mónica tocaba el aviso y solo tenía "Listo"; el aviso
     quedaba y parecía que la visita seguía esperando). */
  const lid = n.llegadaId || (/^llegadas:/.test(n.ref || '') ? n.ref.split(':')[1] : '');
  const lleg = lid ? aLista(Store.s.llegadas).find(x => x && x.id === lid) : null;
  const resp = !lleg ? '' : lleg.estado === 'consultando'
    ? `<div class="btns" style="margin-top:14px"><button class="btn btn-ok grow" data-a="llegada-si" data-id="${lleg.id}">${I('check')}Que pase</button><button class="btn btn-danger-soft grow" data-a="llegada-no" data-id="${lleg.id}">No lo conozco</button></div>`
    : `<p class="muted small" style="margin:12px 0 0">${I('check')} Ya contestó ${lleg.respondio === u.id ? 'vos' : esc(nombreDe(lleg.respondio).split(' ')[0] || 'alguien del lote')}: ${lleg.estado === 'autorizado' ? 'que pase' : 'no pasa'}.</p>`;
  /* "Listo" no resolvía nada (Claudio, 10-10-2026: "¿para qué sirve?"):
     en un aviso que pide contestar, los únicos botones son la respuesta;
     en los demás, "Cerrar" dice lo que hace. */
  const decide = !!(lleg && lleg.estado === 'consultando');
  hoja('Aviso', `<div class="aviso-leido"><span class="ic ic-${n.color || 'brand'}">${I(n.icon || 'bell')}</span>
      <div><b>${esc(n.titulo)}</b><time>${hace(n.at)}</time></div></div>
    ${n.texto ? `<p class="aviso-leido-texto">${esc(n.texto)}</p>` : ''}${resp}
    ${decide ? (quedan ? `<div class="btns" style="margin-top:12px"><button class="btn btn-sm btn-sec" data-a="notifs">${I('left')}Ver ${plural(quedan, 'aviso más', 'avisos más')}</button></div>` : '')
      : `<div class="btns" style="margin-top:16px">${quedan ? `<button class="btn btn-sec" data-a="notifs">${I('left')}Ver ${plural(quedan, 'aviso más', 'avisos más')}</button>` : ''}
      <button class="btn btn-pri grow" data-a="cerrar-hoja">Cerrar</button></div>`}`);
};

/* ---------------- SOS ----------------
   Un solo toque. Antes había que mantenerlo apretado 1,2 segundos: nadie lo
   adivinaba y parecía roto. Ahora abre al instante la lista de emergencias, y
   la alerta recién sale cuando se elige una: ese segundo toque es la
   confirmación, así no se dispara sola en el bolsillo. */
const TIPOS_SOS = {
  medica:    { nombre:'Emergencia médica', icon:'heart', llamar:'107' },
  seguridad: { nombre:'Seguridad / intrusión', icon:'shield', llamar:'101' },
  incendio:  { nombre:'Incendio', icon:'flame', llamar:'100' },
  otra:      { nombre:'Otra emergencia', icon:'alert', llamar:'911' },
};
/* Se mantiene apretado TRES SEGUNDOS. Mientras se aprieta, el botón se va
   llenando de rojo cada vez más fuerte y cuenta 3, 2, 1: así se ve que algo
   está pasando y no queda la duda de si anda o no. Soltar antes lo cancela,
   con un aviso que explica qué hacer. Los tres segundos son a propósito:
   evitan que la alerta salga sola desde el bolsillo, y a la vez el gesto es
   inequívoco cuando de verdad hace falta.
   Se usan eventos de puntero, que en iPhone, Android y computadora son los
   mismos; si el navegador fuese muy viejo, quedan los de toque y de mouse. */
const SOS_ESPERA = 3000;
let sosTimer = null, sosCuenta = null;
function sosSoltar(cancelado = true){
  const b = $('#sosBtn');
  if (sosTimer){ clearTimeout(sosTimer); sosTimer = null; }
  if (sosCuenta){ clearInterval(sosCuenta); sosCuenta = null; }
  if (!b) return;
  const estaba = b.classList.contains('cargando');
  b.classList.remove('cargando');
  b.style.removeProperty('--sos-carga'); b.style.removeProperty('min-width');
  const txt = b.querySelector('span'); if (txt) txt.textContent = 'SOS';
  if (cancelado && estaba) toast('Mantené apretado el SOS 3 segundos para pedir ayuda', 'siren');
}
function sosApretar(e){
  const b = e.target.closest('#sosBtn'); if (!b) return;
  e.preventDefault();
  if (sosTimer) return;
  Sonido.despertar();
  /* 13-11-2026: el ancho queda fijo al apretar (al pasar de "SOS" a "3" se angostaba en vez de agrandarse). */
  b.style.minWidth = b.offsetWidth + 'px';
  b.classList.add('cargando');
  const txt = b.querySelector('span');
  const desde = Date.now();
  let seg = 0;
  Sonido.vibrar(40);
  sosCuenta = setInterval(() => {
    const p = Math.min(1, (Date.now() - desde) / SOS_ESPERA);
    b.style.setProperty('--sos-carga', (p * 100).toFixed(1) + '%');
    const quedan = Math.ceil((SOS_ESPERA - (Date.now() - desde)) / 1000);
    if (txt) txt.textContent = quedan > 0 ? String(quedan) : 'SOS';
    /* Una vibración cortita por cada segundo que pasa (13-11-2026). */
    const sg = Math.floor((Date.now() - desde) / 1000); if (sg > seg && p < 1){ seg = sg; Sonido.vibrar(30); }
  }, 50);
  sosTimer = setTimeout(() => {
    sosSoltar(false);
    Sonido.vibrar([90, 60, 90]);
    elegirSOS();
  }, SOS_ESPERA);
}
document.addEventListener('pointerdown', sosApretar);
['pointerup','pointercancel'].forEach(t => document.addEventListener(t, () => sosSoltar(true)));
/* Si el dedo se va del botón, también se cancela. */
document.addEventListener('pointermove', e => {
  if (!sosTimer) return;
  const b = $('#sosBtn'); if (!b) return;
  const r = b.getBoundingClientRect();
  if (e.clientX < r.left - 24 || e.clientX > r.right + 24 || e.clientY < r.top - 24 || e.clientY > r.bottom + 24) sosSoltar(true);
});
window.addEventListener('blur', () => sosSoltar(false));
/* Un clic suelto (sin mantener) no dispara nada, pero sí explica qué hacer. */
document.addEventListener('click', e => { if (e.target.closest('#sosBtn')) e.preventDefault(); });
/* LA VENTANA DEL SOS (rediseño, pedido de Claudio, 12-10-2026: "más
   innovador e interactivo, con colores vívidos y animados"). Ideas de las
   pantallas de emergencia de los teléfonos (el SOS del iPhone, Seguridad
   Personal de Android), código propio: el fondo late como una sirena, un
   radar arriba, cuatro fichas grandes, cada una con su color y su ícono en
   movimiento (el corazón late, la llama tiembla, el escudo brilla). Al
   tocar una, la alerta sale y la MISMA ventana se pinta del color elegido y
   va mostrando, uno por uno, a quién le llegó, si salió la ubicación y los
   botones para llamar. Cerrar sin elegir no manda nada. */
const SOS_LOOK = { medica:['sv-medica', 'También a quienes saben primeros auxilios'], seguridad:['sv-seguridad', 'Alguien que entró, un robo, una amenaza'], incendio:['sv-incendio', 'Fuego, humo o un pastizal'], otra:['sv-otra', 'Un accidente, un escape de gas…'] };
const SOSVentana = {
  abrir(){
    this.cerrar(true);
    const caja = document.createElement('div'); caja.id = 'sosVentana'; caja.className = 'sv-fondo';
    caja.setAttribute('role', 'alertdialog'); caja.setAttribute('aria-modal', 'true'); caja.setAttribute('aria-labelledby', 'svTit');
    caja.innerHTML = `<div class="sv-caja">
      <div class="sv-radar" aria-hidden="true"><i></i><i></i><i></i><span>${I('siren')}</span></div>
      <h2 id="svTit">¿Qué está pasando?</h2>
      <p class="sv-sub">Tocá una: la alerta sale al instante.</p>
      <div class="sv-grid">${Object.entries(TIPOS_SOS).map(([k, t], i) => `<button type="button" class="sv-t ${(SOS_LOOK[k] || SOS_LOOK.otra)[0]}" style="--i:${i}" data-a="sos-enviar" data-v="${k}">
        <span class="sv-ic">${I(t.icon)}</span><b>${t.nombre}</b><small>${(SOS_LOOK[k] || SOS_LOOK.otra)[1]}</small><em>${I('phone')}${t.llamar}</em></button>`).join('')}</div>
      <div class="sv-llega"><span>Le llega a</span><i>${I('gate')}Guardia</i><i>${I('sliders')}Administración</i><i>${I('users')}Vecinos</i></div>
      <p class="sv-nota">${I('pin')}Con tu nombre, tu lote y, si el teléfono lo permite, dónde estás ahora.</p>
      <button type="button" class="sv-no" data-a="sos-no">${I('x')}Me equivoqué · cerrar</button>
      <small class="sv-nada">Todavía no se mandó nada.</small></div>`;
    document.body.appendChild(caja);
    requestAnimationFrame(() => caja.classList.add('on'));
    setTimeout(() => caja.querySelector('.sv-t')?.focus({ preventScroll:true }), 350);
  },
  /* La alerta ya salió: la misma ventana, del color de la emergencia. */
  enviada(tipo, idSos){
    const c = $('#sosVentana'); if (!c) return false;
    const t = TIPOS_SOS[tipo] || TIPOS_SOS.otra, g = Store.s.config.garitaTel || contactoTel('Garita');
    c.classList.add('enviada', (SOS_LOOK[tipo] || SOS_LOOK.otra)[0]);
    c.querySelector('.sv-caja').innerHTML = `<div class="sv-onda" aria-hidden="true"></div>
      <div class="sv-radar ok" aria-hidden="true"><i></i><i></i><i></i><span>${I(t.icon)}</span></div>
      <h2 id="svTit">Alerta enviada</h2>
      <p class="sv-sub">${esc(t.nombre)} · quedate en un lugar seguro.</p>
      <ol class="sv-pasos">
        <li style="--i:0">${I('gate')}<span>La guardia</span><b>${I('check')}</b></li>
        <li style="--i:1">${I('sliders')}<span>La Administración</span><b>${I('check')}</b></li>
        <li style="--i:2">${I('users')}<span>${tipo === 'medica' ? 'Los vecinos y quienes saben primeros auxilios' : 'Todos los vecinos'}</span><b>${I('check')}</b></li>
        <li style="--i:3" class="sv-ubi" data-sos="${esc(idSos)}">${I('pin')}<span>Tu ubicación: buscando…</span><b class="sv-gira">${I('refresh')}</b></li>
      </ol>
      <div class="sv-llamar"><a class="sv-l1" href="tel:${t.llamar}">${I('phone')}Llamar al ${t.llamar}</a>${g ? `<a class="sv-l2" href="${telLink(g)}">${I('gate')}Llamar a la garita</a>` : ''}</div>
      <p class="sv-nota">Tu alerta queda abierta en todas las apps del barrio hasta que marques que ya está solucionado.</p>
      <button type="button" class="sv-listo" data-a="sos-no">Listo</button>`;
    return true;
  },
  ubicacion(idSos, ok){
    const li = document.querySelector(`#sosVentana .sv-ubi[data-sos="${idSos}"]`); if (!li) return;
    li.classList.add(ok ? 'si' : 'no');
    li.querySelector('span').textContent = ok ? 'Tu ubicación: enviada' : 'Sin ubicación: al llamar, decí dónde estás';
    const b = li.querySelector('b'); b.classList.remove('sv-gira'); b.innerHTML = I(ok ? 'check' : 'alert');
  },
  cerrar(ya){ const c = $('#sosVentana'); if (!c) return; if (ya){ c.remove(); return; } c.classList.add('chau'); setTimeout(() => c.remove(), 280); },
};
function elegirSOS(){ SOSVentana.abrir(); }
A['sos-no'] = () => SOSVentana.cerrar();
document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('#sosVentana')) SOSVentana.cerrar(); });
A['sos-enviar'] = el => {
  if (esGuardia()) return;
  const u = yo(), tipo = el.dataset.v, t = TIPOS_SOS[tipo];
  const idSos = uid();
  /* Se pide la ubicación en el momento: si el vecino la da, la guardia ve
     exactamente dónde está (puede no estar en su casa). */
  if (navigator.geolocation) navigator.geolocation.getCurrentPosition(pos => {
    const coords = `${pos.coords.latitude.toFixed(5)},${pos.coords.longitude.toFixed(5)}`;
    SOSVentana.ubicacion(idSos, true);
    /* La ubicación va dentro de la alerta y la ven TODOS los vecinos (pedido
       de Claudio, 25-09): así cualquiera sabe dónde está pasando y puede
       ayudar. No se guarda como "ubicación del lote" en la ficha: quien pide
       ayuda puede no estar en su casa. */
    Store.cambiar(s => { const x = s.sos.find(o => o.id === idSos); if (x) x.coords = coords; });
  }, () => SOSVentana.ubicacion(idSos, false), { enableHighAccuracy:true, timeout:8000 });
  else setTimeout(() => SOSVentana.ubicacion(idSos, false), 1600);
  Store.cambiar(s => {
    const id = idSos;
    s.sos.unshift({ id, userId: u.id, tipo, at: Date.now(), estado:'activa' });
    /* No se manda además un aviso a la campanita: la alerta misma salta en
       todas las apps abiertas y queda en la campanita de cada una. Antes se
       mandaban las dos cosas y sonaba dos veces. */
    s.bitacora.unshift({ id:uid(), autor:'sistema', tipo:'incidente', texto:`SOS ${t.nombre} desde ${u.casa} (${u.nombre}).`, at:Date.now() });
  });
  /* A todos los equipos del barrio, aunque tengan la pantalla apagada. */
  if (typeof Push !== 'undefined') Push.enviar({ para:['todos', 'rol:supervisor'], titulo:`🚨 SOS · ${t.nombre}`, texto:`${u.casa} · ${u.nombre}`, tag:'sos-' + idSos, urgente:true, sonido:'sos', link:'emergencias' });
  Sonido.vibrar([60, 40, 60]);
  if (SOSVentana.enviada(tipo, idSos)) return;
  const g = Store.s.config.garitaTel || contactoTel('Garita');
  hoja('Ayuda en camino', `
    <div class="aviso a-danger latido">${I('siren')}<div class="txt"><b>La guardia ya recibió tu alerta</b>Quedate en un lugar seguro. Si podés, llamá también:</div></div>
    <div class="btns" style="margin-top:6px">
      <a class="btn btn-danger" href="tel:${t.llamar}">${I('phone')}Llamar al ${t.llamar}</a>
      ${g ? `<a class="btn btn-sec" href="${telLink(g)}">${I('gate')}Llamar a la garita</a>` : ''}
    </div>
    <p class="muted small" style="margin:14px 0 0">Tu alerta queda abierta en todas las apps del barrio hasta que vos marques que ya está solucionado.</p>`);
};
A['sos-voy'] = el => Store.cambiar(s => {
  const x = s.sos.find(o => o.id === el.dataset.id); if (!x) return;
  x.estado = 'en_camino'; x.atiende = yo().id; x.enCaminoAt = x.enCaminoAt || Date.now();
  notificar(s, { para:x.userId, titulo:'La guardia va en camino', texto:'Recibimos tu alerta. Ya salimos.', icon:'shield', color:'ok', urgente:true });
});
/* La guardia la da por atendida: sale de su pantalla, pero en el barrio
   sigue figurando hasta que el vecino confirme que está todo bien. */
A['sos-atendida'] = el => Store.cambiar(s => {
  const x = s.sos.find(o => o.id === el.dataset.id); if (!x) return;
  x.estado = 'atendida'; x.atendidaAt = Date.now(); x.atiende = x.atiende || yo().id;
  s.bitacora.unshift({ id:uid(), autor:yo().id, tipo:'incidente', texto:`SOS de ${usuario(x.userId)?.casa || ''} atendida por la guardia.`, at:Date.now() });
  notificar(s, { para:x.userId, titulo:'La guardia dio por atendida tu alerta', texto:'Cuando esté todo bien, tocá "Ya está solucionado".', icon:'shield', color:'ok', urgente:true });
});
/* Quien la pidió avisa que ya está: se cierra en todas las apps. */
A['sos-cancelar'] = el => {
  Store.cambiar(s => {
    const x = s.sos.find(o => o.id === el.dataset.id); if (!x) return;
    x.estado = 'resuelta'; x.resueltaAt = Date.now(); x.resuelve = yo().id;
    s.bitacora.unshift({ id:uid(), autor:yo().id, tipo:'incidente', texto:`SOS de ${usuario(x.userId)?.casa || ''}: el vecino avisó que ya está solucionado.`, at:Date.now() });
    notificar(s, { para:'staff', titulo:'SOS solucionada', texto:`${usuario(x.userId)?.casa || ''} avisó que ya está todo bien`, icon:'check', color:'ok' });
  });
  if ($('#hoja')?.open && $('#hojaTitulo')?.textContent === 'Avisos') abrirNotifs();
  toast('Listo: la alerta se cerró en todo el barrio', 'check');
};
/* Si el vecino no puede confirmarlo, la guardia la cierra a mano. */
A['sos-cerrar'] = async el => {
  const x = aLista(Store.s.sos).find(o => o.id === el.dataset.id); if (!x) return;
  if (!await confirmar('Cerrar la alerta', `El vecino de ${esc(usuario(x.userId)?.casa || '')} todavía no confirmó que está todo bien. ¿La cerrás igual? Queda en la bitácora.`, { si:'Cerrarla' })) return;
  Store.cambiar(s => {
    const y = s.sos.find(o => o.id === x.id); if (!y) return;
    y.estado = 'resuelta'; y.resueltaAt = Date.now(); y.resuelve = yo().id;
    s.bitacora.unshift({ id:uid(), autor:yo().id, tipo:'incidente', texto:`SOS de ${usuario(y.userId)?.casa || ''} cerrada por la guardia sin confirmación del vecino.`, at:Date.now() });
  });
  abrirNotifs();
};
const contactoTel = nombre => (Store.s.contactos.find(c => c.nombre.toLowerCase().includes(nombre.toLowerCase())) || {}).tel || '';

/* ---------------- acciones comunes ---------------- */
A['abrir'] = el => abrir(el.dataset.v, el.dataset.p || '');
A['volver'] = el => { const i = +el.dataset.i; if (i === 0 && PILA.length === 1) { $('#cuerpo')?.scrollTo({ top:0 }); return; } volverA(i); };
A['cerrar-ventana'] = () => cerrarVentana();
A['cerrar-hoja'] = () => cerrarHoja();
A['bienvenida'] = el => { pintarBienvenida(el.dataset.v); window.scrollTo({ top:0 }); };
/* TU CUENTA (rediseño, pedido de Claudio, 12-10-2026: "muy monocromática;
   los avisos en este equipo ocupan un espacio grande y central y debería ser
   al revés; los botones, más innovadores e intuitivos"). Ideas de los
   paneles de ajustes de iOS y de shadcn/ui (80k★, MIT), código propio:
     · arriba una tarjeta de color con la foto, el nombre, el lote y el rol;
     · los ajustes de ESTE equipo en tres renglones finitos: la pantalla
       (sol, auto y luna), los avisos (un renglón con su estado y un botón)
       y el sonido (un interruptor);
     · las acciones como fichas de colores en dos columnas, con su ícono que
       se mueve al tocarlas;
     · "Cerrar sesión" aparte, abajo, en rojo. */
const ROL_CUENTA = { vecino:['Vecino/a', 'home', 'ok'], hotel:['Hotel · recepción', 'star', 'wood'], supervisor:['Supervisión de la guardia', 'eye', 'accent'], admin:['Administración', 'sliders', 'accent'], guardia:['Garita', 'shield', 'brand'] };
A['mi-cuenta'] = () => { const u = yo(); Cuenta.enSub = false;
  setTimeout(() => { const d = $('#hoja'); if (d && $('#hojaTitulo')?.textContent === 'Tu cuenta') d.dataset.origen = 'cuenta'; }, 0);
  const modo = modoActivo(), [rolT, rolI, rolC] = ROL_CUENTA[modo] || ROL_CUENTA.vecino, t = turnoAbierto();
  const nota = { vecino:'La app es personal; el voto y las expensas son del lote', hotel:'Cuenta institucional: la usa la recepción', supervisor:'Solo para mirar la garita', admin:'', guardia: t ? `Turno ${esc(t.turno)}: ${esc(aLista(t.guardias).join(', '))}` : '' }[modo] || '';
  const ficha = ({ a, v = '', ic, c, t:tt, s:ss = '' }) => `<button type="button" class="cu-f c-${c}" data-a="${a}"${v ? ` data-v="${v}"` : ''}><span class="cu-fi">${I(ic)}</span><span class="cu-ft"><b>${tt}</b>${ss ? `<small>${ss}</small>` : ''}</span></button>`;
  const vozOk = typeof Asistente !== 'undefined' && Asistente.paraMi() && Asistente.soportado(), vozSi = vozOk && Asistente.permiso() === 'si';
  const deVecino = !(esGuardia() || esHotel() || esSupervisor());
  const otros = deVecino ? Store.s.users.filter(x => x.estado === 'aprobado' && x.casa === u.casa && x.id !== u.id) : [];
  hoja('Tu cuenta', `<div class="cu-hero r-${rolC}">
      <span class="cu-av">${avatar(u, 'lg')}</span>
      <div class="cu-quien"><b>${esc(u.nombre)}</b><span>${esc(u.casa)}${u.email ? ' · ' + esc(u.email) : ''}</span>
        <em class="cu-rol">${I(rolI)}${rolT}</em>${nota ? `<small>${nota}</small>` : ''}</div></div>
    ${puedeAdministrar() ? `<button type="button" class="cu-modo ${modo === 'admin' ? 'es-admin' : 'es-vecino'}" data-a="cambiar-modo">
        <span class="cu-modo-sw" aria-hidden="true"><i>${I('home')}</i><i>${I('sliders')}</i></span>
        <span class="cu-ft"><b>${modo === 'admin' ? 'Estás como Administración' : 'Estás como vecino/a'}</b><small>Tocá para pasar a ${modo === 'admin' ? 'tu vista de vecino/a' : 'la Administración'}</small></span></button>` : ''}
    <div class="cu-equipo"><div class="cu-et">${I('smartphone')}En este equipo</div>
      <div class="cu-r"><span class="cu-ri c-sky">${I(modoActual() === 'noche' ? 'moon' : 'sun')}</span><span class="cu-rt"><b>Pantalla</b><small>Ahora en ${modoActual()} · el sol de hoy: ${Clima.sol().sale} a ${Clima.sol().pone}</small></span>
        <span class="cu-tema" role="radiogroup" aria-label="Modo de pantalla">${[['light', 'Día', 'sun'], ['auto', 'Automático', 'sunrise'], ['dark', 'Noche', 'moon']].map(([k, tt, ic]) =>
          `<label title="${tt}"><input type="radio" name="temaRapido" ${(Store.sesion.tema || 'auto') === k ? 'checked' : ''} data-a="tema" data-v="${k}" aria-label="${tt}"><span>${I(ic)}</span></label>`).join('')}</span></div>
      ${pushCuenta()}
      <label class="cu-r cu-sw"><span class="cu-ri c-accent">${I('volume')}</span><span class="cu-rt"><b>Sonido</b><small>Cuando escribe la guardia o la Administración</small></span>
        <input type="checkbox" data-a="sonido" ${Store.sesion.sinSonido ? '' : 'checked'}><span class="cu-int" aria-hidden="true"></span></label></div>
    ${otros.length && typeof tarjetaLote === 'function' ? tarjetaLote(u) : ''}
    ${esGuardia() && typeof tarjetaGuardiasCuenta === 'function' ? tarjetaGuardiasCuenta() : ''}
    <div class="cu-fichas">
      ${ficha({ a:'cambiar-clave', ic:'key', c:'brand', t: Nube.activa() ? 'Contraseña' : 'Mi clave', s:'Cambiarla' })}
      ${esGuardia() ? '' : ficha({ a:'cambiar-email', ic:'mail', c:'sky', t:'Mi correo', s:'Cambiarlo' })}
      ${ficha({ a:'abrir-manual', ic:'book', c:'accent', t:'Manual de uso', s:'Paso a paso' })}
      ${vozOk ? ficha({ a:'asistente-ajuste', ic:'volume', c: vozSi ? 'ok' : 'wood', t:'Asistente por voz', s: vozSi ? 'Activado · tocá para apagar' : 'Apagado · tocá para activar' }) : ''}
      ${deVecino ? ficha({ a:'abrir-ayuda', ic:'info', c:'ok', t:'Preguntas frecuentes', s:'Cómo se hace cada cosa' }) : ''}
      ${deVecino ? ficha({ a:'mis-datos', ic:'download', c:'sky', t:'Mis datos', s:'Verlos, en PDF, o pedir que se borren' }) : ''}
      ${ficha({ a:'actualizar-app', ic:'refresh', c:'warn', t:'Actualizar la app', s:'Si algo quedó raro · no borra datos' })}
    </div>
    <button type="button" class="cu-salir" data-a="salir">${I('logout')}<span><b>Cerrar sesión</b><small>Salís de la app en este equipo</small></span></button>`); };

/* Una pantalla chica con todo lo que hace falta para entender un problema sin
   tener que adivinar: quién sos para la app, en qué modo estás, qué versión
   corre y si está hablando con la base del barrio. Se copia de un toque. */
A['actualizar-app'] = async () => {
  if (!await confirmar('Actualizar la app', 'Se baja el programa de nuevo y la app se reinicia. Los datos del barrio están en la nube: no se pierde nada.', { si:'Actualizar' })) return;
  toast('Bajando la versión nueva…', 'refresh');
  reinstalar();
};

A['diagnostico'] = () => {
  const u = yo(), c = Store.s.config;
  const datos = {
    version: window.VERSION || 'sin sellar',
    cuenta: u?.email || '—',
    nombre: u?.nombre || '—',
    rol: u?.rol || '—',
    estado: u?.estado || '—',
    casa: u?.casa || '(vacía)',
    modo: modoActivo(),
    puedeAdministrar: puedeAdministrar(),
    esAdmin: esAdmin(),
    tieneLote: tengoLote(),
    conexion: Conexion.estado,
    nube: typeof Nube !== 'undefined' && Nube.activa(),
    vecinosCargados: Store.s.users.length,
    padron: Store.s.padron.length,
    ventana: PILA.map(v => v.id).join(' → '),
    pantalla: `${innerWidth}×${innerHeight}`,
    correo: Correo.configurado() ? 'configurado' : 'sin configurar',
  };
  const txt = Object.entries(datos).map(([k, v]) => `${k}: ${v}`).join('\n');
  hoja('Datos técnicos', `
    <div class="card lista">${Object.entries(datos).map(([k, v]) =>
      `<div class="it"><div class="txt"><b>${esc(k)}</b><span class="mono small">${esc(String(v))}</span></div></div>`).join('')}</div>
    <button class="btn btn-pri btn-block" data-a="copiar" data-v="${esc(txt)}">${I('copy')}Copiar todo</button>
    <p class="muted tiny" style="margin-top:10px">Si algo no funciona, copiá esto y pasalo: dice exactamente qué versión estás usando y cómo te ve la app.</p>`);
};

/* ---------------- cambiar la clave ---------------- */
A['cambiar-clave'] = () => {
  const nube = Nube.activa();
  hoja(nube ? 'Cambiar mi contraseña' : 'Cambiar mi clave', `<form data-f="cambiar-clave">
    <div class="field"><label>${nube ? 'Contraseña actual' : 'Clave actual'}</label><input name="vieja" type="password" required autocomplete="current-password"></div>
    <div class="field"><label>${nube ? 'Contraseña nueva' : 'Clave nueva'}</label><input name="nueva" type="password" required minlength="${nube ? 6 : 4}" autocomplete="new-password" placeholder="${nube ? 'Mínimo 6 caracteres' : 'Mínimo 4 caracteres'}"></div>
    <div class="field"><label>Repetila</label><input name="nueva2" type="password" required autocomplete="new-password"></div>
    <button class="btn btn-pri btn-block">${I('key')}Guardar</button>
    ${nube ? `<button type="button" class="btn btn-sec btn-block" style="margin-top:8px" data-a="olvide-adentro">No me acuerdo la actual</button>` : ''}
    <p class="muted tiny" style="margin:10px 0 0">Es personal: no la compartas. Si alguien más de tu casa usa la app, que tenga su propia cuenta.</p></form>`);
};
F['cambiar-clave'] = async d => {
  const u = yo();
  if (d.nueva !== d.nueva2){ toast('Las dos no coinciden', 'alert'); return; }
  if (Nube.activa()){
    try {
      await Nube.entrar(u.email, d.vieja);          /* confirma que es quien dice ser */
      await Nube.cambiarClave(d.nueva);
      cerrarHoja(); toast('Contraseña cambiada', 'check');
    } catch(e){
      toast({ 'auth/invalid-credential':'La contraseña actual no coincide', 'auth/wrong-password':'La contraseña actual no coincide',
        'auth/weak-password':'La nueva es muy corta' }[e.code] || e.message, 'alert');
    }
    return;
  }
  if ((u.clave || '').toUpperCase() !== String(d.vieja).trim().toUpperCase()){ toast('La clave actual no coincide', 'alert'); return; }
  Store.cambiar(s => { s.users.find(x => x.id === u.id).clave = String(d.nueva).trim().toUpperCase(); });
  cerrarHoja(); toast('Clave cambiada', 'check');
};
/* La cuenta de la garita NO cambia su correo (pedido de Claudio, 27-09):
   con ese correo exacto la garita se habilita sola (esCorreoGarita) y lo
   conoce todo el barrio. La contraseña sí la puede cambiar. */
const garitaSinCorreo = () => { if (!esGuardia()) return false; toast('La cuenta de la garita no cambia su correo. La contraseña sí.', 'lock'); return true; };
A['cambiar-email'] = () => {
  if (garitaSinCorreo()) return;
  const u = yo(), nube = Nube.activa();
  hoja('Cambiar mi correo', `<form data-f="cambiar-email">
    <p class="muted small" style="margin:0 0 12px">Ahora entrás con <b>${esc(u.email)}</b>.</p>
    <div class="field"><label>Correo nuevo</label><input name="email" type="email" required autocomplete="email"></div>
    ${nube ? `<div class="field"><label>Tu contraseña</label><input name="clave" type="password" required autocomplete="current-password"></div>` : ''}
    <button class="btn btn-pri btn-block">${I('mail')}Cambiar</button>
    ${nube ? `<p class="muted tiny" style="margin:10px 0 0">Te llega un aviso a la dirección nueva: hay que confirmarlo desde ahí. Hasta entonces seguís entrando con la vieja.</p>` : ''}</form>`);
};
F['cambiar-email'] = async d => {
  if (garitaSinCorreo()) return;
  const u = yo(), email = (d.email || '').trim().toLowerCase();
  if (email === u.email){ toast('Es el mismo correo', 'info'); return; }
  if (Store.s.users.some(x => x.id !== u.id && (x.email || '').toLowerCase() === email)){ toast('Ese correo ya está en uso en el barrio', 'alert'); return; }
  if (Nube.activa()){
    try {
      await Nube.entrar(u.email, d.clave);
      const r = await Nube.cambiarEmail(email);
      cerrarHoja();
      toast(r === 'confirmar' ? 'Revisá el correo nuevo y confirmá desde ahí' : 'Correo cambiado', 'mail');
    } catch(e){
      toast({ 'auth/invalid-credential':'La contraseña no coincide', 'auth/wrong-password':'La contraseña no coincide',
        'auth/email-already-in-use':'Ese correo ya tiene cuenta', 'auth/invalid-email':'Ese correo no es válido',
        'auth/operation-not-allowed':'Firebase pide confirmar el correo actual primero' }[e.code] || e.message, 'alert');
    }
    return;
  }
  Store.cambiar(s => { s.users.find(x => x.id === u.id).email = email; });
  cerrarHoja(); toast('Correo cambiado', 'mail');
};
A['olvide-adentro'] = async () => {
  const u = yo();
  try { await Nube.recuperar(u.email); cerrarHoja(); toast('Te mandamos un correo para cambiarla', 'mail'); }
  catch(e){ toast('No se pudo mandar: ' + e.message, 'alert'); }
};
/* ---------------- los dos brazos: vecino o Administración ---------------- */
function elegirModo({ alEntrar = false } = {}){
  const u = yo(); if (!puedeAdministrar()) return;
  const conLote = tengoLote();
  hoja(alEntrar ? `Hola, ${esc(u.nombre.split(' ')[0])}` : 'Cambiar de modo', `
    <p class="muted small" style="margin:0 0 14px">${alEntrar ? (conLote ? 'Administrás el barrio y además sos vecino/a de ' + esc(u.casa) + '. ¿Desde dónde querés entrar?' : 'Administrás el barrio. ¿Desde dónde querés entrar?') : 'Podés cambiar cuando quieras: la app se reacomoda entera.'}</p>
    ${!conLote ? aviso('warn', 'info', 'Tu cuenta no tiene lote asignado', `Figura como <b>${esc(u.casa || 'sin casa')}</b>. En modo vecino no vas a ver expensas ni visitas propias. Podés corregirlo en Administración → Vecinos.`) : ''}
    <button class="superficie ${modoActivo() === 'vecino' ? 'acento' : ''}" data-a="modo" data-v="vecino">
      <span class="ic ic-ok">${I('home')}</span><span class="txt"><b>${conLote ? 'Como vecino/a de ' + esc(u.casa) : 'Como vecino/a'}</b>
      <small>Lo mismo que ve cualquier vecino: tu casa, el barrio y Ushuaia. Sin nada de la gestión.</small></span>${I('right')}</button>
    <button class="superficie ${modoActivo() === 'admin' ? 'acento' : ''}" data-a="modo" data-v="admin">
      <span class="ic ic-accent">${I('sliders')}</span><span class="txt"><b>Como Administración</b>
      <small>Solo la gestión: inscripciones, padrón, contabilidad, expensas, garita y reclamos. Lo tuyo como vecino queda en el otro modo.</small></span>${I('right')}</button>
    <p class="muted tiny" style="margin:14px 0 0">Esta elección es solo tuya, porque administrás el barrio. Los vecinos y la guardia no la ven.</p>`);
}
A['cambiar-modo'] = () => elegirModo();
A['modo'] = el => {
  const nuevo = el.dataset.v;
  Store.sesion.modo = nuevo; Store.guardarSesion();
  cerrarHoja();
  PILA.length = 0;
  history.replaceState({ n:1 }, '');
  pintar();
  toast(nuevo === 'admin' ? 'Estás en la Administración' : 'Estás como vecino/a', nuevo === 'admin' ? 'sliders' : 'home');
};

A['demo'] = el => { entrarComo(el.dataset.v); toast(`Entraste como ${nombreDe(el.dataset.v)}`, 'login'); };
/* =========================================================
   TOCAR UNA FOTO = VERLA BIEN Y BAJARLA AL EQUIPO
   En la lista se ve la vista previa chica (96 px). Al tocarla:
     1. si la foto está en este equipo (la subí yo), se usa esa;
     2. si no, se baja la copia "para bajar" que dejó quien la subió
        (barrio/fotosDescarga, 1280 px, se borra sola a los pocos días);
     3. las fotos del frente de las casas y de las mascotas, de su lugar.
   Se muestra grande y se guarda en el equipo (en la computadora se
   descarga sola; en el celular, con el botón, que abre "Guardar imagen").
   En la app no queda guardada: no ocupa lugar ni en la base ni acá.
   ========================================================= */
let fotoAbierta = null;
A['ver-foto'] = async el => {
  const id = el.dataset.foto; if (!id) return;
  if (el.dataset.bajando) return;
  el.dataset.bajando = '1'; el.classList.add('bajando');
  let v = await Fotos.sacar(id, false);
  try { if (!v && typeof Nube !== 'undefined' && Nube.activa()) v = await Nube.bajarDescarga(id); } catch(e){}
  if (!v) v = await Fotos.sacar(id);
  delete el.dataset.bajando; el.classList.remove('bajando');
  if (!v){ toast('Esa foto ya no está disponible para bajar: las copias duran unos días y esta es anterior o ya venció.', 'image'); return; }
  el.style.backgroundImage = `url('${v}')`; el.classList.remove('solo-mini');
  const nombre = `barrio-bahia-cauquen-${hoyISO()}-${id}.jpg`;
  fotoAbierta = { v, nombre };
  hoja('Foto', `<img class="foto-full" src="${v}" alt="">
    <div class="btns" style="margin-top:12px"><button class="btn btn-pri grow" data-a="guardar-foto">${I('download')}Guardar en este equipo</button></div>
    <p class="muted small" style="margin:8px 2px 0">Queda en las descargas o en la galería de este equipo, no en la app.</p>`, { ancho:'760px' });
  if (matchMedia('(pointer:fine)').matches && await guardarFotoEnEquipo(v, nombre)) toast('La foto se guardó en las descargas', 'download');
};
A['guardar-foto'] = async () => { if (fotoAbierta && await guardarFotoEnEquipo(fotoAbierta.v, fotoAbierta.nombre)) toast('Foto guardada en este equipo', 'download'); };
A['copiar'] = el => copiar(el.dataset.v);
A['ver-inscripcion'] = el => { location.hash = '#/inscripcion/' + el.dataset.v; pintarInscripcion(el.dataset.v); };

/* Página pública que el vecino abre desde el mail para ver su inscripción. */
function pintarInscripcion(token){
  const u = Store.s.users.find(x => x.token && x.token === token);
  const estado = !u ? null : u.estado;
  const txt = { pendiente:['En revisión','La Administración todavía no la revisó. Te avisamos por correo.','clock','warn'],
    aprobado:['Aprobada','Ya podés entrar con tu email y la clave que te mandamos por correo.','check','ok'],
    rechazado:['No aprobada','Comunicate con la Administración del barrio.','x','danger'] }[estado] || ['Enlace no válido','Puede que la inscripción se haya dado de baja.','alert','danger'];
  $('#app').innerHTML = `<section class="bienvenida"><div class="foto" style="background-image:url('${Clima.portada()}')"></div>
    <div class="marca"><span class="logo">${LOGO}</span><div><b style="font-size:16px">Barrio ${esc(Store.s.config.nombre)}</b></div></div>
    <h1 style="font-size:34px">Tu inscripción</h1>
    <div class="panel">
      ${u ? `<p style="margin:0 0 12px"><b>${esc(u.nombre)}</b><br><span style="opacity:.85">${esc(u.casa)} · DNI ${esc(String(u.dni || '').replace(/\d(?=\d{3})/g, '•'))} · ${esc(u.email)}</span></p>` : ''}
      <div class="aviso a-${txt[3]}">${I(txt[2])}<div class="txt"><b>${txt[0]}</b>${txt[1]}</div></div>
      <button class="btn btn-pri btn-block" data-a="ir-app">${I('login')}Ir a la app</button>
    </div></section>`;
}
F['completar'] = async d => {
  const dni = soloDigitos(d.dni);
  if (dni.length < 7 || dni.length > 9){ toast('Revisá el DNI', 'alert'); return; }
  try {
    const u = await Nube.completar({ nombre:d.nombre.trim(), casa:d.casa, dni, tel:(d.tel || '').trim() });
    if (u.estado === 'aprobado'){ toast('Listo: quedás como Administración del barrio', 'shield'); location.reload(); }
    else { toast('Ficha enviada. La Administración la revisa.', 'send'); pintarBienvenida('espera'); }
  } catch(e){ toast('No se pudo guardar: ' + e.message, 'alert'); }
};
A['olvide'] = async () => {
  const email = prompt('¿Cuál es tu email?');
  if (!email) return;
  try { await Nube.recuperar(email.trim().toLowerCase()); toast('Te mandamos un correo para cambiar la contraseña', 'mail'); }
  catch(e){ toast('No pudimos mandarlo: ' + e.message, 'alert'); }
};
A['salir-espera'] = async () => { await Nube.salir(); pintarBienvenida(); };
A['ir-app'] = () => { history.replaceState({ n:1 }, '', location.pathname); pintarBienvenida(estadoInscripcionModo()); };
const estadoInscripcionModo = () => 'entrar';
A['tema'] = el => { Store.sesion.tema = el.dataset.v; Store.guardarSesion(); aplicarTema();
  const d = $('#hoja'); if (d && d.open) A['mi-cuenta'](); else refrescar();
  toast(el.dataset.v === 'auto' ? `Automático: ahora está en modo ${modoActual()}` : `Modo ${el.dataset.v === 'dark' ? 'noche' : 'día'}`, el.dataset.v === 'dark' ? 'moon' : 'sun'); };

function entrarComo(id){
  Store.sesion.userId = id;
  Store.sesion.visitaAnterior = Store.sesion.ultimaVisita || 0;
  Store.sesion.ultimaVisita = Date.now();
  Store.guardarSesion();
  PILA.length = 0;
  history.replaceState({ n:1 }, '');
  pintar();
  Motor.correr();
  /* En el manual interactivo el modo lo elige la guía. */
  if (puedeAdministrar() && !MODO_MANUAL) setTimeout(() => elegirModo({ alEntrar:true }), 250);
}
F['entrar'] = async (d, form) => {
  const email = (d.email || '').trim().toLowerCase();
  if (Nube.activa()){
    /* Respuesta al instante: con la conexión de un celular, entre el toque
       y la app abierta pueden pasar varios segundos (se valida la clave y se
       lee la ficha). Sin esto parecía que no había entrado. */
    const b = form && form.querySelector('button:not([type="button"])'), antes = b ? b.innerHTML : '';
    if (b){ if (b.disabled) return; b.disabled = true; b.innerHTML = `${I('refresh')}Entrando…`; }
    try { await Nube.entrar(email, d.clave); pintarEntrando(); }
    catch(e){ if (b){ b.disabled = false; b.innerHTML = antes; }
      toast({ 'auth/invalid-credential':'El email o la contraseña no coinciden', 'auth/user-not-found':'No encontramos ese email',
      'auth/wrong-password':'La contraseña no coincide', 'auth/too-many-requests':'Demasiados intentos: esperá unos minutos',
      'auth/network-request-failed':'Sin conexión: revisá internet y probá de nuevo' }[e.code] || e.message, 'alert'); }
    return;
  }
  const clave = (d.clave || '').trim().toUpperCase();
  const u = Store.s.users.find(x => x.email.toLowerCase() === email);
  if (!u){ toast('No encontramos ese email', 'alert'); return; }
  if (u.estado !== 'aprobado'){ toast(u.estado === 'pendiente' ? 'Tu pedido todavía está en revisión' : 'Ese usuario no está activo', 'clock'); return; }
  if ((u.clave || '').toUpperCase() !== clave){ toast('La clave no coincide', 'x'); return; }
  entrarComo(u.id);
  toast(`¡Hola, ${u.nombre.split(' ')[0]}!`, 'home');
};
const relacionInscripcion = d => /^Lote\s/i.test(d.casa || '') && ['propietario', 'cotitular', 'inquilino', 'familiar'].includes(d.relacion) ? d.relacion : '';
F['registro'] = async d => {
  const email = (d.email || '').trim().toLowerCase();
  /* La garita se inscribe una sola vez con su correo; no tiene lote ni DNI.
     Queda pendiente igual que cualquiera y la Administración la aprueba:
     al aprobarla, la app le da los permisos de garita. */
  if (esCorreoGarita(email)){ d.nombre = 'Garita'; d.casa = 'Garita'; d.dni = d.dni || '00000000'; }
  const dni = soloDigitos(d.dni);
  if (dni.length < 7 || dni.length > 9){ toast('Revisá el DNI', 'alert'); return; }
  if (Nube.activa()){
    if (!d.clave || d.clave.length < 6){ toast('La contraseña tiene que tener al menos 6 caracteres', 'lock'); return; }
    try {
      const u = await Nube.registrar({ nombre:d.nombre.trim(), casa:d.casa, dni, email, tel:(d.tel || '').trim(), clave:d.clave, relacion:relacionInscripcion(d),
        profesion:(d.profesion || '').trim(), publicar:!!d.publicar });
      if (u.estado === 'aprobado'){ toast('Primera cuenta del barrio: quedás como Administración', 'shield'); return; }
      /* Quien se inscribe todavía no puede leer los ajustes del barrio: la
         dirección del correo y el mail de la Administración salen de la
         copia pública que deja la Administración. */
      await Correo.traerPublico();
      const mailAdmin = Correo.datos()?.adminEmail || Store.s.config.adminEmail;
      await Correo.enviar({ para:email, asunto:'Recibimos tu inscripción', tipo:'inscripcion',
        html:Correo.plantilla('Recibimos tu inscripción', `<p>Hola ${esc(u.nombre.split(' ')[0])}: tu pedido de acceso para <b>${esc(u.casa)}</b> quedó registrado. Cuando la Administración lo apruebe vas a poder entrar con tu email y la contraseña que elegiste.</p>`, { texto:'Abrir la app', url:urlApp() }) });
      if (mailAdmin) Correo.enviar({ para:mailAdmin, asunto:`Nueva inscripción: ${u.nombre} (${u.casa})`, tipo:'aviso-admin',
        html:Correo.plantilla('Nueva inscripción', `<p style="text-align:center;font-size:18px;margin:0 0 6px"><b>${esc(u.nombre)}</b></p><p style="text-align:center;margin:0 0 10px">${esc(u.casa)}</p><p style="text-align:center;color:#6c7d7a;font-size:13px;margin:0">El resto de sus datos está en la app. Aprobala o rechazala desde Inscripciones.</p>`, { texto:'Ver la inscripción', url:urlApp('admin') }, { color:'#7445c0' }) });
      pintarBienvenida('espera');
    } catch(e){ toast({ 'auth/email-already-in-use':'Ese email ya tiene cuenta. Probá "Entrar".', 'auth/weak-password':'La contraseña es muy corta' }[e.code] || e.message, 'alert'); }
    return;
  }
  const yaEsta = Store.s.users.find(u => u.email.toLowerCase() === email || (u.dni && u.dni === dni));
  Store.sesion.pendienteEmail = email; Store.guardarSesion();
  if (yaEsta){
    /* No se dice si el email o el DNI existen: se responde igual en los dos casos
       y se le reenvía el enlace a la casilla que ya estaba registrada. */
    if (yaEsta.token) Correo.enviar({ para:yaEsta.email, asunto:'Tu inscripción en el barrio', tipo:'inscripcion-reenvio',
      html:Correo.plantilla('Tu inscripción', `<p>Hola ${esc(yaEsta.nombre.split(' ')[0])}: alguien pidió de nuevo el acceso con tus datos. Si fuiste vos, seguí tu inscripción desde acá.</p>`, { texto:'Ver mi inscripción', url:urlApp('inscripcion/' + yaEsta.token) }) });
    toast('Inscripción recibida. Revisá tu correo.', 'mail'); pintarBienvenida(); return;
  }
  const token = uid() + uid();
  const nuevo = { id:'u' + uid(), nombre:d.nombre.trim(), casa:d.casa.trim(), dni, email, tel:(d.tel || '').trim(), rol:'vecino', estado:'pendiente', clave:'', relacion:relacionInscripcion(d),
    profesion:(d.profesion || '').trim(), enDirectorio:!!d.publicar, mostrarTel:!!d.publicar,
    token, skills:'', consentimiento:Date.now(), createdAt:Date.now(), vehiculos:[], mascotas:[] };
  Store.cambiar(s => {
    s.users.push(nuevo);
    notificar(s, { para:'rol:admin', ref:'users:' + nuevo.id, titulo:'Nueva inscripción', texto:`${nuevo.nombre} · ${nuevo.casa} · DNI ${nuevo.dni}`, icon:'user', color:'accent', link:'admin:solicitudes' });
  });
  const salio = await Correo.enviar({ para:email, asunto:'Recibimos tu inscripción', tipo:'inscripcion',
    html:Correo.plantilla('Recibimos tu inscripción', `<p>Hola ${esc(nuevo.nombre.split(' ')[0])}:</p>
      <p>Tu pedido de acceso para <b>${esc(nuevo.casa)}</b> quedó registrado. La Administración lo revisa y, cuando lo apruebe, te llega otro correo con tu clave.</p>
      <p>Desde este enlace podés ver en qué estado está tu inscripción cuando quieras:</p>`, { texto:'Ver mi inscripción', url:urlApp('inscripcion/' + token) }) });
  if (Store.s.config.adminEmail) Correo.enviar({ para:Store.s.config.adminEmail, asunto:`Nueva inscripción: ${nuevo.nombre} (${nuevo.casa})`, tipo:'aviso-admin',
    html:Correo.plantilla('Nueva inscripción', `<p style="text-align:center;font-size:18px;margin:0 0 6px"><b>${esc(nuevo.nombre)}</b></p><p style="text-align:center;margin:0 0 10px">${esc(nuevo.casa)}</p><p style="text-align:center;color:#6c7d7a;font-size:13px;margin:0">El resto de sus datos está en la app. Aprobala o rechazala desde Inscripciones.</p>`, { texto:'Ver la inscripción', url:urlApp('admin') }, { color:'#7445c0' }) });
  toast(salio ? 'Listo. Te mandamos un correo con el enlace.' : 'Inscripción enviada. La Administración te va a contactar.', 'mail');
  if (!salio) Store.sesion.enlaceInscripcion = urlApp('inscripcion/' + token), Store.guardarSesion();
  pintarBienvenida();
};
/* Con los avisos al celular activados, se elige si este equipo sigue
   recibiendo el aviso de "un correo va a tu casa" con la sesión cerrada
   (pedido de Claudio, 07-10-2026: que llegue como un WhatsApp). */
A['salir'] = async () => {
  const conPush = typeof Push !== 'undefined' && Push.estado() === 'activo' && !esGuardia() && !esSupervisor() && !esHotel();
  if (!await confirmar('Cerrar sesión', `Vas a tener que volver a entrar con tu correo y tu clave.${conPush ? `<label class="check" style="margin-top:14px"><input type="checkbox" name="seguirCorreos" checked><span>Seguir recibiendo en este equipo el aviso cuando un correo va a mi casa (solo eso: los demás avisos se cortan)</span></label>` : ''}`, { si:'Cerrar sesión' })) return;
  const seguir = conPush && !!$('#hojaCuerpo input[name="seguirCorreos"]')?.checked;
  await cerrarSesion({ seguirCorreos:seguir });
};
async function cerrarSesion({ seguirCorreos = false } = {}){
  cerrarHoja();
  Store.sesion.turnoId = '';
  if (typeof Nube !== 'undefined' && Nube.activa()){
    await Nube.salir({ seguirCorreos });
    /* En un equipo compartido no puede quedar nada del barrio después de
       salir: se borra lo que vino de la nube y queda solo la preferencia de
       pantalla. Al volver a entrar se baja todo de nuevo. */
    [...Nube.ZONAS.barrio, ...Nube.ZONAS.privado, ...Nube.ZONAS.staff, ...Nube.ZONAS.hotel].forEach(col => { if (Array.isArray(Store.s[col])) Store.s[col] = []; });
    Store.s.notifs = []; Store.s.motorLog = {}; Nube.ultimo = {}; Nube.arrancada = false; Nube.motorListo = false;
    Store.guardar();
  }
  /* La llave para retirar paquetes se borra del equipo: en un equipo
     prestado no puede quedar nada que firme a tu nombre. */
  if (typeof Retiro !== 'undefined') await Retiro.olvidar();
  /* Los mensajes que esperaban señal tampoco quedan en el equipo. */
  if (typeof Salida !== 'undefined') Salida.borrarTodo();
  /* Los camiones que estaban cruzando la pantalla se van con la sesión. */
  if (typeof Camion !== 'undefined') Camion.quitar();
  if (typeof Mensajeria !== 'undefined') Mensajeria.quitar();
  Store.sesion.userId = null; Store.sesion.modo = ''; Store.guardarSesion(); PILA.length = 0; $('#app').innerHTML = ''; pintar();
}


/* =========================================================
   NINGÚN BOTÓN SE QUEDA MUDO
   -------------------------------------------------------
   Un botón que no hace nada es lo peor que le puede pasar a esta app: la
   persona toca, toca otra vez, y no tiene forma de saber si se rompió algo o
   si tocó donde no era. Pasó, y costó días entender por qué.

   Desde acá, cualquier error de una acción sale en pantalla con el nombre de
   la acción y el motivo. No arregla el error, pero lo saca de la oscuridad:
   con ese texto se sabe en un minuto qué archivo falta o qué se rompió.
   ========================================================= */
let fallasContadas = 0;
function avisarFalla(err, donde){
  console.error('Falló ' + donde, err);
  if (fallasContadas++ > 6) return;                 /* no tapar la pantalla de avisos */
  const motivo = (err && err.message) ? err.message : String(err);
  toast(`No se pudo hacer "${donde}": ${motivo}`, 'alert');
}
/* Si el que se rompe es el programa entero (por ejemplo, falta un archivo),
   se avisa igual y se ofrece la reparación, en vez de quedar en silencio. */
window.addEventListener('error', e => {
  if (!e.message) return;
  if (fallasContadas++ > 6) return;
  const falta = typeof piezasQueFaltan === 'function' ? piezasQueFaltan() : [];
  if (falta.length){ toast('Falta parte del programa. Abrí Tu cuenta → Actualizar la app.', 'alert'); return; }
  toast('Algo se rompió: ' + e.message, 'alert');
});
window.addEventListener('unhandledrejection', e => {
  if (fallasContadas++ > 6) return;
  const r = e.reason;
  toast('Algo quedó a medias: ' + ((r && r.message) ? r.message : r), 'alert');
});

/* ---------------- delegación de eventos ---------------- */
/* Los deberes de la garita (ver soloGarita en core.js). Aunque un botón
   quedara a la vista por error, desde otra cuenta no hacen nada. */
const SOLO_GARITA = {
  acciones: new Set(['escanear', 'llegada-nueva', 'paquete-nuevo', 'paquete-entregar', 'paquete-entregado', 'retiro-escanear', 'retiro-manual',
    'pase-in', 'pase-out', 'aviso-visto', 'ronda-casa', 'camion-entra', 'camion-sale', 'correo-menu', 'correo-elegir', 'correo-sale', 'correo-lotes', 'correo-pat-quitar', 'correo-pat-si', 'policia-nuevo', 'policia-codigo', 'policia-codigo-nuevo',
    'policia-ronda', 'policia-ronda-mano', 'policia-ronda-borrar', 'policia-salida', 'policia-cargo', 'sos-voy', 'sos-atendida', 'sos-cerrar', 'dea-voy', 'frec-mov', 'cerrar-turno', 'guardia-sale',
    'hvan-mov', 'hviaje-mov', 'hsr-cargar', 'hprov-mov', 'hemp-mov', 'hhuesped-ingreso', 'hhuesped-salida', 'sos-pedir-hotel', 'pase-vencido', 'casa-revisar', 'aviso-llego', 'garita-voz', 'patente-camara', 'patente-leer', 'llegada-salio', 'hotel-cliente', 'hc-camara', 'hc-salio']),
  formularios: new Set(['validar', 'patente-buscar', 'llegada', 'paquete', 'retiro-qr', 'retiro-manual', 'recibir-peticion', 'bitacora', 'camion-entra', 'correo-entra', 'correo-lotes',
    'policia-nuevo', 'policia-ronda-mano', 'policia-salida', 'policia-cargo', 'abrir-turno', 'cerrar-turno', 'casa-revisada', 'guardia-entra', 'guardia-sale', 'hotel-cliente']),
};
/* Paquetes en pausa (hayPaquetes, core.js): aunque quede un botón o un
   aviso viejo que lleve ahí, no hace nada. El código sigue guardado. */
const PAUSA_PAQUETES = {
  ventanas: new Set(['mis-paquetes']),
  acciones: new Set(['paquete-nuevo', 'paquete-entregar', 'paquete-entregado', 'paquete-confirmar', 'retiro-escanear', 'retiro-manual', 'retiro-qr', 'hist-paquetes']),
  formularios: new Set(['paquete', 'retiro-qr', 'retiro-manual']),
};
const paqueteEnPausa = () => { toast('La recepción de paquetes en la garita no está habilitada en el barrio', 'box'); return true; };
document.addEventListener('click', e => {
  const el = e.target.closest('[data-a]');
  if (!el) return;
  const f = A[el.dataset.a];
  if (!el.dataset.a) return;   /* data-a vacío: no es un botón */
  if (!f){ console.warn('Acción sin código:', el.dataset.a); toast(`Esa acción no está en esta versión ("${el.dataset.a}")`, 'alert'); return; }
  if (!hayPaquetes() && PAUSA_PAQUETES.acciones.has(el.dataset.a)){ e.preventDefault(); paqueteEnPausa(); return; }
  if (SOLO_GARITA.acciones.has(el.dataset.a) && !soloGarita()){ e.preventDefault(); return; }
  /* Los tildes y opciones tienen que poder marcarse: a ellos no se les frena el clic. */
  if (el.tagName !== 'INPUT') e.preventDefault();
  try { const r = f(el, e); if (r && r.catch) r.catch(err => avisarFalla(err, el.dataset.a)); }
  catch(err){ avisarFalla(err, el.dataset.a); }
});
/* =========================================================
   ENTRAR SOLO CON EL BOTÓN "ENTRAR"
   En Android, Chrome completa el correo y la contraseña guardados ("tocar
   para completar") y además ENVÍA el formulario solo, como si se hubiera
   apretado Enter: la app se abría sin que la persona tocara Entrar.
   Ahora el formulario de ingreso se acepta solo si: se tocó el botón
   Entrar, o se apretó Enter después de escribir la contraseña a mano.
   Un envío que llega justo después del autocompletado se ignora, y el
   botón titila para indicar que falta tocarlo.
   27-09 (Claudio: "a veces pongo mis credenciales y no ingreso, y otras
   me ingresa solo"): la ventana del toque era de 2,5 s. Si se tocaba
   Entrar con los campos vacíos, Chrome ofrecía la contraseña guardada y,
   si se elegía rápido, su envío automático caía dentro de esos 2,5 s y la
   app entraba sola; si se tardaba un poco más, se ignoraba sin decir nada.
   Ahora la ventana es de 0,8 s (lo que tarda un toque de verdad), el
   envío automático se ignora SIEMPRE y se avisa "tocá Entrar", y al tocar
   Entrar aparece al instante "Entrando…" (ver F['entrar']).
   28-09 (Claudio: "sigue abriéndose sola la app"): LA CAUSA DE FONDO. Cuando
   el navegador envía el formulario solo (Enter o el administrador de
   contraseñas), antes "aprieta" él mismo el botón Entrar: dispara un click
   que el navegador marca como confiable (isTrusted) pero que no viene de un
   dedo ni de un mouse (detail 0, sin tipo de puntero). La app lo contaba
   como un toque y entraba. Comprobado en el navegador de prueba: Enter con
   la clave completada → "click trusted detail=0" → entraba. Ahora solo
   cuenta un toque de verdad: pointerdown de dedo, mouse o lápiz, o un click
   con detail ≥ 1. Para quien entra con teclado o lector de pantalla: si un
   envío se frenó, el siguiente pedido a propósito (1 s después o más, dentro
   de los 30 s) se acepta; el navegador no envía dos veces solo.
   ========================================================= */
const Ingreso = {
  toque:0, tecleo:false, frenado:0,
  valido(form){
    if (form.dataset.f !== 'entrar') return true;
    const ahora = Date.now();
    if (ahora - this.toque < 800) return true;
    if (this.tecleo && ahora - (this.enter || 0) < 1500) return true;
    if (this.frenado && ahora - this.frenado >= 1000 && ahora - this.frenado < 30000){ this.frenado = 0; return true; }
    this.frenado = ahora;
    return false;
  },
  /* Un toque de una persona, no el "click" que arma el navegador al enviar solo. */
  deVerdad(e){ if (!e.isTrusted) return false;
    if (e.type === 'pointerdown') return ['touch', 'mouse', 'pen'].includes(e.pointerType);
    return e.detail > 0 && (e.pointerType === undefined || e.pointerType !== ''); },
};
['pointerdown', 'click'].forEach(ev => document.addEventListener(ev, e => {
  const b = e.target.closest && e.target.closest('form[data-f="entrar"] button:not([type="button"])');
  if (b && Ingreso.deVerdad(e)) Ingreso.toque = Date.now();
}, true));
document.addEventListener('input', e => {
  const i = e.target; if (!i.form || i.form.dataset.f !== 'entrar' || i.name !== 'clave') return;
  /* Lo que escribe una persona trae inputType ("insertText", "deleteContentBackward"…);
     el autocompletado del navegador no trae, o trae "insertReplacementText". */
  Ingreso.tecleo = !!(e.inputType && e.inputType !== 'insertReplacementText');
}, true);
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.form && e.target.form.dataset.f === 'entrar') Ingreso.enter = Date.now(); }, true);

/* =========================================================
   LA CAJA DE ESCRIBIR CRECE COMO EN WHATSAPP (pedido de Claudio, 10-10-2026:
   "en una sola línea queda en parte oculto lo que se está escribiendo")
   En los chats y los comentarios, la caja (textarea.crece) se agranda con
   el texto hasta 6 renglones; después se desliza adentro. En el teléfono,
   Enter hace un renglón nuevo y se manda con el botón; en la computadora,
   Enter manda y Mayúscula + Enter hace un renglón nuevo.
   ========================================================= */
const ajustarCaja = t => { if (!t || !t.classList || !t.classList.contains('crece')) return;
  t.style.height = 'auto'; const max = parseFloat(getComputedStyle(t).maxHeight) || 168, h = Math.min(t.scrollHeight + 2, max);
  const antes = t.offsetHeight;
  t.style.height = h + 'px'; t.style.overflowY = t.scrollHeight + 2 > max ? 'auto' : 'hidden';
  /* 11-11-2026 (visto en el simulador de iPhone): al crecer la caja de un chat, la charla se corre con ella;
     si no, el último renglón y el botón de enviar quedaban cortados abajo. */
  if (t.offsetHeight !== antes && document.activeElement === t){ const c = t.closest('form.chatbar') && t.closest('.cuerpo'); if (c) c.scrollTop = c.scrollHeight; } };
document.addEventListener('input', e => ajustarCaja(e.target));
document.addEventListener('keydown', e => {
  const t = e.target; if (e.key !== 'Enter' || e.shiftKey || e.isComposing || !t.classList || !t.classList.contains('crece')) return;
  if (!matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  e.preventDefault(); if (t.value.trim() && t.form) t.form.requestSubmit();
});
/* Al mandar, la caja vuelve a un renglón. */
document.addEventListener('submit', e => { const t = e.target.querySelector && e.target.querySelector('textarea.crece'); if (t) setTimeout(() => ajustarCaja(t), 0); });
document.addEventListener('submit', e => {
  const form = e.target.closest('form[data-f]');
  if (!form) return;
  e.preventDefault();
  if (!Ingreso.valido(form)){
    const b = form.querySelector('button:not([type="button"])');
    if (b){ b.classList.remove('titila'); void b.offsetWidth; b.classList.add('titila'); }
    toast('Tus datos ya están completos: tocá Entrar para ingresar', 'login');
    return;
  }
  const f = F[form.dataset.f];
  if (!f){ toast(`Ese formulario no está en esta versión ("${form.dataset.f}")`, 'alert'); return; }
  if (!hayPaquetes() && PAUSA_PAQUETES.formularios.has(form.dataset.f)){ paqueteEnPausa(); return; }
  if (SOLO_GARITA.formularios.has(form.dataset.f) && !soloGarita()) return;
  const fd = new FormData(form), d = {};
  for (const [k, v] of fd.entries()){ if (v instanceof File) continue; if (k in d){ d[k] = [].concat(d[k], v); } else d[k] = v; }
  try { const r = f(d, form, e); if (r && r.catch) r.catch(err => avisarFalla(err, form.dataset.f)); }
  catch(err){ avisarFalla(err, form.dataset.f); }
});
/* CONFORMIDAD PRIMERO (pedido de Claudio, 03-11-2026: "si no se cliquea el
   consentimiento, el botón Generar mi pase sigue activo"). En cualquier formulario
   con casillas obligatorias (consentimiento, términos, ART de obras…) el botón de
   enviar queda apagado hasta marcarlas todas, con una línea que dice por qué.
   Antes lo frenaba solo el aviso del navegador, que en el celular casi no se ve. */
const CONFORMIDAD_AVISO = 'Para seguir, marcá la casilla de conformidad de arriba.';
function conformidadAlDia(form){
  const cs = [...form.querySelectorAll('input[type="checkbox"][required]')]; if (!cs.length) return;
  const b = form.querySelector('button:not([type="button"])'); if (!b) return;
  const ok = cs.every(c => c.checked), aviso = form.querySelector('.conformidad-aviso');
  if (!ok){ if (!b.disabled){ b.disabled = true; b.dataset.faltaOk = '1'; } if (!aviso) b.insertAdjacentHTML('afterend', `<p class="conformidad-aviso" role="status">${CONFORMIDAD_AVISO}</p>`); }
  else { if (b.dataset.faltaOk){ b.disabled = false; delete b.dataset.faltaOk; } if (aviso) aviso.remove(); }
}
document.addEventListener('change', e => { const f = e.target.matches && e.target.matches('input[type="checkbox"][required]') && e.target.closest('form'); if (f) conformidadAlDia(f); });
document.addEventListener('reset', e => { if (e.target.matches && e.target.matches('form')) setTimeout(() => conformidadAlDia(e.target), 0); });
let conformidadPendiente = false;
const conformidadRevisar = () => { if (conformidadPendiente) return; conformidadPendiente = true;
  setTimeout(() => { conformidadPendiente = false; document.querySelectorAll('form').forEach(f => { if (f.querySelector('input[type="checkbox"][required]')) conformidadAlDia(f); }); }, 20); };
new MutationObserver(conformidadRevisar).observe(document.documentElement, { childList:true, subtree:true });
/* Las páginas que se abren por enlace (el pase de la visita) se arman antes de esta línea. */
conformidadRevisar(); window.addEventListener('load', conformidadRevisar);
/* Las entradas de archivo con data-foto-in guardan la foto en el
   equipo y dejan { fotoId, mini } en un campo oculto. */
document.addEventListener('change', async e => {
  const inp = e.target.closest('input[type=file][data-foto-in]');
  if (!inp || !inp.files[0]) return;
  const destino = document.getElementById(inp.dataset.fotoIn);
  const prev = document.getElementById(inp.dataset.fotoIn + 'Prev');
  try {
    toast('Preparando la foto…', 'image');
    const f = await Fotos.desdeArchivo(inp.files[0]);
    destino.value = JSON.stringify(f);
    if (prev){ prev.style.backgroundImage = `url('${f.mini}')`; prev.classList.add('lleno'); prev.innerHTML = ''; Fotos.sacar(f.fotoId).then(v => v && (prev.style.backgroundImage = `url('${v}')`)); }
    toast('Foto lista. Queda guardada en este equipo.', 'check');
  } catch(err){ toast('No se pudo leer esa imagen', 'alert'); }
});
const leerFoto = v => { try { return v ? JSON.parse(v) : null; } catch(e){ return null; } };
/* La foto de algo que ven otros (un aviso, un reclamo, una obra): además de
   la vista previa que va en el registro, deja por unos días una copia
   buena "para bajar", que cada uno trae recién cuando la toca. */
const fotoParaOtros = (v, dias = 7) => {
  const f = leerFoto(v);
  if (f && f.fotoId && typeof Nube !== 'undefined' && Nube.activa()) setTimeout(() => Nube.compartirDescarga(f.fotoId, dias), 200);
  return f;
};
/* =========================================================
   SACAR O ELEGIR LA FOTO (pedido de Claudio, 10-10-2026: "en el móvil solo
   me deja sacar la foto")
   El campo tenía capture="environment": en el teléfono eso abre SIEMPRE la
   cámara y no deja elegir una foto guardada. Ahora hay dos botones: "Sacar
   foto" (la cámara) y "Elegir de la galería" (las fotos y archivos del
   teléfono, en cualquier formato de imagen: JPG, PNG, WEBP, HEIC del
   iPhone…). En la computadora, el segundo abre el explorador de archivos.
   12-10-2026 (Claudio: "hay dos botones y un dibujito que hacen lo mismo"):
   el cuadradito de la izquierda ya no abre nada, es solo la vista previa.
   ========================================================= */
const ACEPTA_FOTO = 'image/*,.jpg,.jpeg,.png,.webp,.gif,.bmp,.heic,.heif,.avif';
const botonesFoto = (id, cls = 'btn btn-sm btn-sec') => `<label class="${cls}">${I('camera')}Sacar foto<input type="file" accept="image/*" capture="environment" data-foto-in="${id}" hidden></label>
  <label class="${cls}">${I('image')}Elegir de la galería<input type="file" accept="${ACEPTA_FOTO}" data-foto-in="${id}" hidden></label>`;
const campoFoto = (id, etiqueta = 'Foto (opcional)') => `
  <div class="field"><label>${etiqueta}</label><div class="foto-in">
    <span class="foto-prev" id="${id}Prev" aria-hidden="true">${I('image')}</span>
    <div class="grow"><div class="foto-botones">${botonesFoto(id)}</div>
    <div class="muted small">A los demás les llega una vista previa; la foto buena la bajan al tocarla (queda para bajar unos días).</div></div>
    <input type="hidden" name="foto" id="${id}"></div></div>`;

/* Un cambio de otra pestaña, o de otro vecino a través de la base del barrio. */
Store.alCambiar(remoto => {
  if (!yo()){ if (remoto && !$('#lienzo')) return; return; }
  refrescarPronto();
  if (remoto) avisosDelSistema();
});

/* ---------------- arranque ----------------
   La app se dibuja PRIMERO y se conecta después. Antes esperaba a que
   Firebase respondiera para mostrar algo, y con una conexión lenta se veía
   un "Conectando con el barrio…" durante varios segundos con todo trabado.
   Ahora entra directo: el puntito del encabezado dice si ya está conectada, y
   lo que llega de la base se va sumando solo.
   ========================================================= */
let rutaPolicia = '';
window.addEventListener('hashchange', () => { if (/^#\/(punto|ronda)\//.test(location.hash)) rutaPublica(); });
function rutaPublica(){
  const h = location.hash;
  if (h.startsWith('#/pedir/')){ if (!$('#pedidoPublico form')) pintarPedirPase(h.slice(8)); return true; }
  if (h.startsWith('#/qr/')){ if (!$('#qrPublico')) pintarQRPublico(h.slice(5)); return true; }
  /* El recordatorio para el calendario de la visita (12-10-2026). */
  if (h.startsWith('#/cal/')){ if (!$('#calPublico')) pintarCalendarioPublico(h.slice(6)); return true; }
  if (h.startsWith('#/inscripcion/')){ pintarInscripcion(decodeURIComponent(h.slice(14))); return true; }
  /* (03-11-2026) Se vuelve a dibujar solo si cambió el QR: si el teléfono
     abre el QR del próximo punto en la MISMA pestaña, antes seguía la
     pantalla del punto anterior y no aparecía "Registrar paso". */
  if (h.startsWith('#/punto/')){ if (!$('#puntoPublico') || rutaPolicia !== h){ rutaPolicia = h; pintarPunto(h.slice(8)); } return true; }
  if (h.startsWith('#/ronda/')){ if (!$('#puntoPublico') || rutaPolicia !== h){ rutaPolicia = h; pintarRondaHabilitar(h.slice(8)); } return true; }
  /* El brazo de los chicos de mantenimiento (15-10-2026, js/mant-vivo.js). */
  if (h.startsWith('#/mant/')){ pintarMantBrazo(h.slice(7)); return true; }
  /* El chofer de la van del hotel (27-10-2026, js/van-chofer.js). */
  if (h.startsWith('#/van/')){ pintarVanChofer(h.slice(6)); return true; }
  return false;
}

/* Lo que viene de internet (clima, vuelos) se pide en paralelo y se dibuja
   cuando llega: nunca frena la apertura de la app. */
function datosDeAfuera(){
  Clima.pedir().then(() => { aplicarTema(); refrescarPronto(); });
  /* El agua del Canal Beagle: si el portal de ingreso está a la vista, se pone en el lugar. */
  if (typeof Agua !== 'undefined') Agua.pedir().then(() => { const el = document.getElementById('portalAgua'); if (el && Agua.html()){ el.innerHTML = Agua.html(); el.hidden = false; }
    /* Y adentro, en la portada: se redibuja sola con el dato nuevo. */
    if (yo()) refrescarPronto(); });
  Vuelos.pedir().then(() => refrescarPronto()).catch(() => {});
  if (typeof Cruceros !== 'undefined') Cruceros.pedir().then(v => { if (v) refrescarPronto(); }).catch(() => {});
  if (typeof Promos !== 'undefined') Promos.pedir().then(v => { if (v) refrescarPronto(); }).catch(() => {});
}

/* =========================================================
   QUE NUNCA QUEDE UNA APP MITAD VIEJA Y MITAD NUEVA
   -------------------------------------------------------
   El navegador y el service worker guardan el programa para que la app abra
   sin internet. Si por lo que sea queda guardado un index.html viejo, ese
   index carga una LISTA DE ARCHIVOS vieja: falta alguno de los .js y media
   app deja de responder sin decir por qué. Es exactamente el cuadro que se
   ve desde afuera: se entra, se elige Administración, y después no se puede
   volver a vecino, no abre ninguna ventana, no están los lomos del costado
   y no aparece la tira de promociones del hotel.

   Por eso, antes de dibujar nada, se comprueba que TODAS las piezas estén.
   Si falta una, se tira lo guardado, se da de baja el service worker y se
   recarga una sola vez: la app vuelve entera y la persona no tiene que
   saber nada de cachés. Si después de esa recarga sigue faltando algo, no
   se recarga en bucle: se explica en pantalla qué hacer.
   ========================================================= */
const PIEZAS = [
  ['js/icons.js',      () => typeof I],
  ['js/agenda.js',     () => typeof AGENDA],
  ['js/padron.js',     () => typeof LOTES],
  ['js/core.js',       () => typeof Store],
  ['js/seed.js',       () => typeof seed],
  ['js/clima.js',      () => typeof Clima],
  ['js/calendario.js', () => typeof diaInfo],
  ['js/v-inicio.js',   () => typeof teja],
  ['js/v-comunidad.js',() => typeof TIPOS_POST],
  ['js/v-gestion.js',  () => typeof Promos],
  ['js/admin.js',      () => typeof REGLAS],
  ['js/v-vecinos.js',  () => typeof normTxt],
  ['js/v-expensas.js', () => typeof RUBROS],
  ['js/v-plan.js',     () => typeof anioPlan],
  ['js/octavo-pdf.js', () => typeof RevisarReal],
  ['js/v-debito.js',   () => typeof enDebito],
  ['js/v-contable.js', () => typeof Libro],
  ['js/v-servicio.js', () => typeof Servicio],
  ['js/v-legal.js',   () => typeof LEGAL],
  ['js/v-manual.js',   () => typeof MANUAL_CAPS],
  ['js/v-hotel.js',    () => typeof HotelMotor],
  ['js/hotel-diario.js', () => typeof HotelDiario],
  ['js/v-cuidados.js', () => typeof Cuidado],
  ['js/v-casa.js',     () => typeof TAREAS_INVIERNO],
  ['js/mapa.js',      () => typeof mapaBarrio],
  ['js/ronda-mapa.js', () => typeof rondaCapaMapa],
  ['js/recorrido.js', () => typeof Recorrido],
  ['js/reglas.js',    () => typeof DISPAROS],
  ['js/asistente.js',  () => typeof Asistente],
  ['js/push.js',       () => typeof Push],
  ['js/sismos.js',     () => typeof Sismos],
  ['js/nube.js',       () => typeof Nube],
  ['js/adjuntos.js',   () => typeof Adjuntos],
  ['js/historial.js',  () => typeof Historial],
  ['js/v-supervisor.js', () => typeof Supervisor],
  ['js/guardia.js',    () => typeof svgGuardia],
  ['js/mantenimiento.js', () => typeof bandaMantenimiento],
  ['js/mant-vivo.js',  () => typeof MVBrazo],
  ['js/relevos.js',    () => typeof lineaGuardia],
  ['js/turnos-vivo.js', () => typeof calTurnos],
  ['js/informe-policia.js', () => typeof semanaInforme],
  ['js/v-informes.js', () => typeof cabinaGarita],
  ['js/portal-vivo.js', () => typeof portalVivo],
  ['js/van-chofer.js', () => typeof VanChofer],
  ['js/gracias.js',    () => typeof Gracias],
  ['js/v-consejo.js',  () => typeof Consejo],
  ['js/frase.js',      () => typeof Frase],
];
function piezasQueFaltan(){
  const falta = [];
  PIEZAS.forEach(([archivo, hay]) => { let t; try { t = hay(); } catch(e){ t = 'undefined'; } if (t === 'undefined') falta.push(archivo); });
  return falta;
}
/* Borra todo lo guardado del programa (no los datos del barrio) y recarga. */
async function tirarLoGuardado(){
  /* 13-11-2026 · Solo lo del barrio: HRU comparte la dirección y no se toca. */
  const aca = new URL('./', location.href).href;
  try { const ks = await caches.keys(); await Promise.all(ks.filter(k => k.startsWith('bhc-')).map(k => caches.delete(k))); } catch(e){}
  try { const rs = await navigator.serviceWorker.getRegistrations(); await Promise.all(rs.filter(r => r.scope.startsWith(aca)).map(r => r.unregister())); } catch(e){}
}
async function programaCompleto(){
  const falta = piezasQueFaltan();
  if (!falta.length){ try { sessionStorage.removeItem('bhc.reparando'); } catch(e){} return true; }
  console.error('Faltan piezas del programa:', falta.join(', '));
  let yaIntenté = false;
  try { yaIntenté = !!sessionStorage.getItem('bhc.reparando'); } catch(e){}
  if (yaIntenté){
    document.getElementById('app').innerHTML = `<div class="reparar">
      <h1>La app quedó a medio actualizar</h1>
      <p>Este equipo tiene guardada una versión vieja y no la suelta. No se perdió nada: los datos del barrio están en la nube.</p>
      <p><b>En el celular:</b> cerrá la app del todo y volvé a abrirla. Si sigue igual, borrala de la pantalla de inicio y volvé a instalarla desde el navegador.<br>
         <b>En la computadora:</b> recargá con la tecla Mayúsculas apretada.</p>
      <button class="btn btn-pri btn-grande" onclick="reinstalar()">Intentar de nuevo</button>
      <p class="mini">Faltan: ${falta.join(', ')} · versión ${window.VERSION || 'sin sellar'}</p></div>`;
    return false;
  }
  try { sessionStorage.setItem('bhc.reparando', '1'); } catch(e){}
  document.getElementById('app').innerHTML = `<div class="reparar"><h1>Actualizando la app…</h1><p>Un momento: se está bajando la versión nueva.</p></div>`;
  await tirarLoGuardado();
  const sep = location.search ? '&' : '?';
  location.replace(location.pathname + location.search + sep + 'nuevo=' + Date.now() + location.hash);
  return false;
}
/* Botón de emergencia, siempre a mano desde Tu cuenta. */
async function reinstalar(){
  try { sessionStorage.removeItem('bhc.reparando'); } catch(e){}
  await tirarLoGuardado();
  const sep = location.search ? '&' : '?';
  location.replace(location.pathname + location.search + sep + 'nuevo=' + Date.now());
}

/* Pantalla de espera mientras la base del barrio dice quién está entrando.
   Sin esto, se veía el portal un segundo, la persona empezaba a escribir su
   correo y la app entraba sola por la sesión que ya estaba abierta. */
/* Saca de la pantalla de espera y deja algo usable. Se llama por tiempo, y
   también desde el botón "Entrar igual" de la propia espera.

   Acá estaba la falla: antes esto preguntaba `if (!yo())` antes de dibujar el
   portal. Pero `yo()` es verdadero para cualquiera que ya hubiera entrado
   alguna vez en ese equipo, porque la sesión queda guardada. O sea: justo a
   quien ya usaba la app, la pantalla de espera se le quedaba fija, y esa
   pantalla no tiene un solo botón. La app parecía muerta al tocarla. */
function salirDeLaEspera(){
  if (rutaPublica()) return;
  if (!$('.portal-caja.esperando')) return;   /* ya hay otra cosa dibujada */
  if (yo()) pintar(); else pintarBienvenida();
}
A['salir-espera-ya'] = () => salirDeLaEspera();

/* Después de validar la contraseña: la ficha y los datos del barrio están
   bajando. Nube.cargar() dibuja la app apenas tiene la ficha; si la
   conexión está muy lenta, a los 20 s se ofrece probar de nuevo. */
function pintarEntrando(){
  if (yo() && Nube.arrancada){ pintar(); return; }
  pintarEspera('Entraste. Estamos abriendo tu cuenta…', 'Bajando los datos del barrio. Con la conexión del celular puede tardar unos segundos.');
  setTimeout(() => {
    const caja = $('.portal-caja.esperando'); if (!caja) return;
    caja.insertAdjacentHTML('beforeend', `<small style="margin-top:6px">La conexión está lenta.</small><button class="btn btn-pri" onclick="location.reload()">Probar de nuevo</button>`);
  }, 20000);
}
function pintarEspera(titulo = 'Conectando con el barrio…', texto = 'Un segundo: estamos viendo si tu sesión sigue abierta.'){
  $('#app').innerHTML = `<div class="portal">
    <div class="portal-foto" style="background-image:url('${Clima.portada()}')"></div>
    <div class="portal-contenido">
      <header class="portal-marca"><span class="logo">${LOGO}</span>
        <div><b>Barrio ${esc(Store.s.config.nombre)}</b><small>${esc(Store.s.config.ciudad)}</small></div></header>
      <div class="portal-caja esperando">
        <div class="cargando"><span></span><span></span><span></span></div>
        <b>${esc(titulo)}</b>
        <small>${esc(texto)}</small>
        <button class="btn btn-sec" data-a="salir-espera-ya">Entrar igual</button>
        <small class="version">Versión ${esc(window.VERSION || 'sin sellar')}</small>
      </div></div></div>`;
}

/* =========================================================
   LA ALTURA DE LA PANTALLA, MEDIDA (sobre todo para iPhone)
   En iPhone, con la app instalada o en Safari, "100dvh" a veces vale otra
   cosa al abrir la app, al volver de otra o al girar el teléfono: la página
   queda más alta que la pantalla, se corre hacia arriba y el encabezado
   (nombre, lote, campanita, SOS) queda tapado o aparece recién al tocar.
   Se mide la altura de verdad (innerHeight) y se vuelve a medir cada vez
   que puede haber cambiado, con un par de repeticiones porque Safari
   informa el tamaño nuevo un momento después. Si la página quedó corrida,
   se la vuelve arriba (el que se desplaza es el lienzo, nunca la página).
   ========================================================= */
/* LOS TOQUES QUE CAÍAN CORRIDOS EN EL iPad (23-10-2026; la captura de
   Claudio con ?diag: tocaba "Entrar" y el toque caía en el casillero de la
   contraseña, unos 90 px más arriba; el primer toque andaba y los demás
   "no respondían"). Al tocar un casillero, Safari corre la página entera
   para hacerle lugar al teclado; la app tiene la página fija (overflow
   hidden) y, al volver, lo que se ve queda en un lugar y lo que se toca en
   otro. Ahora: la altura es la de la parte VISIBLE de la pantalla
   (visualViewport, sin el teclado), la página se devuelve siempre a su
   lugar (también con un casillero abierto) y el casillero se acerca dentro
   de su propia ventana, que sí se desliza bien. Con zoom de dos dedos no se
   toca nada. */
const Alto = {
  /* La charla abierta en la que se escribe va al final (solo cuando cambió el alto o recién se abrió el teclado:
     si la persona sube a leer mensajes viejos con el teclado abierto, no se la vuelve a bajar). */
  charlaAlFinal(si){
    if (!si) return; const a = document.activeElement, f = a && a.closest && a.closest('form.chatbar'), c = f && f.closest('.cuerpo');
    if (c) c.scrollTop = c.scrollHeight;
  },
  /* El casillero en el que se escribe, dentro de una hoja, se lleva al medio de lo que se ve. */
  casilleroALaVista(){
    const a = document.activeElement, d = a && a.closest && a.closest('dialog[open]');
    if (!d || !/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return;
    setTimeout(() => { try { a.scrollIntoView({ block:'center' }); window.scrollTo(0, 0); document.documentElement.scrollTop = 0; } catch(e){} }, 60);
  },
  medir(){
    const de0 = document.documentElement;
    const vv = window.visualViewport, zoom = vv && vv.scale > 1.01;
    const h = vv && !zoom ? Math.round(vv.height) : window.innerHeight; if (!h) return;
    document.documentElement.style.setProperty('--alto', h + 'px');
    if (zoom) return;
    /* 11-11-2026: con el teclado abierto (la parte visible es bastante más baja que la pantalla)
       se marca html.teclado, y la charla en la que se está escribiendo se lleva al final:
       el último mensaje y la caja de escribir quedan justo arriba del teclado. */
    const tecl = !!vv && window.innerHeight - vv.height > 120, eraTecl = de0.classList.contains('teclado');
    if (tecl !== eraTecl) de0.classList.toggle('teclado', tecl);
    de0.classList.toggle('teclado-bajo', tecl && h < 380);
    /* 11-11-2026 (tarde, visto en el simulador de iPhone): las ventanas que suben desde abajo (hojas) quedaban
       DEBAJO del teclado, porque el iPhone no achica la pantalla "de fondo" al abrirlo. Se anota cuánto tapa el
       teclado (--tecl) para que la hoja suba ese tanto (app.css), y el casillero tocado se trae a la vista. */
    de0.style.setProperty('--tecl', (tecl ? Math.max(0, window.innerHeight - h) : 0) + 'px');
    if (tecl) this.charlaAlFinal(!eraTecl || h !== this.hAntes);
    if (tecl && (!eraTecl || h !== this.hAntes)) this.casilleroALaVista();
    this.hAntes = h;
    const de = document.documentElement, b = document.body;
    if (window.scrollY || de.scrollTop || (b && b.scrollTop) || (vv && vv.offsetTop > .5)){
      window.scrollTo(0, 0); de.scrollTop = 0; if (b) b.scrollTop = 0;
      const a = document.activeElement;
      /* El casillero se acerca UNA vez por foco (si no, acercarlo y volver a correr la página daba vueltas). */
      if (a && a !== this.acercado && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)){ this.acercado = a; try { a.scrollIntoView({ block:'center' }); window.scrollTo(0, 0); de.scrollTop = 0; } catch(e){} }
    }
  },
  pronto(){ this.medir(); [60, 350, 900].forEach(ms => setTimeout(() => this.medir(), ms)); },
  arrancar(){
    this.pronto();
    ['resize', 'orientationchange', 'pageshow', 'focus'].forEach(ev => window.addEventListener(ev, () => this.pronto()));
    document.addEventListener('visibilitychange', () => { if (!document.hidden) this.pronto(); });
    /* Al abrir y al cerrar el teclado, Safari corre la página. */
    document.addEventListener('focusin', () => [80, 400].forEach(ms => setTimeout(() => this.medir(), ms)));
    /* 11-11-2026: el iPhone agranda la pantalla (zoom) al tocar un casillero con letra de menos de 16 px, y con
       ese zoom lo que se escribe queda fuera de vista. La hoja de estilos ya los pone en 16 px; esto es la red
       por si alguno quedó más chico (un estilo puesto a mano): se corrige en el toque, antes de que tome el foco. */
    document.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse') return; const t = e.target;
      if (!t || !/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || /^(checkbox|radio|file|range|color)$/.test(t.type)) return;
      try { if (parseFloat(getComputedStyle(t).fontSize) < 16) t.style.setProperty('font-size', '16px', 'important'); } catch(err){}
    }, { capture:true, passive:true });
    document.addEventListener('focusout', () => { this.acercado = null; [120, 450].forEach(ms => setTimeout(() => this.medir(), ms)); });
    let pend = 0; const ya = () => { if (pend) return; pend = requestAnimationFrame(() => { pend = 0; this.medir(); }); };
    if (window.visualViewport){ visualViewport.addEventListener('resize', ya); visualViewport.addEventListener('scroll', ya); }
    window.addEventListener('scroll', ya, { passive:true });
  },
};

async function arrancar(){
  Alto.arrancar();
  Store.cargar();
  aplicarTema();
  history.replaceState({ n:1 }, '');
  if (!await programaCompleto()) return;

  if (Nube.activa()){
    Conexion.poner('conectando');
    /* Primero la espera, no el portal: si la sesión estaba abierta, mostrar
       el portal sería mentirle a la persona y hacerla escribir de gusto. */
    if (!rutaPublica()) pintarEspera();
    /* La espera NO puede quedarse colgada: a los 3 segundos se muestra algo
       que se pueda tocar, pase lo que pase con la base. Si en este equipo ya
       había una sesión, se dibuja la app con lo último que se bajó y la nube
       va completando sola; si no había ninguna, el portal. */
    const aSalvo = setTimeout(salirDeLaEspera, 3000);
    Nube.iniciar()
      .then(() => { clearTimeout(aSalvo); Conexion.poner('vivo');
        if (!rutaPublica()){
          if (yo()){ if (portalEnUso()) avisarSesionAbierta(); else pintar(); }
          else if (!$('.portal')) pintarBienvenida();
        }
        Motor.correr(); })
      .catch(err => { clearTimeout(aSalvo); console.error(err); Conexion.poner('caido');
        salirDeLaEspera();
        toast('No se pudo conectar con la base del barrio. Reintentando…', 'alert'); });
    window.addEventListener('online', () => { Conexion.poner('vivo'); datosDeAfuera(); });
    window.addEventListener('offline', () => Conexion.poner('caido'));
  } else {
    Conexion.poner('local');
    if (rutaPublica()) { datosDeAfuera(); return; }
    if (yo()){
      Store.sesion.visitaAnterior = Store.sesion.ultimaVisita || 0;
      Store.sesion.ultimaVisita = Date.now();
      Store.guardarSesion();
    }
    pintar();
  }

  datosDeAfuera();
  Motor.correr();
  setInterval(() => { Motor.correr(); aplicarTema(); if (yo()) refrescarPronto(); }, 60000);
  /* Los pasos de ronda escaneados por el policía se asignan en la garita. */
  setInterval(() => { try { if (yo() && typeof procesarPasos === 'function') procesarPasos(); } catch(e){ console.warn('Pasos de ronda', e); } }, 15000);
  /* El clima y los vuelos se refrescan solos, sin que haya que entrar. */
  setInterval(datosDeAfuera, 10 * MIN);
  Avion.arrancar();
  Sismos.arrancar();
  Servicio.arrancar();
  if (typeof HotelMotor !== 'undefined') HotelMotor.arrancar();
  Push.arrancar();
  registrarServiceWorker();
}

/* El service worker guarda el programa para que abra sin internet. Dos
   cuidados: se pide la versión nueva sin pasar por el caché del navegador, y
   cuando entra una versión nueva se recarga UNA vez, para que el index.html y
   los .js sean siempre del mismo juego. */
function registrarServiceWorker(){
  if (!('serviceWorker' in navigator) || !location.protocol.startsWith('http')) return;
  const habia = !!navigator.serviceWorker.controller;
  let recargando = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!habia || recargando) return;            /* la primera instalación no recarga */
    recargando = true;
    /* Que se entienda por qué la pantalla se recarga (no es que se trabó). */
    try { const el = Estirar.indicador(); el.classList.add('ver', 'girando'); el.querySelector('b').textContent = 'Llegó una versión nueva de la app: abriéndola…'; } catch(e){}
    setTimeout(() => location.reload(), 300);
  });
  navigator.serviceWorker.register('sw.js', { updateViaCache:'none' }).then(reg => {
    reg.update().catch(() => {});
    setInterval(() => reg.update().catch(() => {}), 30 * MIN);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
  }).catch(() => {});
}
document.addEventListener('DOMContentLoaded', arrancar);

/* =========================================================
   COMUNICADOS IMPORTANTES
   -------------------------------------------------------
   Lo que la Administración necesita que NO se pase por alto. A diferencia
   del pizarrón, que espera a que el vecino entre, un comunicado importante
   se planta en la pantalla apenas la app está abierta, suena una vez y no
   se va hasta que la persona lo acusa.

   Puede ir a TODO el barrio o a UN LOTE. Cuando va a un lote lo ven todas
   las cuentas de ese lote y nadie más: sirve para el aviso puntual
   ("saquen la basura en horario") sin exponer a nadie delante del resto.

   Si es una invitación a una reunión, trae los botones Voy / No puedo. La
   respuesta es POR LOTE, como el voto: si en la casa hay cinco cuentas, la
   respuesta es una sola y cualquiera puede cambiarla. La Administración ve
   el conteo en vivo, y cada comunicado lleva el suyo: abre, cierra y cuenta
   lo propio.
   ========================================================= */
const comunicadosParaMi = () => {
  const u = yo(); if (!u) return [];
  const hoy = hoyISO();
  return (Store.s.comunicados || []).filter(c =>
    !c.archivado &&
    (!c.vence || c.vence >= hoy) &&
    (c.para === 'todos' || c.para === u.casa) &&
    c.creadoPor !== u.id);
};
const comunicadoPendiente = () => {
  const u = yo(); if (!u) return null;
  return comunicadosParaMi().find(c => !(c.vistos || []).includes(u.id)) || null;
};
let comunicadoEnPantalla = null;
function mostrarComunicado(){
  const u = yo(); if (!u) return;
  const c = comunicadoPendiente();
  const box = $('#comunicado');
  if (!c){ if (box) box.remove(); comunicadoEnPantalla = null; return; }
  if (comunicadoEnPantalla === c.id) return;      /* ya está en pantalla */
  comunicadoEnPantalla = c.id;
  /* Suena una vez, por el mismo canal que el SOS (se despierta con el primer
     toque de la persona; si no, el navegador lo dejaría mudo). */
  Sonido.tocar([[740, 0, .45], [988, .22, .55]], 'sine', .2);
  Sonido.vibrar([180, 90, 180]);

  const esMio = c.para !== 'todos';
  const r = (c.respuestas || {})[u.casa];
  const div = box || document.createElement('div');
  div.id = 'comunicado';
  div.className = 'comunicado-pantalla';
  div.innerHTML = `<div class="comunicado-caja">
    <div class="comunicado-cab">
      <span class="ic ic-${c.tipo === 'reunion' ? 'accent' : 'danger'}">${I(c.tipo === 'reunion' ? 'calendar' : 'tack')}</span>
      <div><b>${c.tipo === 'reunion' ? 'Invitación' : 'Comunicado de la Administración'}</b>
        <span>${esMio ? 'Para ' + esc(c.para) : 'Para todo el barrio'} · ${hace(c.at)}${c.editado ? ' · <b class="com-corregido">corregido</b>' : ''}</span></div></div>
    <h2>${esc(c.titulo)}</h2>
    <div class="comunicado-texto">${esc(c.texto).replace(/\n/g, '<br>')}</div>
    ${c.tipo === 'reunion' && c.fecha ? `<div class="comunicado-cuando">${I('calendar')}
      <div><b>${fechaLarga(c.fecha)}${c.hora ? ' · ' + esc(c.hora) + ' h' : ''}</b>${c.lugar ? `<span>${esc(c.lugar)}</span>` : ''}</div></div>` : ''}
    ${c.tipo === 'reunion' ? `
      <p class="comunicado-pregunta">¿Va alguien de ${esc(u.casa)}?</p>
      <div class="btns">
        <button class="btn ${r?.va === true ? 'btn-ok' : 'btn-sec'}" data-a="comunicado-voy" data-id="${c.id}" data-v="1">${I('check')}Sí, vamos</button>
        <button class="btn ${r?.va === false ? 'btn-danger-soft' : 'btn-sec'}" data-a="comunicado-voy" data-id="${c.id}" data-v="0">No podemos</button>
      </div>
      <p class="muted tiny" style="margin:10px 0 0">La respuesta es del lote: cualquiera de la casa puede cambiarla hasta la reunión.</p>`
    : ''}
    <button class="btn btn-pri btn-block btn-grande" style="margin-top:14px" data-a="comunicado-visto" data-id="${c.id}">
      ${I('check')}${c.tipo === 'reunion' && !r ? 'Después respondo' : 'Entendido'}</button>
  </div>`;
  if (!box) document.body.appendChild(div);
}
A['comunicado-voy'] = el => {
  const u = yo(), va = el.dataset.v === '1';
  Store.cambiar(s => {
    const c = s.comunicados.find(x => x.id === el.dataset.id); if (!c) return;
    c.respuestas = c.respuestas || {};
    c.respuestas[u.casa] = { va, por:u.id, at:Date.now() };
    notificar(s, { para:c.creadoPor, titulo:`${u.casa}: ${va ? 'asiste' : 'no asiste'}`, texto:c.titulo, icon:'calendar', color: va ? 'ok' : 'warn', link:'comunicados' });
  });
  toast(va ? `Anotado: ${u.casa} asiste` : `Anotado: ${u.casa} no asiste`, va ? 'check' : 'info');
  comunicadoEnPantalla = null; mostrarComunicado();
};
A['comunicado-visto'] = el => {
  const u = yo();
  Store.cambiar(s => {
    const c = s.comunicados.find(x => x.id === el.dataset.id); if (!c) return;
    c.vistos = c.vistos || []; if (!c.vistos.includes(u.id)) c.vistos.push(u.id);
  });
  comunicadoEnPantalla = null;
  $('#comunicado')?.remove();
  setTimeout(mostrarComunicado, 400);            /* si hay otro esperando, sigue */
};

/* =========================================================
   EL DIAGNÓSTICO DE TOQUES (23-10-2026, Claudio: "en el iPad el primer
   clic va bien y los otros no responden, en cualquier portal", aun con
   los datos del sitio borrados). Desde acá no hay un iPad para probar, así
   que la app lo cuenta en pantalla: se abre la app con ?diag en la
   dirección (queda prendido en esa pestaña hasta cerrarla) y aparece un
   recuadro que anota cada toque (dónde cayó, qué había debajo del dedo,
   si el botón hizo algo), los errores, y un "latido" que se mueve dos
   veces por segundo: si el latido se para, la app está congelada; si
   sigue y los toques no llegan, es otra cosa. Con una captura del
   recuadro se sabe dónde está la traba. No guarda ni manda nada.
   ========================================================= */
const Diag = {
  on: (() => { try { if (/[?&]diag\b/.test(location.search)) sessionStorage.setItem('bhc.diag', '1'); return sessionStorage.getItem('bhc.diag') === '1'; } catch(e){ return /[?&]diag\b/.test(location.search); } })(),
  log: [], el: null, latidos: 0, ultimoLatido: Date.now(), maxPausa: 0,
  quien(t){ if (!t || !t.tagName) return String(t); const a = t.closest && t.closest('[data-a],[data-f],button,a,summary,input,label');
    const x = a || t; return `${x.tagName.toLowerCase()}${x.id ? '#' + x.id : ''}${x.dataset && x.dataset.a ? '[' + x.dataset.a + ']' : ''}${x.className && typeof x.className === 'string' ? '.' + x.className.trim().split(/\s+/).slice(0, 2).join('.') : ''}`.slice(0, 60); },
  anotar(t){ this.log.unshift(`${new Date().toLocaleTimeString('es-AR', { hourCycle:'h23' })} ${t}`); this.log.length = Math.min(this.log.length, 14); this.pintar(); },
  pintar(){
    if (!this.el){ this.el = document.createElement('div'); this.el.id = 'diagCaja';
      this.el.style.cssText = 'position:fixed;left:6px;right:6px;bottom:6px;z-index:99999;max-height:46vh;overflow:auto;background:rgba(0,0,0,.82);color:#9fffb0;font:11px/1.35 ui-monospace,Menlo,monospace;padding:8px;border-radius:10px;pointer-events:none;white-space:pre-wrap';
      document.body.appendChild(this.el); }
    /* Con una hoja abierta (un <dialog> modal), el recuadro va adentro de la hoja: si no, queda tapado. */
    const d = document.getElementById('hoja'), dueno = d && d.open ? d : document.body; if (this.el.parentNode !== dueno) dueno.appendChild(this.el);
    const pausa = Date.now() - this.ultimoLatido;
    const vv = window.visualViewport;
    const corrida = `página corrida ${Math.round(window.scrollY)} · vista ${vv ? Math.round(vv.offsetTop) + '/' + Math.round(vv.height) + ' zoom ' + vv.scale.toFixed(2) : '—'} · alto ${innerHeight}/${getComputedStyle(document.documentElement).getPropertyValue('--alto')}`;
    this.el.textContent = `${corrida}\nDIAGNÓSTICO · latido ${this.latidos}${pausa > 1500 ? ' · ¡PARADO ' + Math.round(pausa / 1000) + ' s!' : ''} · pausa máx ${Math.round(this.maxPausa)} ms · v ${window.VERSION || ''}\n${navigator.userAgent.replace(/Mozilla\/5\.0 /, '').slice(0, 120)} · toques ${navigator.maxTouchPoints}\nhoja ${typeof hojaAbierta === 'function' && hojaAbierta() ? 'ABIERTA' : 'cerrada'} · ventanas ${typeof PILA !== 'undefined' ? PILA.map(v => v.id).join('>') : ''}\n` + this.log.join('\n');
  },
  arrancar(){
    if (!this.on || this.andando) return; this.andando = true;
    let antes = performance.now();
    setInterval(() => { const ahora = performance.now(), p = ahora - antes - 500; antes = ahora; if (p > this.maxPausa) this.maxPausa = p; this.latidos++; this.ultimoLatido = Date.now(); this.pintar(); }, 500);
    const fino = e => { const t = e.touches && e.touches[0] || e.changedTouches && e.changedTouches[0] || e;
      const abajo = isFinite(t.clientX) ? document.elementFromPoint(t.clientX, t.clientY) : null;
      return `${e.type} en ${this.quien(e.target)}${abajo && abajo !== e.target && !(e.target.contains && e.target.contains(abajo)) ? ' · ARRIBA: ' + this.quien(abajo) : ''}${isFinite(t.clientX) ? ` (${Math.round(t.clientX)},${Math.round(t.clientY)})` : ''}`; };
    ['touchstart', 'pointerdown', 'click'].forEach(ev => document.addEventListener(ev, e => this.anotar(fino(e)), { capture:true, passive:true }));
    document.addEventListener('click', e => { const el = e.target.closest && e.target.closest('[data-a]'); if (el) setTimeout(() => this.anotar(`  → hizo [${el.dataset.a}]${e.defaultPrevented ? '' : ' (sin preventDefault)'}`), 0); });
    window.addEventListener('error', e => this.anotar('ERROR ' + (e.message || '')));
    window.addEventListener('unhandledrejection', e => this.anotar('PROMESA ' + ((e.reason && e.reason.message) || e.reason)));
    this.anotar('diagnóstico prendido: tocá varias cosas y sacá una captura');
  },
};
document.addEventListener('DOMContentLoaded', () => Diag.arrancar());
if (document.readyState !== 'loading') Diag.arrancar();
