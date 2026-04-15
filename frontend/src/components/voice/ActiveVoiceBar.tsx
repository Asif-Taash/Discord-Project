"use client";

import { useEffect, useRef, useState } from "react";
import {
  ChevronDown,
  Mic,
  MicOff,
  PhoneOff,
  Radio,
} from "lucide-react";
import { usePathname } from "next/navigation";

import { useAppStore } from "@/store/app-store";
import { cn } from "@/lib/utils";
import { useVoiceSession } from "./VoiceProvider";

interface FloatingPosition {
  x: number;
  y: number;
}

interface DragStart {
  pointerX: number;
  pointerY: number;
  originX: number;
  originY: number;
}

const VIEWPORT_GAP = 12;

const clampPosition = (
  position: FloatingPosition,
  width: number,
  height: number,
): FloatingPosition => ({
  x: Math.min(
    Math.max(position.x, VIEWPORT_GAP),
    Math.max(VIEWPORT_GAP, window.innerWidth - width - VIEWPORT_GAP),
  ),
  y: Math.min(
    Math.max(position.y, VIEWPORT_GAP),
    Math.max(VIEWPORT_GAP, window.innerHeight - height - VIEWPORT_GAP),
  ),
});

const shouldIgnoreDrag = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  Boolean(target.closest("[data-no-drag='true'], button"));

