import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, ArrowRight, Check, ChevronRight, Headphones, Kanban, Loader2, MessageCircle, Rocket, Search, Send, Sparkles, X, Zap } from "lucide-react";
import { isPublicDemoPath } from "@/lib/publicDemo";
import { FaWhatsapp } from "react-icons/fa";
import { useGuidedTour } from "@/hooks/useGuidedTour";
import { TOUR_CONTENT } from "@/lib/tourContent";
import { Button } from "@/components/ui/button";
import { useConfetti } from "@/components/ui/confetti";
import logoIconNew from "@/assets/logo-icon-new.png";
import { SetupChoiceCard } from "@/components/onboarding/SetupChoiceCard";
import { useAuth } from "@/contexts/AuthContext";
import { canShowTourSetup } from "@/lib/tourSetup";

interface Rect {
  top: number;
  left: number;
  width: number;
  height: number;
}

const PADDING = 8;
const POPUP_W = 400;
const POPUP_GAP = 16;
const POPUP_SPOT_GAP = 20;
const POPUP_MIN_SPOT_GAP = 4;
const TOUR_PILLARS = [
  { key: "cockpit", label: "Cockpit", number: "01" },
  { key: "captacao", label: "Captação", number: "02" },
  { key: "prospeccao", label: "Prospecção", number: "03" },
  { key: "atendimento", label: "Atendimento", number: "04" },
  { key: "gestao", label: "Gestão", number: "05" },
] as const;

function queryTourTarget<T extends Element = HTMLElement>(selector: string) {
  const selectors = selector
    .split("||")
    .map((part) => part.trim())
    .filter(Boolean);

  for (const candidate of selectors) {
    const element = document.querySelector(candidate) as T | null;
    if (element) return element;
  }

  return null;
}

/**
 * Intersection of every clipping ancestor (scroll containers, overflow hidden,
 * dialogs) with the viewport. The spotlight must NEVER paint outside of it,
 * otherwise the highlight "escapes" the card/modal it belongs to.
 */
function getClipRect(el: HTMLElement) {
  let clip = {
    top: 0,
    left: 0,
    right: window.innerWidth,
    bottom: window.innerHeight,
  };

  let node = el.parentElement;
  while (node && node !== document.body && node !== document.documentElement) {
    const style = window.getComputedStyle(node);
    const clips =
      style.overflow !== "visible" ||
      style.overflowX !== "visible" ||
      style.overflowY !== "visible";
    if (clips) {
      const r = node.getBoundingClientRect();
      clip = {
        top: Math.max(clip.top, r.top),
        left: Math.max(clip.left, r.left),
        right: Math.min(clip.right, r.right),
        bottom: Math.min(clip.bottom, r.bottom),
      };
    }
    node = node.parentElement;
  }

  return clip;
}

/** Clamp a target rect so it stays inside its clipping ancestors. */
function clampRectToClip(r: DOMRect, clip: ReturnType<typeof getClipRect>): Rect | null {
  const top = Math.max(r.top, clip.top);
  const left = Math.max(r.left, clip.left);
  const bottom = Math.min(r.bottom, clip.bottom);
  const right = Math.min(r.right, clip.right);
  if (bottom - top <= 4 || right - left <= 4) return null;
  return { top, left, width: right - left, height: bottom - top };
}

/** Nearest scrollable ancestor (or null when the page scroller should be used). */
function getScrollParent(el: HTMLElement): HTMLElement | null {
  let node = el.parentElement;
  while (node && node !== document.body && node !== document.documentElement) {
    const style = window.getComputedStyle(node);
    const canScroll = /(auto|scroll|overlay)/.test(style.overflowY);
    if (canScroll && node.scrollHeight > node.clientHeight + 4) return node;
    node = node.parentElement;
  }
  return null;
}

/**
 * Scroll o MÍNIMO necessário para o alvo caber na área visível, respeitando
 * uma margem superior e uma margem inferior generosa (o card do tour e o dock
 * de navegação ficam embaixo). Nunca centraliza o alvo — evita o "pulo".
 */
const SCROLL_MARGIN_TOP = 96;
const SCROLL_MARGIN_BOTTOM = 260;

function scrollTargetIntoComfortableView(el: HTMLElement) {
  const container = getScrollParent(el);
  const r = el.getBoundingClientRect();

  const viewTop = container ? container.getBoundingClientRect().top : 0;
  const viewBottom = container
    ? container.getBoundingClientRect().bottom
    : window.innerHeight;

  const topLimit = viewTop + Math.min(SCROLL_MARGIN_TOP, (viewBottom - viewTop) * 0.15);
  const bottomLimit =
    viewBottom - Math.min(SCROLL_MARGIN_BOTTOM, (viewBottom - viewTop) * 0.35);

  let delta = 0;
  if (r.bottom > bottomLimit) delta = r.bottom - bottomLimit;
  if (r.top - delta < topLimit) delta = r.top - topLimit;
  if (Math.abs(delta) < 2) return;

  if (container) {
    // O spotlight já anima a geometria; scroll nativo suave em paralelo gerava
    // dezenas de eventos intermediários e fazia o foco oscilar.
    container.scrollBy({ top: delta, behavior: "auto" });
    return;
  }

  const bodyOverflow = document.body.style.overflow;
  const htmlOverflow = document.documentElement.style.overflow;
  document.body.style.overflow = "";
  document.documentElement.style.overflow = "";
  window.scrollBy({ top: delta, left: 0, behavior: "auto" });
  document.body.style.overflow = bodyOverflow;
  document.documentElement.style.overflow = htmlOverflow;
}




