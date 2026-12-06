import 'dotenv/config';
import { readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import connectDB from '../db.js';
import Medicine from '../models/Medicine.js';

/**
 * Idempotent medicine seed — reads the catalog from `data/medicines.json`
 * and inserts it only when the `medicines` collection is empty
 * (`Medicine.countDocuments() === 0`). The JSON file is READ-ONLY here:
 * manual entries are never overwritten or rewritten by this script.
 *
 * Usage:
 *   node scripts/seed-medicines.js           # seed only if empty (safe, idempotent)
 *   node scripts/seed-medicines.js --force   # wipe collection + reseed from JSON
 *   (alias: --reset; server boot always uses the safe path)
 */
const SEED_FILE = fileURLToPath(new URL('../data/medicines.json', import.meta.url));

const SEVERITY_LEVELS = ['Low', 'Medium', 'High'];
const REQUIRED_FIELDS = ['name', 'genericName', 'category', 'manufacturer'];

/**
 * Validates and normalizes a single raw row from the JSON file.
 * Returns a clean document ready for Mongoose, or null if the row is
 * unusable (missing required fields / non-numeric price).
 */
const normalizeMedicine = (raw, index) => {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    console.warn(`Seed: row #${index + 1} is not an object — skipped.`);
    return null;
  }

  for (const field of REQUIRED_FIELDS) {
    if (typeof raw[field] !== 'string' || !raw[field].trim()) {
      console.warn(
        `Seed: row #${index + 1} ("${raw.name || 'unnamed'}") missing "${field}" — skipped.`
      );
      return null;
    }
  }

  const price = Number(raw.price);
  if (!Number.isFinite(price) || price < 0) {
    console.warn(
      `Seed: row #${index + 1} ("${raw.name}") has an invalid price — skipped.`
    );
    return null;
  }

  const stock = Number(raw.stock);
  const severity = SEVERITY_LEVELS.includes(raw.severityLevel)
    ? raw.severityLevel
    : 'Low';

  return {
    name: raw.name.trim(),
    genericName: raw.genericName.trim(),
    category: raw.category.trim(),
    severityLevel: severity,
    manufacturer: raw.manufacturer.trim(),
    dosageForm: typeof raw.dosageForm === 'string' ? raw.dosageForm.trim() : '',
    strength: typeof raw.strength === 'string' ? raw.strength.trim() : '',
    price,
    stock: Number.isFinite(stock) && stock >= 0 ? stock : 50,
    requiresPrescription: raw.requiresPrescription === true,
    description: typeof raw.description === 'string' ? raw.description : '',
    image: typeof raw.image === 'string' ? raw.image : '',
  };
};

/** Reads and parses `data/medicines.json`, returning an array of rows. */
const readSeedFile = () => {
  let raw;
  try {
    raw = readFileSync(SEED_FILE, 'utf8');
  } catch (error) {
    throw new Error(`Cannot read ${SEED_FILE}: ${error.message}`);
  }

  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    throw new Error(`Invalid JSON in ${SEED_FILE}: ${error.message}`);
  }

  if (!Array.isArray(parsed)) {
    throw new Error(`${SEED_FILE} must contain a JSON array of medicines.`);
  }

  return parsed;
};

/**
 * Backfills `severityLevel` on documents seeded before the field existed.
 * Only fills the field where it is missing — never overwrites existing values.
 */
const backfillSeverity = async (medicines) => {
  const severityByName = new Map(
    medicines.map((medicine) => [medicine.name, medicine.severityLevel])
  );

  const legacy = await Medicine.find({ severityLevel: { $exists: false } }).select(
    'name'
  );

  for (const doc of legacy) {
    await Medicine.updateOne(
      { _id: doc._id },
      { $set: { severityLevel: severityByName.get(doc.name) || 'Low' } }
    );
  }

  if (legacy.length > 0) {
    console.log(`Backfilled severityLevel on ${legacy.length} existing medicines.`);
  }
};

/**
 * Seeds the medicine catalog. Safe to call on every boot.
 *
 * - Default: inserts only when the collection is empty, then backfills
 *   any documents missing `severityLevel` (idempotent).
 * - `{ force: true }` (standalone `--force` / `--reset` only): wipes the
 *   collection and re-inserts fresh rows from `data/medicines.json`.
 *   The file is read and validated BEFORE any deletion, and a run that
 *   yields zero valid rows never wipes anything.
 *
 * @param {{ force?: boolean }} [options]
 * @returns {Promise<number>} number of documents inserted (0 if skipped)
 */
export const seedMedicines = async ({ force = false } = {}) => {
  const rows = readSeedFile();
  const medicines = rows.map(normalizeMedicine).filter(Boolean);
  const skipped = rows.length - medicines.length;

  if (skipped > 0) {
    console.warn(
      `Seed: parsed ${rows.length} rows → ${medicines.length} valid, ${skipped} skipped.`
    );
  }

  if (medicines.length === 0) {
    console.warn('Seed: no valid medicine rows found in data/medicines.json.');
    return 0;
  }

  if (force) {
    const { deletedCount } = await Medicine.deleteMany({});
    await Medicine.insertMany(medicines);
    console.log(
      `Re-seeded ${medicines.length} medicines (replaced ${deletedCount} existing).`
    );
    return medicines.length;
  }

  const count = await Medicine.countDocuments();
  if (count > 0) {
    console.log(`Medicines already seeded (${count} documents) — skipping.`);
    await backfillSeverity(medicines);
    return 0;
  }

  await Medicine.insertMany(medicines);
  console.log(`Seeded ${medicines.length} medicines from data/medicines.json.`);
  return medicines.length;
};

// Standalone: `node scripts/seed-medicines.js [--force|--reset]`
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const force = process.argv.includes('--force') || process.argv.includes('--reset');
  await connectDB();
  try {
    await seedMedicines({ force });
    process.exit(0);
  } catch (error) {
    console.error('Medicine seed failed:', error.message);
    process.exit(1);
  }
}
