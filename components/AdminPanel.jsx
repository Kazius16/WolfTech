'use client';
/* Panel del administrador (/admin). La lógica vive en lib/admin.js */
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { montarAdmin } from '@/lib/admin';
import { useTienda } from './Tienda';
import { RECARGO_LINK } from '@/lib/config';

// pestañas del admin: una por tarea. La clave también va en la dirección (#productos).
const PESTANAS = [
  ['cobrar', 'Cobrar'],
  ['productos', 'Productos'],
  ['fotos', 'Fotos'],
  ['listas', 'Listas nuevas'],
  ['margenes', 'Márgenes'],
  ['avanzado', 'Avanzado'],
];

export default function AdminPanel() {
  const root = useRef(null);
  const { toast } = useTienda();
  const [tab, setTab] = useState('productos');
  // al abrir, vuelve a la pestaña de la dirección (si la hay)
  useEffect(() => {
    const h = location.hash.slice(1);
    if (PESTANAS.some(([k]) => k === h)) setTab(h);
  }, []);
  const ir = (k) => {
    setTab(k); history.replaceState(null, '', '#' + k);
    // si ya se bajó en la página, sube hasta las pestañas (no hasta arriba del todo)
    // (74 px = alto del menú fijo de arriba)
    const y = root.current.querySelector('.admin__body').getBoundingClientRect().top + window.scrollY - 74;
    if (window.scrollY > y) window.scrollTo({ top: y });
  };
  const ver = (k) => (tab === k ? undefined : true);   // hidden={ver('x')}: las secciones siguen montadas (lib/admin.js las usa)

  useEffect(() => {
    document.body.classList.add('is-admin');
    const desmontar = montarAdmin(root.current, { toast });
    return () => { desmontar(); document.body.classList.remove('is-admin'); };
  }, [toast]);

  return (
    <section className="admin is-locked" ref={root} aria-labelledby="adminTitle">
      <h1 id="adminTitle">Administrar catálogo</h1>
      <p className="admin__lead">Lo que guardes aquí se publica de una vez en la tienda.</p>
      <div className="admin__top">
        <Link className="btn btn--ghost btn--sm" href="/">Volver a la tienda</Link>
        <Link className="btn btn--ghost btn--sm" href="/admin/remision">Remisiones</Link>
        <button className="btn btn--ghost btn--sm" id="logout" hidden>Cerrar sesión</button>
      </div>

      <form className="login" id="login" hidden>
        <h2>Entrar</h2>
        <p>Solo para administradores de WolfTech.</p>
        <label>Correo<input type="email" name="email" required autoComplete="username" /></label>
        <label>Contraseña<input type="password" name="pass" required autoComplete="current-password" /></label>
        <button className="btn btn--solid btn--sm" type="submit">Entrar</button>
        <p className="login__err" id="loginErr" role="alert" />
      </form>

      <div className="admin__body">
        <nav className="admin__tabs" aria-label="Secciones del admin">
          {PESTANAS.map(([k, t]) => (
            <button key={k} type="button" className={tab === k ? 'is-on' : ''} aria-current={tab === k} onClick={() => ir(k)}>
              {t}{k === 'fotos' ? <span className="admin__n" id="nSinFoto" /> : null}
            </button>
          ))}
        </nav>

        <div className="admin__tab" hidden={ver('cobrar')}>
        <h2>Cobrar con link de pago</h2>
        <p>Cuando ya confirmaste disponibilidad con el proveedor: arma el pedido, crea el link de Bold y mándaselo al cliente por WhatsApp. El cliente paga con tarjeta, PSE o Nequi.</p>
        <form className="addp cobro" id="cobro" autoComplete="off">
          <label>Cliente<input name="cliente" placeholder="Nombre" required /></label>
          <label>Celular<input name="celular" inputMode="tel" placeholder="300 123 4567" /></label>
          <label className="w2">Producto
            <span className="cobro__add">
              <input id="cobroProd" list="dlCobro" placeholder="Escribe: G203, 9800X3D…" />
              <button className="btn btn--ghost btn--sm" type="button" id="cobroAdd">Agregar</button>
            </span>
          </label>
          <datalist id="dlCobro" />
          <ul className="cobro__items" id="cobroItems" />
          <label>Envío / domicilio<input name="envio" inputMode="numeric" placeholder="0" /></label>
          <label className="cobro__rec w2"><input type="checkbox" id="cobroRecargo" defaultChecked /> Sumar {RECARGO_LINK} % por pago con link (lo que cobra Bold)</label>
          <label className="w2">Nota (opcional)<input name="nota" placeholder="Dirección, color, lo que sea" /></label>
          <p className="addp__prev" id="cobroTotal" />
          <div className="addp__btns"><button className="btn btn--solid btn--sm" type="submit">Crear link de pago</button></div>
        </form>
        <div id="cobroOut" />
        <h3 className="admin__h3">Pedidos recientes</h3>
        <ul className="photos" id="pedList" />
        </div>

        <div className="admin__tab" hidden={ver('listas')}>
        <h2>Subir lista de precios (PDF)</h2>
        <p>Sube el PDF tal como lo manda el proveedor (J&amp;L o PYPHS). La página lo lee, te muestra qué cambió y tú decides. Los productos nuevos entran ocultos hasta que marques cuáles publicar.</p>
        <label className="drop" id="drop">
          <input type="file" id="pdfIn" accept="application/pdf" multiple />
          <b>Elegir PDF</b><span>o arrástralo aquí</span>
        </label>
        <div id="impOut" />

        <h2>Reemplazar una categoría</h2>
        <p>Quita de una vez todo lo que hay en una categoría (por ejemplo, todos los portátiles) y monta los nuevos. Pega un producto por línea: «Marca; Nombre; Precio» o solo «Nombre Precio». Si no escribes la marca, la página la reconoce del nombre. «Ocultarlos» los quita de la tienda pero se pueden volver a mostrar; «Borrarlos» los elimina con sus fotos. Si pegas el costo del proveedor se le suma el margen; si pegas el precio de venta, queda fijo. Antes de guardar te muestra qué sale y qué entra.</p>
        <form className="addp repl" id="repl" autoComplete="off">
          <label>Categoría<select name="categoria" /></label>
          <label>Los que hay ahora
            <select name="viejos" defaultValue="ocultar">
              <option value="ocultar">Ocultarlos</option>
              <option value="borrar">Borrarlos del todo</option>
            </select>
          </label>
          <label>El precio que pegas es
            <select name="tipo" defaultValue="costo">
              <option value="costo">Costo del proveedor</option>
              <option value="venta">Precio de venta</option>
            </select>
          </label>
          <label>Proveedor<input name="proveedor" list="dlProv" placeholder="J&amp;L, PYPHS u otro" /></label>
          <label className="repl__txt">Productos nuevos, uno por línea
            <textarea name="lista" rows={8} spellCheck={false}
              placeholder={'ASUS; TUF Gaming F15 i5-13420H RTX 3050 16GB 512GB; 3.299.000\nLenovo LOQ 15 Ryzen 7 7435HS RTX 4060 16GB 1TB 4.150.000\nMSI Thin 15 i7 RTX 4050 (sin precio = Consultar)'} />
          </label>
          <div className="addp__prev repl__prev" id="replPrev" />
          <div className="addp__btns"><button className="btn btn--solid btn--sm" type="submit" id="replOk" disabled>Reemplazar</button></div>
        </form>
        </div>

        <div className="admin__tab" hidden={ver('productos')}>
        <h2>Buscar y editar</h2>
        <p>Escribe el nombre. «Ocultar» lo quita de la tienda sin borrarlo; «Borrar» lo elimina (toca dos veces).</p>
        {/* acceso directo a los ocultos: lo llena pintarEditar() en lib/admin.js */}
        <p className="edp__ocultos" id="edOcultos" hidden />
        <div className="photos__tools">
          <input id="edQ" type="search" placeholder="Buscar: G203, 9800X3D, Cyborg…" aria-label="Buscar producto para editar" />
          <select id="edF" aria-label="Filtrar por estado" defaultValue="todos">
            <option value="todos">Todos</option><option value="disponible">Disponibles</option><option value="destacado">Destacados</option>
            <option value="transito">En tránsito</option><option value="oculto">Ocultos</option>
          </select>
        </div>
        <form className="addp edp" id="edp" autoComplete="off" hidden>
          <p className="edp__t" id="edpT" />
          <label>Categoría<select name="categoria" required /></label>
          <label>Marca<input name="marca" list="dlMarcas" required /></label>
          <label className="w2">Nombre del producto<input name="nombre" required /></label>
          <label>Costo del proveedor<input name="costo" inputMode="numeric" placeholder="0 = consultar" /></label>
          <label>Estado
            <select name="estado">
              <option value="disponible">Disponible</option>
              <option value="destacado">Destacado</option>
              <option value="transito">En tránsito (consultar)</option>
              <option value="oculto">Oculto</option>
            </select>
          </label>
          <label>Proveedor<input name="proveedor" list="dlProv" /></label>
          <label>Ref. del proveedor<input name="ref" placeholder="Así aparece en el PDF" /></label>
          <label>Precio de venta fijo<input name="venta" inputMode="numeric" placeholder="Vacío = costo + margen" /></label>
          <p className="edp__nota" id="edpFijoNota" hidden>Para poner precio fijo, primero corre <span className="mono">supabase/04-precio-fijo.sql</span> en Supabase.</p>
          <label>Cambiar foto<input name="foto" type="file" accept="image/*" /></label>
          <p className="addp__prev" id="edpPrev" />
          <div className="addp__btns edp__btns">
            <button className="btn btn--solid btn--sm" type="submit">Guardar cambios</button>
            <button className="btn btn--ghost btn--sm" type="button" id="edpNo">Cancelar</button>
            <button className="btn btn--ghost btn--sm edp__del" type="button" id="edpDel">Borrar producto</button>
          </div>
        </form>
        <ul className="photos" id="edList" />

        <details className="admin__mas">
        <summary className="btn btn--solid btn--sm">+ Agregar producto</summary>
        <p>Para productos que no vienen en los PDF o que quieres montar ya.</p>
        <form className="addp" id="addp" autoComplete="off">
          <label>Categoría<select name="categoria" required /></label>
          <label>Marca<input name="marca" list="dlMarcas" required placeholder="ASUS, MSI, Redragon…" /></label>
          <label className="w2">Nombre del producto<input name="nombre" required placeholder="RTX 5060 8GB Dual OC" /></label>
          <label>Costo del proveedor<input name="costo" inputMode="numeric" placeholder="0 = consultar" /></label>
          <label>Estado
            <select name="estado" defaultValue="disponible">
              <option value="disponible">Disponible</option>
              <option value="destacado">Destacado</option>
              <option value="transito">En tránsito (consultar)</option>
              <option value="oculto">Oculto</option>
            </select>
          </label>
          <label>Proveedor<input name="proveedor" list="dlProv" placeholder="J&amp;L, PYPHS u otro" /></label>
          <label>Foto (opcional)<input name="foto" type="file" accept="image/*" /></label>
          <p className="addp__prev" id="addpPrev" />
          <div className="addp__btns"><button className="btn btn--solid btn--sm" type="submit">Agregar producto</button></div>
          <datalist id="dlMarcas" />
          <datalist id="dlProv"><option value="J&amp;L" /><option value="PYPHS" /></datalist>
        </form>
        </details>
        </div>

        <div className="admin__tab" hidden={ver('fotos')}>
        <h2>Fotos de productos</h2>
        <p>Busca el producto y toca «Subir foto». Lo ideal es la foto oficial de la marca en PNG sin fondo. La página la reduce sola; no tienes que editarla.</p>
        <div className="photos__tools">
          <input id="phQ" type="search" placeholder="Buscar producto…" aria-label="Buscar producto para foto" />
          <select id="phF" aria-label="Filtrar" defaultValue="todos">
            <option value="todos">Todos</option><option value="sin">Sin foto</option><option value="con">Con foto</option>
          </select>
        </div>
        <ul className="photos" id="photos" />
        <p className="photos__use" id="phUse" />
        </div>

        <div className="admin__tab" hidden={ver('margenes')}>
        <h2>Margen por categoría</h2>
        <p>Si una categoría queda vacía, usa el margen base.</p>
        <div className="margins" id="margins" />
        <label className="admin__round"><input type="checkbox" id="round" /> Redondear precios a …900 (ej. 862.500 → 869.900)</label>

        <h3 className="admin__h3">Margen según el costo (escala)</h3>
        <p>Para ganar bien en todo: a lo barato se le pone más % (un mouse de $68.000 aguanta 28 %) y a lo caro menos (un portátil de $4 millones solo aguanta 8–10 %). Aplica a las categorías que <b>no</b> tengan margen propio arriba. El precio fijo de un producto siempre gana.</p>
        <label className="admin__round"><input type="checkbox" id="escOn" /> Usar escala de margen según el costo</label>
        <div className="escala" id="escala" hidden>
          <table>
            <thead><tr><th>Costo del proveedor hasta</th><th>Margen</th><th>Ejemplo real</th></tr></thead>
            <tbody id="escRows" />
          </table>
          <label className="escala__min">Ganancia mínima por producto<input id="escMin" inputMode="numeric" placeholder="10000" /></label>
          <p className="escala__ayuda">La ganancia mínima no aplica a productos de menos de $20.000 de costo (rollos, etiquetas, cables).</p>
          <p className="edp__nota" id="escNota" />
          <button className="btn btn--ghost btn--sm" type="button" id="escReset">Usar la escala sugerida</button>
        </div>

        <h3 className="admin__h3">Precio de mercado (robot del domingo)</h3>
        <p>Cada domingo el robot busca el precio más barato del mismo producto en Alkosto, Ktronix, Falabella, Éxito y Mercado Libre y nos deja un poco por debajo. Nunca baja del piso de ganancia sobre tu costo: si no se puede competir, deja el precio normal y te avisa. Si el proveedor sube el costo y el precio del robot ya no deja el piso, se vuelve solo al margen normal. Tu precio fijo siempre gana.</p>
        <div className="escala escala--mer">
          <label className="escala__min">Quedar por debajo del más barato<input id="merDesc" type="number" min="0" max="20" step="0.5" />%</label>
          <label className="escala__min">Piso: ganar mínimo sobre el costo<input id="merPiso" type="number" min="5" max="60" step="0.5" />%</label>
          <p className="escala__ayuda">También respeta la ganancia mínima por producto de arriba.</p>
          <details><summary id="merT">Últimos cambios del robot</summary><ul className="mer" id="merLista" /></details>
        </div>
        {/* guarda márgenes, escala y robot: usa el mismo botón de la pestaña Avanzado */}
        <div className="admin__btns"><button className="btn btn--solid btn--sm" type="button" onClick={() => document.getElementById('aSave')?.click()}>Guardar márgenes</button></div>
        </div>

        <div className="admin__tab" hidden={ver('avanzado')}>
        <h2>Lista completa</h2>
        <p>Para cambios grandes a mano. Si no estás seguro, usa las otras pestañas.</p>
        <p>Una línea por producto: <span className="mono">categoría;marca;nombre;costo;estado;proveedor;ref;venta</span>. Costo en pesos sin puntos (0 = «Consultar»). «venta» es opcional: si la pones, ese es el precio al público y se ignora el margen. Estados: disponible, transito, destacado u oculto. La última columna (ref) es como aparece el producto en el PDF del proveedor: no la cambies, con ella se cruzan las listas nuevas.</p>
        <textarea id="adminList" spellCheck="false" aria-label="Lista de productos" />
        <div className="admin__btns">
          <button className="btn btn--ghost btn--sm" id="aDiff">Revisar cambios</button>
          <button className="btn btn--solid btn--sm" id="aSave">Guardar y publicar</button>
          <button className="btn btn--ghost btn--sm" id="aCopy">Copiar lista</button>
        </div>
        <div className="stats" id="aStats" />
        <ul className="errors" id="aErr" />
        <div className="diff" id="aDiffOut" hidden>
          <section><h3 id="dNewT">Nuevos</h3><ul id="dNew" /></section>
          <section><h3 id="dGoneT">Ya no están</h3><ul id="dGone" /></section>
          <section><h3 id="dPriceT">Cambian de precio</h3><ul id="dPrice" /></section>
        </div>
        </div>
      </div>
    </section>
  );
}
