import {test} from 'node:test';
import assert from 'node:assert/strict';
import {activeMarket, parseMarkets, validateStep, buildPayload, mapServerErrors, composeAddress} from './market.ts';

const GB = {id:'GB-ENG',name:'England',country:'GB',currency:'GBP',defaultLocale:'en-GB',callingCode:'+44',
  postcode:{required:true,pattern:'^[A-Z]{1,2}\\d[A-Z\\d]? ?\\d[A-Z]{2}$'},subdivisionLabel:null};
const NG = {...GB,id:'NG',name:'Nigeria',country:'NG',currency:'NGN',callingCode:'+234',postcode:{required:false,pattern:'^\\d{6}$'},subdivisionLabel:'State'};
const base = {businessName:'Soho Cellars',slug:'soho-cellars',businessType:'Liquor Store',description:'',addressFormatted:'',addressLat:null,addressLon:null,
  city:'London',state:'',postcode:'w1d 3rb',contactName:'Pat Example',contactRole:'Owner',email:'pat@example.com',phone:'+44 7700 900123',
  cacNumber:'',cacDoc:'',tin:'',bvn:'',idType:'International Passport',idNumber:'P1234567',bankName:'Test Bank',bankAccountNumber:'gb29 nwbk 6016 1331 9268 19',
  bankAccountName:'Soho Cellars Ltd',nafdacRequired:null,nafdacNumber:'',ageConfirmed:true,termsAccepted:true,dataConsent:true,plan:'starter',
  market:'GB-ENG',street:'1 Dean Street',companyNumber:'01234567',vatNumber:''};

test('market list: only well-formed entries; NG id or unknown id means the Nigerian form', () => {
  const list = parseMarkets({data:{markets:[NG,GB,{id:'BAD'}]}});
  assert.deepEqual(list.map(m=>m.id), ['NG','GB-ENG']);
  assert.deepEqual(parseMarkets(null), []);
  assert.equal(activeMarket(list,'NG'), null);
  assert.equal(activeMarket(list,'IT-MI'), null);
  assert.equal(activeMarket(list,'GB-ENG').currency, 'GBP');
});

test('Nigerian rules are unchanged (same messages as before the move)', () => {
  const ng = {...base, market:'NG', phone:'+44 7700 900123', bankAccountNumber:'123', cacNumber:'', bvn:''};
  assert.equal(validateStep(2, ng, null).phone, 'Enter a valid Nigerian phone number (e.g. +234 801 234 5678)');
  const legal = validateStep(3, ng, null);
  assert.equal(legal.cacNumber, 'CAC registration number is required');
  assert.equal(legal.bvn, 'BVN is required');
  assert.equal(legal.bankAccountNumber, 'Account number must be exactly 10 digits');
  assert.equal(validateStep(1, {...ng, addressFormatted:'x'}, null).addressFormatted, 'Please pin your location on the map');
  assert.deepEqual(validateStep(2, {...ng, phone:'08012345678'}, null), {});
});

test('international rules: postcode, phone calling code, no Nigerian fields required', () => {
  assert.deepEqual(validateStep(1, base, GB), {});
  assert.deepEqual(validateStep(2, base, GB), {});
  assert.deepEqual(validateStep(3, base, GB), {}, 'no CAC/TIN/BVN/NAFDAC needed');
  assert.match(validateStep(1, {...base, postcode:'12345'}, GB).postcode, /valid England postcode/);
  assert.equal(validateStep(1, {...base, postcode:''}, GB).postcode, 'Postcode is required');
  assert.match(validateStep(2, {...base, phone:'+2348012345678'}, GB).phone, /starting \+44/);
  const legal = validateStep(3, {...base, companyNumber:'', bankAccountNumber:'12', ageConfirmed:false}, GB);
  assert.deepEqual(Object.keys(legal).sort(), ['ageConfirmed','bankAccountNumber','companyNumber']);
});

test('Nigerian payload carries no new keys; international payload carries no Nigerian ones', () => {
  const ngForm = {...base, market:'NG'};
  const ngBody = buildPayload(ngForm, null);
  for (const k of ['market','street','companyNumber','vatNumber']) assert.equal(k in ngBody, false, k);
  assert.equal(ngBody.cacNumber, '');
  const gbBody = buildPayload(base, GB);
  for (const k of ['cacNumber','cacDoc','tin','bvn','nafdacRequired','nafdacNumber']) assert.equal(k in gbBody, false, k);
  assert.equal(gbBody.market, 'GB-ENG');
  assert.equal(gbBody.phone, '+447700900123');
  assert.equal(gbBody.bankAccountNumber, 'GB29NWBK60161331926819');
  assert.equal(gbBody.vatNumber, undefined);
  assert.equal(gbBody.addressLat, undefined);
  assert.equal(gbBody.addressFormatted, '1 Dean Street, London, w1d 3rb, United Kingdom');
  assert.equal(composeAddress({street:'Via Roma 1',city:'Milano',state:'MI',postcode:'20121'}, {...GB,country:'IT'}), 'Via Roma 1, Milano, MI, 20121, Italy');
});

test('server field errors land on the earliest step with a readable message', () => {
  const r = mapServerErrors({errors:{phone:'PHONE_NOT_IN_MARKET', postcode:'postcode:ADDRESS_POSTCODE_INVALID', companyNumber:'Invalid value', nonsense:'x'}});
  assert.equal(r.step, 1);
  assert.equal(r.errors.postcode, 'Enter a valid postcode');
  assert.match(r.errors.phone, /international format/);
  assert.equal(r.errors.companyNumber, 'Please check this field');
  assert.equal('nonsense' in r.errors, false);
  assert.deepEqual(mapServerErrors({message:'x'}), {errors:{}, step:null});
});
