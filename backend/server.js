/**
 * backend/server.js – TrustOps Console entry point
 * Awaits async database init (sql.js WASM) before accepting connections.
 */
const express = require('express');
const cors    = require('cors');
const path    = require('path');

const authRoutes      = require('./routes/auth');
const requestRoutes   = require('./routes/requests');
const auditRoutes     = require('./routes/audit');
const dashboardRoutes = require('./routes/dashboard');
const { initDatabase } = require('./db');

const app  = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, '..', 'frontend')));

app.use('/api/auth',      authRoutes);
app.use('/api/requests',  requestRoutes);
app.use('/api/audit',     auditRoutes);
app.use('/api/dashboard', dashboardRoutes);

app.get('*', (req, res) => {
  if (!req.path.startsWith('/api'))
    res.sendFile(path.join(__dirname, '..', 'frontend', 'login.html'));
});

// Wait for DB before starting
initDatabase().then(() => {
  app.listen(PORT, () => {
    console.log('\n╔══════════════════════════════════════════════╗');
    console.log('║      TrustOps Console  v2.0.0                ║');
    console.log('╚══════════════════════════════════════════════╝');
    console.log(`  ✓ http://localhost:${PORT}   Login: admin / admin123\n`);
  });
}).catch(err => {
  console.error('Failed to start:', err);
  process.exit(1);
});
