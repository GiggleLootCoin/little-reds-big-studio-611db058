import { useEffect, useRef, useState } from "react";
import { Clapperboard, Download, Film, LoaderCircle, Scissors, SlidersHorizontal, UploadCloud } from "lucide-react";
import { Chip, Note, Panel, Readout, StudioButton, StudioSlider } from "./ui";
import { setStudio, useStudio } from "@/lib/studio-store";
import { FREE_RUNNERS } from "@/lib/free-runners";
import { processQRangeAudio } from "@/lib/audio-mix";
import { FREE_SPACE_IDS, runGradioAll } from "@/lib/gradio-free";
import { freeArtifactUrl } from "@/lib/free-artifact";
import { lastSuccessfulFreeSpace } from "@/lib/free-artifact-route";

const runner = (id: string) => FREE_RUNNERS.find((r) => r.id === id);

export function QRangePanel() {
  const studio = useStudio();
  const q = studio.qrange;
  const [saved, setSaved] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [processedUrl, setProcessedUrl] = useState<string | null>(null);
  const [status, setStatus] = useState("");
  useEffect(() => () => { if (processedUrl) URL.revokeObjectURL(processedUrl); }, [processedUrl]);
  const update = (patch: Partial<typeof q>) => setStudio({ qrange: { ...q, ...patch } });
  const process = async () => {
    if (!studio.audioUrl) {
      setStatus("Upload an audio track in the Local Files panel first.");
      return;
    }
    setProcessing(true);
    setStatus("Rendering the QRange mastering chain in your browser…");
    try {
      const wav = await processQRangeAudio(studio.audioUrl, q);
      const nextUrl = URL.createObjectURL(wav);
      setProcessedUrl((previous) => {
        if (previous) URL.revokeObjectURL(previous);
        return nextUrl;
      });
      setStatus("QRange render complete. Your processed WAV is ready.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "QRange could not process this audio.");
    } finally {
      setProcessing(false);
    }
  };
  return (
    <Panel
      eyebrow="Mix core"
      title="Red's QRange"
      icon={<SlidersHorizontal className="size-5" />}
      defaultOpen
    >
      <p className="text-sm text-muted-foreground">
        Real in-browser audio processing: tonal shaping, bus compression and output limiting. Upload a track in Local Files, adjust the chain and render a WAV.
      </p>
      <StudioSlider label="Q range" value={q.range} onChange={(v) => update({ range: v })} />
      <StudioSlider
        label="Harmonic warmth"
        value={q.warmth}
        onChange={(v) => update({ warmth: v })}
      />
      <StudioSlider label="Bus glue" value={q.glue} onChange={(v) => update({ glue: v })} />
      <StudioSlider
        label="True-peak ceiling"
        value={q.ceiling}
        min={-3}
        max={0}
        step={0.1}
        unit=" dB"
        onChange={(v) => update({ ceiling: v })}
      />
      <div className="flex flex-wrap gap-2">
        <Chip>Local settings</Chip>
        <Chip>Session-safe</Chip>
        <Chip>No API</Chip>
      </div>
      <StudioButton
        className="w-full"
        onClick={() => {
          setStudio({ qrange: { ...q } });
          setSaved(true);
          window.setTimeout(() => setSaved(false), 1600);
        }}
      >
        {saved ? "Saved locally ✔" : "Save QRange settings"}
      </StudioButton>
      <StudioButton className="w-full" onClick={() => void process()} disabled={processing || !studio.audioUrl}>
        {processing ? <LoaderCircle className="size-4 animate-spin" /> : <SlidersHorizontal className="size-4" />}
        {processing ? "Processing audio…" : "Process uploaded track"}
      </StudioButton>
      {processedUrl && (
        <div className="space-y-2 rounded-xl border border-primary/25 bg-primary/5 p-3">
          <audio controls src={processedUrl} className="w-full" />
          <a href={processedUrl} download="reds-qrange-master.wav" className="inline-flex items-center gap-2 text-xs font-semibold text-primary">
            <Download className="size-4" /> Download processed WAV
          </a>
        </div>
      )}
      {status && <p className="text-xs text-muted-foreground" role="status">{status}</p>}
    </Panel>
  );
}

export function UploadPanel() {
  const studio = useStudio();
  const [files, setFiles] = useState<Array<{ name: string; url: string; kind: "audio" | "image" }>>(
    [],
  );
  const inputRef = useRef<HTMLInputElement>(null);
  const add = (list: FileList | null) => {
    if (!list) return;
    for (const file of Array.from(list)) {
      const kind = file.type.startsWith("audio") ? "audio" : "image";
      const url = URL.createObjectURL(file);
      setFiles((current) => [...current, { name: file.name, url, kind }]);
      if (kind === "audio")
        setStudio({ audioUrl: url, audioName: file.name, audioPath: `local:${file.name}` });
      else setStudio({ referenceUrl: url, referencePath: `local:${file.name}` });
    }
  };
  useEffect(() => () => files.forEach((f) => URL.revokeObjectURL(f.url)), [files]);
  return (
    <Panel
      eyebrow="Local files"
      title="Audio, Voice & File Uploads"
      icon={<UploadCloud className="size-5" />}
    >
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        className="w-full rounded-2xl border-2 border-dashed border-border bg-background/40 p-7 text-center transition-colors hover:border-primary hover:bg-primary/5"
      >
        <UploadCloud className="mx-auto mb-2 size-8 text-primary" />
        <p className="font-display text-sm">Choose audio or reference imagery</p>
        <p className="mt-1 text-xs text-muted-foreground">
          Files are available for this browser session. The project remembers filenames, not
          temporary object URLs.
        </p>
        <input
          ref={inputRef}
          hidden
          type="file"
          multiple
          accept="audio/*,image/*"
          onChange={(e) => add(e.target.files)}
        />
      </button>
      {files.length > 0 && (
        <div className="space-y-2">
          {files.map((file) => (
            <div
              key={`${file.name}-${file.url}`}
              className="rounded-xl border border-border bg-background/50 p-3"
            >
              {file.kind === "audio" ? (
                <audio controls src={file.url} className="w-full" />
              ) : (
                <img
                  src={file.url}
                  alt={file.name}
                  className="max-h-48 w-full rounded-lg object-contain"
                />
              )}
              <p className="mt-2 text-xs text-muted-foreground">{file.name}</p>
            </div>
          ))}
        </div>
      )}
      <div className="grid grid-cols-3 gap-2">
        <Readout label="Storage" value="Browser" />
        <Readout label="API key" value="None" />
        <Readout label="Account" value="None" />
      </div>
    </Panel>
  );
}

export function LabPanel() {
  const studio = useStudio();
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("Upload a track to separate its vocal and instrumental stems.");
  const [stems, setStems] = useState<Array<{ name: string; url: string }>>([]);
  const separate = async () => {
    if (!studio.audioUrl) {
      setStatus("Upload an audio track in the Local Files panel first.");
      return;
    }
    setBusy(true);
    setStems([]);
    setStatus("Buddy is connecting to a live free stem-separation engine…");
    try {
      const response = await fetch(studio.audioUrl);
      if (!response.ok) throw new Error("The uploaded track could not be read.");
      const audio = await response.blob();
      const result = await runGradioAll(FREE_SPACE_IDS.vocalSeparation, "", { audio }, setStatus);
      const space = lastSuccessfulFreeSpace("vocalSeparation", "nakas/demucs_playground");
      const urls = result.map((item) => freeArtifactUrl(item, space)).filter((url): url is string => Boolean(url));
      const unique = [...new Set(urls)];
      if (unique.length < 2) throw new Error("The separator did not return at least two usable audio stems.");
      const names = unique.length >= 4 ? ["Vocals", "Drums", "Bass", "Other"] : ["Vocals", "Instrumental"];
      setStems(unique.map((url, index) => ({ name: names[index] ?? `Stem ${index + 1}`, url })));
      setStatus("Separation complete. Your real audio stems are ready.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Stem separation failed.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Panel eyebrow="Audio lab" title="Red'sLab Stem Studio" icon={<Scissors className="size-5" />}>
      <p className="text-sm text-muted-foreground">
        Separate an uploaded song into real vocal and backing tracks using a live free engine. Results appear here; no external tab is required.
      </p>
      {studio.audioUrl ? <audio controls src={studio.audioUrl} className="w-full" /> : <Note>Upload a track above first.</Note>}
      <StudioButton className="w-full" onClick={() => void separate()} disabled={busy || !studio.audioUrl}>
        {busy ? <LoaderCircle className="size-4 animate-spin" /> : <Scissors className="size-4" />}
        {busy ? "Separating stems…" : "Separate vocals and instrumental"}
      </StudioButton>
      {stems.map((stem) => (
        <div key={stem.url} className="rounded-xl border border-border bg-background/40 p-3">
          <p className="mb-2 font-display text-sm">{stem.name}</p>
          <audio controls src={stem.url} className="w-full" />
          <a href={stem.url} download className="mt-2 inline-flex items-center gap-2 text-xs font-semibold text-primary">
            <Download className="size-3.5" /> Download {stem.name.toLowerCase()}
          </a>
        </div>
      ))}
      <p className="text-xs text-muted-foreground" role="status">{status}</p>
    </Panel>
  );
}

export function StoryboardPanel() {
  const studio = useStudio();
  const [direction, setDirection] = useState("");
  const [scenes, setScenes] = useState(10);
  const [result, setResult] = useState("");
  const build = () => {
    const base = (
      direction ||
      studio.direction ||
      "cinematic performance with evolving visual motifs"
    ).trim();
    const text = Array.from(
      { length: scenes },
      (_, i) =>
        `### Scene ${i + 1}\n**Time:** ${i * 10}s\n**Shot:** ${i % 2 ? "moving medium shot" : "wide establishing shot"}\n**Action:** ${base}\n**Lighting:** cinematic crimson highlights\n**Video prompt:** ${base}; coherent continuity; polished music-video cinematography.`,
    ).join("\n\n");
    setResult(text);
    setStudio({ storyboard: text, direction: base });
  };
  return (
    <Panel
      eyebrow="Video prep"
      title="Automated Storyboarding"
      icon={<Clapperboard className="size-5" />}
    >
      <p className="text-sm text-muted-foreground">
        Build a complete shot list locally, then use it with a free/open video engine.
      </p>
      <input
        value={studio.title}
        onChange={(e) => setStudio({ title: e.target.value })}
        placeholder="Track title"
        className="w-full rounded-xl border border-border bg-background/60 px-3 py-2.5 text-sm"
      />
      <textarea
        value={direction || studio.direction}
        onChange={(e) => setDirection(e.target.value)}
        rows={4}
        placeholder="Visual direction..."
        className="w-full rounded-xl border border-border bg-background/60 p-3 text-sm"
      />
      <StudioSlider label="Scenes" value={scenes} min={3} max={24} onChange={setScenes} />
      <StudioButton className="w-full" onClick={build}>
        Build storyboard locally
      </StudioButton>
      {result && (
        <pre className="max-h-96 overflow-auto whitespace-pre-wrap rounded-xl border border-border bg-background/50 p-3 text-xs">
          {result}
        </pre>
      )}
    </Panel>
  );
}

export function VideoPanel() {
  const studio = useStudio();
  const ltx = runner("hf-ltx-23");
  const prompt = studio.storyboard || studio.direction || "Create a cinematic music-video sequence";
  const open = async () => {
    try {
      await navigator.clipboard.writeText(prompt);
    } catch {
      /* optional */
    }
    if (ltx) window.open(ltx.url, "_blank", "noopener,noreferrer");
  };
  return (
    <Panel eyebrow="Video" title="Free Video Generation" icon={<Film className="size-5" />}>
      <p className="text-sm text-muted-foreground">
        Your phone prepares the prompt; LTX 2.3 performs the heavy generation on free public GPU
        capacity. The Studio's main Create panel can run the live endpoint directly.
      </p>
      <Note>
        <Readout label="Engine" value={ltx?.name ?? "LTX 2.3"} />
        <Readout label="Cost" value="Free public route" />
        <Readout label="API key" value="None" />
      </Note>
      <textarea
        value={prompt}
        readOnly
        rows={8}
        className="w-full rounded-xl border border-border bg-background/60 p-3 text-xs"
      />
      <StudioButton className="w-full" onClick={() => void open()} disabled={!ltx}>
        Copy prompt & open free video engine
      </StudioButton>
    </Panel>
  );
}
