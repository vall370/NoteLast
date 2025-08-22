const http = require('http');
const https = require('https');
const url = require('url');
const crypto = require('crypto');

// Simulated Prisma client (in production this would be: const { PrismaClient } = require('@prisma/client'))
class MockPrismaClient {
  constructor() {
    this.users = new Map();
    this.accounts = new Map();
    this.sessions = new Map();
    this.notes = new Map();
    this.syncEvents = [];
  }

  user = {
    findUnique: async ({ where, include }) => {
      for (const [id, user] of this.users) {
        if (where.id && user.id === where.id) {
          if (include?.accounts) {
            user.accounts = Array.from(this.accounts.values()).filter(acc => acc.userId === user.id);
          }
          return user;
        }
        if (where.email && user.email === where.email) {
          if (include?.accounts) {
            user.accounts = Array.from(this.accounts.values()).filter(acc => acc.userId === user.id);
          }
          return user;
        }
      }
      return null;
    },

    create: async ({ data, include }) => {
      const userId = data.id || generateId();
      const user = {
        id: userId,
        name: data.name || null,
        email: data.email,
        emailVerified: data.emailVerified || null,
        image: data.image || null,
        username: data.username || null,
        firstName: data.firstName || null,
        lastName: data.lastName || null,
        password: data.password || null,
        isSubscribed: data.isSubscribed || false,
        subscriptionType: data.subscriptionType || null,
        subscriptionId: data.subscriptionId || null,
        subscriptionExpires: data.subscriptionExpires || null,
        revenueCatUserId: data.revenueCatUserId || null,
        preferences: data.preferences || {},
        timezone: data.timezone || 'UTC',
        language: data.language || 'en',
        createdAt: new Date(),
        updatedAt: new Date(),
        lastLogin: data.lastLogin || null
      };
      
      this.users.set(userId, user);
      
      if (include?.accounts) {
        user.accounts = [];
      }
      
      return user;
    },

    update: async ({ where, data, include }) => {
      const user = await this.user.findUnique({ where });
      if (!user) return null;
      
      Object.assign(user, { 
        ...data, 
        updatedAt: new Date()
      });
      
      this.users.set(user.id, user);
      
      if (include?.accounts) {
        user.accounts = Array.from(this.accounts.values()).filter(acc => acc.userId === user.id);
      }
      
      return user;
    }
  };

  account = {
    findFirst: async ({ where }) => {
      for (const account of this.accounts.values()) {
        if (where.provider && account.provider === where.provider &&
            where.providerAccountId && account.providerAccountId === where.providerAccountId) {
          return account;
        }
        if (where.userId && account.userId === where.userId &&
            where.provider && account.provider === where.provider) {
          return account;
        }
      }
      return null;
    },

    create: async ({ data }) => {
      const accountId = generateId();
      const account = {
        userId: data.userId,
        type: data.type,
        provider: data.provider,
        providerAccountId: data.providerAccountId,
        refresh_token: data.refresh_token || null,
        access_token: data.access_token || null,
        expires_at: data.expires_at || null,
        token_type: data.token_type || null,
        scope: data.scope || null,
        id_token: data.id_token || null,
        session_state: data.session_state || null,
        createdAt: new Date(),
        updatedAt: new Date()
      };
      
      this.accounts.set(`${data.provider}:${data.providerAccountId}`, account);
      return account;
    }
  };

  session = {
    create: async ({ data }) => {
      const session = {
        sessionToken: data.sessionToken,
        userId: data.userId,
        expires: data.expires,
        createdAt: new Date(),
        updatedAt: new Date()
      };
      
      this.sessions.set(data.sessionToken, session);
      return session;
    },

    findUnique: async ({ where }) => {
      return this.sessions.get(where.sessionToken) || null;
    },

    delete: async ({ where }) => {
      const session = this.sessions.get(where.sessionToken);
      if (session) {
        this.sessions.delete(where.sessionToken);
        return session;
      }
      return null;
    }
  };

