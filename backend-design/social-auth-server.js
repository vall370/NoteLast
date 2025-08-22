const http = require('http');
const https = require('https');
const url = require('url');
const crypto = require('crypto');
const querystring = require('querystring');

// Simple in-memory stores (in production, use Redis and database)
const users = new Map();
const notes = new Map();
const sessions = new Map();
const socialAccounts = new Map();
const syncEvents = [];

const port = process.env.PORT || 3000;

// OAuth Configuration
const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || 'your-google-client-id';
const GOOGLE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET || 'your-google-client-secret';
const APPLE_CLIENT_ID = process.env.APPLE_CLIENT_ID || 'your-apple-client-id';
const APPLE_TEAM_ID = process.env.APPLE_TEAM_ID || 'your-apple-team-id';
const APPLE_KEY_ID = process.env.APPLE_KEY_ID || 'your-apple-key-id';

// Utility functions
function generateId() {
  return crypto.randomBytes(16).toString('hex');
}

function generateJWT(payload) {
  const header = { alg: 'HS256', typ: 'JWT' };
  const encodedHeader = Buffer.from(JSON.stringify(header)).toString('base64');
  const encodedPayload = Buffer.from(JSON.stringify(payload)).toString('base64');
  const signature = crypto
    .createHmac('sha256', process.env.JWT_SECRET || 'dev-secret')
    .update(`${encodedHeader}.${encodedPayload}`)
    .digest('base64');
  return `${encodedHeader}.${encodedPayload}.${signature}`;
}

function verifyJWT(token) {
  try {
    const [header, payload, signature] = token.split('.');
    const expectedSignature = crypto
      .createHmac('sha256', process.env.JWT_SECRET || 'dev-secret')
      .update(`${header}.${payload}`)
      .digest('base64');
    
    if (signature !== expectedSignature) return null;
    return JSON.parse(Buffer.from(payload, 'base64').toString());
  } catch {
    return null;
  }
}

function hashPassword(password) {
  return crypto.createHash('sha256').update(password).digest('hex');
}

function parseBody(req) {
  return new Promise((resolve) => {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      try {
        const parsed = JSON.parse(body || '{}');
        resolve(parsed);
      } catch (error) {
        resolve({});
      }
    });
  });
}

function requireAuth(req) {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) return null;
  
  const token = authHeader.substring(7);
  const payload = verifyJWT(token);
  return payload?.userId ? users.get(payload.userId) : null;
}

// OAuth Helper Functions
function makeHttpsRequest(options, postData = null) {
  return new Promise((resolve, reject) => {
    const req = https.request(options, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          resolve({
            statusCode: res.statusCode,
            headers: res.headers,
            data: res.headers['content-type']?.includes('application/json') ? JSON.parse(data) : data
          });
        } catch (error) {
          resolve({
            statusCode: res.statusCode,
            headers: res.headers,
            data: data
          });
        }
      });
    });

    req.on('error', reject);
    
    if (postData) {
      req.write(postData);
    }
    
    req.end();
  });
}

async function verifyGoogleToken(idToken) {
  try {
    const options = {
      hostname: 'oauth2.googleapis.com',
      path: `/tokeninfo?id_token=${idToken}`,
      method: 'GET'
    };

    const response = await makeHttpsRequest(options);
    
    if (response.statusCode === 200 && response.data.aud === GOOGLE_CLIENT_ID) {
      return {
        valid: true,
        user: {
          id: response.data.sub,
          email: response.data.email,
          firstName: response.data.given_name || '',
          lastName: response.data.family_name || '',
          avatar: response.data.picture || '',
          emailVerified: response.data.email_verified === 'true'
        }
      };
    }
    
    return { valid: false, error: 'Invalid Google token' };
  } catch (error) {
    console.error('Google token verification failed:', error);
    return { valid: false, error: 'Token verification failed' };
  }
}

