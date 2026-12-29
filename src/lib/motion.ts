import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from 'react';

/**
 * Constantes centrais de duração (ms) sincronizadas com as regras CSS de src/styles.css.
 * Baseadas na gramática editorial Taste Skill 2.6: expo-out sem bounce.
 */
export const MOTION = {
  press: 100,
  control: 160,
  exitFast: 190,
  modalExit: 220,
  accordion: 280,
  indicator: 320,
  flip: 420,
  counter: 420,
  themeIris: 520,
  spotlightCrossfade: 680,
} as const;

/**
 * Amostra analiticamente um oscilador harmônico amortecido em [0, 1] para curvas CSS `linear(...)`.
 * - `zeta >= 1`: criticamente amortecido (fluido, zero overshoot).
 * - `zeta < 1`: subamortecido leve (micro-assentamento físico orgânico).
 */
export function sampleSpringPoints(
  omega0: number,
  zeta: number,
  durationSec: number,
  samples = 24,
): number[] {
  const count = Math.max(2, samples);
  const points: number[] = [];
  for (let i = 0; i < count; i++) {
    if (i === 0) {
      points.push(0);
      continue;
    }
    if (i === count - 1) {
      points.push(1);
      continue;
    }
    const t = (i / (count - 1)) * durationSec;
    let value: number;
    if (zeta < 1) {
      const omegaD = omega0 * Math.sqrt(1 - zeta * zeta);
      const env = Math.exp(-zeta * omega0 * t);
      value = 1 - env * (Math.cos(omegaD * t) + ((zeta * omega0) / omegaD) * Math.sin(omegaD * t));
    } else {
      const env = Math.exp(-omega0 * t);
      value = 1 - env * (1 + omega0 * t);
    }
    points.push(Number(value.toFixed(4)));
  }
  return points;
}

export function buildSpringLinear(
  omega0: number,
  zeta: number,
  durationSec: number,
  samples = 24,
): string {
  return `linear(${sampleSpringPoints(omega0, zeta, durationSec, samples).join(', ')})`;
}

export const SPRING_FLUID_LINEAR = buildSpringLinear(15, 1.0, 0.52, 26);
export const SPRING_SNAPPY_LINEAR = buildSpringLinear(18, 0.82, 0.48, 26);

export function getFluidSpringEasing(): string {
  if (
    typeof CSS !== 'undefined' &&
    typeof CSS.supports === 'function' &&
    CSS.supports('animation-timing-function', 'linear(0, 1)')
  ) {
    return SPRING_FLUID_LINEAR;
  }
  return 'cubic-bezier(0.22, 1, 0.36, 1)';
}

export interface ThemeTransitionOrigin {
  x: number;
  y: number;
}

export type PresenceState = 'unmounted' | 'entering' | 'entered' | 'exiting';

export interface IndicatorRect {
  x: number;
  y: number;
  width: number;
  height: number;
  visible: boolean;
  animated: boolean;
}

/** Curva exponencial suave (equivalente matemático ao expo-out CSS). */
export function easeOutExpo(t: number): number {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  return 1 - Math.pow(2, -10 * t);
}

/** Limita um valor ao intervalo [min, max]. */
export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Calcula o progresso de rolagem da página em [0, 1]. */
export function computeScrollProgress(scrollY: number, scrollHeight: number, innerHeight: number): number {
  const maxScroll = Math.max(0, scrollHeight - innerHeight);
  if (maxScroll <= 0) return 0;
  return clamp(scrollY / maxScroll, 0, 1);
}

/** Raio exato necessário para um círculo a partir de (x, y) cobrir toda a viewport. */
export function computeIrisRadius(
  x: number,
  y: number,
  viewportWidth: number,
  viewportHeight: number,
): number {
  return Math.hypot(Math.max(x, viewportWidth - x), Math.max(y, viewportHeight - y));
}

/** Extrai o ponto de origem do clique ou do centro do botão (fallback acessível para teclado). */
export function getEventOrigin(event?: {
  clientX?: number;
  clientY?: number;
  currentTarget?: EventTarget | null;
}): ThemeTransitionOrigin {
  if (
    event &&
    typeof event.clientX === 'number' &&
    typeof event.clientY === 'number' &&
    (event.clientX !== 0 || event.clientY !== 0)
  ) {
    return { x: event.clientX, y: event.clientY };
  }
  if (
    event?.currentTarget &&
    typeof HTMLElement !== 'undefined' &&
    event.currentTarget instanceof HTMLElement
  ) {
    const rect = event.currentTarget.getBoundingClientRect();
    return {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    };
  }
  const width = typeof window !== 'undefined' ? window.innerWidth : 0;
  return { x: width / 2, y: 0 };
}

