// MAGEZA Cloudflare Worker — save API (D1) + multiplayer room stub (Durable Object).
// The browser game is fully playable offline/localStorage. This Worker enables
// optional server-side save sync + future presence. Never trust client balances:
// validate ranges here; production should use authenticated sessions (see README).
export class MagezaRoom {
  constructor(state, env) { this.state = state; this.env = env; this.clients = new Set(); }
  async fetch(request) {
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('MagezaRoom: upgrade required', {status:426});
    const pair = new WebSocketPair(); const [client, server] = Object.values(pair);
    server.accept(); this.clients.add(server);
    server._pid = Math.random().toString(36).slice(2,8);
    server.addEventListener('message', async (e) => {
      try { const msg = JSON.parse(e.data);
        if (msg.type === 'move' && Number.isFinite(msg.x) && Number.isFinite(msg.z)) {
          const out = JSON.stringify({type:'peer', id:server._pid, x:msg.x, z:msg.z, heading:msg.heading||0});
          for (const c of this.clients) if (c !== server) { try{c.send(out);}catch{} }
        }
      } catch {}
    });
    server.addEventListener('close', () => this.clients.delete(server));
    return new Response(null, {status:101, webSocket: client});
  }
}
function json(data, status=200){ return new Response(JSON.stringify(data), {status, headers:{'content-type':'application/json','access-control-allow-origin':'*','access-control-allow-methods':'GET,POST,OPTIONS','access-control-allow-headers':'content-type,x-player-id'}}); }
function validSave(s){
  if(!s||typeof s!=='object') return false;
  return Number.isFinite(s.wallet)&&s.wallet>=0&&s.wallet<1e9 && Number.isFinite(s.xp)&&s.xp>=0 && Array.isArray(s.owned);
}
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method==='OPTIONS') return json({},204);
    if (url.pathname.startsWith('/room/')) {
      const id = env.ROOM.idFromName(url.pathname.split('/')[2]||'gauteng-1');
      return env.ROOM.get(id).fetch(request);
    }
    if (url.pathname==='/api/health') return json({ok:true, service:'mageza', multiplayer:'room stub ready — not yet claimed live in client'});
    if (url.pathname==='/api/save' && request.method==='GET') {
      const pid = request.headers.get('x-player-id'); if(!pid) return json({error:'missing x-player-id'},401);
      if(!env.DB) return json({error:'D1 not bound yet — see README wrangler steps'},503);
      const row = await env.DB.prepare('SELECT save_json, updated_at FROM players WHERE id=?').bind(pid).first();
      return row ? json({save:JSON.parse(row.save_json), updated_at:row.updated_at}) : json({save:null});
    }
    if (url.pathname==='/api/save' && request.method==='POST') {
      const pid = request.headers.get('x-player-id'); if(!pid) return json({error:'missing x-player-id'},401);
      const body = await request.json().catch(()=>null);
      if(!validSave(body)) return json({error:'invalid save payload (server-side validation)'},400);
      if(!env.DB) return json({error:'D1 not bound yet — see README wrangler steps'},503);
      await env.DB.prepare('INSERT INTO players(id,save_json,updated_at) VALUES(?,?,datetime(\'now\')) ON CONFLICT(id) DO UPDATE SET save_json=excluded.save_json, updated_at=excluded.updated_at').bind(pid, JSON.stringify(body)).run();
      return json({ok:true});
    }
    return json({error:'not found', routes:['/api/health','/api/save','/room/:id']},404);
  }
};
