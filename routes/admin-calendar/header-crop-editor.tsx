"use client";

import { useEffect, useRef, useState } from "react";
import { Button, Slider } from "@venore/plugin-sdk/ui";
import type { HeaderCrop } from "../../contracts/types";
import { DEFAULT_CROP, dragCrop, headerFrame, MAX_ZOOM, MIN_ZOOM, normalizeCrop, placeCover } from "../../shared/render/header-geometry";

type Props = {
  url: string;
  crop: HeaderCrop | null;
  // Modo da página (com notas = cabeçalho mais baixo): a moldura segue o que será impresso.
  monthNotes: boolean;
  readOnly: boolean;
  onChange: (crop: HeaderCrop) => void;
};

const KEY_STEP = 1;
const KEY_STEP_BIG = 10;

// Enquadramento da foto do cabeçalho: a moldura é o próprio SVG do PDF (mesma onda, mesma conta de
// posição em header-geometry.ts), então o que se vê aqui é o que sai impresso. Arrastar move,
// a barra e a rodinha dão zoom, as setas ajustam fino (Shift = 10x).
export function HeaderCropEditor({ url, crop, monthNotes, readOnly, onChange }: Props) {
  const frame = headerFrame(monthNotes);
  // Proporção da foto: a salva no enquadramento ou, sem ela (foto antiga), a medida na miniatura
  // (mesma proporção do original). A medida vale só para a URL em que foi tirada.
  const [measured, setMeasured] = useState<{ url: string; aspect: number } | null>(null);
  const aspect = crop?.aspect ?? (measured?.url === url ? measured.aspect : null);
  const svg = useRef<SVGSVGElement>(null);
  // O arraste parte sempre do enquadramento de quando começou (+ deslocamento total): não perde
  // movimento se o pai ainda não re-renderizou entre dois eventos.
  const drag = useRef<{ pointerId: number; startX: number; startY: number; startCrop: HeaderCrop } | null>(null);
  const [dragging, setDragging] = useState(false);
  // Para o listener da rodinha (registrado uma vez) ver o valor atual.
  const latest = useRef<{ crop: HeaderCrop | null; onChange: Props["onChange"] }>({ crop: null, onChange });

  const normalized = normalizeCrop(crop);
  const effective: HeaderCrop | null = aspect ? { ...normalized, aspect } : null;

  useEffect(() => {
    latest.current = { crop: effective, onChange };
  });

  const commit = (next: HeaderCrop) => onChange({ ...next, x: round(next.x), y: round(next.y), zoom: round(next.zoom) });

  // Rodinha: zoom. Listener manual porque o onWheel do React é passivo e a página rolaria junto.
  useEffect(() => {
    const element = svg.current;
    if (!element || readOnly) return;
    const onWheel = (event: WheelEvent) => {
      const base = latest.current.crop;
      if (!base) return;
      event.preventDefault();
      const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, base.zoom * (event.deltaY < 0 ? 1.05 : 1 / 1.05)));
      latest.current.onChange({ ...base, zoom: round(zoom) });
    };
    element.addEventListener("wheel", onWheel, { passive: false });
    return () => element.removeEventListener("wheel", onWheel);
  }, [readOnly]);

  const placed = placeCover(frame.width, frame.photoHeight, effective);
  const box = placed ?? { x: 0, y: 0, width: frame.width, height: frame.photoHeight };

  // pixels da tela -> unidades do viewBox
  const unitsPerPixel = () => {
    const rect = svg.current?.getBoundingClientRect();
    return rect && rect.width > 0 ? frame.width / rect.width : 1;
  };

  return (
    <div className="space-y-3">
      <svg
        ref={svg}
        role="img"
        aria-label="Enquadramento da foto do cabeçalho. Arraste para mover; use a barra ou a rodinha para o zoom; setas para ajustar."
        tabIndex={readOnly ? -1 : 0}
        viewBox={`0 0 ${frame.width} ${frame.photoHeight}`}
        className="w-full touch-none rounded-md border bg-muted outline-none focus-visible:ring-2 focus-visible:ring-ring"
        style={{ cursor: readOnly ? "default" : dragging ? "grabbing" : "grab", aspectRatio: `${frame.width} / ${frame.photoHeight}` }}
        onPointerDown={(event) => {
          if (readOnly || !effective) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          drag.current = { pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, startCrop: effective };
          setDragging(true);
        }}
        onPointerMove={(event) => {
          const active = drag.current;
          if (!active || active.pointerId !== event.pointerId) return;
          const scale = unitsPerPixel();
          commit(dragCrop(frame.width, frame.photoHeight, active.startCrop, (event.clientX - active.startX) * scale, (event.clientY - active.startY) * scale));
        }}
        onPointerUp={() => {
          drag.current = null;
          setDragging(false);
        }}
        onPointerCancel={() => {
          drag.current = null;
          setDragging(false);
        }}
        onKeyDown={(event) => {
          if (readOnly || !effective) return;
          const step = event.shiftKey ? KEY_STEP_BIG : KEY_STEP;
          const move: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
          const delta = move[event.key];
          if (!delta) return;
          event.preventDefault();
          const base = effective;
          commit({ ...base, x: clamp(base.x + delta[0]), y: clamp(base.y + delta[1]) });
        }}
      >
        <defs>
          <clipPath id="crop-wave">
            <path d={frame.wave} />
          </clipPath>
        </defs>
        {/* Fora da onda a foto aparece esmaecida: é o que o recorte esconde no papel. */}
        <image href={url} x={box.x} y={box.y} width={box.width} height={box.height} preserveAspectRatio="xMidYMid slice" opacity={0.3} />
        <image
          href={url}
          x={box.x}
          y={box.y}
          width={box.width}
          height={box.height}
          preserveAspectRatio="xMidYMid slice"
          clipPath="url(#crop-wave)"
        />
        <path d={frame.wave} fill="none" stroke="currentColor" strokeOpacity={0.5} strokeWidth={0.6} strokeDasharray="3 2" />
      </svg>
      {/* Mede a proporção da foto (o <image> do SVG não expõe naturalWidth em todos os navegadores). */}
      {!aspect && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={url}
          alt=""
          className="hidden"
          onLoad={(event) => {
            const { naturalWidth, naturalHeight } = event.currentTarget;
            if (naturalWidth > 0 && naturalHeight > 0) setMeasured({ url, aspect: naturalWidth / naturalHeight });
          }}
        />
      )}

      {!readOnly && (
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-sm text-muted-foreground">Zoom</span>
          <Slider
            className="w-48"
            aria-label="Zoom da foto"
            min={MIN_ZOOM}
            max={MAX_ZOOM}
            step={0.01}
            value={[normalized.zoom]}
            disabled={!effective}
            onValueChange={([zoom]) => effective && zoom !== undefined && commit({ ...effective, zoom })}
          />
          <span className="w-12 text-sm tabular-nums text-muted-foreground">{Math.round(normalized.zoom * 100)}%</span>
          <Button
            size="sm"
            variant="ghost"
            disabled={!effective}
            onClick={() => effective && commit({ ...effective, x: DEFAULT_CROP.x, y: DEFAULT_CROP.y, zoom: DEFAULT_CROP.zoom })}
          >
            Centralizar
          </Button>
        </div>
      )}
      {!readOnly && <p className="text-xs text-muted-foreground">Arraste a foto para enquadrar. Setas ajustam fino (Shift = mais rápido); a rodinha do mouse dá zoom. A parte esmaecida não sai impressa.</p>}
    </div>
  );
}

const clamp = (value: number) => Math.min(100, Math.max(0, value));
const round = (value: number) => Math.round(value * 100) / 100;

