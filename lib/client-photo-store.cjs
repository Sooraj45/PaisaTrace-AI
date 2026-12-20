const {createHash} = require("node:crypto");

const legacyPrefix = "saathi-demo/v1/store-photo-history/";
const photoKey = digest => "photos/" + digest + ".jpg";
const sha256 = bytes => createHash("sha256").update(bytes).digest("hex");

function validateDigest(digest) {
  if (typeof digest !== "string" || !/^[a-f0-9]{64}$/.test(digest)) {
    throw Error("Invalid archived shop photo reference.");
  }
}

function inlineBytes(src) {
  if (typeof src !== "string" || !/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(src)) {
    throw Error("A saved customer photograph is unreadable.");
  }
  const bytes = Buffer.from(src.slice(src.indexOf(",") + 1), "base64");
  if (!bytes.length) throw Error("A saved customer photograph is empty.");
  return bytes;
}

function* photoComparisons(customers) {
  for (const shop of customers) {
    for (const event of shop.activity || []) {
      if (event.comparison) yield event.comparison;
    }
  }
}

function collectHistoryDigests(customers) {
  const digests = new Set();
  for (const {before, after} of photoComparisons(customers)) {
    for (const side of [before, after]) {
      if (side.kind !== "photo" || (side.src && !side.digest)) continue;
      validateDigest(side.digest);
      digests.add(side.digest);
    }
  }
  return digests;
}

async function readVerified(store, digest) {
  validateDigest(digest);
  const raw = await store.get(photoKey(digest), {type: "arrayBuffer"});
  if (raw === null) return null;
  const bytes = Buffer.from(raw);
  if (!bytes.length || sha256(bytes) !== digest) throw Error("Stored shop photo failed verification.");
  return bytes;
}

async function storeVerified(store, digest, bytes) {
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  await store.set(photoKey(digest), buffer, {onlyIfNew: true});
  // A second agent may have saved the same image first. Verify even that copy.
  if (!await readVerified(store, digest)) throw Error("Archived shop photo missing after save.");
}

async function ensureHistoryPhotos(store, customers, legacy) {
  const digests = collectHistoryDigests(customers);
  let inlinePhotoCount = 0;
  let comparisonCount = 0;
  // Portraits, current store, sticker and sound box captures are copied verbatim
  // by the directory migration, including any inline historic snapshots.
  for (const shop of customers) {
    for (const src of [shop.photo, shop.storePhoto, shop.upiSticker?.photo, shop.soundBoxPhoto]) {
      if (src) { inlineBytes(src); inlinePhotoCount++; }
    }
  }
  for (const {before, after} of photoComparisons(customers)) {
    comparisonCount++;
    for (const side of [before, after]) {
      if (side.kind === "photo" && side.src) {
        const bytes = inlineBytes(side.src);
        if (side.digest && sha256(bytes) !== side.digest) throw Error("Inline photo differs from its archive reference.");
        inlinePhotoCount++;
      }
    }
  }
  // Limit memory to one archive and skip blobs already verified by a concurrent
  // or interrupted migration. The SHA-256 reference identifies their bytes.
  for (const digest of digests) {
    if (await readVerified(store, digest)) continue;
    const file = await legacy.get(legacyPrefix + digest + ".jpg", {access: "private", useCache: false});
    if (!file?.stream) throw Error("An archived shop photo is unavailable at source.");
    const bytes = Buffer.from(await new Response(file.stream).arrayBuffer());
    if (!bytes.length || sha256(bytes) !== digest) throw Error("Source shop photo failed verification.");
    await storeVerified(store, digest, bytes);
  }
  return {archivedPhotoCount: digests.size, inlinePhotoCount, comparisonCount};
}

async function archivePhoto(store, snapshot) {
  if (snapshot.kind !== "photo") return snapshot;
  const bytes = inlineBytes(snapshot.src);
  const digest = sha256(bytes);
  await storeVerified(store, digest, bytes);
  return {kind: "photo", digest};
}

async function loadPhoto(store, snapshot) {
  if (snapshot.kind !== "photo") return snapshot;
  if (snapshot.src && !snapshot.digest) {
    inlineBytes(snapshot.src);
    return {kind: "photo", src: snapshot.src};
  }
  const bytes = await readVerified(store, snapshot.digest);
  if (!bytes) throw Error("Archived shop photo unavailable.");
  return {kind: "photo", src: "data:image/jpeg;base64," + bytes.toString("base64")};
}

module.exports = {collectHistoryDigests, ensureHistoryPhotos, archivePhoto, loadPhoto};