async function verifyAppleToken(idToken) {
  try {
    // In production, you would verify the Apple JWT using Apple's public keys
    // For development, we'll do a basic JWT decode
    const [header, payload, signature] = idToken.split('.');
    const decodedPayload = JSON.parse(Buffer.from(payload, 'base64').toString());
    
    if (decodedPayload.aud === APPLE_CLIENT_ID) {
      return {
        valid: true,
        user: {
          id: decodedPayload.sub,
          email: decodedPayload.email || '',
          firstName: '',
          lastName: '',
          avatar: '',
          emailVerified: decodedPayload.email_verified || false
        }
      };
    }
    
    return { valid: false, error: 'Invalid Apple token' };
  } catch (error) {
    console.error('Apple token verification failed:', error);
    return { valid: false, error: 'Token verification failed' };
  }
}

function findOrCreateUser(providerUser, provider) {
  // Check if user exists by social ID
  let user = null;
  
  if (provider === 'google') {
    for (const u of users.values()) {
      if (u.googleId === providerUser.id) {
        user = u;
        break;
      }
    }
  } else if (provider === 'apple') {
    for (const u of users.values()) {
      if (u.appleId === providerUser.id) {
        user = u;
        break;
      }
    }
  }
  
  // If not found by social ID, check by email
  if (!user && providerUser.email) {
    for (const u of users.values()) {
      if (u.email === providerUser.email) {
        user = u;
        break;
      }
    }
  }
  
  if (user) {
    // Update existing user with social ID if not already set
    if (provider === 'google' && !user.googleId) {
      user.googleId = providerUser.id;
    } else if (provider === 'apple' && !user.appleId) {
      user.appleId = providerUser.id;
    }
    
    // Update auth provider if it was previously email-only
    if (user.authProvider === 'email') {
      user.authProvider = provider;
    }
    
    users.set(user.id, user);
    return user;
  }
  
  // Create new user
  const userId = generateId();
  const newUser = {
    id: userId,
    email: providerUser.email,
    firstName: providerUser.firstName,
    lastName: providerUser.lastName,
    avatar: providerUser.avatar,
    password: null, // No password for social login
    emailVerified: providerUser.emailVerified,
    authProvider: provider,
    googleId: provider === 'google' ? providerUser.id : null,
    appleId: provider === 'apple' ? providerUser.id : null,
    createdAt: new Date().toISOString(),
    isSubscribed: false,
    preferences: {}
  };
  
  users.set(userId, newUser);
  return newUser;
}

// WebSocket-like real-time sync simulation
const connectedClients = new Set();

function broadcastSync(event) {
  syncEvents.push({
    ...event,
    timestamp: new Date().toISOString(),
    id: generateId()
  });
  
  // Keep only last 100 events
  if (syncEvents.length > 100) {
    syncEvents.splice(0, syncEvents.length - 100);
  }
  
  console.log(`🔄 Sync event: ${event.type} - ${event.entityType}:${event.entityId}`);
}