function getPillarKey(stepId: string) {
  return TOUR_CONTENT.find((step) => step.id === stepId)?.pillar ?? "gestao";
}

/** Re-render em resize/orientação — posições do card e do foco dependem do viewport. */
function useViewportSize() {
  const [size, setSize] = useState(() => ({
    w: typeof window === "undefined" ? 1280 : window.innerWidth,
    h: typeof window === "undefined" ? 800 : window.innerHeight,
  }));
  useEffect(() => {
    const onResize = () => setSize({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener("resize", onResize);
    window.addEventListener("orientationchange", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      window.removeEventListener("orientationchange", onResize);
    };
  }, []);
  return size;
}

/** Respeita "reduzir movimento" do SO — desliga transições/animações do tour. */
function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(() =>
    typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
      : false
  );
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = () => setReduced(mq.matches);
    mq.addEventListener?.("change", onChange);
    return () => mq.removeEventListener?.("change", onChange);
  }, []);
  return reduced;
}

// Split body text into ~2 short scannable lines on the first sentence break.
function splitBodyForScan(body: string): string[] {
  if (!body) return [];
  const trimmed = body.trim();
  // Find the first sentence break followed by a space
  const match = trimmed.match(/^(.+?[.!?])\s+(.+)$/s);
  if (match) {
    return [match[1].trim(), match[2].trim()];
  }
  return [trimmed];
}

