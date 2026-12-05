// Reads FEZ_SECRET_KEY, FEZ_USER_ID, FEZ_PASSWORD from the .env path given; never prints them.
const fs=require('fs');const env=fs.readFileSync(process.argv[2],'utf8');const g=k=>(env.match(new RegExp('^'+k+'=(.+)$','m'))||[])[1]?.trim();
const key=g('FEZ_SECRET_KEY'),user=g('FEZ_USER_ID'),pass=g('FEZ_PASSWORD');
if(!user||!pass){console.log('Add FEZ_USER_ID and FEZ_PASSWORD to server/.env first');process.exit(1);}
const j=async(B,p,body,tok)=>{const r=await fetch(B+p,{method:'POST',headers:{'Content-Type':'application/json','secret-key':key,...(tok?{Authorization:'Bearer '+tok}:{})},body:JSON.stringify(body),signal:AbortSignal.timeout(30000)});return {http:r.status,b:await r.json().catch(()=>null)};};
(async()=>{for(const [env,B] of [['sandbox','https://apisandbox.fezdelivery.co/v1'],['live','https://api.fezdelivery.co/v1']]){
 const a=await j(B,'/user/authenticate',{user_id:user,password:pass});const tok=a.b?.authDetails?.authToken||a.b?.authToken;
 console.log(`\n[${env}] login: ${a.http} ${a.b?.status||''} ${a.b?.description||''}`);if(!tok)continue;
 for(const kg of [1,18,34,90,170,340]){const c=await j(B,'/order/cost',{state:'Lagos',pickUpState:'FCT',weight:kg},tok);
  console.log(`  FCT→Lagos ${String(kg).padStart(3)} kg: ${c.b?.status==='Success'?'₦'+c.b.totalCost+' (cost '+c.b.cost?.cost+' + VAT '+c.b.vat?.vatAmount+' + surcharge '+(c.b.surcharge?.totalAmount||0)+')':c.http+' '+(c.b?.description||'')}`);}
}})().catch(e=>console.log('ERR',e.message));
