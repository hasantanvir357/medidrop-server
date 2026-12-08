import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { toNodeHandler } from 'better-auth/node';
import connectDB from './db.js';
import { auth } from './config/auth.js';
import userRoutes from './routes/user.js';
import medicineRoutes from './routes/medicineRoutes.js';
import orderRoutes from './routes/orderRoutes.js';
import appointmentRoutes from './routes/appointmentRoutes.js';
import { seedMedicines } from './scripts/seed-medicines.js';

const app = express();

// 1. CORS & Body Parsers আগে বসবে
app.use(
  cors({
    origin: process.env.CLIENT_URL || 'http://localhost:3000',
    credentials: true,
  })
);
app.use(express.json());

// 2. DB ও Seed
connectDB();
seedMedicines().catch((error) => console.error('Medicine seed error:', error.message));

// 3. Routes এরপর বসবে
app.use('/api/users', userRoutes);
app.use('/api/medicines', medicineRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/appointments', appointmentRoutes);
