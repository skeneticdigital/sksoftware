import React, { useEffect, useRef, useState } from 'react';
import { Clock, CheckCircle2, PlayCircle, X, Gauge } from 'lucide-react';
import api from '../../api/client';
import { EmployeeShell } from './EmployeeShell';
import { StatusBadge } from '../../components/StatusBadge';

declare global {
  interface Window {
    YT?: any;
    onYouTubeIframeAPIReady?: () => void;
  }
}

function extractYouTubeId(url?: string | null): string | null {
  if (!url) return null;
  const m = url.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/);
  return m ? m[1] : null;
}

export const EmployeeVideos: React.FC = () => {
  const [data, setData] = useState<any>({
    videos: [],
    watchedMinutes: 0,
    totalMinutes: 0,
    completedCount: 0,
    totalVideos: 0,
  });
  const [activeVideo, setActiveVideo] = useState<any>(null);
  const [speed, setSpeed] = useState<number>(1);
  const [liveSec, setLiveSec] = useState<number>(0);

  const ytPlayerRef = useRef<any>(null);
  const htmlVideoRef = useRef<HTMLVideoElement | null>(null);
  const syncTimerRef = useRef<any>(null);
  const lastSavedRef = useRef<number>(0);

  const loadVideos = async () => {
    const res = await api.get('/videos/my-videos');
    setData(res.data);
  };

  useEffect(() => {
    loadVideos();
  }, []);

  const syncProgress = async (videoId: number, seconds: number, ended = false) => {
    const sec = Math.floor(seconds);
    if (!ended && Math.abs(sec - lastSavedRef.current) < 4) return;
    lastSavedRef.current = sec;
    try {
      await api.put(`/videos/my-videos/${videoId}/progress`, { watched_seconds: sec, ended });
      if (ended) loadVideos();
    } catch {
      // ignore background sync errors
    }
  };

  const applySpeed = (rate: number) => {
    setSpeed(rate);
    if (ytPlayerRef.current?.setPlaybackRate) {
      ytPlayerRef.current.setPlaybackRate(rate);
    }
    if (htmlVideoRef.current) {
      htmlVideoRef.current.playbackRate = rate;
    }
  };

  const closePlayer = async () => {
    if (syncTimerRef.current) clearInterval(syncTimerRef.current);
    if (activeVideo) {
      await syncProgress(activeVideo.id, liveSec, false);
    }
    if (ytPlayerRef.current?.destroy) {
      ytPlayerRef.current.destroy();
      ytPlayerRef.current = null;
    }
    setActiveVideo(null);
    loadVideos();
  };

  // Initialize YouTube IFrame Player when an active YouTube video is opened
  useEffect(() => {
    if (!activeVideo) return;
    setSpeed(1);
    setLiveSec(Number(activeVideo.watched_seconds || 0));
    lastSavedRef.current = Number(activeVideo.watched_seconds || 0);

    const ytId = extractYouTubeId(activeVideo.video_url);
    if (!ytId) return;

    const initYT = () => {
      if (!document.getElementById('yt-player-container')) return;
      ytPlayerRef.current = new window.YT.Player('yt-player-container', {
        videoId: ytId,
        playerVars: {
          autoplay: 1,
          rel: 0,
          modestbranding: 1,
          start: Math.floor(Number(activeVideo.watched_seconds || 0)),
        },
        events: {
          onReady: (e: any) => {
            e.target.setPlaybackRate(1);
          },
          onStateChange: (e: any) => {
            // 1 = PLAYING, 2 = PAUSED, 0 = ENDED
            if (e.data === 0) {
              const dur = e.target.getDuration?.() || activeVideo.duration_minutes * 60;
              setLiveSec(Math.floor(dur));
              syncProgress(activeVideo.id, dur, true);
            } else if (e.data === 2) {
              const cur = e.target.getCurrentTime?.() || 0;
              setLiveSec(Math.floor(cur));
              syncProgress(activeVideo.id, cur, false);
            }
          },
        },
      });

      syncTimerRef.current = setInterval(() => {
        if (ytPlayerRef.current?.getCurrentTime) {
          const cur = Math.floor(ytPlayerRef.current.getCurrentTime());
          setLiveSec(cur);
          syncProgress(activeVideo.id, cur, false);
        }
      }, 5000);
    };

    if (window.YT && window.YT.Player) {
      initYT();
    } else {
      window.onYouTubeIframeAPIReady = initYT;
      if (!document.getElementById('yt-iframe-api-script')) {
        const tag = document.createElement('script');
        tag.id = 'yt-iframe-api-script';
        tag.src = 'https://www.youtube.com/iframe_api';
        document.body.appendChild(tag);
      }
    }

    return () => {
      if (syncTimerRef.current) clearInterval(syncTimerRef.current);
      if (ytPlayerRef.current?.destroy) {
        ytPlayerRef.current.destroy();
        ytPlayerRef.current = null;
      }
    };
  }, [activeVideo]);

  const pct = data.totalMinutes > 0 ? Math.round((data.watchedMinutes / data.totalMinutes) * 100) : 0;

  return (
    <EmployeeShell title="Videos">
      {/* Automatic Watch-Time Counter Banner */}
      <div className="card p-5 mb-6 bg-gradient-to-r from-indigo-600 via-violet-600 to-orange-500 text-white border-0">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-xs uppercase tracking-wider text-white/80 font-semibold">Automatic Watch-Time Progress</div>
            <div className="text-3xl font-bold mt-1 flex items-center gap-2.5">
              <Clock className="w-7 h-7" />
              <span>
                {data.watchedMinutes} / {data.totalMinutes} minutes
              </span>
            </div>
            <div className="text-xs text-white/90 mt-1">
              {data.completedCount} of {data.totalVideos} videos completed ({pct}%) · Status updates automatically as you watch
            </div>
          </div>

          <div className="w-full sm:w-64">
            <div className="h-3 bg-white/25 rounded-full overflow-hidden">
              <div className="h-full bg-white rounded-full transition-all duration-300" style={{ width: `${pct}%` }} />
            </div>
          </div>
        </div>
      </div>

      {/* Video List (No manual status editing — watch in-app!) */}
      <div className="space-y-3">
        {data.videos.length === 0 ? (
          <div className="card p-10 text-center text-slate-400">No videos available yet.</div>
        ) : (
          data.videos.map((v: any) => {
            const isDone = v.status === 'completed';
            const watchedMins = Math.min(v.duration_minutes, Math.floor(Number(v.watched_seconds || 0) / 60));
            return (
              <div
                key={v.id}
                className={`card p-4 flex flex-wrap items-center justify-between gap-4 transition ${
                  isDone ? 'border-emerald-200 bg-emerald-50/30' : ''
                }`}
              >
                <div className="flex-1 min-w-[240px]">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-sm text-slate-900">{v.title}</span>
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-indigo-50 text-indigo-700">
                      {v.category}
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-orange-50 text-orange-700">
                      {watchedMins} / {v.duration_minutes} mins
                    </span>
                  </div>
                  {v.description && <p className="text-xs text-slate-500 mt-1">{v.description}</p>}
                </div>

                <div className="flex items-center gap-3">
                  <StatusBadge value={v.status} />
                  {v.video_url ? (
                    <button
                      onClick={() => setActiveVideo(v)}
                      className="btn-primary text-xs py-2 px-3.5"
                    >
                      <PlayCircle className="w-4 h-4" /> {isDone ? 'Rewatch' : 'Watch Now'}
                    </button>
                  ) : (
                    <span className="text-xs text-slate-400">No video link</span>
                  )}
                  {isDone && <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Built-in In-App Video Player Modal */}
      {activeVideo && (
        <div className="fixed inset-0 bg-black/80 z-50 flex items-center justify-center p-4 sm:p-6">
          <div className="bg-slate-900 text-white rounded-2xl max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden shadow-2xl border border-slate-700">
            <div className="px-5 py-3 border-b border-slate-800 flex items-center justify-between shrink-0">
              <div className="min-w-0 pr-3">
                <h2 className="font-bold text-sm sm:text-base truncate">{activeVideo.title}</h2>
                <div className="text-xs text-slate-400">
                  Watched: {Math.floor(liveSec / 60)}m {liveSec % 60}s / {activeVideo.duration_minutes}m · Progress auto-saves
                </div>
              </div>
              <button onClick={closePlayer} className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-300 shrink-0">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="w-full h-[58vh] max-h-[440px] bg-black shrink-0">
              {extractYouTubeId(activeVideo.video_url) ? (
                <div id="yt-player-container" className="w-full h-full" />
              ) : (
                <video
                  ref={htmlVideoRef}
                  src={activeVideo.video_url}
                  controls
                  autoPlay
                  className="w-full h-full object-contain"
                  onTimeUpdate={(e) => {
                    const cur = Math.floor(e.currentTarget.currentTime);
                    setLiveSec(cur);
                    syncProgress(activeVideo.id, cur, false);
                  }}
                  onEnded={(e) => {
                    const dur = Math.floor(e.currentTarget.duration || activeVideo.duration_minutes * 60);
                    setLiveSec(dur);
                    syncProgress(activeVideo.id, dur, true);
                  }}
                />
              )}
            </div>

            {/* Playback Speed Controls */}
            <div className="px-5 py-3 bg-slate-900 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2 text-xs">
                <Gauge className="w-4 h-4 text-orange-400" />
                <span className="text-slate-300 font-medium">Playback Speed:</span>
                {[1, 1.5, 2].map((rate) => (
                  <button
                    key={rate}
                    type="button"
                    onClick={() => applySpeed(rate)}
                    className={`px-3 py-1 rounded-full font-bold transition ${
                      speed === rate
                        ? 'bg-orange-500 text-white'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {rate}x
                  </button>
                ))}
              </div>
              <button onClick={closePlayer} className="px-4 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold">
                Save & Close
              </button>
            </div>
          </div>
        </div>
      )}
    </EmployeeShell>
  );
};
