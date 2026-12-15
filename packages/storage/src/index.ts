/**
 * Server-only R2-compatible object storage.
 *
 * No SDK dependency: Cloudflare R2 is S3-compatible, so this implements the
 * small subset of AWS Signature V4 needed for PUT and DELETE via fetch.
 * LocalDiskStorage exists only for non-production development/tests and
 * persists files across restarts. MemoryStorage is for automated tests.
 */
import { createHash, createHmac } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";

export interface StoredObject {
  objectKey: string;
  url: string;
}

export interface StorageAdapter {
  readonly provider: string;
  put(objectKey: string, body: Uint8Array, contentType: string): Promise<StoredObject>;
  delete(objectKey: string): Promise<void>;
  get(objectKey: string): Promise<{ body: Uint8Array; contentType: string } | null>;
}

export interface R2Config {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
  publicBaseUrl: string;
}

export function getR2Config(): R2Config | null {
  const accountId = process.env.R2_ACCOUNT_ID;
  const accessKeyId = process.env.R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
  const bucket = process.env.R2_BUCKET;
  const publicBaseUrl = process.env.R2_PUBLIC_BASE_URL;
  if (!accountId || !accessKeyId || !secretAccessKey || !bucket || !publicBaseUrl) return null;
  return { accountId, accessKeyId, secretAccessKey, bucket, publicBaseUrl: publicBaseUrl.replace(/\/$/, "") };
}

const sha = (value: string | Uint8Array): string => createHash("sha256").update(value as never).digest("hex");
const hmac = (key: Uint8Array | string, value: string): Uint8Array =>
  createHmac("sha256", key as never).update(value).digest();

function sigV4(config: R2Config, method: "PUT" | "DELETE" | "GET", objectKey: string, contentType = "", payload: Uint8Array = new Uint8Array()) {
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);
  const host = `${config.accountId}.r2.cloudflarestorage.com`;
  const canonicalUri = `/${config.bucket}/${objectKey.split("/").map(encodeURIComponent).join("/")}`;
  const signedHeaders = "content-type;host;x-amz-content-sha256;x-amz-date";
  const payloadHash = method === "PUT" ? sha(new Uint8Array(payload)) : sha("");
  const canonicalHeaders = `content-type:${contentType}\nhost:${host}\nx-amz-content-sha256:${payloadHash}\nx-amz-date:${amzDate}\n`;
  const canonicalRequest = [method, canonicalUri, "", canonicalHeaders, signedHeaders, payloadHash].join("\n");
  const scope = `${dateStamp}/auto/s3/aws4_request`;
  const stringToSign = ["AWS4-HMAC-SHA256", amzDate, scope, sha(canonicalRequest)].join("\n");
  const kDate = hmac(`AWS4${config.secretAccessKey}`, dateStamp);
  const kRegion = hmac(kDate, "auto");
  const kService = hmac(kRegion, "s3");
  const signingKey = hmac(kService, "aws4_request");
  const signature = createHmac("sha256", signingKey).update(stringToSign).digest("hex");
  return {
    url: `https://${host}${canonicalUri}`,
    headers: {
      "Content-Type": contentType,
      "x-amz-content-sha256": payloadHash,
      "x-amz-date": amzDate,
      Authorization: `AWS4-HMAC-SHA256 Credential=${config.accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
    },
  };
}

export class R2Storage implements StorageAdapter {
  readonly provider = "r2";
  constructor(private readonly config: R2Config) {}

  async put(objectKey: string, body: Uint8Array, contentType: string): Promise<StoredObject> {
    const { url, headers } = sigV4(this.config, "PUT", objectKey, contentType, body);
    const res = await fetch(url, { method: "PUT", headers, body: new Blob([body as BlobPart], { type: contentType }) });
    if (!res.ok) throw new Error(`R2 upload failed (${res.status})`);
    return { objectKey, url: `${this.config.publicBaseUrl}/${objectKey}` };
  }

  async delete(objectKey: string): Promise<void> {
    const { url, headers } = sigV4(this.config, "DELETE", objectKey);
    const res = await fetch(url, { method: "DELETE", headers });
    if (!res.ok && res.status !== 404) throw new Error(`R2 delete failed (${res.status})`);
  }

  async get(objectKey: string): Promise<{ body: Uint8Array; contentType: string } | null> {
    const res = await fetch(`${this.config.publicBaseUrl}/${objectKey}`);
    if (!res.ok) return null;
    return { body: new Uint8Array(await res.arrayBuffer()), contentType: res.headers.get("content-type") ?? "application/octet-stream" };
  }
}

export class LocalDiskStorage implements StorageAdapter {
  readonly provider = "local";
  constructor(private readonly root: string, private readonly baseUrl: string) {}

  private target(objectKey: string): string {
    const safe = path.normalize(objectKey).replace(/^(\.\.(\/|\\|$))+/, "");
    return path.join(this.root, safe);
  }

  async put(objectKey: string, body: Uint8Array, contentType: string): Promise<StoredObject> {
    const target = this.target(objectKey);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, body);
    await writeFile(`${target}.content-type`, contentType);
    return { objectKey, url: `${this.baseUrl}/${objectKey}` };
  }

  async delete(objectKey: string): Promise<void> {
    await rm(this.target(objectKey), { force: true });
    await rm(`${this.target(objectKey)}.content-type`, { force: true });
  }

  async get(objectKey: string): Promise<{ body: Uint8Array; contentType: string } | null> {
    try {
      const body = await readFile(this.target(objectKey));
      const contentType = await readFile(`${this.target(objectKey)}.content-type`, "utf8");
      return { body: new Uint8Array(body), contentType };
    } catch {
      return null;
    }
  }
}

export class MemoryStorage implements StorageAdapter {
  readonly provider = "memory";
  private readonly objects = new Map<string, { body: Uint8Array; contentType: string }>();

  async put(objectKey: string, body: Uint8Array, contentType: string): Promise<StoredObject> {
    this.objects.set(objectKey, { body, contentType });
    return { objectKey, url: `memory://${objectKey}` };
  }
  async delete(objectKey: string): Promise<void> {
    this.objects.delete(objectKey);
  }
  async get(objectKey: string) {
    return this.objects.get(objectKey) ?? null;
  }
}

