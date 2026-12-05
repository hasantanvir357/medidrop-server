import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { toNodeHandler } from 'better-auth/node';
import connectDB from './db.js';
import { auth } from './auth.js';
import userRoutes from './routes/user.js';

const app = express();

// Connect MongoDB (Mongoose for app models + native client for Better Auth)
connectDB();

// CORS: allow the Next.js client with credentials so session cookies work.
// Must run before the auth handler so preflight OPTIONS requests are answered.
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

// Protected example routes (requireAuth / requireRole)
app.use('/api/users', userRoutes);

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
