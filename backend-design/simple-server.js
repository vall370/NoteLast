const http = require('http');
const url = require('url');

const port = process.env.PORT || 3000;

const server = http.createServer((req, res) => {
  const parsedUrl = url.parse(req.url, true);
  const path = parsedUrl.pathname;
  const method = req.method;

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

  if (path === '/health' && method === 'GET') {
    res.writeHead(200);
    res.end(JSON.stringify({
      status: 'OK',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      memory: process.memoryUsage(),
      environment: process.env.NODE_ENV || 'development',
    }));
  } else if (path === '/api/v1' && method === 'GET') {
    res.writeHead(200);
    res.end(JSON.stringify({
      message: 'EvernoteClone API',
      version: '1.0.0',
      endpoints: {
        auth: '/api/v1/auth',
        health: '/health',
      },
    }));
  } else if (path === '/api/v1/auth/register' && method === 'POST') {
    res.writeHead(200);
    res.end(JSON.stringify({ message: 'Registration endpoint - coming soon' }));
  } else if (path === '/api/v1/auth/login' && method === 'POST') {
    res.writeHead(200);
    res.end(JSON.stringify({ message: 'Login endpoint - coming soon' }));
  } else {
    res.writeHead(404);
    res.end(JSON.stringify({
      error: 'Route not found',
      path: path,
      method: method,
    }));
  }
});

server.listen(port, '0.0.0.0', () => {
  console.log(`🚀 Server running on port ${port}`);
  console.log(`💾 Health Check: http://localhost:${port}/health`);
  console.log(`📚 API Info: http://localhost:${port}/api/v1`);
});