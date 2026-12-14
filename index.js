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
import adminRoutes from './routes/adminRoutes.js';

app.use('/api/admin', adminRoutes);
const app = express();

// 1. CORS & Body Parsers আগে বসবে
app.use(
  cors({
    origin: process.env.CLIENT_URL || 'http://localhost:3000',
    credentials: true,
  })
);
// Better Auth handler — Express 5 catch-all (`{*any}`), mounted BEFORE
// body-parsing middleware because it reads the raw request stream.
app.all('/api/auth/{*any}', toNodeHandler(auth));

app.use(express.json());

app.get('/', (req, res) => {
  res.json({ message: 'MediDrop Server & MongoDB Connected!' });
});

// 2. DB ও Seed
connectDB();
seedMedicines().catch((error) => console.error('Medicine seed error:', error.message));

// 3. Routes এরপর বসবে
app.use('/api/users', userRoutes);
app.use('/api/medicines', medicineRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/appointments', appointmentRoutes);

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
