"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Alert, Button, Select, TextInput } from "@teambaze/ui";
import { COUNTRY_OPTIONS } from "../../lib/regions";
import { apiFetch } from "../../lib/member-api";

type Profile = { name: string; contactEmail: string; contactPhone: string; websiteUrl: string; address: string; city: string; state: string; country: string };

export function ClubProfileEditor({ clubId, profile }: { clubId: string; profile: Profile }) {
  const [values, setValues] = useState(profile);
  const [saved, setSaved] = useState(profile);
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<"saved" | "error" | null>(null);
  const router = useRouter();
  const fields = [
    { key: "name", label: "Official name", type: "text", max: 200 },
    { key: "contactEmail", label: "Contact email", type: "email", max: 255 },
    { key: "contactPhone", label: "Contact phone", type: "tel", max: 32 },
    { key: "websiteUrl", label: "Public website URL", type: "url", max: 2048 },
    { key: "address", label: "Address", type: "text", max: 500 },
    { key: "city", label: "City", type: "text", max: 120 },
    { key: "state", label: "Region / state", type: "text", max: 120 },
  ] as const;
  const changed = fields.some(({ key }) => values[key] !== saved[key]) || values.country !== saved.country;

  async function save(event: FormEvent) {
    event.preventDefault();
    if (pending || !changed) return;
    setPending(true);
    setResult(null);
    const patch = Object.fromEntries([
      ...fields.filter(({ key }) => values[key] !== saved[key]).map(({ key }) => [key, values[key].trim() || null]),
      ...(values.country !== saved.country ? [["country", values.country || null]] : []),
    ]);
    const response = await apiFetch<{ profile: Partial<Profile> }>(`/api/clubs/${clubId}`, { method: "PATCH", body: JSON.stringify(patch) });
    setPending(false);
    if (!response.ok) {
      setResult("error");
      return;
    }
    const updated = { ...values };
    for (const { key } of fields) updated[key] = response.data.profile[key] ?? "";
    setValues(updated);
    setSaved(updated);
    setResult("saved");
    router.refresh();
  }

  return (
    <form className="tb-club__form" onSubmit={save}>
      <div className="tb-club__grid">
        {fields.map(({ key, label, type, max }) => <TextInput key={key} id={`club-profile-${key}`}
          label={label} type={type} maxLength={max} required={key === "name"} value={values[key]}
          disabled={pending} onChange={(event) => {
            setValues({ ...values, [key]: event.target.value });
            setResult(null);
          }} />)}
        <Select label="Country / region" id="club-profile-country" value={values.country} options={[{ value: "", label: "Choose a country or region" }, ...COUNTRY_OPTIONS.map((country) => ({ ...country }))]} onChange={(event) => { setValues({ ...values, country: event.target.value }); setResult(null); }} />
      </div>
      {result === "saved" && <Alert tone="success" title="Club profile saved" />}
      {result === "error" && <Alert tone="warning" title="Could not save the club profile">Check the name and contact details and try again.</Alert>}
      <div className="tb-operations-tabs">
        <Button type="submit" disabled={!changed || !values.name.trim()} loading={pending}>Save club profile</Button>
        {changed && <Button type="button" variant="secondary" disabled={pending} onClick={() => { setValues(saved); setResult(null); }}>Discard changes</Button>}
      </div>
    </form>
  );
}