/** Detecta se o usuário prefere movimento reduzido no sistema operacional. */
export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Executa uma mudança visual de página inteira (como troca de tema claro/escuro)
 * dentro da View Transitions API quando suportada e sem movimento reduzido.
 */
export function runViewTransition(update: () => void): void {
  if (typeof document === 'undefined' || prefersReducedMotion()) {
    update();
    return;
  }
  const doc = document as Document & {
    startViewTransition?: (cb: () => void) => { finished: Promise<void> };
  };
  if (typeof doc.startViewTransition !== 'function') {
    update();
    return;
  }
  try {
    doc.startViewTransition(update);
  } catch {
    update();
  }
}

/**
 * Transição radial (íris circular) para troca de tema a partir do clique no botão Lua/Sol,
 * pausando interpolações @property durante a captura de snapshot para borda nítida.
 */
export function runThemeTransition(
  update: () => void,
  event?: { clientX?: number; clientY?: number; currentTarget?: EventTarget | null },
): void {
  if (typeof document === 'undefined' || prefersReducedMotion()) {
    update();
    return;
  }
  const doc = document as Document & {
    startViewTransition?: (cb: () => void) => {
      ready: Promise<void>;
      finished: Promise<void>;
    };
  };
  if (typeof doc.startViewTransition !== 'function') {
    update();
    return;
  }

  const { x, y } = getEventOrigin(event);
  const endRadius = computeIrisRadius(x, y, window.innerWidth, window.innerHeight);
  const root = document.documentElement;
  root.classList.add('is-theme-transitioning');
  root.dataset.themeTransition = 'iris';

  try {
    const transition = doc.startViewTransition(update);
    transition.ready
      .then(() => {
        if (typeof root.animate === 'function') {
          root.animate(
            {
              clipPath: [
                `circle(0px at ${x}px ${y}px)`,
                `circle(${endRadius}px at ${x}px ${y}px)`,
              ],
            },
            {
              duration: MOTION.themeIris,
              easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
              pseudoElement: '::view-transition-new(root)',
            },
          );
        }
      })
      .catch(() => {
        // Ignora transições abortadas por cliques rápidos consecutivos
      });
    transition.finished.finally(() => {
      root.classList.remove('is-theme-transitioning');
      delete root.dataset.themeTransition;
    });
  } catch {
    root.classList.remove('is-theme-transitioning');
    delete root.dataset.themeTransition;
    update();
  }
}

/**
 * Revela suavemente elementos `[data-scroll-reveal]` genuinamente abaixo da dobra.
 * Itens já visíveis na viewport nunca são ocultados.
 */
export function useScrollReveal(
  containerRef: RefObject<HTMLElement | null>,
  deps: ReadonlyArray<unknown>,
): void {
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const targets = Array.from(container.querySelectorAll<HTMLElement>('[data-scroll-reveal]'));
    if (targets.length === 0) return;

    if (prefersReducedMotion() || typeof IntersectionObserver === 'undefined') {
      for (const el of targets) {
        el.removeAttribute('data-reveal-state');
      }
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting || entry.boundingClientRect.top <= window.innerHeight) {
            const target = entry.target as HTMLElement;
            target.dataset.revealState = 'visible';
            observer.unobserve(target);
          }
        }
      },
      { threshold: 0.06, rootMargin: '0px 0px -24px 0px' },
    );

    const foldLimit = window.innerHeight * 0.96;
    for (const el of targets) {
      if (el.dataset.revealState === 'visible') continue;
      const rect = el.getBoundingClientRect();
      if (rect.top > foldLimit) {
        el.dataset.revealState = 'hidden';
        observer.observe(el);
      } else {
        el.dataset.revealState = 'visible';
      }
    }

    return () => observer.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [containerRef, ...deps]);
}

/**
 * Controla montagem, entrada e saída animada de overlays, modais, toasts e acordeões.
 * Sob `prefers-reduced-motion`, desmonta imediatamente sem espera.
 */
