'use client';
/* Galería de la ficha del producto: varias vistas oficiales de la marca.
   · En celular se pasa con el dedo (scroll-snap, sin librerías).
   · Abajo van las miniaturas; tocar una lleva a esa foto.
   · Solo la primera foto se carga de una; las demás cuando se acercan a la pantalla.
   Si el producto tiene una sola foto, la página usa Marco en vez de esto. */
import { useRef, useState } from 'react';
import Image from 'next/image';

export default function Galeria({ p }) {
  const pista = useRef(null);
  const [actual, setActual] = useState(0);
  const nombre = `${p.marca} ${p.nombre}`;

  // la foto visible es la que está más cerca del inicio de la pista
  const alMover = () => {
    const el = pista.current;
    const i = Math.round(el.scrollLeft / el.clientWidth);
    if (i !== actual) setActual(i);
  };
  const ir = (i) => {
    const el = pista.current;
    el.scrollTo({ left: i * el.clientWidth, behavior: 'smooth' });
  };

  return (
    <div className="gal">
      <div className="gal__track" ref={pista} onScroll={alMover} aria-label={`Fotos de ${nombre}`}>
        {p.fotos.map((src, i) => (
          <div className="frame gal__slide" key={src}>
            <div className="frame__in">
              <Image
                src={src}
                alt={i ? `${nombre}, vista ${i + 1}` : nombre}
                fill
                sizes="(max-width: 900px) 100vw, 50vw"
                quality={80}
                priority={i === 0}
                className="gal__img"
              />
            </div>
          </div>
        ))}
      </div>
      <span className="gal__n mono" aria-hidden="true">{actual + 1} / {p.fotos.length}</span>
      <div className="gal__th">
        {p.fotos.map((src, i) => (
          <button
            key={src}
            type="button"
            className={i === actual ? 'is-on' : ''}
            onClick={() => ir(i)}
            aria-label={`Ver foto ${i + 1}`}
            aria-current={i === actual}
          >
            <Image src={src} alt="" width={80} height={80} sizes="80px" />
          </button>
        ))}
      </div>
    </div>
  );
}
