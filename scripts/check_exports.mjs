import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {importProposals,isVerified} from '../src/domain/research.ts';
const json=JSON.parse(readFileSync('output/research/candidates.json','utf8')).proposals;
const csv=importProposals(readFileSync('output/research/candidates.csv','utf8'),true);
assert.equal(csv.length,json.length);
for(const record of csv){
  const original=json.find(p=>p.id===record.id);
  for(const field of ['qid','property','proposed_value','source_urls','source_date','provenance','match_id','review_history'])assert.deepEqual(record[field],original[field]);
  assert.equal(isVerified(record),false);
}
console.log(`${csv.length} actual candidate CSV rows round-trip with provenance; 0 verified.`);
