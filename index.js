const express = require('express');
const mongoose = require('mongoose');
const dotenv = require('dotenv');

dotenv.config();

const app = express();
const port = process.env.PORT || 3000;

app.use(express.json());

const appMeta = {
  service: 'api-users',
  author: {
    name: 'Acioli, Wilson',
    github: 'acioliwilson',
  },
};

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
  },
  {
    timestamps: true,
  }
);

const User = mongoose.models.User || mongoose.model('User', userSchema);

let isConnected = false;

async function connectDB() {
  if (isConnected && mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  if (!process.env.MONGO_URI) {
    throw new Error('MONGO_URI is not defined');
  }

  try {
    const conn = await mongoose.connect(process.env.MONGO_URI, {
      serverSelectionTimeoutMS: 10000,
    });

    isConnected = conn.connections[0].readyState === 1;
    console.log('Connected to MongoDB');

    return conn;
  } catch (error) {
    isConnected = false;
    console.error('Error connecting to MongoDB:', error.message);
    throw error;
  }
}

function getDbStatus() {
  const dbStates = {
    0: 'disconnected',
    1: 'connected',
    2: 'connecting',
    3: 'disconnecting',
  };

  const readyState = mongoose.connection.readyState;

  return {
    readyState,
    status: dbStates[readyState] || 'unknown',
  };
}

app.get('/health', async (req, res) => {
  const startedAt = process.hrtime.bigint();

  try {
    try {
      await connectDB();
    } catch (dbError) {
      console.error('Health check DB connection failed:', dbError.message);
    }

    const { readyState, status: dbStatus } = getDbStatus();
    const memoryUsage = process.memoryUsage();

    const payload = {
      status: readyState === 1 ? 'ok' : 'degraded',
      timestamp: new Date().toISOString(),
      ...appMeta,
      environment: process.env.NODE_ENV || 'development',
      uptime: {
        seconds: Math.floor(process.uptime()),
        human: `${Math.floor(process.uptime() / 60)}m ${Math.floor(process.uptime() % 60)}s`,
      },
      database: {
        status: dbStatus,
      },
      system: {
        nodeVersion: process.version,
        platform: process.platform,
        memory: {
          rss: memoryUsage.rss,
          heapTotal: memoryUsage.heapTotal,
          heapUsed: memoryUsage.heapUsed,
          external: memoryUsage.external,
        },
      },
    };

    const endedAt = process.hrtime.bigint();
    const responseTimeMs = Number(endedAt - startedAt) / 1e6;
    payload.responseTimeMs = Number(responseTimeMs.toFixed(2));

    return res.status(readyState === 1 ? 200 : 503).json(payload);
  } catch (error) {
    const endedAt = process.hrtime.bigint();
    const responseTimeMs = Number(endedAt - startedAt) / 1e6;

    return res.status(500).json({
      status: 'error',
      timestamp: new Date().toISOString(),
      ...appMeta,
      message: 'Health check failed',
      error: error.message,
      responseTimeMs: Number(responseTimeMs.toFixed(2)),
    });
  }
});

app.get('/users', async (req, res, next) => {
  try {
    await connectDB();

    const users = await User.find({}, 'name').lean();
    return res.json(users);
  } catch (error) {
    console.error('Error fetching users:', error.message);
    return next(error);
  }
});

app.post('/users', async (req, res, next) => {
  try {
    await connectDB();

    const { name } = req.body;

    if (!name || typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({ error: 'Name is required' });
    }

    const newUser = await User.create({ name: name.trim() });
    return res.status(201).json(newUser);
  } catch (error) {
    console.error('Error creating user:', error.message);
    return next(error);
  }
});

app.get('/users/count', async (req, res, next) => {
  try {
    await connectDB();

    const userCount = await User.countDocuments();
    return res.json({ count: userCount });
  } catch (error) {
    console.error('Error counting users:', error.message);
    return next(error);
  }
});

app.get('/users/:id', async (req, res, next) => {
  try {
    await connectDB();

    const userId = req.params.id;

    if (!mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(400).json({ error: 'Invalid user ID' });
    }

    const user = await User.findById(userId, 'name').lean();

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    return res.json(user);
  } catch (error) {
    console.error('Error fetching user:', error.message);
    return next(error);
  }
});

app.delete('/users/:id', async (req, res, next) => {
  try {
    await connectDB();

    const userId = req.params.id;

    if (!mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(400).json({ error: 'Invalid user ID' });
    }

    const deletedUser = await User.findByIdAndDelete(userId);

    if (!deletedUser) {
      return res.status(404).json({ error: 'User not found' });
    }

    return res.json({ message: 'User deleted successfully' });
  } catch (error) {
    console.error('Error deleting user:', error.message);
    return next(error);
  }
});

app.get('/slow', (req, res) => {
  setTimeout(() => {
    res.json({ message: 'This response was delayed by 5 seconds' });
  }, 5000);
});

app.get('/error', (req, res, next) => {
  next(new Error('This is a test error'));
});

app.use((err, req, res, next) => {
  console.error('Unhandled error:', err.message);

  if (res.headersSent) {
    return next(err);
  }

  return res.status(500).json({
    error: 'Internal Server Error',
    message:
      process.env.NODE_ENV === 'production'
        ? 'Something went wrong'
        : err.message,
  });
});

app.listen(port, () => {
  console.log(`Example app listening at http://localhost:${port}`);
});