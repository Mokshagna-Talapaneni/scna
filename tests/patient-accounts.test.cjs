/* eslint-disable @typescript-eslint/no-require-imports */
const {test}=require('node:test'); const assert=require('node:assert/strict');
const {NextRequest}=require('next/server'); const {load}=require('./load-ts.cjs');
const req=(url,body,method='POST')=>new NextRequest('https://example.test'+url,{method,body:JSON.stringify(body)});
const ids=load('src/lib/patient-id.ts',{'src/lib/db.ts':{prisma:{}}});
test('Patient ID formatting',()=>{for(const [n,id] of [[1,'SL01'],[9,'SL09'],[99,'SL99'],[100,'SL100']])assert.equal(ids.formatPatientId(n),id);});
test('concurrent creation uses atomic increments in the creation transaction',async()=>{
 let counter=0;const created=[];const tx={idCounter:{update:async({data})=>{assert.deepEqual(data,{value:{increment:1}});return {value:++counter};}},patient:{create:async({data})=>{created.push(data.patientId);return data;}}};
 const {createPatientWithId}=load('src/lib/patient-id.ts',{'src/lib/db.ts':{prisma:{$transaction:async fn=>fn(tx)}}});
 const fake={firstName:'Fake',lastName:'Person',dob:new Date('1990-01-01'),pinHash:'fake-hash'};
 await Promise.all([createPatientWithId(fake),createPatientWithId(fake)]);assert.deepEqual(created,['SL01','SL02']);
 // Deleting records does not reset the independently retained counter.
 created.splice(0);assert.equal((await createPatientWithId(fake)).patientId,'SL03');
});
function adminMocks(role){const session=role?{adminRecordId:'fake-admin',email:'fake@example.test',role,iat:Math.floor(Date.now()/1000)-1,exp:Math.floor(Date.now()/1000)+300}:null;
 return {'src/lib/auth.ts':{getAdminSessionFromCookies:()=>session,getAdminSessionFromRequestHeaders:()=>session},'src/lib/db.ts':{prisma:{adminUser:{findUnique:async()=>session},auditLog:{create:async()=>{}},patient:{update:async()=>({id:'fake',patientId:'SL01'})}}},'bcryptjs':{hash:async()=> 'fake-hash'}};
}
for(const role of ['ADMIN','SUB_ADMIN',null])test(`Reset PIN permissions: ${role}`,async()=>{
 const route=load('src/app/api/admin/patients/[id]/reset-pin/route.ts',adminMocks(role));
 const response=await route.POST(req('/api/admin/patients/fake/reset-pin',{pin:'0123'}),{params:Promise.resolve({id:'fake'})});
 assert.equal(response.status,role?200:401);if(role)assert.equal((await response.json()).patientId,'SL01');
});
test('Reset PIN rejects every non-four-digit input',async()=>{
 const route=load('src/app/api/admin/patients/[id]/reset-pin/route.ts',adminMocks('SUB_ADMIN'));
 for(const pin of ['', '123','12345','abcd',' 1234 ',1234,null])assert.equal((await route.POST(req('/api/admin/patients/fake/reset-pin',{pin}),{params:Promise.resolve({id:'fake'})})).status,400);
});
test('patient login normalizes lowercase/padding and rejects inactive accounts',async()=>{
 for(const status of ['ACTIVE','INACTIVE']){
 let lookedUp;
 const route=load('src/app/api/patient/login/route.ts',{
 'src/lib/db.ts':{prisma:{patient:{findUnique:async({where})=>{lookedUp=where.patientId;return {id:'fake',patientId:'SL01',status,dob:new Date('1990-01-01'),pinHash:'fake'};},update:async()=>{}},patientActivity:{create:async()=>{}}}},
 'src/lib/login-security.ts':{allowLoginIp:async()=>true,allowLoginAccount:async()=>true,loginFailure:()=>Response.json({error:'Invalid credentials'},{status:401})},
 'src/lib/patientCode.ts':{ensureTodayCodeForPatient:async()=>({id:'fake-session',status:'ACTIVE',code:{code:'FAKE'}})},
 'src/lib/auth.ts':{setPatientSessionCookie:()=>{}},'bcryptjs':{compare:async()=>true},
 });
 const response=await route.POST(req('/api/patient/login',{patientId:'  sl01  ',dob:'1990-01-01',pin:'0123'}));
 assert.equal(lookedUp,'SL01');assert.equal(response.status,status==='ACTIVE'?200:401);
 }
});
test('fixed-window limit admits ten requests and returns the generic error',async()=>{
 let requests=0;const security=load('src/lib/login-security.ts',{'src/lib/db.ts':{prisma:{$queryRaw:async(strings)=>{
 const sql=strings.join('?');assert.doesNotMatch(sql,/lockedUntil/);return [{requests:++requests}];}}}});
 process.env.AUTH_SECRET='fake-test-secret';for(let n=1;n<=11;n++)assert.equal(await security.allowLoginAccount('patient','SL01'),n<=10);
 assert.deepEqual(await security.loginFailure().json(),{error:'Invalid credentials'});
});
for(const role of ['ADMIN','SUB_ADMIN',null])test(`Active-status action permissions: ${role}`,async()=>{
 const mocks=adminMocks(role);mocks['src/lib/db.ts'].prisma.patient.findUnique=async()=>({id:'fake'});
 mocks['src/lib/db.ts'].prisma.patient.update=async({data})=>({id:'fake',patientId:'SL01',status:data.status});
 const route=load('src/app/api/admin/patients/[id]/status/route.ts',mocks);
 const context={params:Promise.resolve({id:'fake'})};
 assert.equal((await route.PATCH(req('/api/admin/patients/fake/status',{status:'INACTIVE'},'PATCH'),context)).status,role?200:401);
 if(role)assert.equal((await route.PATCH(req('/api/admin/patients/fake/status',{status:'ACTIVE',dob:'forged'},'PATCH'),context)).status,400);
});
test('creation ignores a client-supplied Patient ID',async()=>{
 let received;const mocks=adminMocks('SUB_ADMIN');
 mocks['src/lib/patient-id.ts']={createPatientWithId:async(data)=>{received=data;return {id:'fake',patientId:'SL01'};}};
 const route=load('src/app/api/admin/patients/route.ts',mocks);
 const response=await route.POST(req('/api/admin/patients',{patientId:'FORGED',firstName:'Fake',lastName:'Person',dob:'1990-01-01',pin:'0123'}),{});
 assert.equal(response.status,200);assert.equal(received.patientId,undefined);assert.equal((await response.json()).patient.patientId,'SL01');
});