interface R2BucketBinding {
  put(key: string, body: Uint8Array, options: { httpMetadata: { contentType: string } }): Promise<unknown>;
  get(key: string): Promise<{
    arrayBuffer(): Promise<ArrayBuffer>;
    httpMetadata?: { contentType?: string };
  } | null>;
  delete(key: string): Promise<void>;
}

class WorkerBucketStorage implements StorageAdapter {
  readonly provider = "r2-binding";
  constructor(private readonly bucket: R2BucketBinding) {}

  async put(objectKey: string, body: Uint8Array, contentType: string): Promise<StoredObject> {
    await this.bucket.put(objectKey, body, { httpMetadata: { contentType } });
    return { objectKey, url: "" }; // The app serves this private bucket through the media asset route.
  }

  async get(objectKey: string) {
    const object = await this.bucket.get(objectKey);
    return object && {
      body: new Uint8Array(await object.arrayBuffer()),
      contentType: object.httpMetadata?.contentType ?? "application/octet-stream",
    };
  }

  delete(objectKey: string) {
    return this.bucket.delete(objectKey);
  }
}

export function getStorageAdapter(provider?: string): StorageAdapter {
  const workerContext = Reflect.get(globalThis, Symbol.for("__cloudflare-context__")) as
    | { env: { CLUB_MEDIA?: R2BucketBinding } }
    | undefined;
  const bucket = workerContext?.env.CLUB_MEDIA;
  if (bucket && (!provider || provider === "r2-binding")) return new WorkerBucketStorage(bucket);
  const r2 = getR2Config();
  if (r2 && (!provider || provider === "r2")) return new R2Storage(r2);
  if ((provider && provider !== "local") || process.env.NODE_ENV === "production") {
    throw new Error("Club image storage is not configured. Bind the CLUB_MEDIA bucket or configure R2 credentials.");
  }
  const root = path.resolve(process.cwd(), ".data/media");
  return new LocalDiskStorage(root, "/api/media/local");
}
