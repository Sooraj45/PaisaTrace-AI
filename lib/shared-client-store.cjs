const { createHash } = require("node:crypto");
const { getStore } = require("@netlify/blobs");
const { activitySummary } = require("../shopActivity.mjs");
const photos = require("./client-photo-store.cjs");

const directoryKey = "directory.json";
const legacyKey = "saathi-demo/v1/client-directory.json";
const sealType = "saathi-netlify-client-migration-v1";
const activatedKey = "migration/activated.json";

function clientStore() {
  if (process.env.SAATHI_CANONICAL_CLIENT_STORE !== "production") {
    throw Error("The customer store is available in Operations production.");
  }
  return getStore({ name: "saathi-clients", consistency: "strong" });
}

function requireCustomers(value) {
  if (!Array.isArray(value) || value.some(c => !c || typeof c.id !== "string" ||
      !c.id || !Array.isArray(c.products) || (c.activity != null && !Array.isArray(c.activity))) ||
      new Set(value.map(c => c.id)).size !== value.length) {
    throw Error("The customer directory is invalid.");
  }
  return value;
}

function counts(customers) {
  const events = customers.flatMap(c => c.activity || []);
  return {
    customerCount: customers.length,
    activityCount: events.length,
    photoChangeCount: events.filter(event => activitySummary(event).photoChange).length,
    archivedPhotoCount: photos.collectHistoryDigests(customers).size,
  };
}

function digestOf(text) {
  return createHash("sha256").update(text).digest("hex");
}

function requireMigration(metadata) {
  const m = metadata?.migration;
  if (m?.source !== "vercel-blob" || !/^[0-9a-f]{64}$/.test(m.digest) ||
      !Number.isFinite(Date.parse(m.verifiedAt)) ||
      !["customerCount", "activityCount", "photoChangeCount", "archivedPhotoCount"]
        .every(key => Number.isSafeInteger(m[key]) && m[key] >= 0)) {
    throw Error("The customer migration record is invalid.");
  }
  return m;
}

async function readActive(store) {
  const row = await store.getWithMetadata(directoryKey, { type: "json" });
  if (row === null) return null;
  requireCustomers(row.data);
  requireMigration(row.metadata);
  if (!row.etag) throw Error("The customer directory revision is unavailable.");
  return row;
}

async function verifiedBackup(store, text, digest) {
  const key = "migration/source-" + digest + ".json";
  await store.set(key, text, { onlyIfNew: true });
  if (await store.get(key, { type: "text" }) !== text) {
    throw Error("The customer backup is incomplete.");
  }
}

async function readLegacy(legacy) {
  // Obtain the revision from the control plane that will enforce ifMatch.
  // Check it again after consuming the uncached stream to pair body and ETag.
  const before = await legacy.head(legacyKey);
  const file = await legacy.get(legacyKey, { access: "private", useCache: false });
  if (!before?.etag || !file?.stream) throw Error("The original customer data is unavailable.");
  const text = await new Response(file.stream).text();
  const after = await legacy.head(legacyKey);
  if (before.etag !== after.etag) return null;
  if (Buffer.byteLength(text) !== before.size) throw Error("The customer directory download is incomplete.");
  return { document: JSON.parse(text), etag: before.etag };
}

async function findOrMigrate(store) {
  const existing = await readActive(store);
  if (existing) return existing;
  if (await store.getMetadata(activatedKey)) {
    // Another worker may have activated the directory between the two reads.
    const current = await readActive(store);
    if (!current) throw Error("The migrated customer directory is missing.");
    return current;
  }

  const legacy = require("@vercel/blob");
  for (let attempt = 0; attempt < 6; attempt++) {
    const source = await readLegacy(legacy);
    if (!source) continue;
    const sealed = source.document?.type === sealType;
    const customers = requireCustomers(sealed ? source.document.customers : source.document);
    const text = JSON.stringify(customers);
    const digest = digestOf(text);
    const totals = counts(customers);
    const migration = sealed ? requireMigration(source.document) : {
      source: "vercel-blob", verifiedAt: new Date().toISOString(), digest, ...totals,
    };
    if (migration.digest !== digest || Object.keys(totals).some(key => totals[key] !== migration[key])) {
      throw Error("The sealed customer backup could not be verified.");
    }
    // Copy both old and new revisions of every captured photo before disabling
    // any legacy writer. Concurrent changes invalidate the document ETag below.
    await photos.ensureHistoryPhotos(store, customers, legacy);
    await verifiedBackup(store, text, digest);
    if (!sealed) {
      try {
        // Old code expects an array and only writes against a matching revision.
        // The seal therefore fences old deployments and retains the full source.
        await legacy.put(legacyKey, JSON.stringify({ type: sealType, migration, customers }), {
          access: "private", contentType: "application/json", addRandomSuffix: false,
          allowOverwrite: true, ifMatch: source.etag,
        });
      } catch (error) {
        if (error instanceof legacy.BlobPreconditionFailedError) continue;
        throw error;
      }
    }
    const write = await store.set(directoryKey, text, { onlyIfNew: true, metadata: { migration } });
    const active = await readActive(store);
    if (!active || active.metadata.migration.digest !== digest ||
        (write.modified && (!write.etag || (write.etag === active.etag && JSON.stringify(active.data) !== text)))) {
      throw Error("The active customer directory could not be verified.");
    }
    await store.set(activatedKey, digest, { onlyIfNew: true });
    return active;
  }
  throw Error("The original customer directory changed during migration.");
}

async function readCustomers(write) {
  const row = await findOrMigrate(clientStore());
  return { customers: row.data, etag: write ? row.etag : null };
}

async function writeCustomers(customers, etag) {
  const store = clientStore();
  requireCustomers(customers);
  if (!etag) return false;
  const prior = await store.getMetadata(directoryKey);
  if (!prior || prior.etag !== etag) return false;
  const migration = requireMigration(prior.metadata);
  // A worker may have crashed between creating the active key and recording
  // activation. Ensure the receipt exists before the first subsequent change.
  await store.set(activatedKey, migration.digest, { onlyIfNew: true });
  const result = await store.setJSON(directoryKey, customers, { onlyIfMatch: etag, metadata: prior.metadata });
  if (result.modified && !result.etag) throw Error("The saved directory revision is unavailable.");
  return result.modified;
}

async function readStorageSummary() {
  const row = await findOrMigrate(clientStore());
  const { digest, ...migration } = row.metadata.migration;
  return { provider: "netlify-blobs", ...counts(row.data), migration };
}

module.exports = {
  readCustomers, writeCustomers, readStorageSummary,
  archivePhoto: snapshot => photos.archivePhoto(clientStore(), snapshot),
  loadPhoto: snapshot => photos.loadPhoto(clientStore(), snapshot),
};
