import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import connectDB from './db.js';

const app = express();

// Connect MongoDB
connectDB();

app.use(
  cors({
    origin: process.env.CLIENT_URL || 'http://localhost:3000',
    credentials: true,
  })
);
app.use(express.json());

app.get('/', (req, res) => {
  res.json({ message: 'MediDrop Server & MongoDB Connected!' });
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