export function ActiveVoiceBar() {
  const pathname = usePathname();
  const barRef = useRef<HTMLDivElement | null>(null);
  const dragStartRef = useRef<DragStart | null>(null);
  const lastPositionRef = useRef<FloatingPosition | null>(null);

  const activeVoiceSession = useAppStore((s) => s.activeVoiceSession);
  const joinedVoiceChannelId = useAppStore((s) => s.joinedVoiceChannelId);
  const activeChannelId = useAppStore((s) => s.activeChannelId);
  const activeServerId = useAppStore((s) => s.activeServerId);
  const isCollapsed = useAppStore((s) => s.isActiveVoiceBarCollapsed);
  const toggleCollapsed = useAppStore((s) => s.toggleActiveVoiceBarCollapsed);
  const storedPosition = useAppStore((s) => s.activeVoiceBarPosition);
  const setStoredPosition = useAppStore((s) => s.setActiveVoiceBarPosition);

  const [dragPosition, setDragPosition] = useState<FloatingPosition | null>(
    storedPosition,
  );
  const [isDragging, setIsDragging] = useState(false);

  const { isMuted, setIsMuted, toggleRtcMic, updateStatus, leaveVoiceSession } =
    useVoiceSession();

  const visiblePosition = isDragging ? dragPosition : storedPosition;

  useEffect(() => {
    if (!visiblePosition) return;

    const clampCurrentPosition = () => {
      if (!barRef.current) return;

      const rect = barRef.current.getBoundingClientRect();
      const nextPosition = clampPosition(
        visiblePosition,
        rect.width,
        rect.height,
      );

      if (
        nextPosition.x !== visiblePosition.x ||
        nextPosition.y !== visiblePosition.y
      ) {
        lastPositionRef.current = nextPosition;
        if (isDragging) {
          setDragPosition(nextPosition);
        } else {
          setStoredPosition(nextPosition);
        }
      }
    };

    const animationFrame = window.requestAnimationFrame(clampCurrentPosition);
    window.addEventListener("resize", clampCurrentPosition);

    return () => {
      window.cancelAnimationFrame(animationFrame);
      window.removeEventListener("resize", clampCurrentPosition);
    };
  }, [isCollapsed, isDragging, setStoredPosition, visiblePosition]);

  useEffect(() => {
    if (!isDragging) return;

    const updateDragPosition = (clientX: number, clientY: number) => {
      if (!dragStartRef.current || !barRef.current) return;

      const rect = barRef.current.getBoundingClientRect();
      const nextPosition = clampPosition(
        {
          x:
            dragStartRef.current.originX +
            clientX -
            dragStartRef.current.pointerX,
          y:
            dragStartRef.current.originY +
            clientY -
            dragStartRef.current.pointerY,
        },
        rect.width,
        rect.height,
      );

      lastPositionRef.current = nextPosition;
      setDragPosition(nextPosition);
    };

    const handleMouseMove = (event: MouseEvent) => {
      event.preventDefault();
      updateDragPosition(event.clientX, event.clientY);
    };

    const handleTouchMove = (event: TouchEvent) => {
      const touch = event.touches[0];
      if (!touch) return;
      event.preventDefault();
      updateDragPosition(touch.clientX, touch.clientY);
    };

    const stopDragging = () => {
      setIsDragging(false);
      dragStartRef.current = null;
      setStoredPosition(lastPositionRef.current);
    };

    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", stopDragging);
    window.addEventListener("touchmove", handleTouchMove, { passive: false });
    window.addEventListener("touchend", stopDragging);
    window.addEventListener("touchcancel", stopDragging);

    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", stopDragging);
      window.removeEventListener("touchmove", handleTouchMove);
      window.removeEventListener("touchend", stopDragging);
      window.removeEventListener("touchcancel", stopDragging);
    };
  }, [isDragging, setStoredPosition]);

  if (!joinedVoiceChannelId || !activeVoiceSession) {
    return null;
  }

  const isInsideJoinedVoiceView =
    activeVoiceSession.serverId === activeServerId &&
    joinedVoiceChannelId === activeChannelId &&
    pathname === `/server/${activeVoiceSession.serverId}`;

  if (isInsideJoinedVoiceView) {
    return null;
  }

  const channelName = activeVoiceSession.channelName || "Ses kanali";
  const serverName = activeVoiceSession.serverName || "Aktif sunucu";

  const toggleMute = () => {
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    toggleRtcMic(!nextMuted);
    updateStatus({ isMuted: nextMuted });
  };

  const startDragging = (clientX: number, clientY: number) => {
    if (!barRef.current) return;

    const rect = barRef.current.getBoundingClientRect();
    const origin = clampPosition(
      { x: rect.left, y: rect.top },
      rect.width,
      rect.height,
    );

    dragStartRef.current = {
      pointerX: clientX,
      pointerY: clientY,
      originX: origin.x,
      originY: origin.y,
    };

    lastPositionRef.current = origin;
    setDragPosition(origin);
    setIsDragging(true);
  };

  const handleDragMouseDown = (event: React.MouseEvent<HTMLDivElement>) => {
    if (event.button !== 0 || shouldIgnoreDrag(event.target)) return;
    event.preventDefault();
    startDragging(event.clientX, event.clientY);
  };

  const handleDragTouchStart = (event: React.TouchEvent<HTMLDivElement>) => {
    if (shouldIgnoreDrag(event.target)) return;

    const touch = event.touches[0];
    if (!touch) return;

    event.preventDefault();
    startDragging(touch.clientX, touch.clientY);
  };

  const positionStyle = visiblePosition
    ? { left: `${visiblePosition.x}px`, top: `${visiblePosition.y}px` }
    : { right: "1.25rem", bottom: "1.25rem" };

  return (
    <div
      className="pointer-events-none fixed z-50 max-w-[calc(100vw-1.5rem)]"
      style={positionStyle}
    >
      <div
        ref={barRef}
        onMouseDown={handleDragMouseDown}
        onTouchStart={handleDragTouchStart}
        className={cn(
          "pointer-events-auto flex touch-none items-center overflow-hidden border border-emerald-300/25 bg-[#111318]/95 text-white shadow-2xl shadow-black/40 backdrop-blur transition-[width,border-radius,padding,opacity,transform] duration-300 ease-out",
          isDragging
            ? "scale-[0.99] cursor-grabbing opacity-90"
            : "cursor-grab",
          isCollapsed
            ? "w-[9.5rem] rounded-full px-2 py-2"
            : "w-[calc(100vw-1.5rem)] max-w-xl rounded-2xl px-3 py-2 sm:w-[28rem]",
        )}
      >
        <button
          type="button"
          data-no-drag="true"
          onClick={toggleCollapsed}
          className="grid h-9 w-9 shrink-0 cursor-pointer place-items-center rounded-xl bg-white/8 text-slate-200 transition hover:bg-white/14 hover:text-white"
          aria-label={
            isCollapsed ? "Ses panelini genislet" : "Ses panelini daralt"
          }
          title={isCollapsed ? "Genislet" : "Daralt"}
        >
          <ChevronDown
            className={cn(
              "h-4 w-4 transition-transform duration-200",
              isCollapsed ? "rotate-90" : "-rotate-90",
            )}
          />
        </button>

        {/* Drag alanı: icon + text artık button değil */}
        <div
          className={cn(
            "ml-2 flex min-w-0 shrink-0 items-center gap-2 text-left transition-[width,opacity,transform] duration-300 ease-out",
            isCollapsed
              ? "w-[5rem] opacity-100"
              : "w-[12rem] opacity-100 sm:w-[13.5rem]",
          )}
        >
          <span
            className={cn(
              "grid h-8 w-8 shrink-0 place-items-center bg-emerald-400/15 text-emerald-200 transition-[border-radius] duration-300",
              isCollapsed ? "rounded-full" : "rounded-xl",
            )}
          >
            <Radio className="h-5 w-5" />
          </span>

          <span
            className={cn(
              "min-w-0 transition-[width,opacity,transform] duration-300 ease-out",
              isCollapsed
                ? "w-[2.5rem] translate-x-0 opacity-100"
                : "w-[8.5rem] translate-x-0 opacity-100",
            )}
          >
            {isCollapsed ? (
              <div className="absolute left-1/2 -translate-x-1/2 pointer-events-none">
                <span className="block truncate text-sm font-semibold text-center">
                  {channelName}
                </span>
              </div>
            ) : (
              <span className="block truncate text-sm font-semibold">
                {channelName}
              </span>
            )}
            <span
              className={cn(
                "block truncate text-xs text-slate-300 transition-[opacity,transform] duration-200",
                isCollapsed
                  ? "translate-x-2 opacity-0"
                  : "translate-x-0 opacity-100",
              )}
            >
              {serverName} uzerinde bagli
            </span>
          </span>
        </div>

        <div
          className={cn(
            "ml-auto flex shrink-0 items-center gap-2 transition-[opacity,transform] duration-300 ease-out",
            isCollapsed
              ? "pointer-events-none translate-x-8 opacity-0"
              : "pointer-events-auto translate-x-0 opacity-100",
          )}
          aria-hidden={isCollapsed}
        >
          <button
            type="button"
            data-no-drag="true"
            onClick={toggleMute}
            className={cn(
              "grid h-9 w-9 cursor-pointer place-items-center rounded-xl transition",
              isMuted
                ? "bg-rose-500 text-white hover:bg-rose-400"
                : "bg-white/8 text-slate-200 hover:bg-white/14 hover:text-white",
            )}
            aria-label={isMuted ? "Mikrofonu ac" : "Mikrofonu kapat"}
            title={isMuted ? "Mikrofonu ac" : "Mikrofonu kapat"}
            tabIndex={isCollapsed ? -1 : 0}
          >
            {isMuted ? (
              <MicOff className="h-4 w-4" />
            ) : (
              <Mic className="h-4 w-4" />
            )}
          </button>

          <button
            type="button"
            data-no-drag="true"
            onClick={leaveVoiceSession}
            className="grid h-9 w-9 cursor-pointer place-items-center rounded-xl bg-red-500 text-white transition hover:bg-red-400"
            aria-label="Ses kanalindan ayril"
            title="Ses kanalindan ayril"
            tabIndex={isCollapsed ? -1 : 0}
          >
            <PhoneOff className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
