/* eslint-disable @typescript-eslint/no-require-imports */
const {test}=require('node:test'); const assert=require('node:assert/strict');
const {NextRequest}=require('next/server'); const {load}=require('./load-ts.cjs');
process.env.AUTH_SECRET='fake-test-only-secret';
function fixture(status='ACTIVE') {
 const rows=[],activities=[];let lookups=0,updates=0;
 const attempt={deleteMany:async({where})=>{for(let i=rows.length-1;i>=0;i--)if(rows[i].createdAt<where.createdAt.lt)rows.splice(i,1);},
 count:async({where})=>rows.filter(r=>r.key===where.key&&!r.success&&r.createdAt>where.createdAt.gt).length,
 createMany:async({data})=>rows.push(...data.map(r=>({...r,createdAt:new Date()})))};
 const patient={findMany:async({where})=>{lookups++;assert.equal(where.patientId.mode,'insensitive');return where.patientId.equals.toUpperCase()==='SL01'?[{id:'fake',patientId:'SL01',pinHash:'fake',dob:new Date('1990-01-01'),status}]:[];},update:async()=>{updates++;}};
 const db={loginAttempt:attempt,patient,patientActivity:{create:async({data})=>activities.push(data.type)}};
 db.$transaction=async fn=>fn({...db,$executeRaw:async()=>{}});
 const route=load('src/app/api/patient/login/route.ts',{'src/lib/db.ts':{prisma:db},'bcryptjs':{compare:async pin=>pin==='0123'},
 'src/lib/patientCode.ts':{getStudyTimezone:async()=> 'America/Phoenix',ensureTodayCodeForPatient:async()=>{activities.push('CODE_ASSIGNED');return {id:'fake-session',status:'ACTIVE',code:{code:'FAKE'},assignedFor:new Date('2026-12-03')};}}});
 const login=(body,ip='192.0.2.1')=>route.POST(new NextRequest('https://example.test/api/patient/login',{method:'POST',headers:{'x-forwarded-for':`${ip}, 192.0.2.200`},body:JSON.stringify({dob:'1990-01-01',...body})}));
 return {rows,activities,login,lookups:()=>lookups,updates:()=>updates};
}
test('ID and PIN login succeeds, normalizes case/padding and sets a cookie',async()=>{
 for(const patientId of ['SL01','sl01','  sl01  ']){const f=fixture();const r=await f.login({patientId,pin:'0123'});assert.equal(r.status,200);assert.match(r.headers.get('set-cookie'),/patient_session=/);assert.equal(f.updates(),1);assert.deepEqual(f.activities,['CODE_ASSIGNED','LOGIN']);assert.deepEqual(f.rows.map(r=>r.key),['id:SL01','ip:192.0.2.1']);assert.ok(f.rows.every(r=>r.success));}
});
test('unknown ID, inactive patient, name and wrong PIN return identical 401 bodies',async()=>{
 const results=[];for(const [status,body] of [['ACTIVE',{patientId:'UNKNOWN',pin:'0123'}],['ACTIVE',{patientId:'Fake Person',pin:'0123'}],['ACTIVE',{patientId:'SL01',pin:'9999'}],['INACTIVE',{patientId:'SL01',pin:'0123'}]]){
 const f=fixture(status);const r=await f.login(body);assert.equal(r.status,401);results.push(await r.json());assert.equal(f.lookups(),1);assert.equal(f.activities.length,0);assert.ok(f.rows.every(r=>!r.success));}
 for(const result of results)assert.deepEqual(result,{error:'Invalid Patient ID, date of birth, or PIN.'});
});
test('invalid PIN or missing ID returns exact 400 message',async()=>{
 for(const pin of ['', '123','12345','abcd',' 0123 ',1234,null]){const f=fixture();const r=await f.login({patientId:'SL01',pin});assert.equal(r.status,400);assert.deepEqual(await r.json(),{error:'Enter your Patient ID, date of birth, and 4-digit PIN.'});}
 assert.equal((await fixture().login({pin:'0123'})).status,400);
});
test('DOB is mandatory and impossible dates are rejected',async()=>{
 for(const dob of [undefined,'0001-01-01','2024-02-30','2100-01-01','not-a-date']) assert.equal((await fixture().login({patientId:'SL01',pin:'0123',dob})).status,400);
 assert.equal((await fixture().login({patientId:'SL01',pin:'0123',dob:'1990-01-02'})).status,401);
});
test('11th failure per ID is rate limited even from a different IP',async()=>{
 const f=fixture();for(let i=0;i<10;i++)assert.equal((await f.login({patientId:'sl01',pin:'9999'},`192.0.2.${i+1}`)).status,401);
 const r=await f.login({patientId:' SL01 ',pin:'0123'},'192.0.2.40');assert.equal(r.status,429);assert.deepEqual(await r.json(),{error:'Too many attempts. Please wait 15 minutes or contact the study team.'});assert.equal(f.lookups(),10);
});
test('31st failure per IP is limited across different IDs',async()=>{
 const f=fixture();for(let i=0;i<30;i++)assert.equal((await f.login({patientId:`FAKE${i}`,pin:'9999'})).status,401);
 assert.equal((await f.login({patientId:'SL01',pin:'0123'})).status,429);
});
test('rolling window expires, successful attempts do not count, old rows are pruned',async()=>{
 const f=fixture();for(let i=0;i<12;i++)assert.equal((await f.login({patientId:'SL01',pin:'0123'})).status,200);
 for(let i=0;i<10;i++)await f.login({patientId:'SL01',pin:'9999'});
 f.rows.forEach(r=>{r.createdAt=new Date(Date.now()-16*60*1000);});
 f.rows.push({key:'id:OLD',success:false,createdAt:new Date(Date.now()-25*60*60*1000)});
 assert.equal((await f.login({patientId:'SL01',pin:'0123'})).status,200);assert.ok(!f.rows.some(r=>r.key==='id:OLD'));
});