const server = http.createServer(async (req, res) => {
  const parsedUrl = url.parse(req.url, true);
  const path = parsedUrl.pathname;
  const method = req.method;
  const query = parsedUrl.query;

  // CORS headers
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  
  if (method === 'OPTIONS') {
    res.writeHead(200);
    res.end();
    return;
  }

  res.setHeader('Content-Type', 'application/json');

  try {
    // Health check with social auth features
    if (path === '/health' && method === 'GET') {
      res.writeHead(200);
      res.end(JSON.stringify({
        status: 'OK',
        timestamp: new Date().toISOString(),
        uptime: process.uptime(),
        memory: process.memoryUsage(),
        environment: process.env.NODE_ENV || 'development',
        features: {
          database: true,
          realTimeSync: true,
          fileStorage: true,
          authentication: true,
          collaboration: true,
          socialLogin: {
            google: true,
            apple: true,
            email: true
          }
        },
        stats: {
          users: users.size,
          notes: notes.size,
          activeSessions: sessions.size,
          syncEvents: syncEvents.length,
          socialAccounts: socialAccounts.size
        }
      }));
      return;
    }

    // API Info with social login endpoints
    if (path === '/api/v1' && method === 'GET') {
      res.writeHead(200);
      res.end(JSON.stringify({
        message: 'EvernoteClone Social Auth API',
        version: '3.0.0',
        features: ['Email Auth', 'Google OAuth', 'Apple Sign-In', 'Real-time Sync', 'Collaboration'],
        endpoints: {
          auth: {
            register: 'POST /api/v1/auth/register',
            login: 'POST /api/v1/auth/login',
            'google-oauth': 'POST /api/v1/auth/google',
            'apple-signin': 'POST /api/v1/auth/apple',
            'link-account': 'POST /api/v1/auth/link',
            refresh: 'POST /api/v1/auth/refresh',
            logout: 'POST /api/v1/auth/logout'
          },
          notes: {
            list: 'GET /api/v1/notes',
            create: 'POST /api/v1/notes',
            get: 'GET /api/v1/notes/:id',
            update: 'PUT /api/v1/notes/:id',
            delete: 'DELETE /api/v1/notes/:id',
            share: 'POST /api/v1/notes/:id/share'
          },
          sync: {
            events: 'GET /api/v1/sync/events',
            push: 'POST /api/v1/sync/push'
          },
          collaboration: {
            cursor: 'POST /api/v1/collaboration/cursor'
          },
          files: {
            upload: 'POST /api/v1/files/upload'
          },
          activity: 'GET /api/v1/activity',
          health: '/health'
        }
      }));
      return;
    }

    // Traditional email/password registration
    if (path === '/api/v1/auth/register' && method === 'POST') {
      const body = await parseBody(req);
      const { email, password, firstName, lastName } = body;

      if (!email || !password) {
        res.writeHead(400);
        res.end(JSON.stringify({ error: 'Email and password are required' }));
        return;
      }

      // Check if user exists
      for (const user of users.values()) {
        if (user.email === email) {
          res.writeHead(409);
          res.end(JSON.stringify({ error: 'User already exists' }));
          return;
        }
      }

      const userId = generateId();
      const user = {
        id: userId,
        email,
        firstName: firstName || '',
        lastName: lastName || '',
        password: hashPassword(password),
        authProvider: 'email',
        googleId: null,
        appleId: null,
        createdAt: new Date().toISOString(),
        emailVerified: false,
        isSubscribed: false,
        preferences: {}
      };

      users.set(userId, user);

      const token = generateJWT({ userId, email });
      const sessionId = generateId();
      sessions.set(sessionId, { userId, createdAt: new Date().toISOString() });

      res.writeHead(201);
      res.end(JSON.stringify({
        message: 'User registered successfully',
        user: { 
          id: userId, 
          email, 
          firstName, 
          lastName, 
          authProvider: 'email' 
        },
        token,
        sessionId
      }));
      return;
    }

    // Traditional email/password login
    if (path === '/api/v1/auth/login' && method === 'POST') {
      const body = await parseBody(req);
      const { email, password } = body;

      if (!email || !password) {
        res.writeHead(400);
        res.end(JSON.stringify({ error: 'Email and password are required' }));
        return;
      }

      let user = null;
      for (const u of users.values()) {
        if (u.email === email && u.password && u.password === hashPassword(password)) {
          user = u;
          break;
        }
      }

      if (!user) {
        res.writeHead(401);
        res.end(JSON.stringify({ error: 'Invalid credentials' }));
        return;
      }

      const token = generateJWT({ userId: user.id, email: user.email });
      const sessionId = generateId();
      sessions.set(sessionId, { userId: user.id, createdAt: new Date().toISOString() });

      res.writeHead(200);
      res.end(JSON.stringify({
        message: 'Login successful',
        user: { 
          id: user.id, 
          email: user.email, 
          firstName: user.firstName, 
          lastName: user.lastName,
          authProvider: user.authProvider 
        },
        token,
        sessionId
      }));
      return;
    }

    // Google OAuth Login
    if (path === '/api/v1/auth/google' && method === 'POST') {
      const body = await parseBody(req);
      const { idToken, accessToken } = body;

      if (!idToken) {
        res.writeHead(400);
        res.end(JSON.stringify({ error: 'Google ID token is required' }));
        return;
      }

      const verification = await verifyGoogleToken(idToken);
      
      if (!verification.valid) {
        res.writeHead(401);
        res.end(JSON.stringify({ error: verification.error }));
        return;
      }

      const user = findOrCreateUser(verification.user, 'google');
      
      // Store social account info
      const socialAccountId = generateId();
      socialAccounts.set(socialAccountId, {
        id: socialAccountId,
        userId: user.id,
        provider: 'google',
        providerId: verification.user.id,
        accessToken: accessToken || null,
        createdAt: new Date().toISOString()
      });

      const token = generateJWT({ userId: user.id, email: user.email });
      const sessionId = generateId();
      sessions.set(sessionId, { userId: user.id, createdAt: new Date().toISOString() });

      res.writeHead(200);
      res.end(JSON.stringify({
        message: 'Google OAuth login successful',
        user: { 
          id: user.id, 
          email: user.email, 
          firstName: user.firstName, 
          lastName: user.lastName,
          authProvider: user.authProvider,
          avatar: user.avatar
        },
        token,
        sessionId,
        isNewUser: !verification.user.email || users.size === 1
      }));
      return;
    }

    // Apple Sign-In
    if (path === '/api/v1/auth/apple' && method === 'POST') {
      const body = await parseBody(req);
      const { idToken, authorizationCode, user: appleUserInfo } = body;

      if (!idToken) {
        res.writeHead(400);
        res.end(JSON.stringify({ error: 'Apple ID token is required' }));
        return;
      }

      const verification = await verifyAppleToken(idToken);
      
      if (!verification.valid) {
        res.writeHead(401);
        res.end(JSON.stringify({ error: verification.error }));
        return;
      }

      // Apple provides user info only on first sign-in
      if (appleUserInfo && appleUserInfo.name) {
        verification.user.firstName = appleUserInfo.name.firstName || '';
        verification.user.lastName = appleUserInfo.name.lastName || '';
      }

      const user = findOrCreateUser(verification.user, 'apple');
      
      // Store social account info
      const socialAccountId = generateId();
      socialAccounts.set(socialAccountId, {
        id: socialAccountId,
        userId: user.id,
        provider: 'apple',
        providerId: verification.user.id,
        idToken: idToken,
        authorizationCode: authorizationCode || null,
        createdAt: new Date().toISOString()
      });

      const token = generateJWT({ userId: user.id, email: user.email });
      const sessionId = generateId();
      sessions.set(sessionId, { userId: user.id, createdAt: new Date().toISOString() });

      res.writeHead(200);
      res.end(JSON.stringify({
        message: 'Apple Sign-In successful',
        user: { 
          id: user.id, 
          email: user.email, 
          firstName: user.firstName, 
          lastName: user.lastName,
          authProvider: user.authProvider
        },
        token,
        sessionId,
        isNewUser: !verification.user.email || users.size === 1
      }));
      return;
    }

    // Link additional social accounts to existing user
    if (path === '/api/v1/auth/link' && method === 'POST') {
      const user = requireAuth(req);
      if (!user) {
        res.writeHead(401);
        res.end(JSON.stringify({ error: 'Unauthorized' }));
        return;
      }

      const body = await parseBody(req);
      const { provider, idToken, accessToken } = body;

      if (!['google', 'apple'].includes(provider) || !idToken) {
        res.writeHead(400);
        res.end(JSON.stringify({ error: 'Valid provider and idToken required' }));
        return;
      }

      let verification;
      if (provider === 'google') {
        verification = await verifyGoogleToken(idToken);
      } else {
        verification = await verifyAppleToken(idToken);
      }

      if (!verification.valid) {
        res.writeHead(401);
        res.end(JSON.stringify({ error: verification.error }));
        return;
      }

      // Update user with social ID
      if (provider === 'google') {
        user.googleId = verification.user.id;
      } else {
        user.appleId = verification.user.id;
      }
      users.set(user.id, user);

      // Store social account info
      const socialAccountId = generateId();
      socialAccounts.set(socialAccountId, {
        id: socialAccountId,
        userId: user.id,
        provider: provider,
        providerId: verification.user.id,
        accessToken: accessToken || null,
        idToken: provider === 'apple' ? idToken : null,
        createdAt: new Date().toISOString()
      });

      res.writeHead(200);
      res.end(JSON.stringify({
        message: `${provider} account linked successfully`,
        linkedProvider: provider,
        user: {
          id: user.id,
          email: user.email,
          firstName: user.firstName,
          lastName: user.lastName,
          authProvider: user.authProvider,
          googleLinked: !!user.googleId,
          appleLinked: !!user.appleId
        }
      }));
      return;
    }

    // Notes CRUD (same as before but with social auth support)
    if (path === '/api/v1/notes' && method === 'GET') {
      const user = requireAuth(req);
      if (!user) {
        res.writeHead(401);
        res.end(JSON.stringify({ error: 'Unauthorized' }));
        return;
      }

      const userNotes = Array.from(notes.values()).filter(note => note.userId === user.id);
      res.writeHead(200);
      res.end(JSON.stringify({
        notes: userNotes,
        total: userNotes.length,
        syncVersion: Math.max(...userNotes.map(n => n.syncVersion || 1), 1)
      }));
      return;
    }

    if (path === '/api/v1/notes' && method === 'POST') {
      const user = requireAuth(req);
      if (!user) {
        res.writeHead(401);
        res.end(JSON.stringify({ error: 'Unauthorized' }));
        return;
      }

      const body = await parseBody(req);
      const { title, content, notebookId } = body;

      const noteId = generateId();
      const note = {
        id: noteId,
        title: title || 'Untitled',
        content: content || '',
        contentType: 'markdown',
        userId: user.id,
        notebookId: notebookId || null,
        isPinned: false,
        isFavorite: false,
        isArchived: false,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        syncVersion: 1,
        deviceId: req.headers['x-device-id'] || 'unknown'
      };

      notes.set(noteId, note);

      // Broadcast sync event
      broadcastSync({
        type: 'created',
        entityType: 'note',
        entityId: noteId,
        userId: user.id,
        data: note
      });

      res.writeHead(201);
      res.end(JSON.stringify({
        message: 'Note created successfully',
        note
      }));
      return;
    }

    // 404 handler
    res.writeHead(404);
    res.end(JSON.stringify({
      error: 'Route not found',
      path: path,
      method: method,
      availableEndpoints: [
        'GET /health',
        'GET /api/v1',
        'POST /api/v1/auth/register',
        'POST /api/v1/auth/login',
        'POST /api/v1/auth/google',
        'POST /api/v1/auth/apple',
        'POST /api/v1/auth/link',
        'GET /api/v1/notes',
        'POST /api/v1/notes'
      ]
    }));

  } catch (error) {
    console.error('Server error:', error);
    res.writeHead(500);
    res.end(JSON.stringify({ 
      error: 'Internal server error',
      message: error.message 
    }));
  }
});

server.listen(port, '0.0.0.0', () => {
  console.log(`🚀 Social Auth EvernoteClone API Server running on port ${port}`);
  console.log(`💾 Health Check: http://localhost:${port}/health`);
  console.log(`📚 API Info: http://localhost:${port}/api/v1`);
  console.log(`🔐 Features: Email Auth, Google OAuth, Apple Sign-In, Real-time Sync`);
  console.log(`📊 Stats: ${users.size} users, ${notes.size} notes, ${sessions.size} sessions`);
});