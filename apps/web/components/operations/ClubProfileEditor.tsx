"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Alert, Button, Select, TextInput } from "@teambaze/ui";
import { COUNTRY_OPTIONS, citiesForCountry, dialCodeForCountry, normalisePhoneForCountry, regionsForCountry } from "../../lib/regions";
import { apiFetch } from "../../lib/member-api";

type Profile = { name: string; contactEmail: string; contactPhone: string; websiteUrl: string; address: string; city: string; state: string; country: string; homeVenueName?: string };

export function ClubProfileEditor({ clubId, profile }: { clubId: string; profile: Profile }) {
  const [values, setValues] = useState(profile);
  const [saved, setSaved] = useState(profile);
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<"saved" | "error" | null>(null);
  const [stateMode, setStateMode] = useState(() => regionsForCountry(profile.country).some((item) => item.value === profile.state) ? profile.state : profile.state ? "OTHER" : "");
  const [cityMode, setCityMode] = useState(() => citiesForCountry(profile.country).some((item) => item.value === profile.city) ? profile.city : profile.city ? "OTHER" : "");
  const router = useRouter();
  const fields = [
    { key: "name", label: "Official name", type: "text", max: 200 },
    { key: "contactEmail", label: "Contact email", type: "email", max: 255 },
    { key: "contactPhone", label: "Contact phone", type: "tel", max: 32 },
  ] as const;
  const stateOptions = regionsForCountry(values.country);
  const cityOptions = citiesForCountry(values.country);
  const changed = fields.some(({ key }) => values[key] !== saved[key]) || values.websiteUrl !== saved.websiteUrl || values.address !== saved.address || values.country !== saved.country || values.city !== saved.city || values.state !== saved.state || values.homeVenueName !== saved.homeVenueName;

  async function save(event: FormEvent) {
    event.preventDefault();
    if (pending || !changed) return;
    setPending(true);
    setResult(null);
    const nextValues = { ...values, contactPhone: normalisePhoneForCountry(values.contactPhone, values.country) };
    const patch = Object.fromEntries([
      ...fields.filter(({ key }) => nextValues[key] !== saved[key]).map(({ key }) => [key, nextValues[key].trim() || null]),
      ...(nextValues.websiteUrl !== saved.websiteUrl ? [["websiteUrl", nextValues.websiteUrl.trim() || null]] : []),
      ...(nextValues.address !== saved.address ? [["address", nextValues.address.trim() || null]] : []),
      ...(nextValues.city !== saved.city ? [["city", nextValues.city.trim() || null]] : []),
      ...(nextValues.state !== saved.state ? [["state", nextValues.state.trim() || null]] : []),
      ...(nextValues.country !== saved.country ? [["country", nextValues.country || null]] : []),
    ]);
    const response = await apiFetch<{ profile: Partial<Profile> }>(`/api/clubs/${clubId}`, { method: "PATCH", body: JSON.stringify(patch) });
    setPending(false);
    if (!response.ok) {
      setResult("error");
      return;
    }
    if (nextValues.homeVenueName !== saved.homeVenueName) {
      const venueResponse = await apiFetch(`/api/clubs/${clubId}/venues`, { method: "PATCH", body: JSON.stringify({ name: nextValues.homeVenueName, address: nextValues.address }) });
      if (!venueResponse.ok) { setPending(false); setResult("error"); return; }
    }
    const updated = { ...nextValues };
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
          label={label} type={type} maxLength={max} required={key === "name" || key === "contactEmail" || key === "contactPhone"} value={values[key]}
          disabled={pending} placeholder={key === "contactPhone" && dialCodeForCountry(values.country) ? `${dialCodeForCountry(values.country)} 20 0000 0000` : undefined}
          hint={key === "contactPhone" && dialCodeForCountry(values.country) ? `Use the ${dialCodeForCountry(values.country)} country code.` : undefined}
          onBlur={key === "contactPhone" ? () => setValues((previous) => ({ ...previous, contactPhone: normalisePhoneForCountry(previous.contactPhone, previous.country) })) : undefined}
          onChange={(event) => {
            setValues({ ...values, [key]: event.target.value });
            setResult(null);
          }} />)}
        <Select label="Country / region" id="club-profile-country" value={values.country} required options={[{ value: "", label: "Choose a country or region" }, ...COUNTRY_OPTIONS.map((country) => ({ ...country }))]} onChange={(event) => {
          setValues({ ...values, country: event.target.value, state: "", city: "", contactPhone: normalisePhoneForCountry(values.contactPhone, event.target.value) });
          setStateMode("");
          setCityMode("");
          setResult(null);
        }} />
        <Select label="Region / state" id="club-profile-state" value={stateMode} required options={[{ value: "", label: values.country ? "Choose a state or region" : "Choose a country first" }, ...stateOptions, { value: "OTHER", label: "Other / not listed" }]} onChange={(event) => {
          const value = event.target.value;
          setStateMode(value);
          setValues({ ...values, state: value === "OTHER" ? "" : value });
          setResult(null);
        }} />
        {stateMode === "OTHER" && <TextInput label="Region / state name" id="club-profile-state-other" value={values.state} required onChange={(event) => { setValues({ ...values, state: event.target.value }); setResult(null); }} />}
        <Select label="City" id="club-profile-city" value={cityMode} required options={[{ value: "", label: values.country ? "Choose a city" : "Choose a country first" }, ...cityOptions, { value: "OTHER", label: "Other / not listed" }]} onChange={(event) => {
          const value = event.target.value;
          setCityMode(value);
          setValues({ ...values, city: value === "OTHER" ? "" : value });
          setResult(null);
        }} />
        {cityMode === "OTHER" && <TextInput label="City name" id="club-profile-city-other" value={values.city} required onChange={(event) => { setValues({ ...values, city: event.target.value }); setResult(null); }} />}
        <TextInput label="Street / ground address" id="club-profile-address" value={values.address} required placeholder="Street address or ground address" onChange={(event) => { setValues({ ...values, address: event.target.value }); setResult(null); }} />
        <TextInput label="Home venue" id="club-profile-home-venue" value={values.homeVenueName ?? ""} required placeholder="e.g. Westland Cricket Ground" onChange={(event) => { setValues({ ...values, homeVenueName: event.target.value }); setResult(null); }} />
        <TextInput label="Public website URL" id="club-profile-websiteUrl" type="url" maxLength={2048} value={values.websiteUrl} disabled={pending} onChange={(event) => { setValues({ ...values, websiteUrl: event.target.value }); setResult(null); }} />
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
