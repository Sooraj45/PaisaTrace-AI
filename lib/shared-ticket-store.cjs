const { createHash } = require("node:crypto");
const { getStore } = require("@netlify/blobs");

const storeName = "saathi-tickets";
const activeKey = "ledger.json";
const legacyKey = "saathi-demo/v1/shared-tickets.json";
const migrationType = "saathi-netlify-ticket-migration-v1";

function storageError(message, status = 503) {
  return Object.assign(new Error(message), { status });
}

function productionStore() {
  // The Netlify build sets this constant only for the canonical site's production
  // deployment. Branch deploys share the site's Blobs and must never initialize it.
  if (process.env.SAATHI_CANONICAL_TICKET_STORE !== "production") {
    throw storageError("The shared ticket store is available in Operations production.");
  }
  return getStore({ name: storeName, consistency: "strong" });
}

function requireLedger(ledger) {
  if (!ledger || !Array.isArray(ledger.tickets) || !Array.isArray(ledger.messages) ||
      !ledger.receipts || typeof ledger.receipts !== "object" || Array.isArray(ledger.receipts)) {
    throw storageError("The shared ticket ledger could not be verified.");
  }
  return ledger;
}

function counts(ledger) {
  return {
    ticketCount: ledger.tickets.length,
    messageCount: ledger.messages.length,
    receiptCount: Object.keys(ledger.receipts).length,
  };
}

function digestOf(text) {
  return createHash("sha256").update(text).digest("hex");
}

function requireMigration(metadata) {
  const details = metadata?.migration;
  if (details?.source !== "vercel-blob" || !/^[0-9a-f]{64}$/.test(details.digest) ||
      !Number.isFinite(Date.parse(details.verifiedAt)) ||
      !["ticketCount", "messageCount", "receiptCount"].every(key =>
        Number.isSafeInteger(details[key]) && details[key] >= 0)) {
    throw storageError("The shared ticket migration record could not be verified.");
  }
  return details;
}

async function readActive(store) {
  const active = await store.getWithMetadata(activeKey, { type: "json" });
  if (active === null) return null;
  requireLedger(active.data);
  requireMigration(active.metadata);
  if (!active.etag) throw storageError("The shared ticket revision is unavailable.");
  return active;
}

async function saveVerifiedCopy(store, text, digest) {
  const key = "migration/source-" + digest + ".json";
  await store.set(key, text, { onlyIfNew: true });
  const copy = await store.get(key, { type: "text" });
  if (copy !== text) throw storageError("The complete ticket backup could not be verified.");
}

async function readLegacy(legacy) {
  const before = await legacy.head(legacyKey);
  if (!before?.etag) throw storageError("The source ticket revision is unavailable.");
  const download = await legacy.get(legacyKey, { access: "private", useCache: false });
  if (!download?.stream) throw storageError("The source ticket ledger is unavailable.");
  const text = await new Response(download.stream).text();
  const after = await legacy.head(legacyKey);
  if (before.etag !== after.etag) return null;
  if (Buffer.byteLength(text) !== before.size) {
    throw storageError("The source ticket download is incomplete.");
  }
  return { document: JSON.parse(text), etag: before.etag };
}

async function findOrMigrate(store) {
  const existing = await readActive(store);
  if (existing) return existing;

  // Once the active copy exists, normal traffic needs no Vercel credentials.
  const legacy = require("@vercel/blob");
  for (let attempt = 0; attempt < 6; attempt++) {
    const source = await readLegacy(legacy);
    if (!source) continue;
    let seal = source.document;
    if (seal?.type !== migrationType) {
      const ledger = requireLedger(source.document);
      const text = JSON.stringify(ledger);
      const digest = digestOf(text);
      await saveVerifiedCopy(store, text, digest);
      // The previous handler requires top-level tickets/messages. After this
      // CAS it cannot serve stale tickets or write with a pre-cutover revision.
      // The envelope also allows a second worker to finish an interrupted move.
      seal = {
        type: migrationType,
        migration: { source: "vercel-blob", digest, verifiedAt: new Date().toISOString(), ...counts(ledger) },
        ledger,
      };
      try {
        await legacy.put(legacyKey, JSON.stringify(seal), {
          access: "private", contentType: "application/json", addRandomSuffix: false,
          allowOverwrite: true, ifMatch: source.etag,
        });
      } catch (error) {
        if (error instanceof legacy.BlobPreconditionFailedError) continue;
        throw error;
      }
    }

    const migration = requireMigration(seal);
    const ledger = requireLedger(seal.ledger);
    const text = JSON.stringify(ledger);
    const actual = counts(ledger);
    if (Object.hasOwn(seal, "tickets") || digestOf(text) !== migration.digest ||
        Object.keys(actual).some(key => actual[key] !== migration[key])) {
      throw storageError("The sealed source ticket ledger could not be verified.");
    }
    await saveVerifiedCopy(store, text, migration.digest);
    const write = await store.set(activeKey, text, { onlyIfNew: true, metadata: { migration } });
    const active = await readActive(store);
    if (!active || active.metadata.migration.digest !== migration.digest ||
        (write.modified && (!write.etag || (active.etag === write.etag && JSON.stringify(active.data) !== text)))) {
      throw storageError("The active ticket ledger could not be verified.");
    }
    // A concurrent worker may already have committed a new ticket. Its revision
    // is authoritative and will carry the same immutable migration digest.
    return active;
  }
  throw storageError("The source ticket ledger changed during migration. Please retry.");
}

async function readLedger(willWrite) {
  const active = await findOrMigrate(productionStore());
  return { ledger: active.data, etag: willWrite ? active.etag : null };
}

async function commitLedger(ledger, etag) {
  const store = productionStore();
  const text = JSON.stringify(requireLedger(ledger));
  if (Buffer.byteLength(text) > 3500000) {
    throw storageError("The shared demo store has reached its workspace limit.", 507);
  }
  if (!etag) return false;
  // A replacement write also replaces custom metadata. Carry forward the
  // original migration proof for this revision as part of the conditional PUT.
  const current = await store.getMetadata(activeKey);
  if (!current || current.etag !== etag) return false;
  requireMigration(current.metadata);
  const result = await store.set(activeKey, text, { onlyIfMatch: etag, metadata: current.metadata });
  if (result.modified && !result.etag) throw storageError("The ticket write revision is unavailable.");
  return result.modified;
}

async function readStorageSummary() {
  const active = await findOrMigrate(productionStore());
  const { source, verifiedAt, ticketCount, messageCount, receiptCount } = active.metadata.migration;
  return { provider: "netlify-blobs", ...counts(active.data),
    migration: { source, verifiedAt, ticketCount, messageCount, receiptCount } };
}

module.exports = { readLedger, commitLedger, readStorageSummary };