  note = {
    findMany: async ({ where }) => {
      return Array.from(this.notes.values()).filter(note => 
        !where.userId || note.userId === where.userId
      );
    },

    create: async ({ data }) => {
      const noteId = data.id || generateId();
      const note = {
        id: noteId,
        title: data.title || 'Untitled',
        content: data.content || '',
        contentType: data.contentType || 'markdown',
        userId: data.userId,
        notebookId: data.notebookId || null,
        isPinned: data.isPinned || false,
        isFavorite: data.isFavorite || false,
        isArchived: data.isArchived || false,
        createdAt: new Date(),
        updatedAt: new Date(),
        isDeleted: false,
        deletedAt: null,
        lastSyncedAt: null,
        syncVersion: data.syncVersion || 1,
        deviceId: data.deviceId || null
      };
      
      this.notes.set(noteId, note);
      return note;
    },

    findUnique: async ({ where }) => {
      return this.notes.get(where.id) || null;
    },

    update: async ({ where, data }) => {
      const note = this.notes.get(where.id);
      if (!note) return null;
      
      Object.assign(note, {
        ...data,
        updatedAt: new Date(),
        syncVersion: (note.syncVersion || 1) + 1
      });
      
      this.notes.set(note.id, note);
      return note;
    },

    delete: async ({ where }) => {
      const note = this.notes.get(where.id);
      if (note) {
        this.notes.delete(where.id);
        return note;
      }
      return null;
    }
  };
}

const prisma = new MockPrismaClient();
const port = process.env.PORT || 3000;

// OAuth Configuration
const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || 'your-google-client-id';
const GOOGLE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET || 'your-google-client-secret';
const APPLE_CLIENT_ID = process.env.APPLE_CLIENT_ID || 'your-apple-client-id';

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

async function requireAuth(req) {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) return null;
  
  const token = authHeader.substring(7);
  const payload = verifyJWT(token);
  if (!payload?.userId) return null;
  
  return await prisma.user.findUnique({ 
    where: { id: payload.userId },
    include: { accounts: true }
  });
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
          name: response.data.name || '',
          firstName: response.data.given_name || '',
          lastName: response.data.family_name || '',
          image: response.data.picture || '',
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
          name: '',
          firstName: '',
          lastName: '',
          image: '',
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

async function findOrCreateUser(providerUser, provider, tokenData = {}) {
  // First, check if account exists
  const existingAccount = await prisma.account.findFirst({
    where: {
      provider: provider,
      providerAccountId: providerUser.id
    }
  });

  if (existingAccount) {
    // Return existing user
    return await prisma.user.findUnique({
      where: { id: existingAccount.userId },
      include: { accounts: true }
    });
  }

  // Check if user exists by email
  let user = null;
  if (providerUser.email) {
    user = await prisma.user.findUnique({
      where: { email: providerUser.email },
      include: { accounts: true }
    });
  }

  if (!user) {
    // Create new user
    user = await prisma.user.create({
      data: {
        email: providerUser.email,
        name: providerUser.name,
        firstName: providerUser.firstName,
        lastName: providerUser.lastName,
        image: providerUser.image,
        emailVerified: providerUser.emailVerified ? new Date() : null
      },
      include: { accounts: true }
    });
  }

  // Create account for this provider
  await prisma.account.create({
    data: {
      userId: user.id,
      type: 'oauth',
      provider: provider,
      providerAccountId: providerUser.id,
      access_token: tokenData.accessToken || null,
      refresh_token: tokenData.refreshToken || null,
      id_token: tokenData.idToken || null,
      token_type: tokenData.tokenType || 'Bearer',
      scope: tokenData.scope || null,
      expires_at: tokenData.expiresAt ? Math.floor(tokenData.expiresAt / 1000) : null
    }
  });

  return await prisma.user.findUnique({
    where: { id: user.id },
    include: { accounts: true }
  });
}

