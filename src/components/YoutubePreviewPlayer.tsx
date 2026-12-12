"use client";

import { useEffect, useRef, useState } from "react";
import type { EnrollmentStatus } from "@prisma/client";
import { Clock, Lock, Pause, Play, RotateCcw, VideoOff } from "lucide-react";
import { EnrollActionButton } from "@/components/EnrollActionButton";

interface YTPlayerInstance {
  getCurrentTime?: () => number;
  seekTo?: (seconds: number, allowSeekAhead?: boolean) => void;
  playVideo?: () => void;
  pauseVideo?: () => void;
  stopVideo?: () => void;
  destroy?: () => void;
}

interface YTPlayerEvent {
  data: number;
}

interface YTNamespace {
  Player: new (
    element: HTMLElement,
    options: {
      host?: string;
      videoId: string;
      width?: string | number;
      height?: string | number;
      playerVars?: Record<string, string | number | undefined>;
      events?: {
        onReady?: () => void;
        onStateChange?: (event: YTPlayerEvent) => void;
        onError?: () => void;
      };
    },
  ) => YTPlayerInstance;
  PlayerState?: {
    ENDED?: number;
    PLAYING?: number;
    PAUSED?: number;
  };
}

declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let youtubeApiPromise: Promise<YTNamespace> | null = null;

function loadYoutubeIframeApi(): Promise<YTNamespace> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("Browser environment is required."));
  }

  if (window.YT?.Player) {
    return Promise.resolve(window.YT);
  }

  if (youtubeApiPromise) {
    return youtubeApiPromise;
  }

  youtubeApiPromise = new Promise<YTNamespace>((resolve, reject) => {
    const previousReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (typeof previousReady === "function") {
        previousReady();
      }
      if (window.YT?.Player) {
        resolve(window.YT);
      } else {
        youtubeApiPromise = null;
        reject(new Error("YouTube IFrame API tidak tersedia."));
      }
    };

    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[src="https://www.youtube.com/iframe_api"]',
    );
    if (!existingScript) {
      const script = document.createElement("script");
      script.src = "https://www.youtube.com/iframe_api";
      script.async = true;
      script.onerror = () => {
        youtubeApiPromise = null;
        reject(new Error("Gagal memuat pemutar video YouTube."));
      };
      document.head.appendChild(script);
    }
  });

  return youtubeApiPromise;
}

const VALID_YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;

export interface YoutubePreviewPlayerProps {
  videoId: string;
  title: string;
  previewLimitSeconds: number | null;
  courseId: string;
  courseSlug: string;
  coursePrice: number;
  isLoggedIn: boolean;
  enrollmentStatus: EnrollmentStatus | null;
  hasStaffAccess?: boolean;
}

