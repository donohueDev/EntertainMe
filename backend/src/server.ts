import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import dotenv from 'dotenv';
import path from 'path';
import prisma from './lib/prisma';
import { globalLimit } from './middleware/rateLimit';
import RAWGGamesRouter from './routes/games';
import authRouter from './routes/auth';
import userGames from './routes/userGames';
import userAnime from './routes/userAnime';
import animeRouter from './routes/anime';
import profileRouter from './routes/profile';
import cronRouter from './routes/cron';
// Planned features (not yet enabled):
// import searchRouter from './routes/search';
// import moviesRouter from './routes/movies';
// import showsRouter from './routes/shows';

// Load environment variables from root directory
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const app = express();
const PORT = process.env.PORT ?? 5001;
const NODE_ENV = process.env.NODE_ENV ?? 'development';

// Security headers. Also stops advertising that this is an Express server.
app.use(helmet());

// Add request logging middleware only for non-production environments
if (NODE_ENV !== 'production') {
  app.use((req, res, next) => {
    console.log(`${new Date().toISOString()} - ${req.method} ${req.url}`);
    next();
  });
}

// Configure CORS. Only list sites we control: anyone can create a *.vercel.app
// address, so preview URLs must be added by name in CORS_ORIGINS.
const allowedOrigins =
  NODE_ENV === 'production'
    ? [
        'https://entertain-me-chi.vercel.app',
        'https://www.entertainme.pro',
        'https://entertainme.pro',
        ...(process.env.CORS_ORIGINS ?? '').split(',').map((o) => o.trim()).filter(Boolean),
      ]
    : ['http://localhost:3000'];

app.use(
  cors({
    origin: allowedOrigins,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS', 'PATCH'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    optionsSuccessStatus: 204,
    maxAge: 86400
  })
);

// Keep-alive checks skip the rate limit
app.get('/ping', (req, res) => {
  res.status(200).send('pong');
});

app.use(globalLimit);

// Middleware
app.use(express.json({ limit: '50kb' }));

// Set up the routes
app.use('/api/games', RAWGGamesRouter);
app.use('/api/userGames', userGames);
app.use('/api/auth', authRouter);
app.use('/api/anime', animeRouter);
app.use('/api/userAnimes', userAnime);
app.use('/api/profile', profileRouter);
app.use('/api/cron', cronRouter);
// Planned features (not yet enabled):
// app.use('/api/search', searchRouter);
// app.use('/api/movies', moviesRouter);
// app.use('/api/shows', showsRouter);

// Health check route
app.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

// Basic route
app.get('/', (req, res) => {
  res.json({
    message: 'Welcome to the Entertainment API'
  });
});

// Error handling middleware: must be registered after all routes so that
// errors thrown or passed via next(err) in those routes reach it.
app.use((err: Error & { status?: number }, req: express.Request, res: express.Response, next: express.NextFunction) => {
  // Bad requests (malformed JSON, body too large) are the sender's mistake
  if (err.status && err.status >= 400 && err.status < 500) {
    res.status(err.status).json({ message: 'Invalid request' });
    return;
  }

  // Log error details in any environment, but clean them up for production
  const errorDetails = {
    message: err.message,
    url: req.url,
    method: req.method,
    ...(NODE_ENV !== 'production' && { stack: err.stack })
  };
  console.error('Error:', errorDetails);
  
  res.status(500).json({
    message: 'Something went wrong!',
    error: NODE_ENV === 'development' ? err.message : 'Internal server error'
  });
});

// Start server and check Prisma connection
async function startServer() {
  try {
    await prisma.$connect();
    
    app.listen(PORT, () => {
      console.log(`Server started in ${NODE_ENV} mode on port ${PORT}`);
      
      // Only log detailed env info in development
      if (NODE_ENV !== 'production') {
        console.log('Environment:', {
          NODE_ENV,
          PORT,
          DB_HOST: process.env.DB_HOST,
          DB_NAME: process.env.DB_NAME
        });
      }
    });
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
}

startServer();