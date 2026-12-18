import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openStore } from './store.js';
import { ledger } from './schema.js';
import { seed } from './sample.js';

function fixture(t) {
  const store = openStore(':memory:');
  t.after(()=>store.db.close());
  const property = store.change('properties',{name:'Example',address:'1 Example',units:2});
  const tenant = { property, name:'Test', unit:'A', start:'2026-01-01', end:'2026-12-31', rent:'1250.55' };
  const lease = store.change('leases',tenant);
  return {...store,tenant,lease};
}
test('inclusive lease dates and capacity', t=>{
  const {change,tenant,read} = fixture(t);
  assert.throws(()=>change('leases',{...tenant,unit:'a'}),/already/);
  change('leases',{...tenant,unit:'B'});
  assert.throws(()=>change('properties',{...read().properties[0],units:1}),/exceed/);
  assert.equal(read().properties[0].units,2);
  change('leases',{...tenant,start:'2027-01-01',end:'2027-02-01'});
});
test('protect related data and reject stale updates',t=>{
  const {change,read}=fixture(t);
  const prop=read().properties[0];
  assert.throws(()=>change('properties',prop,true),/linked/);
  change('properties',{...prop,name:'New'});
  assert.throws(()=>change('properties',prop),/changed/);
  assert.equal(read().properties[0].name,'New');
});
test('partial payments stay in their assigned month',t=>{
  const {change,lease,read}=fixture(t);
  const payment={lease,method:'Cash',date:'2026-02-01',month:'2026-01',amount:'500.34'};
  change('payments',payment);
  change('payments',{...payment,amount:'0.11'});
  assert.equal(ledger(read(),'2026-01')[0].balance,75010);
  assert.equal(ledger(read(),'2026-02')[0].balance,125055);
  assert.throws(()=>change('payments',{...payment,month:'2027-01'}),/lease period/);
  assert.throws(()=>change('leases',read().leases[0],true),/linked/);
});
test('demo records load',t=>{
  const store=openStore(':memory:');
  t.after(()=>store.db.close());
  seed(store.change);
  assert.equal(store.read().leases.length,8);
});
test('local API restricts requests and produces usable SQLite backups',async t=>{
  const directory=mkdtempSync(join(tmpdir(),'pm-test-'));
  const child=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'4197',PROP_DATA:directory}});
  t.after(async()=>{
    if(child.exitCode===null) { const done=once(child,'exit'); child.kill(); await done; }
    rmSync(directory,{recursive:true,force:true});
  });
  await Promise.race([once(child.stdout,'data'),once(child,'exit').then(()=>{throw Error('Server stopped');})]);
  const origin='http://127.0.0.1:4197';
  const post=(path,from=origin)=>fetch(origin+'/api/'+path,{method:'POST',headers:{origin:from,'Content-Type':'application/json'},
    body:JSON.stringify({name:'Test',address:'Example',units:2})});
  assert.equal((await post('properties','https://example.org')).status,403);
  assert.equal((await post('properties')).status,200);
  const {path}=await (await post('backup')).json();
  const restored=openStore(path);
  assert.equal(restored.read().properties[0].name,'Test');
  restored.db.close();
  assert.ok(readdirSync(directory).some(f=>f.startsWith('backup-')));
});