export function GuidedTour() {
  const { isActive, isTransitioning, currentStepIndex, steps, direction, isReplay, next, prev, finish } = useGuidedTour();
  const navigate = useNavigate();
  const viewport = useViewportSize();
  const reducedMotion = usePrefersReducedMotion();
  // Telas pequenas/baixa resolução: transição mais curta e safe-area menor para
  // o dock de navegação — o foco acompanha sem "lag" e o card sempre cabe.
  const isCompactViewport = viewport.w < 640 || viewport.h < 700;
  const transitionMs = reducedMotion ? 0 : isCompactViewport ? 140 : 200;
  const geometryTransition = `top ${transitionMs}ms cubic-bezier(0.22, 1, 0.36, 1), left ${transitionMs}ms cubic-bezier(0.22, 1, 0.36, 1), width ${transitionMs}ms cubic-bezier(0.22, 1, 0.36, 1), height ${transitionMs}ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow ${transitionMs}ms cubic-bezier(0.22, 1, 0.36, 1)`;
  const popupTransition = `top ${transitionMs}ms cubic-bezier(0.22, 1, 0.36, 1), left ${transitionMs}ms cubic-bezier(0.22, 1, 0.36, 1)`;
  const NAV_SAFE = isCompactViewport ? 76 : 96;
  const step = steps[currentStepIndex];
  const hideOnLoad = step?.hideSpotlightWhileTargetLoads === "always" || (!!step?.hideSpotlightWhileTargetLoads && direction === "next");
  const [rect, setRect] = useState<Rect | null>(null);
  const [popupAnchorRect, setPopupAnchorRect] = useState<Rect | null>(null);
  const [popupSize, setPopupSize] = useState({ width: POPUP_W, height: 196 });
  const popupCardRef = useRef<HTMLDivElement | null>(null);
  const lastScrolledStepRef = useRef<string | null>(null);
  const targetEverFoundRef = useRef<string | null>(null);
  // Última geometria válida do foco — usada SÓ como visual enquanto o próximo
  // alvo é medido, para a borda verde "deslizar" em vez de sumir e reaparecer.
  const lastRectRef = useRef<Rect | null>(null);
  const popupRect = rect ?? popupAnchorRect;
  // While waiting for the target to appear, we hide the SPOTLIGHT only — the
  // popup card stays visible (centered as a fallback) so the user always sees
  // the tour content. This prevents the "tour disappears" flicker on steps
  // whose target is opened by onEnter (e.g. lead detail modal).
  const isWaitingForTarget = !!step?.target && hideOnLoad && !rect && targetEverFoundRef.current !== step?.id;
  // Once the target was found in this step, keep using a rect so the spotlight
  // never collapses back into the dark fallback overlay (which causes flicker).
  const spotlightRect = rect
    ?? (isTransitioning ? lastRectRef.current : null)
    ?? (targetEverFoundRef.current === step?.id ? popupAnchorRect : null);

  // Lock body + html scroll while tour is active
  useEffect(() => {
    if (!isActive) return;
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";
    document.body.classList.add("tour-active");
    return () => {
      // Always reset to empty so Radix Dialog / other libs can re-apply if needed.
      document.body.style.overflow = "";
      document.documentElement.style.overflow = "";
      document.body.classList.remove("tour-active");
    };
  }, [isActive]);

  // Hard interaction lock: while the tour is active, no click/keyboard event may
  // reach the app behind it (Radix dialogs closing on outside click, buttons, etc.).
  useEffect(() => {
    if (!isActive) return;

    const isTourUI = (target: EventTarget | null) => {
      if (!(target instanceof Element)) return false;
      if (target.closest("[data-tour-block='true']")) return false;
      return !!target.closest("[data-tour-ui='true']");
    };


    const blockPointer = (event: Event) => {
      // Never block programmatic events — the tour itself dispatches clicks
      // (opening the lead modal, sidebar menus, etc.).
      if (!event.isTrusted) return;
      if (isTourUI(event.target)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
    };

    const blockKeys = (event: KeyboardEvent) => {
      if (!event.isTrusted) return;
      if (event.key === "Escape" || event.key === "Enter" || event.key === " ") {
        if (isTourUI(event.target)) return;
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    };

    const events = ["pointerdown", "mousedown", "mouseup", "click", "dblclick", "touchstart", "contextmenu"];
    events.forEach((name) => document.addEventListener(name, blockPointer, true));
    document.addEventListener("keydown", blockKeys, true);

    return () => {
      events.forEach((name) => document.removeEventListener(name, blockPointer, true));
      document.removeEventListener("keydown", blockKeys, true);
    };
  }, [isActive]);



  // Measure target element and re-measure on resize / scroll / step change.
  // We poll the rect every animation frame for a short window so we capture
  // the FINAL position after sidebar collapse/expand transitions (300ms).
  useLayoutEffect(() => {
    if (!isActive || !step) return;
    if (!step.target) {
      setRect(null);
      setPopupAnchorRect(null);
      lastScrolledStepRef.current = step.id;
      return;
    }

    // Nunca reutilize a geometria da etapa anterior como MEDIDA. Guardamos
    // apenas uma cópia visual em lastRectRef para a transição do foco ser
    // contínua (a medição real sempre parte do zero).
    if (rect) lastRectRef.current = rect;
    setRect(null);
    setPopupAnchorRect(null);
    if (targetEverFoundRef.current !== step.id) {
      targetEverFoundRef.current = null;
    }

    let rafId: number | null = null;
    let pollTimeoutId: number | undefined;
    let stableTimeoutId: number | undefined;
    let attempts = 0;
    let lastSerialized = "";
    let stableFrames = 0;
    // Rolamos no MÁXIMO duas vezes por passo (e nunca em sequência rápida),
    // para não entrar em loop de scroll + re-medição (tremedeira/piscar).
    let scrollFixes = 0;
    let lastScrollAt = 0;
    const MAX_SCROLL_FIXES = 2;

    const doScroll = (el: HTMLElement) => {
      const now = performance.now();
      if (scrollFixes >= MAX_SCROLL_FIXES) return;
      if (now - lastScrollAt < 500) return;
      scrollFixes += 1;
      lastScrollAt = now;
      scrollTargetIntoComfortableView(el);
    };

    const startedAt = performance.now();

    const measure = () => {
      const el = queryTourTarget(step.target!) as HTMLElement | null;
      if (!el) {
        if (hideOnLoad) {
          setRect(null);
        }
        attempts += 1;
        if (attempts < 150) {
          // Keep the previous spotlight visible while we wait for the new target
          // to appear — prevents the "focus on nothing" flicker between steps.
          pollTimeoutId = window.setTimeout(() => {
            rafId = window.requestAnimationFrame(measure);
          }, 40);
        }
        return;
      }

      const currentRect = el.getBoundingClientRect();
      const clip = getClipRect(el);
      const shouldScrollIntoView = lastScrolledStepRef.current !== step.id;
      // Clipped by ANY scroll ancestor (dialog body, scrollable panel) or by the viewport,
      // considerando o espaço reservado para o card do tour embaixo.
      // Reserva inferior para o card/dock do tour — menor em telas baixas para
      // não forçar scroll desnecessário.
      const bottomReserve = window.innerHeight < 700 ? 130 : 200;
      const isClipped =
        currentRect.top < clip.top + POPUP_GAP ||
        currentRect.bottom > Math.min(clip.bottom, window.innerHeight - bottomReserve) ||
        currentRect.left < clip.left ||
        currentRect.right > clip.right;

      if (isClipped) {
        lastScrolledStepRef.current = step.id;
        doScroll(el);
      } else if (shouldScrollIntoView) {
        lastScrolledStepRef.current = step.id;
      }




      const rawNext = el.getBoundingClientRect();
      const clamped = clampRectToClip(rawNext, getClipRect(el));
      const next = clamped ?? {
        top: rawNext.top,
        left: rawNext.left,
        width: rawNext.width,
        height: rawNext.height,
      };
      const serialized = `${Math.round(next.top)}|${Math.round(next.left)}|${Math.round(next.width)}|${Math.round(next.height)}`;

      // Only commit when coordinates actually changed — avoids re-render loops
      // that cause overlay flicker on scroll/resize/focus events.
      if (serialized !== lastSerialized) {
        setRect({ top: next.top, left: next.left, width: next.width, height: next.height });
        setPopupAnchorRect({ top: next.top, left: next.left, width: next.width, height: next.height });
      }

      targetEverFoundRef.current = step.id;

      if (serialized === lastSerialized) {
        stableFrames += 1;
      } else {
        stableFrames = 0;
        lastSerialized = serialized;
      }

      // Keep polling for up to 700ms after step start, OR until we get 6 stable frames
      const elapsed = performance.now() - startedAt;
      if (elapsed < 1600 && stableFrames < 10) {
        rafId = window.requestAnimationFrame(measure);
      }
    };

    rafId = window.requestAnimationFrame(measure);
    const onViewportChange = () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(measure);
    };
    window.addEventListener("resize", onViewportChange);
    window.addEventListener("scroll", onViewportChange, true);
    return () => {
      if (pollTimeoutId) window.clearTimeout(pollTimeoutId);
      if (stableTimeoutId) window.clearTimeout(stableTimeoutId);
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", onViewportChange);
      window.removeEventListener("scroll", onViewportChange, true);
    };
  }, [isActive, step]);

  useLayoutEffect(() => {
    if (!isActive || !step) return;

    const measurePopup = () => {
      const node = popupCardRef.current;
      if (!node) return;
      const nextWidth = Math.round(node.offsetWidth || POPUP_W);
      const nextHeight = Math.round(node.offsetHeight || 196);
      setPopupSize((prev) =>
        prev.width === nextWidth && prev.height === nextHeight
          ? prev
          : { width: nextWidth, height: nextHeight }
      );
    };

    const rafId = window.requestAnimationFrame(measurePopup);
    window.addEventListener("resize", measurePopup);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", measurePopup);
    };
  }, [isActive, step, currentStepIndex]);

  if (!isActive || !step) return null;

  const total = steps.length;
  const isLast = currentStepIndex === total - 1;
  const isFirst = currentStepIndex === 0;
  const currentPillarIndex = Math.max(0, TOUR_PILLARS.findIndex((pillar) => pillar.key === getPillarKey(step.id)));
  const currentPillar = TOUR_PILLARS[currentPillarIndex] ?? TOUR_PILLARS[0];

  // Spotlight rect (with padding), sempre clampado ao viewport para nunca
  // "vazar" da tela em resoluções pequenas.
  const VIEW_MARGIN = isCompactViewport ? 6 : 12;
  const spot = spotlightRect
    ? (() => {
        const top = Math.max(VIEW_MARGIN, spotlightRect.top - PADDING);
        const left = Math.max(VIEW_MARGIN, spotlightRect.left - PADDING);
        const bottom = Math.min(viewport.h - VIEW_MARGIN, spotlightRect.top + spotlightRect.height + PADDING);
        const right = Math.min(viewport.w - VIEW_MARGIN, spotlightRect.left + spotlightRect.width + PADDING);
        return { top, left, width: Math.max(0, right - left), height: Math.max(0, bottom - top) };
      })()
    : null;

  // Largura do card sempre cabe na tela.
  const availableWidth = Math.max(240, Math.min(POPUP_W, viewport.w - (isCompactViewport ? 20 : 32)));

  // Compute popup position — auto-flip so the card never overlaps the spotlight border
  let popupStyle: React.CSSProperties = {};
  if (!popupRect || step.placement === "center" || isWaitingForTarget) {
    popupStyle = {
      top: "50%",
      left: "50%",
      transform: "translate(-50%, -50%)",
      width: availableWidth,
    };

  } else {
    const requestedPlacement = (step.placement ?? "bottom") as "top" | "bottom" | "left" | "right";
    const targetElement = step.target ? (queryTourTarget(step.target) as HTMLElement | null) : null;
    const targetDialog = targetElement?.closest('[role="dialog"][data-state="open"]') as HTMLElement | null;
    const dialogRect = targetDialog?.getBoundingClientRect();
    const popupHeight = popupSize.height || 196;

    if (dialogRect) {
      // Steps whose target lives inside a modal: NEVER place the card inside the
      // dialog (it gets clipped and the text disappears). Put it in the free
      // space beside the modal, or centered at the bottom when there's no room.
      const spaceRight = viewport.w - dialogRect.right;
      const spaceLeft = dialogRect.left;
      const useRight = spaceRight >= spaceLeft;
      const space = useRight ? spaceRight : spaceLeft;
      const width = Math.max(248, Math.min(availableWidth, space - 24));

      if (space < 272) {
        // Modal takes nearly the whole viewport: dock the card at the bottom,
        // above the navigation bar, so both stay readable. Usamos left numérico
        // (não "50%"/transform) para que a trava anti-sobreposição também
        // funcione neste caso — o card nunca cobre o foco destacado.
        popupStyle = {
          top: Math.max(POPUP_GAP, viewport.h - popupHeight - NAV_SAFE - 8),
          left: Math.max(POPUP_GAP, (viewport.w - availableWidth) / 2),
          width: availableWidth,
        };
      } else {

        const top = Math.max(
          POPUP_GAP,
          Math.min(viewport.h - popupHeight - NAV_SAFE, popupRect.top + popupRect.height / 2 - popupHeight / 2)
        );
        const left = useRight
          ? Math.min(viewport.w - width - POPUP_GAP, dialogRect.right + 18)
          : Math.max(POPUP_GAP, dialogRect.left - width - 18);
        popupStyle = { top, left, width };
      }
    } else {
    const popupWidth = Math.min(popupSize.width || POPUP_W, availableWidth);
    const viewportMargin = isCompactViewport ? 8 : POPUP_GAP;
    const bounds = {
      top: viewportMargin,
      right: viewport.w - viewportMargin,
      bottom: viewport.h - viewportMargin,
      left: viewportMargin,
    };

    const spotBounds = {
      top: popupRect.top - PADDING,
      left: popupRect.left - PADDING,
      right: popupRect.left + popupRect.width + PADDING,
      bottom: popupRect.top + popupRect.height + PADDING,
    };

    const clampX = (value: number) => Math.max(bounds.left, Math.min(bounds.right - popupWidth, value));
    const clampY = (value: number) => Math.max(bounds.top, Math.min(bounds.bottom - popupHeight, value));

    const placementPriorityMap = {
          top: ["top", "bottom", "right", "left"],
          bottom: ["bottom", "top", "right", "left"],
          right: ["right", "left", "bottom", "top"],
          left: ["left", "right", "bottom", "top"],

        } as const;

    const getAvailableGap = (placement: "top" | "bottom" | "left" | "right") => {
      if (placement === "top") return spotBounds.top - popupHeight - bounds.top;
      if (placement === "bottom") return bounds.bottom - spotBounds.bottom - popupHeight;
      if (placement === "right") return bounds.right - spotBounds.right - popupWidth;
      return spotBounds.left - popupWidth - bounds.left;
    };

    const canFit = (placement: "top" | "bottom" | "left" | "right") => getAvailableGap(placement) >= POPUP_MIN_SPOT_GAP;

    const computePlacementStyle = (placement: "top" | "bottom" | "left" | "right") => {
      const effectiveGap = Math.max(POPUP_MIN_SPOT_GAP, Math.min(POPUP_SPOT_GAP, getAvailableGap(placement)));

      if (placement === "top") {
        return {
          top: spotBounds.top - popupHeight - effectiveGap,
          left: clampX(popupRect.left + popupRect.width / 2 - popupWidth / 2),
          width: popupWidth,
        };
      }
      if (placement === "bottom") {
        return {
          top: spotBounds.bottom + effectiveGap,
          left: clampX(popupRect.left + popupRect.width / 2 - popupWidth / 2),
          width: popupWidth,
        };
      }
      if (placement === "right") {
        return {
          top: clampY(popupRect.top + popupRect.height / 2 - popupHeight / 2),
          left: spotBounds.right + effectiveGap,
          width: popupWidth,
        };
      }
      return {
        top: clampY(popupRect.top + popupRect.height / 2 - popupHeight / 2),
        left: spotBounds.left - popupWidth - effectiveGap,
        width: popupWidth,
      };
    };

    const placements = placementPriorityMap[requestedPlacement];
    const resolvedPlacement = placements.find(canFit);
    popupStyle = resolvedPlacement
      ? computePlacementStyle(resolvedPlacement)
      : // Alvo grande demais (ex.: card do briefing da Wian ocupa quase toda a
        // tela): não existe espaço externo. Nesse caso "ancoramos" o card no
        // canto diagonalmente oposto ao foco — nunca por cima dele.
        (() => {
          const width = Math.min(popupWidth, isCompactViewport ? 300 : 340);
          const placeRight = spotBounds.left + (spotBounds.right - spotBounds.left) / 2 < viewport.w / 2;
          const placeBottom = spotBounds.top + (spotBounds.bottom - spotBounds.top) / 2 < viewport.h / 2;
          return {
            top: placeBottom
              ? Math.max(bounds.top, viewport.h - popupHeight - NAV_SAFE - 8)
              : bounds.top,
            left: placeRight
              ? Math.max(bounds.left, viewport.w - width - viewportMargin)
              : bounds.left,
            width,
          };
        })();
    }
  }

  // Trava final: o card nunca pode sair da tela (nem por baixo da barra de navegação).
  // Em telas compactas o botão "Fechar tour" fica no topo — reservamos espaço para ele.
  const TOP_SAFE = isCompactViewport ? 56 : POPUP_GAP;
  if (typeof popupStyle.top === "number") {
    const maxTop = Math.max(TOP_SAFE, viewport.h - (popupSize.height || 196) - NAV_SAFE);
    popupStyle.top = Math.max(TOP_SAFE, Math.min(maxTop, popupStyle.top));
  }
  if (typeof popupStyle.left === "number") {
    const w = typeof popupStyle.width === "number" ? popupStyle.width : availableWidth;
    popupStyle.left = Math.max(POPUP_GAP, Math.min(viewport.w - w - POPUP_GAP, popupStyle.left));
  }
  popupStyle.maxWidth = `calc(100vw - ${POPUP_GAP * 2}px)`;
  popupStyle.maxHeight = `${Math.max(160, viewport.h - NAV_SAFE - POPUP_GAP * 2)}px`;

  // Se, mesmo após o clamp, o card ainda cobrir o destaque, movemos para o
  // canto diagonalmente oposto ao foco — nunca no meio do conteúdo focado.
  // Limiar baixo (15%) porque até sobreposições parciais atrapalham a leitura.
  if (spot && typeof popupStyle.top === "number" && typeof popupStyle.left === "number") {
    const w = typeof popupStyle.width === "number" ? popupStyle.width : availableWidth;
    const h = popupSize.height || 196;
    const overlapX = Math.max(0, Math.min(popupStyle.left + w, spot.left + spot.width) - Math.max(popupStyle.left, spot.left));
    const overlapY = Math.max(0, Math.min(popupStyle.top + h, spot.top + spot.height) - Math.max(popupStyle.top, spot.top));
    const overlapRatio = (overlapX * overlapY) / Math.max(1, w * h);
    if (overlapRatio > 0.15) {
      const width = Math.min(w, isCompactViewport ? 300 : 340);
      const placeRight = spot.left + spot.width / 2 < viewport.w / 2;
      const placeBottom = spot.top + spot.height / 2 < viewport.h / 2;
      popupStyle = {
        ...popupStyle,
        width,
        top: placeBottom
          ? Math.max(TOP_SAFE, viewport.h - h - NAV_SAFE - POPUP_GAP)
          : TOP_SAFE,
        left: placeRight
          ? Math.max(POPUP_GAP, viewport.w - width - POPUP_GAP)
          : POPUP_GAP,
        transform: undefined,
      };
    }
  }



  // Fallback dark overlay (used when there is no spotlight target — e.g. center step
  // OR while we're still waiting for a target inside a modal to mount).
  const showFallbackOverlay = !spot;

  return createPortal(
    <div
      data-tour-ui="true"
      className="fixed inset-0 pointer-events-none"
      // Precisa ficar ACIMA dos dialogs Radix (2147483645) para que spotlight,
      // card e navegação apareçam sobre o modal do lead, e abaixo apenas do
      // botão "Fechar tour" (2147483647).
      style={{ zIndex: 2147483646 }}


    >

      {/* Close button for the public demo lives in TourGuiado (always mounted). */}



      {/* Full-screen interaction blocker: nothing behind the tour is clickable. */}
      <div
        data-tour-block="true"
        className="fixed inset-0 pointer-events-auto"
        style={{ zIndex: 2147483644 }}

        onPointerDown={(e) => {
          e.preventDefault();
          e.stopPropagation();
        }}
        onMouseDown={(e) => {
          e.preventDefault();
          e.stopPropagation();
        }}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
        }}
      />

      {/* Fallback full overlay when no spotlight */}

      {showFallbackOverlay && (
        <div
          data-tour-block="true"
          className="fixed inset-0 pointer-events-auto animate-in fade-in duration-300"
          style={{
            zIndex: 2147483645,
            background: "hsl(var(--foreground) / 0.28)",
            backdropFilter: "blur(1.5px)",
            WebkitBackdropFilter: "blur(1.5px)",
          }}
        />
      )}


      {/* Spotlight */}
      {spot && (
        <div
          data-tour-block="true"
          className="fixed pointer-events-auto rounded-card"

          style={{
            top: spot.top,
            left: spot.left,
            width: spot.width,
            height: spot.height,
            zIndex: 2147483646,
            boxShadow: [
              "0 0 0 9999px hsl(var(--foreground) / 0.28)",
              "inset 0 0 0 2px hsl(var(--primary))",
              "0 0 0 4px hsl(var(--primary) / 0.16)",
              "0 0 24px hsl(var(--primary) / 0.28)",
            ].join(", "),
            transition: geometryTransition,
          }}
        />
      )}

      {(isLast ? (
        <FinalStep title={step.title} body={step.body} onFinish={finish} isReplay={isReplay} />
      ) : step.id === "welcome" ? (
        <WelcomeStep title={step.title} body={step.body} onStart={next} />
      ) : (
        <>
          <div
            ref={popupCardRef}
            className={`fixed pointer-events-auto overflow-y-auto overflow-x-hidden bg-card text-card-foreground border border-border rounded-panel ${isCompactViewport ? "px-4 py-3" : "px-5 py-4 sm:px-7 sm:py-5"}`}
            style={{
              ...popupStyle,
              zIndex: 2147483646,
              boxShadow: "0 24px 80px hsl(var(--foreground) / 0.12), 0 8px 28px hsl(var(--foreground) / 0.08)",
              transition: popupTransition,
            }}
          >
            <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-primary mb-2.5">
              <Sparkles size={13} />
              Etapa {currentPillar.number} • {currentPillar.label}
            </div>
            <h3 className={`${isCompactViewport ? "text-lg" : "text-xl sm:text-2xl"} font-bold tracking-tight text-foreground mb-2.5 leading-[1.15] break-words`}>
              {step.title}
            </h3>
            <div className={`space-y-2 text-sm ${isCompactViewport ? "" : "sm:text-[15px]"} text-muted-foreground leading-[1.6] break-words`}>
              {splitBodyForScan(step.body).map((line, i) => (
                <p key={i}>{line}</p>
              ))}
            </div>
          </div>

          <div
            className={`fixed ${isCompactViewport ? "bottom-3" : "bottom-6"} left-1/2 -translate-x-1/2 pointer-events-auto max-w-[calc(100vw-16px)]`}
            style={{ zIndex: 2147483646 }}
          >
            <div className={`flex items-center ${isCompactViewport ? "gap-1.5 px-1.5 py-1.5" : "gap-3 px-2 py-2"} bg-card border border-border rounded-panel shadow-[0_18px_50px_hsl(var(--foreground)/0.10)]`}>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => void prev()}
                disabled={isFirst || isTransitioning}
                className="rounded-hover gap-1.5 text-muted-foreground hover:text-foreground disabled:opacity-30"
              >
                {isTransitioning ? <Loader2 size={14} className="animate-spin" /> : <ArrowLeft size={14} />}
                {isTransitioning ? "Carregando" : "Voltar"}
              </Button>
              <div className={`flex items-center gap-2 ${isCompactViewport ? "px-1.5" : "px-3"}`}>
                <span className="text-sm font-semibold text-foreground hidden min-[460px]:inline">
                  {currentPillar.label}
                </span>
                <span className="text-sm font-semibold text-muted-foreground tabular-nums whitespace-nowrap">
                  {currentPillar.number}/{String(TOUR_PILLARS.length).padStart(2, "0")}
                </span>
              </div>
              <Button
                size="sm"
                onClick={() => void next()}
                disabled={isTransitioning}
                className="rounded-hover gap-1.5 bg-primary text-primary-foreground hover:bg-primary/90"
              >
                {isTransitioning ? "Carregando" : "Próximo"}
                {isTransitioning ? <Loader2 size={14} className="animate-spin" /> : <ArrowRight size={14} />}
              </Button>
            </div>
          </div>
        </>
      ))}
    </div>,
    document.body
  );
}

