import type { HeaderCrop } from "../../contracts/types";

// Geometria da foto do cabeçalho, compartilhada pelo render do PDF (render-calendar.ts) e pelo
// editor de enquadramento na tela — os dois posicionam a foto com a MESMA conta, então o que a
// pessoa ajusta arrastando é exatamente o que sai na prévia, no PDF e no PNG. Módulo leve de
// propósito: render-calendar.ts embute as fontes em base64 e não pode ir para o bundle do cliente.

export const PAGE_WIDTH = 595.276;
export const MIN_ZOOM = 1;
export const MAX_ZOOM = 4;
export const DEFAULT_CROP = { x: 50, y: 50, zoom: 1 } as const;

export type HeaderFrame = {
  width: number;
  // Altura da área da foto (pt). A onda recorta a parte de baixo.
  photoHeight: number;
  // Contorno da onda (curva de Bézier medida no PDF do marketing), no mesmo sistema de coordenadas.
  wave: string;
};

// Compacto (Erasto) e com notas (Fidelis, cabeçalho 22,68 pt mais alto).
export function headerFrame(monthNotes: boolean): HeaderFrame {
  const shift = monthNotes ? -22.68 : 0;
  const base = 125.49 + shift;
  return {
    width: PAGE_WIDTH,
    photoHeight: monthNotes ? 121.0 : 143.6,
    wave: `M0,-30 H${PAGE_WIDTH} V${base} C${PAGE_WIDTH},${base} 476.76,${base + 40.8} 297.64,${base} C99.17,${base - 45.22} 0,${base} 0,${base} Z`,
  };
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const finite = (value: unknown, fallback: number) => (typeof value === "number" && Number.isFinite(value) ? value : fallback);

export function normalizeCrop(crop: Partial<HeaderCrop> | null | undefined): { x: number; y: number; zoom: number } {
  return {
    x: clamp(finite(crop?.x, DEFAULT_CROP.x), 0, 100),
    y: clamp(finite(crop?.y, DEFAULT_CROP.y), 0, 100),
    zoom: clamp(finite(crop?.zoom, DEFAULT_CROP.zoom), MIN_ZOOM, MAX_ZOOM),
  };
}

export type Placement = { x: number; y: number; width: number; height: number };

// Retângulo da foto dentro do quadro (frameWidth × frameHeight, qualquer unidade): cobre o quadro
// inteiro (como `object-fit: cover`), multiplicado pelo zoom e deslocado como `object-position`.
// null = proporção da foto desconhecida — quem chama centraliza com "slice".
export function placeCover(frameWidth: number, frameHeight: number, crop: Partial<HeaderCrop> | null | undefined): Placement | null {
  const aspect = crop?.aspect;
  if (typeof aspect !== "number" || !Number.isFinite(aspect) || aspect <= 0) return null;
  const { x, y, zoom } = normalizeCrop(crop);
  const cover = aspect > frameWidth / frameHeight ? { width: frameHeight * aspect, height: frameHeight } : { width: frameWidth, height: frameWidth / aspect };
  const width = cover.width * zoom;
  const height = cover.height * zoom;
  // "+ 0" troca -0 por 0 (sairia "-0" em alguns formatos numéricos).
  return { x: ((frameWidth - width) * x) / 100 + 0, y: ((frameHeight - height) * y) / 100 + 0, width, height };
}

// Arrastar a foto `dx`/`dy` (unidades do quadro) → novo x/y em %. Num eixo sem sobra (foto do
// tamanho exato do quadro) o arraste não muda nada.
export function dragCrop(
  frameWidth: number,
  frameHeight: number,
  crop: HeaderCrop,
  dx: number,
  dy: number,
): HeaderCrop {
  const placed = placeCover(frameWidth, frameHeight, crop);
  if (!placed) return crop;
  const spareX = frameWidth - placed.width;
  const spareY = frameHeight - placed.height;
  const current = normalizeCrop(crop);
  return {
    ...crop,
    x: spareX < 0 ? clamp(current.x + (dx / spareX) * 100, 0, 100) : current.x,
    y: spareY < 0 ? clamp(current.y + (dy / spareY) * 100, 0, 100) : current.y,
  };
}
