import http from 'node:http';
import { URL } from 'node:url';
import { handler } from './handlers/apiHandler.js';
import { env } from './config/env.js';

/**
 * Local Development Server wrapping the exact AWS Lambda apiHandler.
 * Allows full end-to-end testing in Mock Mode without needing AWS deployment.
 */
const server = http.createServer((req, res) => {
  const chunks = [];
  req.on('data', (chunk) => chunks.push(chunk));
  req.on('end', async () => {
    const rawBody = Buffer.concat(chunks).toString('utf8');
    const parsedUrl = new URL(req.url, `http://localhost:${env.port}`);
    const queryStringParameters = {};
    for (const [k, v] of parsedUrl.searchParams.entries()) {
      queryStringParameters[k] = v;
    }

    const lambdaEvent = {
      httpMethod: req.method,
      path: parsedUrl.pathname,
      headers: req.headers,
      queryStringParameters,
      body: rawBody || null
    };

    const result = await handler(lambdaEvent);
    res.writeHead(result.statusCode, result.headers || {});
    res.end(result.body || '');
  });
});

server.listen(env.port, () => {
  console.log(`\n[Blanket Run API] Running in ${env.appMode.toUpperCase()} mode`);
  console.log(`[Blanket Run API] Listening at http://localhost:${env.port}`);
  console.log(`[Blanket Run API] Health check: http://localhost:${env.port}/health\n`);
});