interface FinalStepProps {
  title: string;
  body: string;
  onFinish: () => void;
  isReplay?: boolean;
}

function FinalStep({ title, body, onFinish, isReplay }: FinalStepProps) {
  const { fireRealistic, fireSides } = useConfetti();
  const navigate = useNavigate();
  const { session } = useAuth();
  const [progress, setProgress] = useState(0);
  const publicDemo = isPublicDemoPath();
  const showSetup = canShowTourSetup(Boolean(session), publicDemo);
  // Antes do próximo passo, a pessoa escolhe: configurar sozinha ou pedir o setup à equipe.
  const [stage, setStage] = useState<"choose" | "next">("choose");

  useEffect(() => {
    const tConfetti = setTimeout(() => fireSides(), 250);
    // Animate progress bar from 0 to 80% after mount
    const tProgress = setTimeout(() => setProgress(6), 400);
    return () => {
      clearTimeout(tConfetti);
      clearTimeout(tProgress);
    };
  }, [fireSides]);

  const handleConnect = () => {
    fireRealistic();
    setTimeout(() => fireSides(), 150);
    onFinish();
    if (publicDemo) {
      // Full navigation is intentional: it tears down the public demo network
      // guard before checkout/signup and lands directly on plan selection.
      window.location.assign("/signup/escolher-plano");
      return;
    }
    navigate("/numeros");
  };

  // Demo público: fechar/voltar nunca pode deixar o visitante dentro do cockpit
  // simulado (parece um app logado). Sempre volta para a landing page.
  const handleClose = () => {
    onFinish();
    if (publicDemo) {
      window.location.assign("/");
      return;
    }
  };

  if (showSetup && stage === "choose") {
    return (
      <div className="fixed inset-0 flex items-center justify-center px-4 pointer-events-auto" style={{ zIndex: 2147483646 }}>
        <div className="relative w-full max-w-2xl max-h-[calc(100dvh-32px)] overflow-y-auto bg-card text-card-foreground border border-border rounded-panel shadow-2xl p-5 sm:p-8 animate-in fade-in zoom-in-95 duration-500">
          <SetupChoiceCard onSelf={() => setStage("next")} />
          <div className="text-center">
            <button onClick={handleClose} className="mt-5 text-xs text-muted-foreground hover:text-foreground transition-colors">
              Decidir depois
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 flex items-center justify-center px-4 pointer-events-auto"
      style={{ zIndex: 2147483646 }}
    >
      <div className="relative w-full max-w-xl max-h-[calc(100dvh-32px)] overflow-y-auto bg-card text-card-foreground border border-border rounded-panel shadow-2xl p-5 sm:p-10 text-center animate-in fade-in zoom-in-95 duration-500">
        <div
          className="absolute -top-32 left-1/2 -translate-x-1/2 w-[420px] h-[420px] rounded-full opacity-40 pointer-events-none blur-3xl"
          style={{
            background:
              "radial-gradient(circle, hsl(var(--primary) / 0.55) 0%, transparent 65%)",
          }}
        />

        <div className="relative mx-auto mb-4 sm:mb-6 flex h-16 w-16 sm:h-20 sm:w-20 items-center justify-center">
          <span
            className="absolute inset-0 rounded-full bg-primary/20 motion-safe:animate-ping"
            style={{ animationDuration: "1.8s" }}
          />
          <span className="absolute inset-2 rounded-full bg-primary/15" />
          <div className="relative flex h-16 w-16 sm:h-20 sm:w-20 items-center justify-center rounded-[22px] bg-gradient-to-br from-primary to-primary/70 shadow-[0_10px_40px_hsl(var(--primary)/0.55)]">
            <Check
              size={40}
              strokeWidth={3}
              className="text-primary-foreground animate-in zoom-in-50 duration-500"
            />
          </div>
        </div>

        <div className="relative">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-primary mb-3">
            <Sparkles size={12} />
            {isReplay ? "Tour concluído" : "Onboarding concluído"}
          </div>
          <h3 className="text-2xl sm:text-3xl font-bold text-foreground mb-3 leading-tight">
            {isReplay ? "Tudo pronto" : title}
          </h3>
          <p className="text-sm sm:text-base text-muted-foreground leading-relaxed mb-6">
            {isReplay
              ? "Agora você já sabe como a Wiize funciona. Pode voltar ao seu painel e seguir com a operação."
              : body}
          </p>

          {isReplay ? (
            <Button
              size="xl"
              onClick={handleClose}
              className="w-full gap-2 bg-gradient-to-r from-primary to-primary/80 text-primary-foreground hover:shadow-[0_12px_40px_hsl(var(--primary)/0.5)] hover:-translate-y-0.5 transition-all duration-300 text-base font-semibold"
            >
              <Check size={20} className="!h-5 !w-5" />
              Fechar e voltar ao painel
            </Button>
          ) : (
            <>
          {/* Next step card */}
          <div className="text-left bg-card border border-border rounded-card p-4 sm:p-5 mb-6">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-card bg-primary/10 border border-primary/20 text-primary">
                {publicDemo ? <Rocket size={24} /> : <FaWhatsapp size={30} />}
              </div>
              <div className="min-w-0 flex-1">
                <h4 className="text-sm sm:text-base font-bold text-foreground leading-tight">
                  {publicDemo
                    ? "Próxima etapa: criar sua conta gratuita"
                    : "Última etapa: conectar seu WhatsApp Oficial"}
                </h4>
                <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed mt-1">
                  {publicDemo
                    ? "Crie sua conta em menos de 1 minuto e teste a Wiize por 7 dias."
                    : "Conecte sua conta oficial via Meta API para começar a prospectar, atender e fechar mais negócios."}
                </p>
              </div>
            </div>

            <div className="mt-4 flex items-center gap-3">
              <div className="relative h-3.5 flex-1 max-w-[75%] overflow-hidden rounded-full bg-muted border border-border">
                <div
                  className="absolute inset-y-0 left-0 rounded-full bg-[linear-gradient(90deg,#15803d_0%,#16a34a_55%,#22c55e_100%)] shadow-[0_0_16px_rgba(34,197,94,0.55)]"
                  style={{
                    width: `${(progress / 7) * 100}%`,
                    transition: "width 1600ms cubic-bezier(0.22, 1, 0.36, 1)",
                  }}
                />
              </div>
              <span className="text-xs font-bold text-primary tabular-nums whitespace-nowrap">
                {publicDemo ? "Falta 1 passo" : "Última etapa"}
              </span>

            </div>
            <p className="text-[11px] sm:text-xs text-muted-foreground mt-3">
              {publicDemo
                ? "O cartão é solicitado apenas como garantia de compromisso — sem cobrança durante o teste. Cancele quando quiser."
                : "Falta pouco! Conecte seu WhatsApp Oficial para ativar todas as funcionalidades da Wiize."}
            </p>
          </div>

          <Button
            size="xl"
            onClick={handleConnect}
            className="w-full gap-2 bg-gradient-to-r from-primary to-primary/80 text-primary-foreground hover:shadow-[0_12px_40px_hsl(var(--primary)/0.5)] hover:-translate-y-0.5 transition-all duration-300 text-base font-semibold"
          >
            {publicDemo ? (
              <>
                <Rocket size={20} className="!h-6 !w-6" />
                Começar meu teste grátis
              </>
            ) : (
              <>
                <FaWhatsapp size={40} className="!h-7 !w-7" />
                Conectar WhatsApp Agora
              </>
            )}
          </Button>


          <button
            onClick={handleClose}
            className="mt-4 text-xs text-muted-foreground hover:text-foreground transition-colors"
          >
            Fechar
          </button>
            </>
          )}

        </div>
      </div>
    </div>
  );
}

interface WelcomeStepProps {
  title: string;
  body: string;
  onStart: () => void;
}

function WelcomeStep({ title, body, onStart }: WelcomeStepProps) {
  const pillars = [
    { label: "Captação", icon: Search },
    { label: "Prospecção", icon: Send },
    { label: "Atendimento", icon: Headphones },
    { label: "Gestão", icon: Kanban },
  ];

  return (
    <div
      className="fixed inset-0 flex items-center justify-center px-4 pointer-events-auto"
      style={{ zIndex: 2147483646 }}
    >
      <div className="relative w-full max-w-xl max-h-[calc(100dvh-32px)] overflow-y-auto bg-card text-card-foreground border border-border rounded-panel shadow-2xl p-5 sm:p-10 text-center animate-in fade-in zoom-in-95 duration-500">
        {/* Decorative gradient halo */}
        <div
          className="absolute -top-40 left-1/2 -translate-x-1/2 w-[520px] h-[520px] rounded-full opacity-50 pointer-events-none blur-3xl"
          style={{
            background:
              "radial-gradient(circle, hsl(var(--primary) / 0.45) 0%, transparent 65%)",
          }}
        />

        {/* Logo with halo — no inner card so PNG background doesn't clash */}
        <div className="relative mx-auto mb-4 sm:mb-6 flex h-20 w-20 sm:h-24 sm:w-24 items-center justify-center">
          <span
            className="absolute inset-0 rounded-full bg-primary/15 motion-safe:animate-ping"
            style={{ animationDuration: "2.4s" }}
          />
          <span className="absolute inset-2 rounded-full bg-primary/10 blur-md" />
          <img
            src={logoIconNew}
            alt="Wiize"
            className="relative h-16 w-16 sm:h-20 sm:w-20 object-contain rounded-2xl drop-shadow-[0_10px_30px_hsl(var(--primary)/0.45)] animate-in zoom-in-50 duration-500"
          />
        </div>

        <div className="relative">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-primary mb-3">
            <Sparkles size={12} />
            Sua operação comercial
          </div>
          <h3 className="text-2xl sm:text-3xl font-bold text-foreground mb-3 leading-tight">
            {title}
          </h3>
          <p className="text-sm sm:text-base text-muted-foreground leading-relaxed mb-8 max-w-md mx-auto">
            {body}
          </p>

          {/* Funnel pillars with arrows */}
          <div className="flex items-stretch justify-center gap-1.5 mb-8 flex-wrap sm:flex-nowrap">
            {pillars.map((p, idx) => {
              const Icon = p.icon;
              return (
                <div key={p.label} className="flex items-center gap-1.5">
                  <div
                    className="flex flex-col items-center justify-center gap-2 px-2.5 py-2.5 sm:px-3 sm:py-3 rounded-xl bg-gradient-to-br from-primary/10 to-primary/5 border border-primary/20 min-w-[72px] sm:min-w-[88px] animate-in fade-in slide-in-from-bottom-2 duration-500"
                    style={{ animationDelay: `${idx * 120}ms`, animationFillMode: "backwards" }}
                  >
                    <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/15 text-primary">
                      <Icon size={16} strokeWidth={2.2} />
                    </div>
                    <div className="flex flex-col items-center leading-tight">
                      <span className="text-[9px] font-bold text-primary tabular-nums tracking-wider">
                        {String(idx + 1).padStart(2, "0")}
                      </span>
                      <span className="text-xs font-semibold text-foreground mt-0.5">
                        {p.label}
                      </span>
                    </div>
                  </div>
                  {idx < pillars.length - 1 && (
                    <ChevronRight
                      size={18}
                      className="text-primary/50 shrink-0 hidden sm:block animate-in fade-in duration-500"
                      style={{ animationDelay: `${idx * 120 + 60}ms`, animationFillMode: "backwards" }}
                    />
                  )}
                </div>
              );
            })}
          </div>

          <Button
            size="xl"
            onClick={onStart}
            className="w-full gap-2 bg-gradient-to-r from-primary to-primary/80 text-primary-foreground hover:shadow-[0_12px_40px_hsl(var(--primary)/0.5)] hover:-translate-y-0.5 transition-all duration-300 text-base font-semibold"
          >
            <Zap size={20} />
            Começar tour guiado
          </Button>
        </div>
      </div>
    </div>
  );
}
