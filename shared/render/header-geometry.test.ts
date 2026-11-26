import { describe, expect, it } from "vitest";
import { dragCrop, headerFrame, normalizeCrop, placeCover } from "./header-geometry";

const frame = headerFrame(false);

describe("header-geometry", () => {
  it("sem proporcao da foto nao da para posicionar (o render centraliza com slice)", () => {
    expect(placeCover(frame.width, frame.photoHeight, null)).toBeNull();
    expect(placeCover(frame.width, frame.photoHeight, { x: 50, y: 50, zoom: 1 })).toBeNull();
  });

  it("zoom 1 cobre o quadro inteiro, sem borda", () => {
    for (const aspect of [1, 4, 5, 8]) {
      const placed = placeCover(frame.width, frame.photoHeight, { x: 50, y: 50, zoom: 1, aspect })!;
      expect(placed.width).toBeGreaterThanOrEqual(frame.width - 1e-9);
      expect(placed.height).toBeGreaterThanOrEqual(frame.photoHeight - 1e-9);
      expect(placed.x).toBeLessThanOrEqual(1e-9);
      expect(placed.y).toBeLessThanOrEqual(1e-9);
      expect(placed.x + placed.width).toBeGreaterThanOrEqual(frame.width - 1e-9);
      expect(placed.y + placed.height).toBeGreaterThanOrEqual(frame.photoHeight - 1e-9);
    }
  });

  it("x/y 0 encosta no topo/esquerda e 100 na base/direita; 50 centraliza", () => {
    const tall = { zoom: 1, aspect: 1 };
    expect(placeCover(frame.width, frame.photoHeight, { ...tall, x: 50, y: 0 })!.y).toBe(0);
    const bottom = placeCover(frame.width, frame.photoHeight, { ...tall, x: 50, y: 100 })!;
    expect(bottom.y + bottom.height).toBeCloseTo(frame.photoHeight);
    const centered = placeCover(frame.width, frame.photoHeight, { ...tall, x: 50, y: 50 })!;
    expect(centered.y).toBeCloseTo((frame.photoHeight - centered.height) / 2);
  });

  it("valores fora do limite sao normalizados", () => {
    expect(normalizeCrop({ x: -5, y: 400, zoom: 99 })).toEqual({ x: 0, y: 100, zoom: 4 });
    expect(normalizeCrop({ x: Number.NaN, zoom: 0 })).toEqual({ x: 50, y: 50, zoom: 1 });
  });

  it("arrastar a foto para baixo mostra mais do topo (y diminui) e nunca sai de 0-100", () => {
    const start = { x: 50, y: 50, zoom: 1, aspect: 1 };
    const moved = dragCrop(frame.width, frame.photoHeight, start, 0, 20);
    expect(moved.y).toBeLessThan(50);
    expect(dragCrop(frame.width, frame.photoHeight, start, 0, 10_000).y).toBe(0);
    expect(dragCrop(frame.width, frame.photoHeight, start, 0, -10_000).y).toBe(100);
    // Foto mais larga que o quadro: o eixo vertical nao tem sobra e nao muda.
    expect(dragCrop(frame.width, frame.photoHeight, { x: 50, y: 50, zoom: 1, aspect: 10 }, 0, 50).y).toBe(50);
  });

  it("modo com notas tem o cabecalho mais baixo", () => {
    expect(headerFrame(true).photoHeight).toBeLessThan(frame.photoHeight);
  });
});