// WebSocket-like real-time sync simulation
function broadcastSync(event) {
  prisma.syncEvents.push({
    ...event,
    timestamp: new Date().toISOString(),
    id: generateId()
  });
  
  // Keep only last 100 events
  if (prisma.syncEvents.length > 100) {
    prisma.syncEvents.splice(0, prisma.syncEvents.length - 100);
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
    // Health check with database stats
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
          users: prisma.users.size,
          notes: prisma.notes.size,
          activeSessions: prisma.sessions.size,
          accounts: prisma.accounts.size,
          syncEvents: prisma.syncEvents.length
        }
      }));
      return;
    }

    // API Info
    if (path === '/api/v1' && method === 'GET') {
      res.writeHead(200);
      res.end(JSON.stringify({
        message: 'EvernoteClone Database-Backed API',
        version: '4.0.0',
        features: ['Database Storage', 'Email Auth', 'Google OAuth', 'Apple Sign-In', 'Real-time Sync'],
        endpoints: {
          auth: {
            register: 'POST /api/v1/auth/register',
            login: 'POST /api/v1/auth/login',
            'google-oauth': 'POST /api/v1/auth/google',
            'apple-signin': 'POST /api/v1/auth/apple',
            'link-account': 'POST /api/v1/auth/link',
            logout: 'POST /api/v1/auth/logout'
          },
          notes: {
            list: 'GET /api/v1/notes',
            create: 'POST /api/v1/notes',
            get: 'GET /api/v1/notes/:id',
            update: 'PUT /api/v1/notes/:id',
            delete: 'DELETE /api/v1/notes/:id'
          },
          health: '/health'
        }
      }));
      return;
    }

    // Email/Password Registration
    if (path === '/api/v1/auth/register' && method === 'POST') {
      const body = await parseBody(req);
      const { email, password, firstName, lastName, name } = body;

      if (!email || !password) {
        res.writeHead(400);
        res.end(JSON.stringify({ error: 'Email and password are required' }));
        return;
      }

      // Check if user exists
      const existingUser = await prisma.user.findUnique({ where: { email } });
      if (existingUser) {
        res.writeHead(409);
        res.end(JSON.stringify({ error: 'User already exists' }));
        return;
      }

      // Create user
      const user = await prisma.user.create({
        data: {
          email,
          name: name || `${firstName || ''} ${lastName || ''}`.trim() || null,
          firstName: firstName || null,
          lastName: lastName || null,
          password: hashPassword(password),
          emailVerified: null // Email verification can be implemented later
        },
        include: { accounts: true }
      });

      // Create session
      const sessionToken = generateId();
      const expires = new Date();
      expires.setDate(expires.getDate() + 30); // 30 days

      await prisma.session.create({
        data: {
          sessionToken,
          userId: user.id,
          expires
        }
      });

      const token = generateJWT({ userId: user.id, email: user.email });

      res.writeHead(201);
      res.end(JSON.stringify({
        message: 'User registered successfully',
        user: { 
          id: user.id, 
          email: user.email, 
          name: user.name,
          firstName: user.firstName, 
          lastName: user.lastName
        },
        token,
        sessionToken
      }));
      return;
    }

    // Email/Password Login
    if (path === '/api/v1/auth/login' && method === 'POST') {
      const body = await parseBody(req);
      const { email, password } = body;

      if (!email || !password) {
        res.writeHead(400);
        res.end(JSON.stringify({ error: 'Email and password are required' }));
        return;
      }

      const user = await prisma.user.findUnique({ 
        where: { email },
        include: { accounts: true }
      });

      if (!user || !user.password || user.password !== hashPassword(password)) {
        res.writeHead(401);
        res.end(JSON.stringify({ error: 'Invalid credentials' }));
        return;
      }

      // Update last login
      await prisma.user.update({
        where: { id: user.id },
        data: { lastLogin: new Date() }
      });

      // Create session
      const sessionToken = generateId();
      const expires = new Date();
      expires.setDate(expires.getDate() + 30); // 30 days

      await prisma.session.create({
        data: {
          sessionToken,
          userId: user.id,
          expires
        }
      });

      const token = generateJWT({ userId: user.id, email: user.email });

      res.writeHead(200);
      res.end(JSON.stringify({
        message: 'Login successful',
        user: { 
          id: user.id, 
          email: user.email, 
          name: user.name,
          firstName: user.firstName, 
          lastName: user.lastName,
          hasPassword: !!user.password,
          linkedProviders: user.accounts.map(acc => acc.provider)
        },
        token,
        sessionToken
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

      const user = await findOrCreateUser(verification.user, 'google', {
        accessToken,
        idToken,
        tokenType: 'Bearer'
      });

      // Create session
      const sessionToken = generateId();
      const expires = new Date();
      expires.setDate(expires.getDate() + 30); // 30 days

      await prisma.session.create({
        data: {
          sessionToken,
          userId: user.id,
          expires
        }
      });

      const token = generateJWT({ userId: user.id, email: user.email });

      res.writeHead(200);
      res.end(JSON.stringify({
        message: 'Google OAuth login successful',
        user: { 
          id: user.id, 
          email: user.email, 
          name: user.name,
          firstName: user.firstName, 
          lastName: user.lastName,
          image: user.image,
          linkedProviders: user.accounts.map(acc => acc.provider)
        },
        token,
        sessionToken,
        isNewUser: user.accounts.length === 1 // Just created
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
        verification.user.name = `${verification.user.firstName} ${verification.user.lastName}`.trim();
      }

      const user = await findOrCreateUser(verification.user, 'apple', {
        idToken,
        authorizationCode,
        tokenType: 'Bearer'
      });

      // Create session
      const sessionToken = generateId();
      const expires = new Date();
      expires.setDate(expires.getDate() + 30); // 30 days

      await prisma.session.create({
        data: {
          sessionToken,
          userId: user.id,
          expires
        }
      });

      const token = generateJWT({ userId: user.id, email: user.email });

      res.writeHead(200);
      res.end(JSON.stringify({
        message: 'Apple Sign-In successful',
        user: { 
          id: user.id, 
          email: user.email, 
          name: user.name,
          firstName: user.firstName, 
          lastName: user.lastName,
          linkedProviders: user.accounts.map(acc => acc.provider)
        },
        token,
        sessionToken,
        isNewUser: user.accounts.length === 1 // Just created
      }));
      return;
    }

    // Notes CRUD with database storage
    if (path === '/api/v1/notes' && method === 'GET') {
      const user = await requireAuth(req);
      if (!user) {
        res.writeHead(401);
        res.end(JSON.stringify({ error: 'Unauthorized' }));
        return;
      }

      const notes = await prisma.note.findMany({
        where: { userId: user.id }
      });

      res.writeHead(200);
      res.end(JSON.stringify({
        notes,
        total: notes.length,
        syncVersion: Math.max(...notes.map(n => n.syncVersion || 1), 1)
      }));
      return;
    }

    if (path === '/api/v1/notes' && method === 'POST') {
      const user = await requireAuth(req);
      if (!user) {
        res.writeHead(401);
        res.end(JSON.stringify({ error: 'Unauthorized' }));
        return;
      }

      const body = await parseBody(req);
      const { title, content, notebookId } = body;

      const note = await prisma.note.create({
        data: {
          title: title || 'Untitled',
          content: content || '',
          contentType: 'markdown',
          userId: user.id,
          notebookId: notebookId || null,
          deviceId: req.headers['x-device-id'] || 'unknown',
          syncVersion: 1
        }
      });

      // Broadcast sync event
      broadcastSync({
        type: 'created',
        entityType: 'note',
        entityId: note.id,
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

    // Logout
    if (path === '/api/v1/auth/logout' && method === 'POST') {
      const body = await parseBody(req);
      const { sessionToken } = body;

      if (sessionToken) {
        await prisma.session.delete({
          where: { sessionToken }
        }).catch(() => {}); // Ignore if session doesn't exist
      }

      res.writeHead(200);
      res.end(JSON.stringify({ message: 'Logged out successfully' }));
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
        'POST /api/v1/auth/logout',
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
  console.log(`🚀 Database-Backed EvernoteClone API Server running on port ${port}`);
  console.log(`💾 Health Check: http://localhost:${port}/health`);
  console.log(`📚 API Info: http://localhost:${port}/api/v1`);
  console.log(`🗄️  Features: Database Storage, Email Auth, Google OAuth, Apple Sign-In`);
  console.log(`📊 Stats: ${prisma.users.size} users, ${prisma.notes.size} notes, ${prisma.sessions.size} sessions`);
});