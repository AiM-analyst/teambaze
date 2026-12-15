"use client";

import { useId, useState } from "react";
import { Images, Upload } from "lucide-react";
import { Button, Modal, TextInput } from "@teambaze/ui";

interface ImageAsset {
  id: string;
  fileName: string;
  url: string;
}

export function WebsiteImagePicker({ clubId, label = "Media library", value, disabled = false, onChange }: {
  clubId: string;
  label?: string;
  value?: string;
  disabled?: boolean;
  onChange?: (url: string) => void;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [assets, setAssets] = useState<ImageAsset[]>([]);
  const endpoint = `/api/clubs/${clubId}/media?scope=website`;

  async function openLibrary() {
    setOpen(true);
    setBusy(true);
    setError("");
    try {
      const response = await fetch(endpoint);
      if (!response.ok) throw new Error("Could not load the club’s images.");
      setAssets((await response.json()).assets);
    } catch {
      setError("Could not load the club’s images. Close the library and try again.");
    } finally {
      setBusy(false);
    }
  }

  async function upload(file: File) {
    setBusy(true);
    setError("");
    try {
      const form = new FormData();
      form.set("file", file);
      form.set("purpose", "cover");
      const response = await fetch(endpoint, { method: "POST", body: form });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message ?? "Could not upload this image.");
      setAssets((current) => [result.asset, ...current]);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not upload this image.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="tb-site-media">
      {onChange && (
        <TextInput label={label + " URL"} id={id} value={value ?? ""} disabled={disabled}
          placeholder="https://…" onChange={(event) => onChange(event.currentTarget.value)} />
      )}
      {!disabled && (
        <Button type="button" variant="secondary" disabled={busy} onClick={openLibrary}>
          <Images size={16} aria-hidden /> Media library
        </Button>
      )}
      <Modal open={open} onClose={() => setOpen(false)} title="Club media library">
        <div className="tb-site-media__toolbar">
          <label htmlFor={id + "-upload"}><Upload size={16} aria-hidden /> Upload image</label>
          <input type="file" id={id + "-upload"} disabled={busy}
            accept="image/png,image/jpeg,image/webp" onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = "";
              if (file) void upload(file);
            }} />
          <p>PNG, JPEG or WebP · up to 5 MB. Uploaded images are suitable for public club pages.</p>
        </div>
        <div role="status">{busy ? "Working…" : ""}</div>
        {error && <p role="alert">{error}</p>}
        {!busy && !error && assets.length === 0 && <p>No images yet. Upload your first club photo.</p>}
        <div className="tb-site-media__grid">
          {assets.map((asset) => (
            <div key={asset.id} className="tb-site-media__tile">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={asset.url} alt="" loading="lazy" />
              <span>{asset.fileName}</span>
              {onChange && <button type="button" disabled={busy || disabled} onClick={() => {
                onChange(asset.url);
                setOpen(false);
              }} aria-label={`Use ${asset.fileName}`}>Use image</button>}
            </div>
          ))}
        </div>
      </Modal>
    </div>
  );
}
