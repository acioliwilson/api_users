const express = require('express');
const app = express();
const port = 3000;
const mongoose = require('mongoose');
const dotenv = require('dotenv');

// User schema/model for MongoDB
const userSchema = new mongoose.Schema({
  name: { type: String, required: true }
});
const User = mongoose.model('User', userSchema);


dotenv.config();

mongoose.connect(process.env.MONGO_URI).then(() => {
  console.log('Connected to MongoDB');
}).catch((err) => {
  console.error('Error connecting to MongoDB:', err);
});

app.use(express.json());

app.get('/health', async (req, res) => {
  const startedAt = process.hrtime.bigint();

  try {
    const dbStates = {
      0: 'disconnected',
      1: 'connected',
      2: 'connecting',
      3: 'disconnecting',
    };

    const dbReadyState = mongoose.connection.readyState;
    const dbStatus = dbStates[dbReadyState] || 'unknown';
    const memoryUsage = process.memoryUsage();

    const payload = {
      status: dbReadyState === 1 ? 'ok' : 'degraded',
      timestamp: new Date().toISOString(),
      service: 'api-users',
      author: {
        name: 'Acioli, Wilson',
        github: 'acioliwilson',
      },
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

    const httpStatus = dbReadyState === 1 ? 200 : 503;

    return res.status(httpStatus).json(payload);
  } catch (error) {
    const endedAt = process.hrtime.bigint();
    const responseTimeMs = Number(endedAt - startedAt) / 1e6;

    return res.status(500).json({
      status: 'error',
      timestamp: new Date().toISOString(),
      service: 'api-users',
      author: {
        name: 'Acioli, Wilson',
        github: 'acioliwilson',
      },
      message: 'Health check failed',
      error: error.message,
      responseTimeMs: Number(responseTimeMs.toFixed(2)),
    });
  }
});

app.get('/users', async (req, res) => {
  try {
    // fetch users from the database asynchronously
    const users = await User.find().select('name');
    res.json(users);
  } catch (error) {
    console.error('Error fetching users:', error);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

app.post('/users', async (req, res) => {
  try {
    const { name } = req.body;
    if (!name) {
      return res.status(400).json({ error: 'Name is required' });
    }
    // create a new user in the database asynchronously
    const newUser = new User({ name });
    await newUser.save();
    res.status(201).json(newUser);
  } catch (error) {
    console.error('Error creating user:', error);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

app.get('/users/:id', async (req, res) => {
  try {
    const userId = req.params.id;
    // fetch a single user by ID from the database asynchronously
    const user = await User.findById(userId).select('name');
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }
    res.json(user);
  } catch (error) {
    console.error('Error fetching user:', error);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

app.delete('/users/:id', async (req, res) => {
  try {
    const userId = req.params.id;
    // delete a user by ID from the database asynchronously
    const deletedUser = await User.findByIdAndDelete(userId);
    if (!deletedUser) {
      return res.status(404).json({ error: 'User not found' });
    }
    res.json({ message: 'User deleted successfully' });
  } catch (error) {
    console.error('Error deleting user:', error);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

app.get('/error', (req, res) => {
  throw new Error('This is a test error');
});

// Global error handler
app.use((err, req, res, next) => {
  console.error('Unhandled error:', err);
  res.status(500).json({ error: 'Internal Server Error' });
});

app.get('/slow', (req, res) => {
  setTimeout(() => {
    res.json({ message: 'This response was delayed by 5 seconds' });
  }, 5000);
});

app.get('/users/count', async (req, res) => {
  try {
    // count the number of users in the database asynchronously
    const userCount = await User.countDocuments();
    res.json({ count: userCount });
  } catch (error) {
    console.error('Error counting users:', error);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

app.listen(port, () => {
  console.log(`Example app listening at http://localhost:${port}`);
});