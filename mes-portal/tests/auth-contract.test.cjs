const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const ts=require('typescript');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,f);
function loadAuth(env){
 for(const k of ['NEXT_PUBLIC_DEMO_MODE','NEXT_PUBLIC_API_URL','NEXT_PUBLIC_LEGACY_LOGIN','NEXTAUTH_SECRET','KEYCLOAK_ISSUER']){
  if(env[k]===undefined)delete process.env[k];else process.env[k]=env[k];
 }
 for(const [k] of Object.entries(require.cache))if(k.includes('/src/lib/auth'))delete require.cache[k];
 return require('../src/lib/auth.ts').authOptions;
}
const live={NEXT_PUBLIC_DEMO_MODE:'false',NEXT_PUBLIC_API_URL:'http://127.0.0.1:4000'};
const secret='synthetic-test-secret-at-least-32-bytes';
test('live auth cannot use missing or public demo signing secret',()=>{
 for(const value of [undefined,'AX-MES-DEMO-SECRET-KEY-2026-FIXED','short']){
  const o=loadAuth({...live,NEXTAUTH_SECRET:value});assert.equal(o.secret,undefined);
 }
 assert.equal(loadAuth({...live,NEXTAUTH_SECRET:secret}).secret,secret);
});
test('explicit real mode missing API URL never authorizes demo users',async()=>{
 const o=loadAuth({NEXT_PUBLIC_DEMO_MODE:'false',NEXT_PUBLIC_LEGACY_LOGIN:'true',NEXTAUTH_SECRET:secret});
 const credentials=o.providers.find(p=>p.id==='credentials');
 let called=0;global.fetch=async()=>{called++;throw Error('unexpected network')};
 assert.equal(await credentials.options.authorize({username:'admin',password:'admin1234'}),null);assert.equal(called,0);
});
test('SSO-only real configuration cannot invoke hidden legacy credentials endpoint',async()=>{
 const o=loadAuth({...live,NEXTAUTH_SECRET:secret});
 const credentials=o.providers.find(p=>p.id==='credentials');
 let called=0;global.fetch=async()=>{called++;return new Response(JSON.stringify({user:{id:'x',role:{code:'ADMIN'}},token:'test'}))};
 assert.equal(await credentials.options.authorize({username:'test',password:'test'}),null);assert.equal(called,0);
});
test('expired OIDC token without refresh token invalidates authorization',async()=>{
 const o=loadAuth({...live,NEXTAUTH_SECRET:secret});
 const token=await o.callbacks.jwt({token:{authSource:'keycloak',accessToken:'expired',expiresAt:Date.now()-1,permissions:['*']}});
 assert.equal(token.accessToken,undefined);assert.deepEqual(token.permissions,[]);
});
test('OIDC refresh failure clears token and permissions',async()=>{
 const o=loadAuth({...live,NEXTAUTH_SECRET:secret});global.fetch=async()=>new Response('{}',{status:401});
 const token=await o.callbacks.jwt({token:{authSource:'keycloak',accessToken:'old',refreshToken:'synthetic',expiresAt:Date.now()-1,permissions:['*']}});
 assert.equal(token.accessToken,undefined);assert.deepEqual(token.permissions,[]);assert.equal(token.refreshToken,undefined);
});

test('OIDC refresh success rotates the access token and preserves rotated refresh credentials',async()=>{
 const issuer='http://127.0.0.1:8082/realms/p53-contract';
 const o=loadAuth({...live,NEXTAUTH_SECRET:secret,KEYCLOAK_ISSUER:issuer});
 const originalFetch=global.fetch;
 let requestUrl,requestBody;
 global.fetch=async(url,init)=>{
  requestUrl=String(url);requestBody=new URLSearchParams(init.body);
  return new Response(JSON.stringify({access_token:'synthetic-refreshed-access',refresh_token:'synthetic-rotated-refresh',expires_in:1800}),{status:200,headers:{'Content-Type':'application/json'}});
 };
 try {
  const token=await o.callbacks.jwt({token:{authSource:'keycloak',accessToken:'synthetic-old-access',refreshToken:'synthetic-old-refresh',expiresAt:Date.now()-1,permissions:['*:read']}});
  assert.equal(requestUrl,issuer+'/protocol/openid-connect/token');
  assert.equal(requestBody.get('grant_type'),'refresh_token');
  assert.equal(requestBody.get('client_id'),'ax-mes-web');
  assert.equal(requestBody.get('refresh_token'),'synthetic-old-refresh');
  assert.equal(token.accessToken,'synthetic-refreshed-access');
  assert.equal(token.refreshToken,'synthetic-rotated-refresh');
  assert.ok(token.expiresAt>Date.now());
 } finally { global.fetch=originalFetch; }
});

test('legacy token cannot outlive backend eight-hour expiry',async()=>{
 const o=loadAuth({...live,NEXTAUTH_SECRET:secret,NEXT_PUBLIC_LEGACY_LOGIN:'true'});
 const token=await o.callbacks.jwt({token:{authSource:'legacy',expiresAt:Date.now()-1,accessToken:'expired',permissions:['*']}});
 assert.equal(token.accessToken,undefined);assert.deepEqual(token.permissions,[]);
});
