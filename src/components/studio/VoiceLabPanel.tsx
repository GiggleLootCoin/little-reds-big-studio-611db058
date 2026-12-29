import { useEffect, useState } from "react";
import { LoaderCircle, Mic2, Play, Save, Sparkles } from "lucide-react";
import { FREE_SPACE_IDS, runGradio } from "@/lib/gradio-free";
import { freeArtifactUrl } from "@/lib/free-artifact";
import { lastSuccessfulFreeSpace } from "@/lib/free-artifact-route";
import { Note, Panel, StudioButton } from "./ui";

const VOICES = [
  ["Ryan", "English • Ryan"],
  ["Aiden", "English • Aiden"],
  ["Dylan", "English • Dylan"],
  ["Eric", "English • Eric"],
  ["Serena", "English • Serena"],
  ["Sohee", "Korean/English • Sohee"],
  ["Vivian", "English • Vivian"],
  ["Ono_anna", "Japanese • Ono Anna"],
  ["Uncle_fu", "Chinese • Uncle Fu"],
] as const;
type VoiceId = (typeof VOICES)[number][0];
const VOICE_DB = "lrbgs-buddy-voice";
const VOICE_STORE = "references";
async function storeReference(file: File) {
  await new Promise<void>((resolve, reject) => {
    const request = indexedDB.open(VOICE_DB, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(VOICE_STORE);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      const tx = db.transaction(VOICE_STORE, "readwrite");
      tx.objectStore(VOICE_STORE).put(file, "buddy-reference");
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error);
      };
    };
  });
}
export async function loadStoredBuddyVoice(): Promise<Blob | null> {
  if (typeof indexedDB === "undefined") return null;
  return new Promise((resolve) => {
    const request = indexedDB.open(VOICE_DB, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(VOICE_STORE);
    request.onerror = () => resolve(null);
    request.onsuccess = () => {
      const db = request.result;
      const tx = db.transaction(VOICE_STORE, "readonly");
      const get = tx.objectStore(VOICE_STORE).get("buddy-reference");
      get.onsuccess = () => {
        db.close();
        resolve(get.result instanceof Blob ? get.result : null);
      };
      get.onerror = () => {
        db.close();
        resolve(null);
      };
    };
  });
}
export function VoiceLabPanel() {
  const [voice, setVoice] = useState<VoiceId>(VOICES[0][0]);
  const [text, setText] = useState(
    "Hello. I'm Buddy, and I'm ready to make something brilliant with you.",
  );
  const [reference, setReference] = useState<File | null>(null);
  const [referenceText, setReferenceText] = useState("");
  const [savedVoiceAvailable, setSavedVoiceAvailable] = useState(false);
  useEffect(() => {
    setReferenceText(localStorage.getItem("lrbgs-buddy-voice-ref-text") || "");
    void loadStoredBuddyVoice().then((stored) => {
      setSavedVoiceAvailable(Boolean(stored));
      if (stored && !localStorage.getItem("lrbgs-buddy-voice-mode")) localStorage.setItem("lrbgs-buddy-voice-mode", "clone");
    }).catch(() => setSavedVoiceAvailable(false));
  }, []);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("Choose a voice or upload a voice sample.");
  const preview = async () => {
    setBusy(true);
    setAudioUrl(null);
    setStatus("Connecting directly to Qwen3-TTS…");
    try {
      const result = await runGradio(
        FREE_SPACE_IDS.voicePreset,
        "/generate_custom_voice",
        {
          text,
          language: "English",
          speaker: voice,
          instruct:
            "Natural, warm conversational delivery with realistic pauses, varied pacing and gentle breaths.",
          model_size: "1.7B",
        },
        setStatus,
      );
      const space = lastSuccessfulFreeSpace("voicePreset", "Qwen/Qwen3-TTS");
      const url = freeArtifactUrl(result, space);
      if (!url) throw new Error("The live voice engine returned no playable audio.");
      setAudioUrl(url);
      localStorage.setItem("lrbgs-buddy-voice-preset", voice);
      localStorage.setItem("lrbgs-buddy-voice-mode", "preset");
      setStatus(
        "Natural voice preview ready. Buddy will use this voice for live replies on this device.",
      );
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Voice generation failed.");
    } finally {
      setBusy(false);
    }
  };
  const clone = async () => {
    if (!reference) {
      setStatus("Upload a voice sample first.");
      return;
    }
    setBusy(true);
    setAudioUrl(null);
    setStatus("Creating a real voice-clone preview…");
    try {
      await storeReference(reference);
      localStorage.setItem("lrbgs-buddy-voice-language", "English");
      const result = await runGradio(
        FREE_SPACE_IDS.voiceClone,
        "/generate_voice_clone",
        {
          ref_audio: reference,
          ref_text: referenceText.trim(),
          target_text: text,
          language: "English",
          use_xvector_only: !referenceText.trim(),
          model_size: "1.7B",
        },
        setStatus,
      );
      const space = lastSuccessfulFreeSpace("voiceClone", "Qwen/Qwen3-TTS");
      const url = freeArtifactUrl(result, space);
      if (!url) throw new Error("The live cloning engine returned no playable audio.");
      setAudioUrl(url);
      localStorage.setItem("lrbgs-buddy-voice-mode", "clone");
      setStatus(
        "Voice clone ready. Buddy will use your permitted voice reference for live replies on this device.",
      );
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Voice cloning failed.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Panel eyebrow="VOICE LAB" title="Buddy's voice" icon={<Mic2 className="size-5" />} defaultOpen>
      <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
        <label className="rounded-xl border border-border bg-background/30 p-3 text-xs">
          <span className="font-semibold">Natural voice</span>
          <select
            value={voice}
            onChange={(e) => setVoice(e.target.value as VoiceId)}
            className="mt-2 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
          >
            {VOICES.map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <StudioButton onClick={() => void preview()} disabled={busy}>
          {busy ? <LoaderCircle className="size-4 animate-spin" /> : <Play className="size-4" />}{" "}
          Preview
        </StudioButton>
      </div>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={3}
        className="w-full rounded-xl border border-border bg-background/60 p-3 text-sm"
        placeholder="What should Buddy say?"
      />
      <label className="block rounded-xl border border-border bg-background/30 p-3 text-xs text-muted-foreground">
        <span className="font-semibold text-foreground">Sample transcript (optional, improves cloning)</span>
        <textarea value={referenceText} onChange={(event) => { setReferenceText(event.target.value); localStorage.setItem("lrbgs-buddy-voice-ref-text", event.target.value); }} rows={2} className="mt-2 w-full rounded-lg border border-border bg-background p-2 text-sm" placeholder="Type the exact words spoken in your sample, if known." />
      </label>
      <label className="block rounded-xl border border-dashed border-border bg-background/30 p-3 text-xs text-muted-foreground">
        <span className="font-semibold text-foreground">
          Clone a voice you own or have permission to use
        </span>
        <input
          className="mt-2 block w-full text-xs"
          type="file"
          accept="audio/*"
          onChange={(e) => {
            const file = e.target.files?.[0] ?? null;
            setReference(file);
            if (file) {
              setSavedVoiceAvailable(true);
              void storeReference(file).catch(() => undefined);
            }
          }}
        />
      </label>
      {savedVoiceAvailable && (
        <StudioButton variant="ghost" onClick={() => { localStorage.setItem("lrbgs-buddy-voice-mode", "clone"); setStatus("Your saved creator voice is selected as Buddy’s default voice."); }}>
          <Mic2 className="size-4" /> Use my saved creator voice
        </StudioButton>
      )}
      <StudioButton variant="ghost" onClick={() => void clone()} disabled={busy || !reference}>
        {busy ? <LoaderCircle className="size-4 animate-spin" /> : <Sparkles className="size-4" />}{" "}
        Create clone preview
      </StudioButton>
      {audioUrl && (
        <div className="rounded-xl border border-primary/25 bg-primary/5 p-3">
          <audio controls className="w-full" src={audioUrl} />
          <a className="mt-2 inline-flex text-xs text-primary" href={audioUrl} download>
            <Save className="mr-1 size-3.5" /> Save voice preview
          </a>
        </div>
      )}
      <p className="text-xs text-muted-foreground" aria-live="polite">
        {status}
      </p>
      <Note>
        Buddy keeps your reference voice in private browser storage on this device. The selected free public
        engine receives the sample only for that generation request. Only use voice material you own
        or are authorized to submit.
      </Note>
    </Panel>
  );
}