export function YoutubePreviewPlayer({
  videoId,
  title,
  previewLimitSeconds,
  courseId,
  courseSlug,
  coursePrice,
  isLoggedIn,
  enrollmentStatus,
  hasStaffAccess = false,
}: YoutubePreviewPlayerProps) {
  const isValidVideoId = VALID_YOUTUBE_ID.test(videoId);
  const isTeaserMode =
    previewLimitSeconds !== null && previewLimitSeconds > 0;

  const containerRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const endedRef = useRef(false);
  const replayingRef = useRef(false);
  const replayStartedAtRef = useRef(0);

  const [playerReady, setPlayerReady] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [previewEnded, setPreviewEnded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    if (!isValidVideoId || !isTeaserMode || previewLimitSeconds === null) {
      return;
    }

    let cancelled = false;
    let intervalId: number | null = null;
    const limit = previewLimitSeconds;

    endedRef.current = false;
    replayingRef.current = false;
    replayStartedAtRef.current = 0;
    setPreviewEnded(false);
    setElapsedSeconds(0);
    setIsPlaying(false);
    setPlayerReady(false);
    setLoadError(null);

    const container = containerRef.current;
    if (!container) {
      return;
    }

    loadYoutubeIframeApi()
      .then((YT) => {
        if (cancelled || !containerRef.current) {
          return;
        }

        const mountNode = document.createElement("div");
        mountNode.className = "h-full w-full";
        containerRef.current.innerHTML = "";
        containerRef.current.appendChild(mountNode);

        const player = new YT.Player(mountNode, {
          host: "https://www.youtube-nocookie.com",
          videoId,
          width: "100%",
          height: "100%",
          playerVars: {
            autoplay: 0,
            controls: 0,
            disablekb: 1,
            fs: 0,
            modestbranding: 1,
            rel: 0,
            iv_load_policy: 3,
            playsinline: 1,
            origin: window.location.origin,
          },
          events: {
            onReady: () => {
              if (cancelled) {
                return;
              }
              setPlayerReady(true);

              intervalId = window.setInterval(() => {
                if (cancelled || endedRef.current) {
                  return;
                }
                let current = 0;
                try {
                  current = playerRef.current?.getCurrentTime?.() ?? 0;
                } catch {
                  return;
                }
                if (!Number.isFinite(current)) {
                  return;
                }

                // Wait briefly after replay while YouTube iframe processes seekTo(0)
                // so a stale >= 15s cached reading does not immediately re-lock.
                if (replayingRef.current) {
                  if (current < 2) {
                    replayingRef.current = false;
                  } else if (Date.now() - replayStartedAtRef.current < 1500) {
                    return;
                  } else {
                    replayingRef.current = false;
                  }
                }

                const clamped = Math.max(0, Math.min(limit, current));
                setElapsedSeconds(Math.floor(clamped));

                if (current >= limit) {
                  endedRef.current = true;
                  setIsPlaying(false);
                  setElapsedSeconds(limit);
                  setPreviewEnded(true);
                  try {
                    playerRef.current?.pauseVideo?.();
                    playerRef.current?.stopVideo?.();
                  } catch {
                    // Ignore YouTube iframe postMessage errors during teardown
                  }
                }
              }, 250);
            },
            onStateChange: (event) => {
              if (cancelled) {
                return;
              }
              const endedCode = YT.PlayerState?.ENDED ?? 0;
              const playingCode = YT.PlayerState?.PLAYING ?? 1;
              const pausedCode = YT.PlayerState?.PAUSED ?? 2;

              if (event.data === playingCode) {
                if (endedRef.current) {
                  try {
                    playerRef.current?.pauseVideo?.();
                    playerRef.current?.stopVideo?.();
                  } catch {
                    // Ignore
                  }
                  setIsPlaying(false);
                  return;
                }
                setIsPlaying(true);
              } else if (event.data === pausedCode) {
                setIsPlaying(false);
              } else if (event.data === endedCode) {
                endedRef.current = true;
                setIsPlaying(false);
                setElapsedSeconds(limit);
                setPreviewEnded(true);
              }
            },
            onError: () => {
              if (!cancelled) {
                setLoadError(
                  "Video YouTube tidak dapat diputar saat ini. Coba muat ulang halaman.",
                );
              }
            },
          },
        });

        playerRef.current = player;
      })
      .catch(() => {
        if (!cancelled) {
          setLoadError(
            "Pemutar YouTube gagal dimuat. Pastikan koneksi internet aktif.",
          );
        }
      });

    return () => {
      cancelled = true;
      if (intervalId !== null) {
        window.clearInterval(intervalId);
      }
      try {
        playerRef.current?.destroy?.();
      } catch {
        // Ignore teardown errors
      }
      playerRef.current = null;
      if (container) {
        container.innerHTML = "";
      }
    };
  }, [isTeaserMode, isValidVideoId, previewLimitSeconds, videoId]);

  if (!isValidVideoId) {
    return (
      <div className="flex aspect-video w-full flex-col items-center justify-center bg-slate-900 px-6 text-center text-slate-300">
        <VideoOff className="h-9 w-9 text-slate-500" aria-hidden="true" />
        <p className="mt-2 text-sm font-semibold">
          Tautan video YouTube belum valid untuk materi ini.
        </p>
      </div>
    );
  }

  if (!isTeaserMode || previewLimitSeconds === null) {
    return (
      <div className="relative aspect-video w-full overflow-hidden bg-slate-950">
        <iframe
          src={`https://www.youtube-nocookie.com/embed/${videoId}?rel=0&modestbranding=1`}
          title={title}
          className="h-full w-full border-0"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          referrerPolicy="strict-origin-when-cross-origin"
          allowFullScreen
        />
      </div>
    );
  }

  const remainingSeconds = Math.max(0, previewLimitSeconds - elapsedSeconds);

  function handleTogglePlayPause() {
    if (endedRef.current || !playerRef.current) {
      return;
    }
    if (isPlaying) {
      playerRef.current.pauseVideo?.();
    } else {
      playerRef.current.playVideo?.();
    }
  }

  function handleReplayPreview() {
    endedRef.current = false;
    replayingRef.current = true;
    replayStartedAtRef.current = Date.now();
    setPreviewEnded(false);
    setElapsedSeconds(0);
    setIsPlaying(true);
    try {
      playerRef.current?.seekTo?.(0, true);
      playerRef.current?.playVideo?.();
    } catch {
      // Ignore
    }
  }

  return (
    <div className="relative aspect-video w-full overflow-hidden bg-slate-950">
      <div ref={containerRef} className="h-full w-full" />

      {/* Transparent shields blocking YouTube title/share bar and bottom YouTube link/seekbar */}
      {!previewEnded && !loadError && (
        <>
          <div
            aria-hidden="true"
            onContextMenu={(e) => e.preventDefault()}
            className="absolute inset-x-0 top-0 z-10 h-16 cursor-default bg-transparent"
          />
          <div
            aria-hidden="true"
            onContextMenu={(e) => e.preventDefault()}
            className="absolute inset-x-0 bottom-0 z-10 h-14 cursor-default bg-transparent"
          />

          {/* Live countdown indicator */}
          <div
            role="status"
            aria-live="polite"
            className="pointer-events-none absolute left-3 top-3 z-20 inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-slate-950/80 px-3 py-1 text-xs font-bold text-white shadow-sm backdrop-blur-sm"
          >
            <Clock className="h-3.5 w-3.5 text-accent-400" aria-hidden="true" />
            <span>Preview {remainingSeconds} detik</span>
          </div>

          {playerReady && (
            <button
              type="button"
              onClick={handleTogglePlayPause}
              className="absolute bottom-3 left-3 z-20 inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-slate-950/85 px-3 py-1.5 text-xs font-bold text-white shadow-sm backdrop-blur-sm transition hover:bg-slate-900"
            >
              {isPlaying ? (
                <>
                  <Pause className="h-3.5 w-3.5 text-accent-300" aria-hidden="true" />
                  <span>Jeda Preview</span>
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5 text-accent-300" aria-hidden="true" />
                  <span>Putar Preview</span>
                </>
              )}
            </button>
          )}
        </>
      )}

      {loadError && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-slate-950/90 px-6 text-center text-white">
          <VideoOff className="h-8 w-8 text-accent-400" aria-hidden="true" />
          <p className="mt-2 text-sm font-semibold">{loadError}</p>
        </div>
      )}

      {/* 15-second Preview Ended Lock Overlay */}
      {previewEnded && (
        <div
          role="dialog"
          aria-label="Preview 15 detik selesai"
          className="absolute inset-0 z-30 flex flex-col overflow-y-auto bg-slate-950/95 px-4 py-3 text-center text-white backdrop-blur-sm sm:px-8 sm:py-5"
        >
          <div className="mx-auto my-auto flex w-full max-w-md flex-col items-center">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent-400/20 text-accent-300 ring-1 ring-accent-400/40 sm:h-11 sm:w-11 sm:rounded-2xl">
              <Lock className="h-4 w-4 sm:h-5 sm:w-5" aria-hidden="true" />
            </div>

            <h2 className="mt-2 text-sm font-extrabold text-white sm:mt-3 sm:text-lg">
              Preview 15 detik selesai
            </h2>
            <p className="mt-1 text-xs leading-snug text-slate-300 sm:text-sm sm:leading-relaxed">
              Buka akses kelas via WhatsApp untuk menonton video penuh, membaca
              ringkasan materi, mengunduh modul PDF, dan mengerjakan kuis.
            </p>

            <div className="mt-3 w-full max-w-xs sm:mt-4 sm:max-w-sm">
              <EnrollActionButton
                courseId={courseId}
                courseSlug={courseSlug}
                price={coursePrice}
                isLoggedIn={isLoggedIn}
                enrollmentStatus={enrollmentStatus}
                hasStaffAccess={hasStaffAccess}
              />
            </div>

            <button
              type="button"
              onClick={handleReplayPreview}
              className="mt-2.5 inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-4 py-2 text-xs font-semibold text-white transition hover:bg-white/20 sm:mt-3"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Putar Ulang Preview 15d</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