export function useExitPresence(open: boolean, exitDurationMs: number = MOTION.modalExit) {
  const [state, setState] = useState<PresenceState>(open ? 'entered' : 'unmounted');

  useEffect(() => {
    if (open) {
      if (prefersReducedMotion()) {
        setState('entered');
        return;
      }
      setState('entering');
      let raf2 = 0;
      const raf1 = window.requestAnimationFrame(() => {
        raf2 = window.requestAnimationFrame(() => {
          setState('entered');
        });
      });
      return () => {
        window.cancelAnimationFrame(raf1);
        window.cancelAnimationFrame(raf2);
      };
    }

    if (state === 'unmounted') return;
    if (prefersReducedMotion() || exitDurationMs <= 0) {
      setState('unmounted');
      return;
    }

    setState('exiting');
    const timer = window.setTimeout(() => {
      setState('unmounted');
    }, exitDurationMs);

    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, exitDurationMs]);

  return {
    mounted: state !== 'unmounted',
    state,
  };
}

/**
 * Mantém o último valor não nulo durante a animação de saída de modais e toasts,
 * evitando que o conteúdo suma antes do cartão terminar de fechar.
 */
export function useRetainedValue<T>(value: T | null | undefined, mounted: boolean): T | null {
  const retainedRef = useRef<T | null>(value ?? null);
  if (value !== null && value !== undefined) {
    retainedRef.current = value;
  } else if (!mounted) {
    retainedRef.current = null;
  }
  if (!mounted) return null;
  return value ?? retainedRef.current;
}

/**
 * Interpola suavemente um número inteiro (como as horas de história no Spotlight)
 * usando `easeOutExpo`. Instantâneo no mount, em `null`, ou com `prefers-reduced-motion`.
 */
