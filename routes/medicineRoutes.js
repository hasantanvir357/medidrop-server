import { Router } from 'express';
import mongoose from 'mongoose';
import Medicine from '../models/Medicine.js';

const router = Router();

/** Escapes regex metacharacters from user input before building a pattern. */
const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * GET /api/medicines
 * Optional filters: ?search= (case-insensitive name/genericName),
 * ?category=, and ?severity= (Low | Medium | High).
 */
router.get('/', async (req, res) => {
  try {
    const { search, category, severity } = req.query;
    const filter = {};

    const searchTerm = String(search || '').trim();
    if (searchTerm) {
      const pattern = new RegExp(escapeRegex(searchTerm), 'i');
      filter.$or = [{ name: pattern }, { genericName: pattern }];
    }

    const categoryTerm = String(category || '').trim();
    if (categoryTerm) {
      filter.category = { $regex: escapeRegex(categoryTerm), $options: 'i' };
    }

    const severityTerm = String(severity || '').trim();
    if (severityTerm) {
      filter.severityLevel = {
        $regex: `^${escapeRegex(severityTerm)}$`,
        $options: 'i',
      };
    }

    const medicines = await Medicine.find(filter).sort({ name: 1 });
    res.json(medicines);
  } catch (error) {
    console.error('GET /api/medicines error:', error.message);
    res.status(500).json({ message: 'Failed to fetch medicines' });
  }
});

/**
 * GET /api/medicines/:id
 */
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ message: 'Invalid medicine id' });
    }

    const medicine = await Medicine.findById(id);
    if (!medicine) {
      return res.status(404).json({ message: 'Medicine not found' });
    }

    res.json(medicine);
  } catch (error) {
    console.error('GET /api/medicines/:id error:', error.message);
    res.status(500).json({ message: 'Failed to fetch medicine' });
  }
});

export default router;
