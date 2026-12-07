import QRCode from "qrcode";

/**
 * QR rendering for MFA enrollment (server-only).
 *
 * The payload is the `otpauth://` URI, which contains the TOTP secret. Rules:
 * - it is returned as a PNG data URL for the enrollment response only;
 * - it is never logged, never cached, never written to the database;
 * - a rendering failure must degrade to manual entry, never fail enrollment.
 */
export interface QrResult {
  dataUrl: string | null;
  error: "invalid_uri" | "qr_failed" | null;
}

/** Brand-consistent, high-contrast code; 240px scans well on phones. */
const QR_OPTIONS = {
  errorCorrectionLevel: "M" as const,
  margin: 1,
  width: 240,
  color: { dark: "#0B1220", light: "#FFFFFF" },
};

export async function enrollmentQr(otpauthUri: string): Promise<QrResult> {
  if (typeof otpauthUri !== "string" || !otpauthUri.startsWith("otpauth://totp/")) {
    return { dataUrl: null, error: "invalid_uri" };
  }
  try {
    const dataUrl = await QRCode.toDataURL(otpauthUri, QR_OPTIONS);
    // A data URL of a valid PNG never carries the raw URI; assert anyway so a
    // library change cannot silently leak the secret into the response.
    if (!dataUrl.startsWith("data:image/png;base64,") || dataUrl.includes("otpauth")) {
      return { dataUrl: null, error: "qr_failed" };
    }
    return { dataUrl, error: null };
  } catch {
    // Never rethrow: manual entry is always available.
    return { dataUrl: null, error: "qr_failed" };
  }
}
