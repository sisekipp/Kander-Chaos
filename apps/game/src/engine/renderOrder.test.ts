import { describe, expect, it } from 'vite-plus/test';
import { drawPriority } from './renderOrder.ts';

describe('Zeichenreihenfolge', () => {
  it('Häuser und Figuren vor Straßen, Gelände und Himmel', () => {
    const order = ['buildings-0,0', 'roads-0,0', 'terrain-0,0', 'panorama', 'sky'].map(drawPriority);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(new Set(order).size).toBe(order.length);
  });
});
