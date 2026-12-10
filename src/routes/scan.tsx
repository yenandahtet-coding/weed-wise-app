import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useRef, useState, useEffect, useCallback } from "react";
import {
  Camera,
  Upload,
  ImagePlus,
  X,
  RefreshCw,
  Sparkles,
  Loader2,
  Info,
  StopCircle,
  AlertTriangle,
} from "lucide-react";
import { toast } from "sonner";
import { RequireAuth } from "@/components/RequireAuth";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useI18n } from "@/lib/i18n";
import {
  setCurrentDetection,
  type BoundingBox,
  type DetectionRecord,
  type GeminiWeedData,
} from "@/data/mock";
import { Progress } from "@/components/ui/progress";
import { auth } from "@/firebase/firebaseConfig";

export const Route = createFileRoute("/scan")({
  head: () => ({
    meta: [
      { title: "Scan Weeds — AgriScan AI" },
      { name: "description", content: "Capture or upload a photo to detect weeds using AI." },
    ],
  }),
  component: () => (
    <RequireAuth>
      <ScanPage />
    </RequireAuth>
  ),
});

const RAW_API_URL =
  import.meta.env.VITE_API_URL ||
  (import.meta.env.PROD ? "https://weed-wise-app-production.up.railway.app" : "");
const API_BASE_URL = RAW_API_URL.trim()
  .replace(/\/+$/, "")
  .replace(/\/api$/i, "");
const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB
const LIVE_POLL_COOLDOWN_MS = 2000;

interface DetectApiResponse {
  filename: string;
  has_weeds?: boolean;
  detected_weeds: number;
  severity_level: "Low" | "Medium" | "High";
  confidence: number;
  coverage_pct?: number;
  boxes: BoundingBox[];
  gemini_data: GeminiWeedData | null;
  scientific_name?: string;
  active_ingredient?: string;
  identification_source?: string;
}

