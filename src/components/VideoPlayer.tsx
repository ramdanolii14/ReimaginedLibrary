"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import type Hls from "hls.js";
import {
  Maximize,
  Minimize,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Volume2,
  VolumeX,
  LoaderCircle,
} from "lucide-react";

type VideoPlayerProps = {
  sourceUrl: string;
  posterUrl?: string;
  title: string;
};

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const total = Math.floor(seconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const remaining = total % 60;

  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, "0")}:${String(remaining).padStart(2, "0")}`
    : `${minutes}:${String(remaining).padStart(2, "0")}`;
}

export default function VideoPlayer({ sourceUrl, posterUrl, title }: VideoPlayerProps) {
  const playerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const hlsRef = useRef<Hls | null>(null);
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(0.85);
  const [muted, setMuted] = useState(false);
  const [speed, setSpeed] = useState("1");
  const [fullscreen, setFullscreen] = useState(false);
  const [customFullscreen, setCustomFullscreen] = useState(false);
  const [isLandscapeVideo, setIsLandscapeVideo] = useState(false);
  const [forceLandscape, setForceLandscape] = useState(false);

  useEffect(() => {
    const video = videoRef.current;
    let disposed = false;
    let instance: Hls | null = null;

    if (!video) return;

    setLoading(true);
    setError("");
    setIsLandscapeVideo(false);
    setForceLandscape(false);

    async function attachSource() {
      if (video.canPlayType("application/vnd.apple.mpegurl")) {
        video.src = sourceUrl;
        video.load();
        return;
      }

      try {
        const module = await import("hls.js");
        const HlsPlayer = module.default;

        if (disposed) return;

        if (!HlsPlayer.isSupported()) {
          setError("This browser does not support HLS playback.");
          setLoading(false);
          return;
        }

        instance = new HlsPlayer({
          enableWorker: true,
          capLevelToPlayerSize: true,
          maxBufferLength: 30,
          backBufferLength: 30,
          startLevel: -1,
        });

        hlsRef.current = instance;

        instance.on(HlsPlayer.Events.MANIFEST_PARSED, () => {
          if (!disposed) setLoading(false);
        });

        instance.on(HlsPlayer.Events.ERROR, (_event, data) => {
          if (!data.fatal || disposed) return;

          if (data.type === HlsPlayer.ErrorTypes.NETWORK_ERROR) {
            instance?.startLoad();
            return;
          }

          if (data.type === HlsPlayer.ErrorTypes.MEDIA_ERROR) {
            instance?.recoverMediaError();
            return;
          }

          setError("The HLS stream could not be played.");
          setLoading(false);
        });

        instance.attachMedia(video);
        instance.loadSource(sourceUrl);
      } catch {
        if (!disposed) {
          setError("The video player could not be initialized.");
          setLoading(false);
        }
      }
    }

    void attachSource();

    const handleLoadedMetadata = () => {
      setDuration(Number.isFinite(video.duration) ? video.duration : 0);
      setIsLandscapeVideo(video.videoWidth > video.videoHeight);
    };
    const handleDurationChange = () => setDuration(Number.isFinite(video.duration) ? video.duration : 0);
    const handleVideoResize = () => setIsLandscapeVideo(video.videoWidth > video.videoHeight);
    const handleTimeUpdate = () => setCurrentTime(video.currentTime);
    const handlePlay = () => setPlaying(true);
    const handlePause = () => setPlaying(false);
    const handleWaiting = () => setLoading(true);
    const handleCanPlay = () => setLoading(false);
    const handleVolume = () => {
      setVolume(video.volume);
      setMuted(video.muted);
    };

    video.addEventListener("loadedmetadata", handleLoadedMetadata);
    video.addEventListener("durationchange", handleDurationChange);
    video.addEventListener("resize", handleVideoResize);
    video.addEventListener("timeupdate", handleTimeUpdate);
    video.addEventListener("play", handlePlay);
    video.addEventListener("pause", handlePause);
    video.addEventListener("waiting", handleWaiting);
    video.addEventListener("canplay", handleCanPlay);
    video.addEventListener("volumechange", handleVolume);

    return () => {
      disposed = true;
      video.pause();
      video.removeAttribute("src");
      video.load();
      video.removeEventListener("loadedmetadata", handleLoadedMetadata);
      video.removeEventListener("durationchange", handleDurationChange);
      video.removeEventListener("resize", handleVideoResize);
      video.removeEventListener("timeupdate", handleTimeUpdate);
      video.removeEventListener("play", handlePlay);
      video.removeEventListener("pause", handlePause);
      video.removeEventListener("waiting", handleWaiting);
      video.removeEventListener("canplay", handleCanPlay);
      video.removeEventListener("volumechange", handleVolume);
      instance?.destroy();
      hlsRef.current = null;
    };
  }, [sourceUrl]);

  useEffect(() => {
    if (videoRef.current) videoRef.current.volume = 0.85;
  }, []);

  useEffect(() => {
    const handleFullscreen = () => {
      const isPlayerFullscreen = document.fullscreenElement === playerRef.current;
      setFullscreen(isPlayerFullscreen);

      if (!isPlayerFullscreen) {
        setForceLandscape(false);
        try {
          window.screen.orientation.unlock();
        } catch {
          // Some mobile browsers do not expose the Screen Orientation API.
        }
      }
    };

    document.addEventListener("fullscreenchange", handleFullscreen);
    return () => document.removeEventListener("fullscreenchange", handleFullscreen);
  }, []);

  async function togglePlayback() {
    const video = videoRef.current;
    if (!video) return;

    if (video.paused) {
      try {
        await video.play();
      } catch {
        setError("Playback was blocked by the browser. Press play to try again.");
      }
    } else {
      video.pause();
    }
  }

  function seekBy(seconds: number) {
    const video = videoRef.current;
    if (!video) return;
    video.currentTime = Math.max(0, Math.min(video.duration || 0, video.currentTime + seconds));
  }

  function updateVolume(value: number) {
    const video = videoRef.current;
    if (!video) return;
    video.volume = value;
    video.muted = value === 0;
  }

  function toggleMute() {
    const video = videoRef.current;
    if (!video) return;
    video.muted = !video.muted;
  }

  function changeSpeed(value: string) {
    const video = videoRef.current;
    if (!video) return;
    video.playbackRate = Number(value);
    setSpeed(value);
  }

  async function toggleFullscreen() {
    const container = playerRef.current;
    if (!container) return;

    const isMobile = window.matchMedia("(max-width: 680px)").matches;

    if (document.fullscreenElement) {
      try {
        await document.exitFullscreen();
      } catch {
        setError("Could not exit fullscreen mode.");
      }
      return;
    }

    if (customFullscreen) {
      setCustomFullscreen(false);
      setFullscreen(false);
      setForceLandscape(false);
      try {
        window.screen.orientation.unlock();
      } catch {
        // Orientation locking is optional and browser-dependent.
      }
      return;
    }

    let usingCustomFullscreen = false;

    try {
      await container.requestFullscreen();
      setCustomFullscreen(false);
      setFullscreen(true);
    } catch {
      if (!isMobile) {
        setError("Fullscreen mode is unavailable in this browser.");
        return;
      }

      // Some mobile browsers do not support fullscreen on a custom player element.
      usingCustomFullscreen = true;
      setCustomFullscreen(true);
      setFullscreen(true);
    }

    if (!isMobile || !isLandscapeVideo) {
      setForceLandscape(false);
      return;
    }

    if (usingCustomFullscreen) {
      setForceLandscape(true);
      return;
    }

    try {
      const orientation = window.screen.orientation;
      if (typeof orientation?.lock !== "function") {
        throw new Error("Screen orientation locking is not supported.");
      }

      await orientation.lock("landscape");
      setForceLandscape(false);
    } catch {
      // Rotate the fullscreen player with CSS when orientation locking is unavailable.
      setForceLandscape(true);
    }
  }

  const progress = duration > 0 ? (currentTime / duration) * 100 : 0;

  return (
    <div className={`video-player${forceLandscape ? " is-landscape-fullscreen" : ""}${customFullscreen ? " is-custom-fullscreen" : ""}`} ref={playerRef}>
      <video
        ref={videoRef}
        className="video-element"
        playsInline
        preload="metadata"
        poster={posterUrl}
        aria-label={title}
        onClick={() => void togglePlayback()}
      />

      {loading && !error ? (
        <div className="video-loading" aria-live="polite">
          <LoaderCircle size={28} className="spin" />
          <span>Preparing stream</span>
        </div>
      ) : null}

      {error ? (
        <div className="video-error" role="alert">
          <span>{error}</span>
          <button type="button" onClick={() => window.location.reload()}>Reload player</button>
        </div>
      ) : null}

      {!playing && !loading && !error ? (
        <button className="video-center-play" type="button" onClick={() => void togglePlayback()} aria-label="Play video">
          <Play size={28} fill="currentColor" />
        </button>
      ) : null}

      <div className="video-control-shade">
        <div className="video-progress-row">
          <span className="video-time">{formatTime(currentTime)}</span>
          <input
            className="video-progress"
            type="range"
            min="0"
            max={duration || 0}
            step="0.1"
            value={Math.min(currentTime, duration || 0)}
            style={{ "--progress": `${progress}%` } as CSSProperties}
            onChange={(event) => {
              const value = Number(event.target.value);
              if (videoRef.current) videoRef.current.currentTime = value;
              setCurrentTime(value);
            }}
            aria-label="Seek video"
          />
          <span className="video-time">{formatTime(duration)}</span>
        </div>

        <div className="video-control-row">
          <div className="video-control-group">
            <button type="button" className="video-control-button" onClick={() => void togglePlayback()} aria-label={playing ? "Pause" : "Play"}>
              {playing ? <Pause size={19} fill="currentColor" /> : <Play size={19} fill="currentColor" />}
            </button>
            <button type="button" className="video-control-button skip-button" onClick={() => seekBy(-10)} aria-label="Back 10 seconds">
              <RotateCcw size={17} /><span>10</span>
            </button>
            <button type="button" className="video-control-button skip-button" onClick={() => seekBy(10)} aria-label="Forward 10 seconds">
              <RotateCw size={17} /><span>10</span>
            </button>
            <button type="button" className="video-control-button" onClick={toggleMute} aria-label={muted || volume === 0 ? "Unmute" : "Mute"}>
              {muted || volume === 0 ? <VolumeX size={18} /> : <Volume2 size={18} />}
            </button>
            <input
              className="video-volume"
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={muted ? 0 : volume}
              onChange={(event) => updateVolume(Number(event.target.value))}
              aria-label="Volume"
            />
          </div>

          <div className="video-control-group">
            <label className="video-speed-label">
              <span className="sr-only">Playback speed</span>
              <select value={speed} onChange={(event) => changeSpeed(event.target.value)} aria-label="Playback speed">
                <option value="0.75">0.75x</option>
                <option value="1">1x</option>
                <option value="1.25">1.25x</option>
                <option value="1.5">1.5x</option>
                <option value="1.75">1.75x</option>
                <option value="2">2x</option>
              </select>
            </label>
            <button type="button" className="video-control-button" onClick={() => void toggleFullscreen()} aria-label={fullscreen ? "Exit fullscreen" : "Enter fullscreen"}>
              {fullscreen ? <Minimize size={18} /> : <Maximize size={18} />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
