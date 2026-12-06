import 'dotenv/config';
import { pathToFileURL } from 'node:url';
import connectDB from '../db.js';
import Medicine from '../models/Medicine.js';

/**
 * Idempotent medicine seed — inserts the starter catalog only when the
 * `medicines` collection is empty (`Medicine.countDocuments() === 0`).
 *
 * Usage:
 *   node scripts/seed-medicines.js
 *   (also auto-runs once on server boot from index.js)
 */
export const MEDICINES = [
  {
    name: 'Napa Extend',
    genericName: 'Paracetamol',
    category: 'Pain Relief',
    manufacturer: 'Beximco Pharmaceuticals',
    dosageForm: 'Tablet',
    strength: '665mg',
    price: 12,
    stock: 120,
    requiresPrescription: false,
    description: 'Extended-release paracetamol for longer-lasting relief from fever and body aches.',
    image: '',
  },
  {
    name: 'Napa',
    genericName: 'Paracetamol',
    category: 'Pain Relief',
    manufacturer: 'Beximco Pharmaceuticals',
    dosageForm: 'Tablet',
    strength: '500mg',
    price: 12,
    stock: 200,
    requiresPrescription: false,
    description: 'The most trusted paracetamol in Bangladesh for fever, headache and mild pain.',
    image: '',
  },
  {
    name: 'Napa Syrup',
    genericName: 'Paracetamol',
    category: 'Pain Relief',
    manufacturer: 'Beximco Pharmaceuticals',
    dosageForm: 'Syrup',
    strength: '120mg/5ml',
    price: 35,
    stock: 80,
    requiresPrescription: false,
    description: 'Gentle paracetamol syrup for children to reduce fever and discomfort.',
    image: '',
  },
  {
    name: 'Sergel 20',
    genericName: 'Esomeprazole',
    category: 'Gastric',
    manufacturer: 'Eskayef Pharmaceuticals',
    dosageForm: 'Capsule',
    strength: '20mg',
    price: 50,
    stock: 90,
    requiresPrescription: false,
    description: 'Proton pump inhibitor for acid reflux, heartburn and stomach ulcer relief.',
    image: '',
  },
  {
    name: 'Seclo 20',
    genericName: 'Omeprazole',
    category: 'Gastric',
    manufacturer: 'Square Pharmaceuticals',
    dosageForm: 'Capsule',
    strength: '20mg',
    price: 40,
    stock: 110,
    requiresPrescription: false,
    description: 'Reduces stomach acid production to treat gastritis, reflux and ulcer symptoms.',
    image: '',
  },
  {
    name: 'Fexo 120',
    genericName: 'Fexofenadine',
    category: 'Cold & Flu',
    manufacturer: 'Square Pharmaceuticals',
    dosageForm: 'Tablet',
    strength: '120mg',
    price: 60,
    stock: 70,
    requiresPrescription: false,
    description: 'Non-drowsy antihistamine for allergy, sneezing and runny nose relief.',
    image: '',
  },
  {
    name: 'Monas 10',
    genericName: 'Montelukast',
    category: 'Cold & Flu',
    manufacturer: 'ACME Laboratories',
    dosageForm: 'Tablet',
    strength: '10mg',
    price: 100,
    stock: 60,
    requiresPrescription: false,
    description: 'Used for asthma prevention and relief of seasonal allergy symptoms.',
    image: '',
  },
  {
    name: 'Alatrol',
    genericName: 'Cetirizine',
    category: 'Cold & Flu',
    manufacturer: 'Square Pharmaceuticals',
    dosageForm: 'Tablet',
    strength: '10mg',
    price: 12,
    stock: 150,
    requiresPrescription: false,
    description: 'Daily antihistamine for allergic rhinitis, hives and itchy watery eyes.',
    image: '',
  },
  {
    name: 'Ceevit',
    genericName: 'Ascorbic Acid (Vitamin C)',
    category: 'Vitamins',
    manufacturer: 'Square Pharmaceuticals',
    dosageForm: 'Tablet',
    strength: '250mg',
    price: 20,
    stock: 130,
    requiresPrescription: false,
    description: 'Vitamin C supplement that supports immunity and helps with cold recovery.',
    image: '',
  },
  {
    name: 'Napa Extend Plus',
    genericName: 'Paracetamol + Caffeine',
    category: 'Pain Relief',
    manufacturer: 'Beximco Pharmaceuticals',
    dosageForm: 'Tablet',
    strength: '500mg + 65mg',
    price: 20,
    stock: 75,
    requiresPrescription: false,
    description: 'Paracetamol with caffeine for stronger relief from headache and migraine.',
    image: '',
  },
  {
    name: 'Cef-3',
    genericName: 'Ceftriaxone',
    category: 'Antibiotic',
    manufacturer: 'Square Pharmaceuticals',
    dosageForm: 'Capsule',
    strength: '200mg',
    price: 90,
    stock: 40,
    requiresPrescription: true,
    description: 'Broad-spectrum antibiotic for bacterial infections. Prescription required.',
    image: '',
  },
  {
    name: 'Insulin Actrapid',
    genericName: 'Human Insulin',
    category: 'Diabetes',
    manufacturer: 'Novo Nordisk',
    dosageForm: 'Injection',
    strength: '100 IU/ml',
    price: 480,
    stock: 25,
    requiresPrescription: true,
    description: 'Rapid-acting human insulin for blood sugar control in diabetes. Prescription required.',
    image: '',
  },
];

/**
 * Seeds the medicine catalog if it is empty. Safe to call on every boot.
 * @returns {Promise<number>} number of documents inserted (0 if skipped)
 */
export const seedMedicines = async () => {
  const count = await Medicine.countDocuments();
  if (count > 0) {
    console.log(`Medicines already seeded (${count} documents) — skipping.`);
    return 0;
  }

  await Medicine.insertMany(MEDICINES);
  console.log(`Seeded ${MEDICINES.length} medicines.`);
  return MEDICINES.length;
};

// Standalone: `node scripts/seed-medicines.js`
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await connectDB();
  try {
    await seedMedicines();
    process.exit(0);
  } catch (error) {
    console.error('Medicine seed failed:', error.message);
    process.exit(1);
  }
}