export function useAnimatedNumber(target: number | null, durationMs: number = MOTION.counter): number | null {
  const [display, setDisplay] = useState<number | null>(target);
  const currentRef = useRef<number | null>(target);

  useEffect(() => {
    if (target === null) {
      currentRef.current = null;
      setDisplay(null);
      return;
    }
    const startVal = currentRef.current;
    if (startVal === null || startVal === target || prefersReducedMotion() || durationMs <= 0) {
      currentRef.current = target;
      setDisplay(target);
      return;
    }

    let rafId = 0;
    const startTime = performance.now();

    const step = (now: number) => {
      const elapsed = now - startTime;
      const progress = clamp(elapsed / durationMs, 0, 1);
      const eased = easeOutExpo(progress);
      const next = startVal + (target - startVal) * eased;
      currentRef.current = next;
      setDisplay(progress >= 1 ? target : Math.round(next));
      if (progress < 1) {
        rafId = window.requestAnimationFrame(step);
      }
    };

    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [target, durationMs]);

  return display;
}

/**
 * Mede o elemento ativo dentro de um contêiner (navegação, abas,
 * seletor de ranking ou segmented control) para deslizar um trilho/indicador
 * contínuo sem salto na primeira pintura e reagindo a mudanças de idioma ou tela.
 */
export function useSlidingIndicator(
  containerRefOrEl: RefObject<HTMLElement | null> | HTMLElement | null,
  activeSelector: string,
  deps: ReadonlyArray<unknown>,
): IndicatorRect {
  const [rect, setRect] = useState<IndicatorRect>({
    x: 0,
    y: 0,
    width: 0,
    height: 0,
    visible: false,
    animated: false,
  });
  const hasMeasuredRef = useRef(false);
  const lastContainerRef = useRef<HTMLElement | null>(null);

  useLayoutEffect(() => {
    const container =
      containerRefOrEl && 'current' in containerRefOrEl ? containerRefOrEl.current : containerRefOrEl;
    if (lastContainerRef.current !== container) {
      lastContainerRef.current = container;
      hasMeasuredRef.current = false;
    }
    if (!container) return;

    const measure = (allowAnimation: boolean) => {
      const active = container.querySelector<HTMLElement>(activeSelector);
      if (!active) {
        setRect((prev) => (prev.visible ? { ...prev, visible: false } : prev));
        return;
      }
      const cBox = container.getBoundingClientRect();
      const aBox = active.getBoundingClientRect();
      const scaleX = container.offsetWidth > 0 ? cBox.width / container.offsetWidth : 1;
      const scaleY = container.offsetHeight > 0 ? cBox.height / container.offsetHeight : 1;
      const safeScaleX = scaleX > 0.01 ? scaleX : 1;
      const safeScaleY = scaleY > 0.01 ? scaleY : 1;
      const x = (aBox.left - cBox.left) / safeScaleX + container.scrollLeft;
      const y = (aBox.top - cBox.top) / safeScaleY + container.scrollTop;
      const width = aBox.width / safeScaleX;
      const height = aBox.height / safeScaleY;
      const animated = allowAnimation && hasMeasuredRef.current && !prefersReducedMotion();
      hasMeasuredRef.current = true;
      setRect((prev) => {
        if (
          Math.abs(prev.x - x) < 0.5 &&
          Math.abs(prev.y - y) < 0.5 &&
          Math.abs(prev.width - width) < 0.5 &&
          Math.abs(prev.height - height) < 0.5 &&
          prev.visible &&
          prev.animated === animated
        ) {
          return prev;
        }
        return { x, y, width, height, visible: width > 0, animated };
      });
    };

    measure(true);

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => measure(false));
      ro.observe(container);
      const active = container.querySelector<HTMLElement>(activeSelector);
      if (active) ro.observe(active);
    }

    const onResize = () => measure(false);
    window.addEventListener('resize', onResize, { passive: true });

    let cancelled = false;
    if (document.fonts && typeof document.fonts.ready?.then === 'function') {
      document.fonts.ready.then(() => {
        if (!cancelled) measure(false);
      });
    }

    return () => {
      cancelled = true;
      ro?.disconnect();
      window.removeEventListener('resize', onResize);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [containerRefOrEl, activeSelector, ...deps]);

  return rect;
}

/**
 * Acompanha a rolagem da janela via um único listener passivo com rAF,
 * retornando visibilidade do botão Topo e progresso normalizado [0, 1].
 */
export function useScrollProgress(thresholdPx = 450) {
  const [state, setState] = useState({ showTop: false, progress: 0 });

  useEffect(() => {
    let ticking = false;

    const update = () => {
      ticking = false;
      const scrollY = window.scrollY;
      const progress = computeScrollProgress(
        scrollY,
        document.documentElement.scrollHeight,
        window.innerHeight,
      );
      const showTop = scrollY > thresholdPx;
      setState((prev) =>
        prev.showTop === showTop && Math.abs(prev.progress - progress) < 0.008
          ? prev
          : { showTop, progress },
      );
    };

    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(update);
    };

    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && document.body) {
      ro = new ResizeObserver(onScroll);
      ro.observe(document.body);
    }
    return () => {
      ro?.disconnect();
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [thresholdPx]);

  return state;
}

interface FlipBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Anima reordenações espaciais (FLIP via Web Animations API) para os primeiros `maxItems`
 * itens `[data-flip-id]` usando coordenadas relativas ao contêiner (imune a scroll da página).
 */
export function useFlipList(
  containerRefOrEl: RefObject<HTMLElement | null> | HTMLElement | null,
  deps: ReadonlyArray<unknown>,
  maxItems = 18,
): void {
  const prevBoxesRef = useRef<Map<string, FlipBox>>(new Map());
  const activeAnimsRef = useRef<Map<HTMLElement, Animation>>(new Map());
  const initializedRef = useRef(false);

  useLayoutEffect(() => {
    const container =
      containerRefOrEl && 'current' in containerRefOrEl ? containerRefOrEl.current : containerRefOrEl;
    if (!container) return;

    // Cancela animações FLIP em voo antes de medir as novas posições finais limpas
    for (const [el, anim] of activeAnimsRef.current.entries()) {
      try {
        anim.cancel();
      } catch {
        // Ignora caso já encerrada
      }
      activeAnimsRef.current.delete(el);
    }

    const cRect = container.getBoundingClientRect();
    const nodes = Array.from(container.querySelectorAll<HTMLElement>('[data-flip-id]')).slice(0, maxItems);
    const nextBoxes = new Map<string, FlipBox>();
    const canAnimate =
      initializedRef.current &&
      !prefersReducedMotion() &&
      typeof Element !== 'undefined' &&
      typeof Element.prototype.animate === 'function';
    const easing = getFluidSpringEasing();

    for (const el of nodes) {
      const id = el.dataset.flipId;
      if (!id) continue;
      const r = el.getBoundingClientRect();
      const next: FlipBox = {
        x: r.left - cRect.left,
        y: r.top - cRect.top,
        w: r.width,
        h: r.height,
      };
      nextBoxes.set(id, next);

      if (!canAnimate) continue;
      const prev = prevBoxesRef.current.get(id);
      if (!prev) continue;

      const dx = prev.x - next.x;
      const dy = prev.y - next.y;
      const sx = next.w > 0 ? prev.w / next.w : 1;
      const sy = next.h > 0 ? prev.h / next.h : 1;

      if (Math.abs(dx) < 1.5 && Math.abs(dy) < 1.5 && Math.abs(sx - 1) < 0.02 && Math.abs(sy - 1) < 0.02) {
        continue;
      }

      try {
        const anim = el.animate(
          [
            {
              transformOrigin: '0 0',
              transform: `translate3d(${dx.toFixed(2)}px, ${dy.toFixed(2)}px, 0) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`,
            },
            {
              transformOrigin: '0 0',
              transform: 'translate3d(0, 0, 0) scale(1, 1)',
            },
          ],
          {
            duration: MOTION.flip,
            easing,
          },
        );
        activeAnimsRef.current.set(el, anim);
        anim.finished
          .catch(() => {})
          .finally(() => {
            if (activeAnimsRef.current.get(el) === anim) {
              activeAnimsRef.current.delete(el);
            }
          });
      } catch {
        // Fallback silencioso caso WAAPI não suporte a curva no ambiente
      }
    }

    prevBoxesRef.current = nextBoxes;
    initializedRef.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [containerRefOrEl, maxItems, ...deps]);
}

/**
 * Iluminação especular guiada por ponteiro + inclinação 3D sutil (`[data-tilt-card]`)
 * por delegação de eventos (1 único listener no contêiner, zero re-render React, 120fps via rAF).
 */
export function usePointerGlow(tiltMaxDeg = 2.6) {
  const activeCardRef = useRef<HTMLElement | null>(null);
  const rafRef = useRef<number>(0);
  const latestRef = useRef<{ card: HTMLElement; clientX: number; clientY: number } | null>(null);

  const resetCard = useCallback((card: HTMLElement | null) => {
    if (!card) return;
    card.style.setProperty('--glow-opacity', '0');
    if (card.hasAttribute('data-tilt-card')) {
      card.style.setProperty('--rx', '0deg');
      card.style.setProperty('--ry', '0deg');
    }
  }, []);

  useEffect(() => {
    return () => {
      if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
      resetCard(activeCardRef.current);
    };
  }, [resetCard]);

  const onPointerMove = useCallback(
    (e: ReactPointerEvent<HTMLElement>) => {
      if (e.pointerType !== 'mouse' || prefersReducedMotion()) return;
      const target = e.target instanceof HTMLElement ? e.target : null;
      const card = target?.closest<HTMLElement>('[data-glow-card]') ?? null;

      if (card !== activeCardRef.current) {
        resetCard(activeCardRef.current);
        activeCardRef.current = card;
      }
      if (!card) return;

      latestRef.current = { card, clientX: e.clientX, clientY: e.clientY };
      if (rafRef.current) return;

      rafRef.current = window.requestAnimationFrame(() => {
        rafRef.current = 0;
        const sample = latestRef.current;
        if (!sample) return;
        const rect = sample.card.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;

        const px = sample.clientX - rect.left;
        const py = sample.clientY - rect.top;
        sample.card.style.setProperty('--px', `${px.toFixed(1)}px`);
        sample.card.style.setProperty('--py', `${py.toFixed(1)}px`);
        sample.card.style.setProperty('--glow-opacity', '1');

        if (sample.card.hasAttribute('data-tilt-card')) {
          const nx = clamp(px / rect.width, 0, 1);
          const ny = clamp(py / rect.height, 0, 1);
          const rx = (0.5 - ny) * tiltMaxDeg * 2;
          const ry = (nx - 0.5) * tiltMaxDeg * 2;
          sample.card.style.setProperty('--rx', `${rx.toFixed(2)}deg`);
          sample.card.style.setProperty('--ry', `${ry.toFixed(2)}deg`);
        }
      });
    },
    [resetCard, tiltMaxDeg],
  );

  const onPointerLeave = useCallback(() => {
    if (rafRef.current) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
    latestRef.current = null;
    resetCard(activeCardRef.current);
    activeCardRef.current = null;
  }, [resetCard]);

  return { onPointerMove, onPointerLeave };
}
