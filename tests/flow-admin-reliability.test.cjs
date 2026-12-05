/* eslint-disable @typescript-eslint/no-require-imports */
const {test}=require('node:test');const assert=require('node:assert/strict');const {NextRequest}=require('next/server');const {load}=require('./load-ts.cjs');
const request=(path,body)=>new NextRequest(`https://example.test${path}`,{method:'POST',body:JSON.stringify(body)});
test('DOB validation rejects year 0001, impossible dates and future days',()=>{
 const {validDob}=load('src/lib/dob.ts');const now=new Date('2026-12-03T18:00:00Z');
 for(const dob of ['0001-01-01','1899-12-31','2024-02-30','1900-02-29','2026-12-04','2027-01-01','01/01/1990'])assert.equal(validDob(dob,'America/Phoenix',now),false);
 assert.equal(validDob('2000-02-29','America/Phoenix',now),true);
});
test('DOB selects render Month Day Year, blank selections and no year 0001',()=>{
 const {renderToStaticMarkup}=require('react-dom/server');const {DateOfBirthSelect}=load('src/components/DateOfBirthSelect.tsx');
 const html=renderToStaticMarkup(DateOfBirthSelect({value:'',onChange:()=>{}}));
 assert.equal((html.match(/<select/g)||[]).length,3);assert.equal((html.match(/value="" selected=""/g)||[]).length,3);assert.doesNotMatch(html,/value="0001"|type="date"/);assert.ok(html.indexOf('January')<html.indexOf('Day<select'));
});
function loginFixture(assignment,throwError=false){
 const patient={id:'fake',patientId:'SL01',dob:new Date('1990-01-01'),status:'ACTIVE',pinHash:'fake'};
 return load('src/app/api/patient/login/route.ts',{
 'src/lib/db.ts':{prisma:{loginAttempt:{deleteMany:async()=>{}},patient:{update:async()=>{}},patientActivity:{create:async()=>{}}}},
 'src/lib/patient-login-attempts.ts':{patientLoginKeys:()=>[],patientLoginAttempt:async()=>({patient,limited:false})},
 'src/lib/patientCode.ts':{getStudyTimezone:async()=> 'America/Phoenix',ensureTodayCodeForPatient:async()=>{if(throwError)throw Error('Fake database failure');return assignment;}},
 'src/lib/auth.ts':{setPatientSessionCookie:()=>{}}});
}
test('verified patient gets distinct no-code and completed-session 409s',async()=>{
 for(const [assignment,message] of [[null,'No session code is available right now. Please contact the study team.'],[{status:'REDEEMED'},"You have already completed today's session. Thank you! Please come back tomorrow."]]){
 const r=await loginFixture(assignment).POST(request('/api/patient/login',{patientId:'SL01',dob:'1990-01-01',pin:'0123'}));assert.equal(r.status,409);assert.equal((await r.json()).error,message);}
});
test('unexpected login failure returns 500 rather than credentials failure',async()=>{
 const r=await loginFixture(null,true).POST(request('/api/patient/login',{patientId:'SL01',dob:'1990-01-01',pin:'0123'}));assert.equal(r.status,500);assert.equal((await r.json()).error,'Something went wrong. Please try again or contact the study team.');
});
test('private stream forwards Range and returns 206 with seeking headers',async()=>{
 let range;
 const route=load('src/app/api/admin/recordings/[id]/stream/route.ts',{
 'src/lib/admin-access.ts':{ALL_ADMIN_ROLES:[],withAdmin:(_roles,_action,handler)=>handler},
 'src/lib/db.ts':{prisma:{videoRecording:{findUnique:async()=>({status:'UPLOADED',storageKey:'recordings/fake.webm'})}}},
 'src/lib/videoStorage.ts':{fetchPrivateBlob:async(_path,value)=>{range=value;return {stream:new Response('ab').body,headers:new Headers({'content-range':'bytes 0-1/100','content-length':'2'})};}}});
 const r=await route.GET(new NextRequest('https://example.test/api/admin/recordings/fake/stream',{headers:{range:'bytes=0-1'}}),{params:Promise.resolve({id:'fake'})});
 assert.equal(range,'bytes=0-1');assert.equal(r.status,206);assert.equal(r.headers.get('content-range'),'bytes 0-1/100');assert.equal(r.headers.get('content-length'),'2');assert.equal(r.headers.get('accept-ranges'),'bytes');assert.equal(r.headers.get('cache-control'),'private, no-store');assert.equal(r.headers.get('x-content-type-options'),'nosniff');
});
test('private blob SDK receives Range header',async()=>{
 let options;const {fetchPrivateBlob}=load('src/lib/videoStorage.ts',{'@vercel/blob':{get:async(_path,input)=>{options=input;return {stream:new Response('fake').body};}}});await fetchPrivateBlob('recordings/fake.webm','bytes=20-');assert.deepEqual(options.headers,{range:'bytes=20-'});assert.equal(options.access,'private');
});
test('callback DB failure is 500, validation failure is 400',async()=>{
 for(const invalid of [false,true]){
 const route=load('src/app/api/patient/recordings/upload/route.ts',{
 '@vercel/blob/client':{handleUpload:async(opts)=>opts.onUploadCompleted({blob:{pathname:invalid?'recordings/other.webm':'recordings/fake.webm'},tokenPayload:JSON.stringify({recordingId:'fake',patientId:'fake-patient',pathname:'recordings/fake.webm'})})},
 'src/lib/db.ts':{prisma:{videoRecording:{findFirst:async()=>{throw Error('Fake DB error');}}}},'src/lib/patient-access.ts':{},
 });
 const r=await route.POST(request('/api/patient/recordings/upload',{type:'blob.upload-completed',payload:{}}));assert.equal(r.status,invalid?400:500);
 }
});
test('logout clears cookie without verifying an expired session',async()=>{
 const route=load('src/app/api/admin/logout/route.ts');const r=await route.POST(new NextRequest('https://example.test/api/admin/logout',{method:'POST',headers:{cookie:'admin_session=expired'}}));assert.equal(r.status,200);assert.match(r.headers.get('set-cookie'),/admin_session=;/);assert.match(r.headers.get('set-cookie'),/Max-Age=0/);
});
test('cron rejects missing/incorrect secret and awaits authorized work',async()=>{
 const old=process.env.CRON_SECRET;let calls=0;
 const route=load('src/app/api/cron/alerts/route.ts',{'src/lib/alert-queue.ts':{getAlertBatch:async()=>({}),runAlertBatch:async()=>{calls++;return {processed:1,failed:0};}}});
 try{delete process.env.CRON_SECRET;assert.equal((await route.GET(new NextRequest('https://example.test/api/cron/alerts'))).status,401);process.env.CRON_SECRET='fake-cron-secret';assert.equal((await route.GET(new NextRequest('https://example.test/api/cron/alerts'))).status,401);assert.equal(calls,0);assert.equal((await route.GET(new NextRequest('https://example.test/api/cron/alerts',{headers:{authorization:'Bearer fake-cron-secret'}}))).status,200);assert.equal(calls,1);}finally{if(old===undefined)delete process.env.CRON_SECRET;else process.env.CRON_SECRET=old;}
});
test('admin limit counts failures only, ten per email and IP',async()=>{
 const rows=[];const attempt={count:async({where})=>rows.filter(r=>r.key===where.key&&!r.success).length,createMany:async({data})=>rows.push(...data)};
 const {adminLoginAttempt}=load('src/lib/login-security.ts',{'src/lib/db.ts':{prisma:{$transaction:async(fn)=>fn({$executeRaw:async()=>{},loginAttempt:attempt})}}});const req=new NextRequest('https://example.test');
 for(let i=0;i<15;i++)assert.equal((await adminLoginAttempt(req,'fake@example.test',async()=>({id:'fake'}))).limited,false);
 for(let i=0;i<10;i++)assert.equal((await adminLoginAttempt(req,'fake@example.test',async()=>null)).limited,false);
 assert.equal((await adminLoginAttempt(req,'fake@example.test',async()=>({id:'fake'}))).limited,true);
});
test('Vercel patient IP key ignores spoofed x-forwarded-for',()=>{
 const old=process.env.VERCEL;process.env.VERCEL='1';try{const {patientLoginKeys}=load('src/lib/patient-login-attempts.ts',{'src/lib/db.ts':{prisma:{}}});const keys=patientLoginKeys(new NextRequest('https://example.test',{headers:{'x-forwarded-for':'192.0.2.99','x-vercel-forwarded-for':'192.0.2.1, 192.0.2.2'}}),'sl01');assert.deepEqual(keys,['id:SL01','ip:192.0.2.1']);}finally{if(old===undefined)delete process.env.VERCEL;else process.env.VERCEL=old;}
});
test('production consent placeholders block continuation',()=>{
 const old=process.env.VERCEL_ENV;process.env.VERCEL_ENV='production';try{const consent=load('src/lib/consent.ts');const previous=consent.CONSENT_TEXT;consent.CONSENT_TEXT='[CONSENT TEXT FROM IRB]';assert.equal(consent.consentNotConfigured(),true);consent.CONSENT_TEXT=previous;assert.equal(consent.CONSENT_CONFIGURATION_ERROR,'Consent text is not configured. Please contact the study team.');}finally{if(old===undefined)delete process.env.VERCEL_ENV;else process.env.VERCEL_ENV=old;}
});
test('SUB_ADMIN may edit name/DOB but not arbitrary profile fields; mutation is audited',async()=>{
 const session={adminRecordId:'fake-admin',email:'fake@example.test',role:'SUB_ADMIN',iat:Math.floor(Date.now()/1000)-1,exp:Math.floor(Date.now()/1000)+300};const events=[];let updated;
 const route=load('src/app/api/admin/patients/[id]/route.ts',{
 'src/lib/auth.ts':{getAdminSessionFromCookies:()=>session},'src/lib/patientCode.ts':{getStudyTimezone:async()=> 'America/Phoenix'},
 'src/lib/db.ts':{prisma:{adminUser:{findUnique:async()=>session},auditLog:{create:async({data})=>events.push(data)},patient:{update:async({data})=>{updated=data;return {id:'fake-patient',patientId:'SL01'};}}}}});
 const call=(body)=>route.PATCH(new NextRequest('https://example.test/api/admin/patients/fake',{method:'PATCH',body:JSON.stringify(body)}),{params:Promise.resolve({id:'fake-patient'})});
 assert.equal((await call({firstName:'Fake',lastName:'Person',dob:'1990-01-01'})).status,200);assert.equal(updated.firstName,'Fake');assert.ok(events.some(e=>e.action==='EDIT'&&e.role==='SUB_ADMIN'));
 assert.equal((await call({dob:'2024-02-30'})).status,400);assert.equal((await call({patientId:'FORGED'})).status,400);
});
