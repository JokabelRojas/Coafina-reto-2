import { defineConfig } from 'vite';
import { readFile } from 'node:fs/promises';
// A local research route only. Private original files are NEVER copied to dist/.
export default defineConfig({ base: './', server:{fs:{deny:['**/.git/**','**/.env*','**/data/private/**','**/data/external/**','**/data/research/**']}}, plugins:[{
  name:'local-research-workspace',
  configureServer(server) {
    server.middlewares.use('/research/ec.json', async (req,res) => {
      if (req.method !== 'GET') {res.statusCode=405;res.end();return;}
      try {const data=await readFile(new URL('./data/research/ec.app.json',import.meta.url));res.setHeader('Content-Type','application/json; charset=utf-8');res.setHeader('Cache-Control','no-store');res.end(data);}
      catch {res.statusCode=404;res.end(JSON.stringify({error:'Local research not imported. Run python -m pipeline.research.'}));}
    });
  }
}] });
