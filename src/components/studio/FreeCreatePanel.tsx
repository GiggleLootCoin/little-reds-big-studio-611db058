import { useEffect, useState } from "react";
import {
  Download,
  FileText,
  Film,
  Image as ImageIcon,
  LoaderCircle,
  Mic2,
  Music2,
  Save,
  WandSparkles,
} from "lucide-react";
import { freeFile } from "@/lib/gradio-free";
import { runFreeMedia } from "@/lib/free-generation";
import { hordeText } from "@/lib/ai-horde";
import { runLocalChat } from "@/lib/local-ai";
import { premiumImagePrompt, IMAGE_NEGATIVE_PROMPT } from "@/lib/generation-inputs";
import { Note, Panel, StudioButton } from "./ui";

type Busy = "lyrics" | "song" | "image" | "video" | "clone" | "swap" | null;
const wait = <T,>(promise: Promise<T>, ms: number) => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([
    promise,
    new Promise<T>((_, reject) => {
      timer = setTimeout(
        () => reject(new Error("Buddy's generation service took too long to respond.")),
        ms,
      );
    }),
  ]).finally(() => {
    if (timer) clearTimeout(timer);
  });
};
const messageOf = (error: unknown) =>
  error instanceof Error
    ? error.message
        .replace(/https?:\/\/\S+/g, "")
        .replace(/ZeroGPU[^.]*\.?/gi, "The selected free compute route is temporarily unavailable.")
        .trim()
    : "Buddy did not receive a usable result.";