function formatLocalDate(d: Date): string {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function formatLocalTime(d: Date): string {
  const hh = String(d.getHours()).padStart(2, "0");
  const mi = String(d.getMinutes()).padStart(2, "0");
  return `${hh}:${mi}`;
}

async function buildAuthHeaders(): Promise<Record<string, string>> {
  const currentUser = auth.currentUser;
  if (!currentUser) return {};
  try {
    const token = await currentUser.getIdToken();
    return { Authorization: `Bearer ${token}` };
  } catch {
    return {};
  }
}

function buildRecordFromApi(
  data: DetectApiResponse,
  imageDataUrl: string,
  gpsCoords: { lat: number; lng: number; name: string },
  lang: "en" | "my",
): DetectionRecord {
  const boxes = data.boxes || [];
  const hasWeeds = data.has_weeds ?? data.detected_weeds > 0;
  const detectedName = !hasWeeds
    ? lang === "my"
      ? "ပေါင်းပင် မတွေ့ရှိပါ"
      : "No Weeds Detected"
    : data.gemini_data?.name ||
      boxes[0]?.class_name ||
      (lang === "my" ? "ပေါင်းပင်" : "Detected Weed");

  const weedSlug =
    data.gemini_data?.id ||
    (data.scientific_name || detectedName)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") ||
    "weed";

  const now = new Date();
  const computedCoverage =
    typeof data.coverage_pct === "number"
      ? data.coverage_pct
      : hasWeeds
        ? Math.min(100, Math.max(1, data.detected_weeds * 2))
        : 0;

  return {
    id: `rec_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    date: formatLocalDate(now),
    time: formatLocalTime(now),
    createdAtIso: now.toISOString(),
    location: { name: gpsCoords.name, lat: gpsCoords.lat, lng: gpsCoords.lng },
    image: imageDataUrl,
    weedId: hasWeeds ? weedSlug : "none",
    weedName: detectedName,
    scientificName: hasWeeds ? data.scientific_name || data.gemini_data?.scientific || "" : "",
    activeIngredient: hasWeeds
      ? data.active_ingredient || data.gemini_data?.herbicide?.activeIngredient || ""
      : "",
    density: hasWeeds ? data.severity_level : "Low",
    confidence: hasWeeds ? data.confidence : 0,
    detectedCount: data.detected_weeds,
    hasWeeds,
    coverage: computedCoverage,
    fieldArea: 2,
    areaUnit: "Acre",
    boundingBoxes: boxes,
    identificationSource: data.identification_source,
    geminiData: hasWeeds ? data.gemini_data : null,
  };
}

function ScanPage() {
  const { t, lang } = useI18n();
  const navigate = useNavigate();
  const fileRef = useRef<HTMLInputElement>(null);
  const camRef = useRef<HTMLInputElement>(null);
  const previewUrlRef = useRef<string | null>(null);

  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [base64Img, setBase64Img] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [step, setStep] = useState(0);

  // Real GPS coordinates from the browser
  const [gpsCoords, setGpsCoords] = useState<{ lat: number; lng: number; name: string }>({
    lat: 0,
    lng: 0,
    name: "Location unavailable",
  });

  useEffect(() => {
    if (typeof navigator === "undefined" || !navigator.geolocation) return;
    let cancelled = false;
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        if (cancelled) return;
        const { latitude: lat, longitude: lng } = pos.coords;
        let name = `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
        try {
          const res = await fetch(
            `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&format=json`,
            { headers: { "Accept-Language": "en" } },
          );
          if (res.ok) {
            const json = await res.json();
            name =
              json.address?.city ||
              json.address?.town ||
              json.address?.village ||
              json.address?.county ||
              name;
          }
        } catch {
          // Keep coordinate fallback
        }
        if (!cancelled) setGpsCoords({ lat, lng, name });
      },
      () => {
        // Permission denied — keep defaults
      },
      { enableHighAccuracy: true, timeout: 8000 },
    );
    return () => {
      cancelled = true;
    };
  }, []);

  // Revoke object URL on unmount
  useEffect(() => {
    return () => {
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
        previewUrlRef.current = null;
      }
    };
  }, []);

  // Live Mode states
  const [isLiveMode, setIsLiveMode] = useState(false);
  const [liveStream, setLiveStream] = useState<MediaStream | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const liveActiveRef = useRef(false);
  const liveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const liveAbortRef = useRef<AbortController | null>(null);
  const [liveBase64, setLiveBase64] = useState<string | null>(null);
  const [liveWeedCount, setLiveWeedCount] = useState<number | null>(null);
  const [liveError, setLiveError] = useState<string | null>(null);

  const handleFile = (f: File) => {
    if (!f.type.startsWith("image/")) {
      toast.error("Please select a valid image file (JPG, PNG, WEBP).");
      return;
    }
    if (f.size > MAX_FILE_SIZE_BYTES) {
      toast.error("Image is too large. Maximum allowed size is 10 MB.");
      return;
    }

    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
    }
    const url = URL.createObjectURL(f);
    previewUrlRef.current = url;
    setFile(f);
    setPreview(url);
    setBase64Img(null);

    // Compress image for display/storage preview
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      const scale = Math.min(1, 800 / img.width);
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        setBase64Img(canvas.toDataURL("image/jpeg", 0.82));
      }
    };
    img.src = url;
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const f = e.dataTransfer.files?.[0];
    if (f) handleFile(f);
  };

  const clear = () => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    setFile(null);
    setPreview(null);
    setBase64Img(null);
    if (fileRef.current) fileRef.current.value = "";
    if (camRef.current) camRef.current.value = "";
  };

  const stopCamera = useCallback(() => {
    liveActiveRef.current = false;
    if (liveTimerRef.current) {
      clearTimeout(liveTimerRef.current);
      liveTimerRef.current = null;
    }
    if (liveAbortRef.current) {
      liveAbortRef.current.abort();
      liveAbortRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setLiveStream(null);
    setIsLiveMode(false);
    setLiveWeedCount(null);
    setLiveError(null);
  }, []);

  // Reliably attach MediaStream after <video> mounts (prevents black-screen race condition)
  useEffect(() => {
    if (!isLiveMode || !liveStream || !videoRef.current) return;
    const video = videoRef.current;
    video.srcObject = liveStream;
    video.play().catch(() => {
      // Autoplay handled by muted + playsInline; ignore play interruption
    });
  }, [isLiveMode, liveStream]);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  /**
   * Maps normalized box percentages onto the actual rendered content rectangle of an
   * `object-contain` video element (accounting for letterboxing/pillarboxing).
   */
  const drawLiveBoxes = useCallback((boxes: BoundingBox[]) => {
    const canvas = canvasRef.current;
    const video = videoRef.current;
    if (!canvas || !video || video.videoWidth === 0 || video.videoHeight === 0) return;

    const elemW = video.clientWidth;
    const elemH = video.clientHeight;
    canvas.width = elemW;
    canvas.height = elemH;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, elemW, elemH);

    const videoRatio = video.videoWidth / video.videoHeight;
    const elemRatio = elemW / elemH;

    let renderW = elemW;
    let renderH = elemH;
    let offsetX = 0;
    let offsetY = 0;

    if (videoRatio > elemRatio) {
      renderH = elemW / videoRatio;
      offsetY = (elemH - renderH) / 2;
    } else {
      renderW = elemH * videoRatio;
      offsetX = (elemW - renderW) / 2;
    }

    boxes.forEach((b) => {
      const x = offsetX + (b.x / 100) * renderW;
      const y = offsetY + (b.y / 100) * renderH;
      const w = (b.w / 100) * renderW;
      const h = (b.h / 100) * renderH;

      ctx.strokeStyle = "#10b981";
      ctx.lineWidth = 3;
      ctx.strokeRect(x, y, w, h);

      ctx.font = "600 13px sans-serif";
      const text = `${b.class_name} · ${b.confidence}%`;
      const textWidth = ctx.measureText(text).width;
      const labelY = Math.max(20, y);

      ctx.fillStyle = "#10b981";
      ctx.fillRect(x, labelY - 20, textWidth + 10, 20);

      ctx.fillStyle = "white";
      ctx.fillText(text, x + 5, labelY - 5);
    });
  }, []);

  const captureVideoFrame = (): Promise<{ blob: Blob; dataUrl: string } | null> => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0 || video.videoHeight === 0) return Promise.resolve(null);

    const scale = Math.min(1, 800 / video.videoWidth);
    const sendCanvas = document.createElement("canvas");
    sendCanvas.width = Math.round(video.videoWidth * scale);
    sendCanvas.height = Math.round(video.videoHeight * scale);
    const sendCtx = sendCanvas.getContext("2d");
    if (!sendCtx) return Promise.resolve(null);
    sendCtx.drawImage(video, 0, 0, sendCanvas.width, sendCanvas.height);

    const dataUrl = sendCanvas.toDataURL("image/jpeg", 0.82);
    return new Promise((resolve) => {
      sendCanvas.toBlob(
        (blob) => {
          if (!blob) resolve(null);
          else resolve({ blob, dataUrl });
        },
        "image/jpeg",
        0.82,
      );
    });
  };

  const clearLiveCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
  }, []);

  const runLivePollCycle = useCallback(async () => {
    if (!liveActiveRef.current) return;

    let nextDelayMs = LIVE_POLL_COOLDOWN_MS;
    const frame = await captureVideoFrame();
    if (frame && liveActiveRef.current) {
      setLiveBase64(frame.dataUrl);
      const formData = new FormData();
      formData.append("file", frame.blob, "live.jpg");

      const controller = new AbortController();
      liveAbortRef.current = controller;

      try {
        const headers = await buildAuthHeaders();
        // Use skip_llm=true on preview frames so we only run fast object detection and do NOT burn Gemini quota
        const apiRes = await fetch(`${API_BASE_URL}/api/detect?lang=${lang}&skip_llm=true`, {
          method: "POST",
          headers,
          body: formData,
          signal: controller.signal,
        });
        if (!liveActiveRef.current) return;

        if (apiRes.ok) {
          const data: DetectApiResponse = await apiRes.json();
          setLiveError(null);
          setLiveWeedCount(data.detected_weeds);
          drawLiveBoxes(data.boxes || []);
        } else {
          clearLiveCanvas();
          if (apiRes.status === 429) {
            const retrySec = Number(apiRes.headers.get("Retry-After")) || 5;
            nextDelayMs = Math.max(LIVE_POLL_COOLDOWN_MS, retrySec * 1000);
            setLiveError(`Rate limit reached — retrying in ${retrySec}s...`);
          } else if (apiRes.status === 401) {
            setLiveError("Session expired — please sign in again (401).");
          } else if (apiRes.status === 502 || apiRes.status === 503) {
            setLiveError(`AI server unavailable (${apiRes.status}).`);
          } else {
            setLiveError(`Live detection error (${apiRes.status}).`);
          }
        }
      } catch (e) {
        if ((e as Error)?.name !== "AbortError" && liveActiveRef.current) {
          console.error("Live detection error", e);
          clearLiveCanvas();
          setLiveError("Cannot reach AI backend — check connection.");
          nextDelayMs = 3500;
        }
      }
    }

    // Schedule next poll ONLY after the current request finishes (no overlapping flood)
    if (liveActiveRef.current) {
      liveTimerRef.current = setTimeout(runLivePollCycle, nextDelayMs);
    }
  }, [clearLiveCanvas, drawLiveBoxes, lang]);

  const startCamera = async () => {
    const isSecure = typeof window === "undefined" ? true : window.isSecureContext;
    const hasMediaDevices =
      typeof navigator !== "undefined" && Boolean(navigator.mediaDevices?.getUserMedia);

    // Fallback to native device camera input when opened over non-HTTPS LAN IP (e.g. http://192.168.x.x)
    if (!hasMediaDevices || !isSecure) {
      if (camRef.current) {
        toast.info("Live camera requires HTTPS — opening native camera capture instead.");
        camRef.current.value = "";
        camRef.current.click();
      } else {
        toast.error("Live camera requires HTTPS or localhost.");
      }
      return;
    }

    setLiveError(null);
    setLiveWeedCount(null);
    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" } },
        });
      } catch {
        stream = await navigator.mediaDevices.getUserMedia({ video: true });
      }

      streamRef.current = stream;
      liveActiveRef.current = true;
      setLiveStream(stream);
      setIsLiveMode(true);

      liveTimerRef.current = setTimeout(runLivePollCycle, 800);
    } catch (err) {
      console.error(err);
      setIsLiveMode(false);
      setLiveStream(null);
      if (camRef.current) {
        toast.error("Live camera blocked — opening native photo capture instead.");
        camRef.current.value = "";
        camRef.current.click();
      } else {
        toast.error("Failed to open camera. Please check camera permissions.");
      }
    }
  };

  const captureLiveAndAnalyze = async () => {
    const frame = await captureVideoFrame();
    const capturedDataUrl = frame?.dataUrl || liveBase64;
    if (!frame || !capturedDataUrl) {
      toast.error("Camera frame is not ready yet. Please wait a moment.");
      return;
    }

    stopCamera();
    setProcessing(true);
    setStep(0);

    try {
      const formData = new FormData();
      formData.append("file", frame.blob, "capture.jpg");
      setStep(1);

      const headers = await buildAuthHeaders();
      setStep(2);

      // Full analysis including Gemini species ID & herbicide recommendation
      const response = await fetch(`${API_BASE_URL}/api/detect?lang=${lang}`, {
        method: "POST",
        headers,
        body: formData,
      });

      if (!response.ok) {
        const errBody = await response.json().catch(() => null);
        throw new Error(errBody?.detail || `Analysis failed (${response.status})`);
      }

      setStep(3);
      const data: DetectApiResponse = await response.json();
      setStep(4);

      const rec = buildRecordFromApi(data, capturedDataUrl, gpsCoords, lang);
      if (!setCurrentDetection(rec)) {
        toast.warning("Session storage is full; please save your record promptly.");
      }
      navigate({ to: "/detection-result" });
    } catch (error) {
      console.error(error);
      toast.error(
        (error as Error)?.message ||
          "Failed to connect to the AI model. If the server is waking up, please retry in a few seconds.",
      );
      setProcessing(false);
      setStep(0);
    }
  };

  const steps = [
    t("uploadingImage"),
    t("processingImage"),
    t("detectingWeeds"),
    t("analyzingDensity"),
    t("generatingRec"),
  ];

  const analyze = async () => {
    if (!preview || !file) return;
    setProcessing(true);
    setStep(0);

    // Ensure compressed base64 is ready
    let finalBase64 = base64Img;
    if (!finalBase64) {
      finalBase64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = (e) => {
          const img = new Image();
          img.onload = () => {
            const canvas = document.createElement("canvas");
            const scale = Math.min(1, 800 / img.width);
            canvas.width = Math.round(img.width * scale);
            canvas.height = Math.round(img.height * scale);
            const ctx = canvas.getContext("2d");
            if (ctx) ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            resolve(canvas.toDataURL("image/jpeg", 0.82));
          };
          img.onerror = () => reject(new Error("Could not decode selected image."));
          img.src = e.target?.result as string;
        };
        reader.onerror = () => reject(new Error("Could not read selected file."));
        reader.readAsDataURL(file);
      });
      setBase64Img(finalBase64);
    }

    try {
      setStep(1);
      const formData = new FormData();
      formData.append("file", file);

      const headers = await buildAuthHeaders();
      setStep(2);

      const response = await fetch(`${API_BASE_URL}/api/detect?lang=${lang}`, {
        method: "POST",
        headers,
        body: formData,
      });

      if (!response.ok) {
        const errBody = await response.json().catch(() => null);
        throw new Error(errBody?.detail || `Failed to analyze image (${response.status}).`);
      }

      setStep(3);
      const data: DetectApiResponse = await response.json();
      setStep(4);

      const rec = buildRecordFromApi(data, finalBase64, gpsCoords, lang);
      if (!setCurrentDetection(rec)) {
        toast.warning("Session storage is full; please save your record promptly.");
      }
      navigate({ to: "/detection-result" });
    } catch (error) {
      console.error(error);
      toast.error(
        (error as Error)?.message ||
          "Failed to connect to the AI model. If the backend is waking up, please wait 10-20 seconds and try again.",
      );
      setProcessing(false);
      setStep(0);
    }
  };

  if (processing) {
    return (
      <div className="mx-auto flex min-h-[70vh] max-w-lg items-center">
        <Card className="w-full space-y-6 p-8 text-center">
          <div className="relative mx-auto grid h-24 w-24 place-items-center rounded-full bg-gradient-primary shadow-glow">
            <div className="absolute inset-0 animate-ping rounded-full bg-primary/40" />
            <Sparkles className="relative h-10 w-10 text-primary-foreground" />
          </div>
          <div>
            <h2 className="text-xl font-bold">{t("processing")}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{steps[step]}...</p>
          </div>
          <Progress value={((step + 1) / steps.length) * 100} className="h-2" />
          <div className="space-y-2 text-left">
            {steps.map((s, i) => (
              <div key={s} className="flex items-center gap-2 text-sm">
                {i < step ? (
                  <div className="grid h-5 w-5 place-items-center rounded-full bg-success text-success-foreground">
                    ✓
                  </div>
                ) : i === step ? (
                  <Loader2 className="h-5 w-5 animate-spin text-primary" />
                ) : (
                  <div className="h-5 w-5 rounded-full border-2 border-muted" />
                )}
                <span className={i <= step ? "font-medium" : "text-muted-foreground"}>{s}</span>
              </div>
            ))}
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      {/* Keep hidden file inputs mounted in all states so Retake always works */}
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const picked = e.target.files?.[0];
          if (picked) handleFile(picked);
        }}
      />
      <input
        ref={camRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          const picked = e.target.files?.[0];
          if (picked) handleFile(picked);
        }}
      />

      <Card className="p-6">
        <div className="mb-4 flex items-start gap-3 rounded-xl bg-accent/50 p-3 text-sm">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
          <p>{t("scanTip")}</p>
        </div>

        {isLiveMode ? (
          <div className="space-y-4">
            <div className="relative flex justify-center overflow-hidden rounded-2xl bg-black">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="max-h-[60vh] w-full object-contain"
              />
              <canvas
                ref={canvasRef}
                className="pointer-events-none absolute left-0 top-0 h-full w-full"
              />
              {liveError ? (
                <div className="pointer-events-none absolute left-3 top-3 flex items-center gap-1.5 rounded-lg bg-destructive/90 px-3 py-1 text-xs font-medium text-destructive-foreground shadow backdrop-blur">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  <span>{liveError}</span>
                </div>
              ) : liveWeedCount !== null ? (
                <div className="pointer-events-none absolute left-3 top-3 rounded-lg bg-black/70 px-3 py-1 text-xs font-medium text-white backdrop-blur">
                  {liveWeedCount > 0
                    ? `${liveWeedCount} weed(s) spotted`
                    : "Scanning — no weeds yet"}
                </div>
              ) : (
                <div className="pointer-events-none absolute left-3 top-3 rounded-lg bg-black/60 px-3 py-1 text-xs font-medium text-white backdrop-blur">
                  Initializing live AI scan...
                </div>
              )}
              <Button
                size="icon"
                variant="secondary"
                className="absolute right-2 top-2 rounded-full shadow-soft"
                onClick={stopCamera}
                aria-label="Close camera"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
            <div className="flex justify-center gap-3">
              <Button size="lg" variant="outline" onClick={stopCamera}>
                <StopCircle className="mr-2 h-5 w-5" />
                Cancel
              </Button>
              <Button
                size="lg"
                onClick={captureLiveAndAnalyze}
                className="bg-gradient-primary shadow-elegant"
              >
                <Camera className="mr-2 h-5 w-5" />
                Capture &amp; Analyze
              </Button>
            </div>
          </div>
        ) : !preview ? (
          <>
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={onDrop}
              onClick={() => fileRef.current?.click()}
              className={`grid cursor-pointer place-items-center rounded-2xl border-2 border-dashed p-12 text-center transition-all ${
                dragOver
                  ? "border-primary bg-primary/5"
                  : "border-border hover:border-primary/50 hover:bg-accent/30"
              }`}
            >
              <div className="grid h-16 w-16 place-items-center rounded-2xl bg-gradient-primary text-primary-foreground shadow-glow">
                <ImagePlus className="h-8 w-8" />
              </div>
              <p className="mt-4 font-medium">{t("dragDrop")}</p>
              <p className="mt-1 text-xs text-muted-foreground">JPG, PNG, WEBP · Up to 10MB</p>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <Button size="lg" variant="outline" onClick={startCamera} className="h-14">
                <Camera className="mr-2 h-5 w-5" />
                {t("openCamera")}
              </Button>
              <Button
                size="lg"
                onClick={() => fileRef.current?.click()}
                className="h-14 bg-gradient-primary shadow-elegant"
              >
                <Upload className="mr-2 h-5 w-5" />
                {t("uploadImage")}
              </Button>
            </div>
          </>
        ) : (
          <>
            <div className="flex justify-center">
              <div className="relative overflow-hidden rounded-2xl border shadow-sm">
                <img
                  src={preview}
                  alt="preview"
                  className="max-h-[420px] max-w-full object-contain"
                />
                <Button
                  size="icon"
                  variant="secondary"
                  className="absolute right-2 top-2 rounded-full shadow-soft"
                  onClick={clear}
                  aria-label="Remove image"
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0 text-sm">
                <div className="truncate font-medium">{file?.name || "Captured image"}</div>
                <div className="text-xs text-muted-foreground">
                  {file ? `${(file.size / 1024).toFixed(0)} KB` : ""}
                </div>
              </div>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  onClick={() => {
                    if (fileRef.current) {
                      fileRef.current.value = "";
                      fileRef.current.click();
                    }
                  }}
                >
                  <RefreshCw className="mr-2 h-4 w-4" />
                  {t("retake")}
                </Button>
                <Button onClick={analyze} className="bg-gradient-primary shadow-elegant">
                  <Sparkles className="mr-2 h-4 w-4" />
                  {t("analyze")}
                </Button>
              </div>
            </div>
          </>
        )}
      </Card>
    </div>
  );
}
