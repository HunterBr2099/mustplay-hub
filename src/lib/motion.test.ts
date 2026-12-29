import { describe, expect, it } from 'vitest';
import {
  buildSpringLinear,
  clamp,
  computeIrisRadius,
  computeScrollProgress,
  easeOutExpo,
  getEventOrigin,
  MOTION,
  prefersReducedMotion,
  runThemeTransition,
  runViewTransition,
  sampleSpringPoints,
  SPRING_FLUID_LINEAR,
  SPRING_SNAPPY_LINEAR,
} from './motion';

describe('motion primitives', () => {
  it('easeOutExpo respeita extremos e desaceleração monotônica', () => {
    expect(easeOutExpo(-0.2)).toBe(0);
    expect(easeOutExpo(0)).toBe(0);
    expect(easeOutExpo(1)).toBe(1);
    expect(easeOutExpo(1.5)).toBe(1);

    const p25 = easeOutExpo(0.25);
    const p50 = easeOutExpo(0.5);
    const p75 = easeOutExpo(0.75);
    expect(p25).toBeGreaterThan(0.8);
    expect(p50).toBeGreaterThan(p25);
    expect(p75).toBeGreaterThan(p50);
    expect(p75).toBeLessThan(1);
  });

  it('clamp limita corretamente ao intervalo fornecido', () => {
    expect(clamp(-5, 0, 1)).toBe(0);
    expect(clamp(0.42, 0, 1)).toBe(0.42);
    expect(clamp(12, 0, 10)).toBe(10);
  });

  it('computeScrollProgress trata documento curto, topo, meio e fim', () => {
    expect(computeScrollProgress(0, 800, 900)).toBe(0);
    expect(computeScrollProgress(0, 2000, 1000)).toBe(0);
    expect(computeScrollProgress(500, 2000, 1000)).toBeCloseTo(0.5, 4);
    expect(computeScrollProgress(1000, 2000, 1000)).toBe(1);
    expect(computeScrollProgress(1500, 2000, 1000)).toBe(1);
  });

  it('prefersReducedMotion retorna false com segurança fora do navegador', () => {
    expect(prefersReducedMotion()).toBe(false);
  });

  it('runViewTransition executa o callback imediatamente em ambiente sem startViewTransition', () => {
    let called = 0;
    runViewTransition(() => {
      called += 1;
    });
    expect(called).toBe(1);
  });

  it('constantes de duração permanecem dentro da janela editorial contida', () => {
    expect(MOTION.press).toBeLessThanOrEqual(120);
    expect(MOTION.modalExit).toBeLessThanOrEqual(260);
    expect(MOTION.themeIris).toBeLessThanOrEqual(600);
    expect(MOTION.spotlightCrossfade).toBeLessThanOrEqual(750);
  });

  it('computeIrisRadius cobre o canto mais distante da viewport', () => {
    expect(computeIrisRadius(0, 0, 300, 400)).toBeCloseTo(500, 4);
    expect(computeIrisRadius(150, 200, 300, 400)).toBeCloseTo(250, 4);
    expect(computeIrisRadius(1400, 20, 1440, 900)).toBeGreaterThanOrEqual(Math.hypot(1400, 880));
  });

  it('getEventOrigin usa coordenadas explícitas ou fallback seguro', () => {
    expect(getEventOrigin({ clientX: 120, clientY: 48 })).toEqual({ x: 120, y: 48 });
    expect(getEventOrigin(undefined)).toEqual({ x: 0, y: 0 });
  });

  it('runThemeTransition executa o callback imediatamente sem startViewTransition', () => {
    let called = 0;
    runThemeTransition(() => {
      called += 1;
    }, { clientX: 100, clientY: 50 });
    expect(called).toBe(1);
  });

  it('sampleSpringPoints gera curvas de mola física válidas para CSS linear()', () => {
    const critical = sampleSpringPoints(15, 1.0, 0.52, 20);
    expect(critical[0]).toBe(0);
    expect(critical[critical.length - 1]).toBe(1);
    // Criticamente amortecida nunca ultrapassa 1
    expect(Math.max(...critical)).toBeLessThanOrEqual(1);

    const snappy = sampleSpringPoints(18, 0.82, 0.48, 26);
    expect(snappy[0]).toBe(0);
    expect(snappy[snappy.length - 1]).toBe(1);
    // Subamortecida leve tem micro-assentamento físico (> 1 mas contido <= 1.05)
    expect(Math.max(...snappy)).toBeGreaterThan(1);
    expect(Math.max(...snappy)).toBeLessThanOrEqual(1.05);

    expect(SPRING_FLUID_LINEAR.startsWith('linear(0,')).toBe(true);
    expect(SPRING_SNAPPY_LINEAR.endsWith(', 1)')).toBe(true);
    expect(buildSpringLinear(12, 1, 0.4, 8)).toMatch(/^linear\(/);
  });
});