export function FreeCreatePanel() {
  const [brief, setBrief] = useState("");
  const [lyrics, setLyrics] = useState("");
  const [busy, setBusy] = useState<Busy>(null);
  const [status, setStatus] = useState("Buddy is ready. Real outputs only.");
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [cloneUrl, setCloneUrl] = useState<string | null>(null);
  const [swapUrl, setSwapUrl] = useState<string | null>(null);
  const [videoImage, setVideoImage] = useState<File | null>(null);
  const [referenceVoice, setReferenceVoice] = useState<File | null>(null);
  const [swapSource, setSwapSource] = useState<File | null>(null);
  useEffect(() => {
    setBrief(localStorage.getItem("lrbgs-song-brief") || "");
    setLyrics(localStorage.getItem("lrbgs-lyrics") || "");
  }, []);
  const generateLyrics = async () => {
    setBusy("lyrics");
    setStatus("Buddy is writing original lyrics…");
    try {
      let text = "";
      try {
        const result = await wait(
          runLocalChat([
            {
              role: "system",
              content:
                "Write original, singable lyrics. Do not quote existing lyrics or imitate living artists.",
            },
            {
              role: "user",
              content: `Write original lyrics for ${brief.trim() || "a song about feeling loved"}. Include Verse 1, Pre-Chorus, Chorus, Verse 2, Bridge and Final Chorus.`,
            },
          ]),
          30000,
        );
        text = typeof result === "string" ? result : JSON.stringify(result);
      } catch {
        setStatus("Buddy is switching to another free writing route…");
        text = await wait(
          hordeText(
            `Write original, singable lyrics for ${brief.trim() || "a song about feeling loved"}. Include Verse 1, Pre-Chorus, Chorus, Verse 2, Bridge and Final Chorus. Do not quote existing lyrics.`,
          ),
          120000,
        );
      }
      const clean = text.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
      if (!clean) throw new Error("No lyrics were returned.");
      setLyrics(clean);
      localStorage.setItem("lrbgs-lyrics", clean);
      setStatus("Lyrics are genuinely generated and ready.");
    } catch (error) {
      setStatus(`Lyrics failed: ${messageOf(error)}`);
    } finally {
      setBusy(null);
    }
  };
  const generateSong = async () => {
    setBusy("song");
    setAudioUrl(null);
    setStatus("Buddy is choosing the best available music route and generating a full song…");
    const input = {
      lrc:
        lyrics.trim() ||
        "[verse]\nA brand new song begins tonight\n[chorus]\nWe are alive, we are alright\n[outro]",
      lyrics: lyrics.trim(),
      captions:
        brief.trim() || "polished contemporary pop, warm vocals, piano, bass, drums, uplifting",
      caption:
        brief.trim() || "polished contemporary pop, warm vocals, piano, bass, drums, uplifting",
      current_prompt_type: "text",
      text_prompt:
        brief.trim() || "polished contemporary pop, warm vocals, piano, bass, drums, uplifting",
      sample_query: brief.trim(),
      audio_prompt: null,
      audio_duration: 180,
      duration: 180,
      seed: 42,
      randomize_seed: true,
      steps: 16,
      inference_steps: 16,
      cfg_strength: 1,
      guidance_scale: 1,
      file_type: "wav",
      audio_format: "wav",
      batch_size: 1,
      batch_size_input: 1,
      vocal_language: "en",
      task_type: "text2music",
      use_random_seed: true,
      random_seed_checkbox: true,
      lm_temperature: 0.85,
    };
    try {
      const result = await wait(runFreeMedia("music", input, setStatus), 720000);
      setAudioUrl(result.url);
      setStatus("Real full song generated and ready.");
    } catch (error) {
      setStatus(`Song failed: ${messageOf(error)}`);
    } finally {
      setBusy(null);
    }
  };
  const generateImage = async () => {
    setBusy("image");
    setImageUrl(null);
    setStatus("Buddy is choosing the best available artwork route…");
    try {
      const result = await wait(
        runFreeMedia(
          "image",
          {
            prompt: premiumImagePrompt(brief),
            negative_prompt: IMAGE_NEGATIVE_PROMPT,
            height: 1024,
            width: 1024,
            num_inference_steps: 12,
            steps: 12,
            guidance_scale: 5,
            cfg_strength: 5,
            seed: Math.floor(Math.random() * 2147483647),
            randomize_seed: true,
          },
          setStatus,
        ),
        300000,
      );
      setImageUrl(result.url);
      setStatus("Real artwork generated and ready.");
    } catch (error) {
      setStatus(`Artwork failed: ${messageOf(error)}`);
    } finally {
      setBusy(null);
    }
  };
  const generateVideo = async () => {
    if (!videoImage) {
      setStatus("Add an image first. Buddy uses it as the visual anchor for the shot.");
      return;
    }
    setBusy("video");
    setVideoUrl(null);
    setStatus("Buddy is choosing the best available video route…");
    try {
      const result = await wait(
        runFreeMedia(
          "video",
          {
            input_image: videoImage,
            prompt:
              brief.trim() ||
              "cinematic natural motion, smooth camera movement, coherent subject motion, premium music-video cinematography",
            duration: 3,
            enhance_prompt: true,
            seed: Math.floor(Math.random() * 2147483647),
            randomize_seed: true,
            height: 1024,
            width: 1536,
          },
          setStatus,
        ),
        720000,
      );
      setVideoUrl(result.url);
      setStatus("Real video generated and ready.");
    } catch (error) {
      setStatus(`Video failed: ${messageOf(error)}`);
    } finally {
      setBusy(null);
    }
  };
  const cloneVoice = async () => {
    if (!referenceVoice) {
      setStatus("Choose a reference voice first.");
      return;
    }
    setBusy("clone");
    setCloneUrl(null);
    setStatus("Buddy is choosing the best available voice route…");
    try {
      const result = await wait(
        runFreeMedia(
          "voiceClone",
          {
            ref_audio: referenceVoice,
            ref_text: localStorage.getItem("lrbgs-buddy-voice-ref-text") || "",
            target_text: brief.trim() || "Hello from Little Red's Big Studio.",
            language: "English",
            use_xvector_only: !(localStorage.getItem("lrbgs-buddy-voice-ref-text") || "").trim(),
            model_size: "1.7B",
          },
          setStatus,
        ),
        240000,
      );
      setCloneUrl(result.url);
      setStatus("Real cloned-voice speech generated and ready.");
    } catch (error) {
      setStatus(`Voice clone failed: ${messageOf(error)}`);
    } finally {
      setBusy(null);
    }
  };
  const swapVoice = async () => {
    if (!swapSource || !referenceVoice) {
      setStatus("Choose both the source voice and reference voice first.");
      return;
    }
    setBusy("swap");
    setSwapUrl(null);
    setStatus("Buddy is choosing the best available voice-conversion route…");
    try {
      const result = await wait(
        runFreeMedia(
          "voiceSwap",
          {
            source_audio_path: freeFile(swapSource),
            target_audio_path: freeFile(referenceVoice),
            diffusion_steps: 25,
            length_adjust: 1,
            inference_cfg_rate: 0.7,
            f0_condition: true,
            auto_f0_adjust: true,
            pitch_shift: 0,
            stream_output: false,
          },
          setStatus,
        ),
        720000,
      );
      setSwapUrl(result.url);
      setStatus("Real voice conversion generated and ready.");
    } catch (error) {
      setStatus(`Voice conversion failed: ${messageOf(error)}`);
    } finally {
      setBusy(null);
    }
  };
  const save = () => {
    localStorage.setItem("lrbgs-song-brief", brief);
    localStorage.setItem("lrbgs-lyrics", lyrics);
    setStatus("Project notes saved on this device.");
  };
  const disabled = busy !== null;
  return (
    <Panel
      eyebrow="CREATE"
      title="Make something real"
      icon={<WandSparkles className="size-5" />}
      defaultOpen
    >
      <div className="create-command-surface">
        <div className="create-command-copy">
          <span className="create-command-kicker">THE CREATIVE DESK</span>
          <h3>Tell Buddy what you hear in your head.</h3>
          <p>
            One brief can drive lyrics, a full song, artwork, video and voices. Buddy silently
            chooses the best available engine and only calls something finished when a real media
            artifact comes back.
          </p>
        </div>
        <textarea
          value={brief}
          onChange={(e) => setBrief(e.target.value)}
          rows={5}
          placeholder="A smoky late-night soul track… a cinematic chorus… Buddy in a neon recording room…"
          className="create-brief-input"
        />
      </div>
      <section className="create-workbench">
        <WorkbenchHeader
          icon={<FileText className="size-4" />}
          title="Lyrics"
          detail="Original words, structured for a song"
        />
        <textarea
          value={lyrics}
          onChange={(e) => setLyrics(e.target.value)}
          rows={9}
          placeholder="Your generated lyrics will appear here…"
          className="create-editor"
        />
        <StudioButton variant="ghost" onClick={() => void generateLyrics()} disabled={disabled}>
          <WandSparkles className="size-4" />
          {busy === "lyrics" ? "Writing…" : "Generate lyrics"}
        </StudioButton>
      </section>
      <section className="create-workbench create-workbench-featured">
        <WorkbenchHeader
          icon={<Music2 className="size-4" />}
          title="Music"
          detail="Full-song generation with vocals and backing"
        />
        <StudioButton className="w-full" onClick={() => void generateSong()} disabled={disabled}>
          {busy === "song" ? (
            <LoaderCircle className="size-4 animate-spin" />
          ) : (
            <Music2 className="size-4" />
          )}
          {busy === "song" ? "Generating full song…" : "Generate full song"}
        </StudioButton>
      </section>
      {audioUrl && <MediaResult kind="audio" url={audioUrl} />}
      <div className="create-duo-grid">
        <section className="create-workbench">
          <WorkbenchHeader
            icon={<ImageIcon className="size-4" />}
            title="Artwork"
            detail="Premium cover and visual generation"
          />
          <StudioButton className="w-full" onClick={() => void generateImage()} disabled={disabled}>
            {busy === "image" ? (
              <LoaderCircle className="size-4 animate-spin" />
            ) : (
              <ImageIcon className="size-4" />
            )}
            {busy === "image" ? "Generating…" : "Generate artwork"}
          </StudioButton>
        </section>
        <section className="create-workbench">
          <WorkbenchHeader
            icon={<Film className="size-4" />}
            title="Video"
            detail="Cinematic image-to-video"
          />
          <FilePick label="Visual anchor" accept="image/*" onFile={setVideoImage} />
          <StudioButton
            className="mt-3 w-full"
            onClick={() => void generateVideo()}
            disabled={disabled}
          >
            {busy === "video" ? (
              <LoaderCircle className="size-4 animate-spin" />
            ) : (
              <Film className="size-4" />
            )}
            {busy === "video" ? "Generating…" : "Generate video"}
          </StudioButton>
        </section>
      </div>
      {imageUrl && <MediaResult kind="image" url={imageUrl} />}
      {videoUrl && <MediaResult kind="video" url={videoUrl} />}
      <section className="create-workbench">
        <WorkbenchHeader
          icon={<Mic2 className="size-4" />}
          title="Voice Lab"
          detail="Clone a voice you own, or convert a source performance with permission"
        />
        <div className="grid gap-3 sm:grid-cols-2">
          <FilePick label="Buddy/reference voice" accept="audio/*" onFile={setReferenceVoice} />
          <FilePick
            label="Source performance for conversion"
            accept="audio/*"
            onFile={setSwapSource}
          />
        </div>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <StudioButton variant="ghost" onClick={() => void cloneVoice()} disabled={disabled}>
            {busy === "clone" ? (
              <LoaderCircle className="size-4 animate-spin" />
            ) : (
              <Mic2 className="size-4" />
            )}
            {busy === "clone" ? "Generating…" : "Clone voice"}
          </StudioButton>
          <StudioButton variant="ghost" onClick={() => void swapVoice()} disabled={disabled}>
            {busy === "swap" ? (
              <LoaderCircle className="size-4 animate-spin" />
            ) : (
              <Mic2 className="size-4" />
            )}
            {busy === "swap" ? "Converting…" : "Convert voice"}
          </StudioButton>
        </div>
      </section>
      {cloneUrl && <MediaResult kind="audio" url={cloneUrl} />}
      {swapUrl && <MediaResult kind="audio" url={swapUrl} />}
      <div className="create-status-bar">
        <span className="create-status-dot" data-busy={Boolean(busy)} />
        <p aria-live="polite">{status}</p>
        <StudioButton variant="ghost" onClick={save}>
          <Save className="size-4" />
          Save
        </StudioButton>
      </div>
      <Note>
        Buddy chooses the underlying execution route automatically. Provider names, external model
        pages and API details stay hidden. The Studio never marks a generation complete until a real
        artifact is returned.
      </Note>
    </Panel>
  );
}
function WorkbenchHeader({
  icon,
  title,
  detail,
}: {
  icon: React.ReactNode;
  title: string;
  detail: string;
}) {
  return (
    <div className="mb-3 flex items-start gap-3">
      <span className="create-section-icon">{icon}</span>
      <div>
        <h3 className="font-display font-semibold text-white">{title}</h3>
        <p className="text-xs text-white/45">{detail}</p>
      </div>
    </div>
  );
}
function FilePick({
  label,
  accept,
  onFile,
}: {
  label: string;
  accept: string;
  onFile: (file: File | null) => void;
}) {
  return (
    <label className="create-file-pick">
      <span>{label}</span>
      <input type="file" accept={accept} onChange={(e) => onFile(e.target.files?.[0] ?? null)} />
    </label>
  );
}
function MediaResult({ kind, url }: { kind: "audio" | "image" | "video"; url: string }) {
  return (
    <div className="create-result">
      <div className="create-result-head">
        <span>
          <i /> REAL OUTPUT
        </span>
        <a href={url} target="_blank" rel="noreferrer" download>
          <Download className="size-3.5" />
          Save
        </a>
      </div>
      {kind === "audio" && <audio className="w-full" controls src={url} />}
      {kind === "image" && (
        <img
          className="max-h-[34rem] w-full rounded-xl object-contain"
          src={url}
          alt="Generated artwork"
        />
      )}
      {kind === "video" && <video className="w-full rounded-xl" controls playsInline src={url} />}
    </div>
  );
}
