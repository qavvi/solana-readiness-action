import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { linkSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";
import { authorityDevnet } from "@qavvi/capsules/authorities";
import { createAuthorityLock } from "@qavvi/capsules/authority-lock";
import qavvi from "../fixtures/qavvi.json" with { type: "json" };
import { digest, pretty, signedFiles } from "./approval.mjs";

const pin = "496439788061ba2e593e5c6b6f2b9000c885f9a69fe8592f04813a5f5fd3b47a";
const lock = readFileSync("fixtures/qavvi.lock.json", "utf8");
const live = { live:"true", record:"" };

function run(t, inputs={}, { expected="", record=qavvi, baseline=lock, setup, rpc="", hidden=[] }={}) {
  const dir = mkdtempSync(join(tmpdir(),"qavvi-authorities-"));
  t.after(() => rmSync(dir,{recursive:true,force:true}));
  const root = join(dir,"workspace");
  mkdirSync(root);
  mkdirSync(join(root,"files"));
  const data = typeof record === "string" || Buffer.isBuffer(record) ? record : JSON.stringify(record);
  writeFileSync(join(root,"files/input.json"),data);
  writeFileSync(join(root,"lock.json"),baseline);
  const env = {
    GITHUB_WORKSPACE:root,
    GITHUB_OUTPUT:join(dir,"outputs"),
    GITHUB_STEP_SUMMARY:join(dir,"summary"),
    RPC_TEST:rpc, RPC_LOG:join(dir,"requests"),
    QAVVI_AUTHORITY_RPC_URL:"https://private-canary.invalid/",
    DEV_FIXTURE:join(dir,"devnet.json"),
    INPUT_SHA256:pin, INPUT_LOCK:"lock.json", INPUT_RECORD:"files/input.json",
  };
  writeFileSync(env.DEV_FIXTURE,data);
  writeFileSync(env.RPC_LOG,"");
  for(const [key,value] of Object.entries(inputs)) env["INPUT_"+key.toUpperCase()]=value;
  setup?.(root);
  const processResult=spawnSync(process.execPath,[
    "--import",resolve("test/rpc.mjs"),resolve("dist/index.mjs"),
  ],{ env,cwd:root,encoding:"utf8",timeout:10000 });
  assert.equal(processResult.status,expected?1:0,processResult.stderr);
  const raw=readFileSync(env.GITHUB_OUTPUT,"utf8");
  const summary=readFileSync(env.GITHUB_STEP_SUMMARY,"utf8");
  const calls=readFileSync(env.RPC_LOG,"utf8").trim().split("\n").filter(Boolean).map(line=>JSON.parse(line));
  if(!rpc) assert.equal(calls.length,0);
  assert.ok(raw.length<1024 && summary.length<2048);
  assert.ok(processResult.stdout.includes(summary));
  const lines=raw.trim().split("\n");
  for(const line of lines) assert.match(line,/^[a-z-]+=[a-z0-9,-]*$/);
  const outputs=Object.fromEntries(lines.map(s=>s.split("=")));
  assert.equal(outputs.passed,String(!expected));
  assert.equal(outputs.issues,expected);
  const logged=[summary,raw,processResult.stderr,processResult.stdout].join("\n");
  for(const privateText of ["::warning::","private-canary",root,qavvi.address,pin,qavvi.account.data[0].slice(0,40),...hidden])
    assert.ok(!logged.includes(privateText));
  if(expected) assert.match(processResult.stderr,/::error::/);
  return {outputs,summary,calls};
}

function minted(edit) {
  const record=structuredClone(qavvi);
  const bytes=Buffer.from(qavvi.account.data[0],"base64");
  const changed=edit(bytes)??bytes;
  record.account.space=changed.length;
  record.account.data[0]=changed.toString("base64");
  return record;
}
function reviewed(records) {
  return createAuthorityLock(records, {
    addresses:records.map(r=>r.address),
    genesisHash:records[0].genesisHash,
  });
}

test("recorded Qavvi mint passes offline with bounded summary and exact metrics",t=>{
  const {outputs}=run(t,{"min-slot":String(qavvi.slot)});
  assert.deepEqual(outputs,{
    passed:"true",issues:"",source:"record",network:"mainnet",
    "baseline-slot":String(qavvi.slot),slot:String(qavvi.slot),
    accounts:"1","changed-accounts":"0","changed-fields":"0",
    "deployment-changed":"false","incomplete-accounts":"0",complete:"true",
  });
  const newer=minted(bytes=>{bytes[36]^=1;});
  newer.slot++;
  const check=run(t,{}, {record:[newer]});
  assert.equal(check.outputs.slot,String(newer.slot));
});

test("drift and incomplete coverage stop the job with separate counts",t=>{
  const mintedAgain=minted(bytes=>{bytes[0]=1; bytes.fill(4,4,36);});
  const {outputs}=run(t,{}, {record:mintedAgain, expected:"authority-drift"});
  assert.equal(outputs["changed-accounts"],"1");
  assert.equal(outputs["changed-fields"],"1");
  assert.equal(outputs.complete,"true");
  const unknown=minted(bytes=>Buffer.concat([bytes,Buffer.of(200,0,1,0,3)]));
  const result=run(t,{}, {record:unknown,expected:"authority-drift,incomplete"});
  assert.equal(result.outputs["incomplete-accounts"],"1");
  assert.equal(result.outputs.complete,"false");
});

test("program code changes are distinct from authority changes",t=>{
  const pointer=Buffer.from("AgAAAHl6ah6kdAyDY21qW3LWVdl6d1aeUeNVDASK8t+rmLwX","base64");
  const bytes=Buffer.alloc(45+64);
  bytes[0]=3;
  bytes[4]=1;
  bytes.set([127,69,76,70,2,1,1],45);
  const account=(value,executable)=>({
    owner:"BPFLoaderUpgradeab1e11111111111111111111111",
    data:[value.toString("base64"),"base64"],space:value.length,executable
  });
  const sample={...qavvi,address:"4BXR6Y9BbvzQ6eKwBvsdMpKfCrL1JHntmkJGbg7eQVfi",
    account:account(pointer,true),programData:account(bytes,false)};
  const {text,sha256}=reviewed([sample]);
  bytes[100]=1;
  sample.programData=account(bytes,false);
  const {outputs}=run(t,{sha256},{baseline:text,record:sample,expected:"authority-drift"});
  assert.equal(outputs["deployment-changed"],"true");
  assert.equal(outputs["changed-fields"],"1");
});

test("ten records in lock order pass and one inconsistent slot fails",t=>{
  const records = Array.from({length:10},(_,i)=>({
    ...minted(bytes=>bytes.subarray(0,82)),
    address:"1111111111111111111111111111111"+String.fromCharCode(65+i+(i>=8?1:0)),
  }));
  const {text,sha256}=reviewed(records);
  const {outputs}=run(t,{sha256},{baseline:text,record:records});
  assert.equal(outputs.accounts,"10");
  run(t,{sha256},{baseline:text,record:records.slice().reverse(),expected:"invalid-record"});
  records.at(-1).slot++;
  run(t,{sha256},{baseline:text,record:records,expected:"invalid-record"});
});

test("reject missing or conflicting flags and malformed slot values before reading",t=>{
  for(const bad of [
    {lock:""},{sha256:""},{sha256:pin.toUpperCase()},{sha256:pin+"\n::warning::private-canary"},
    {record:""},{live:"true"},{live:"yes"},{network:"testnet"},{record:"",live:"True"},
  ]) run(t,bad,{expected:"invalid-policy"});
  for(const value of ["0","-3","1e4","1.1","01","9007199254740992","false"])
    run(t,{"min-slot":value},{expected:"invalid-policy"});
});

test("checksum and network are required before the first live read",t=>{
  for(const flags of [{sha256:"0".repeat(64)},{network:"devnet"}])
    run(t,{...live,...flags},{expected:"invalid-lock"});
  for(const baseline of [lock.trimEnd(),"\uFEFF"+lock,Buffer.alloc(131073)])
    run(t,live,{baseline,expected:"invalid-lock"});
});

test("path traversal, symlink components, hard links and non-files are rejected",t=>{
  const setup=root=>{
    symlinkSync("files",join(root,"links"),"dir");
    symlinkSync("files/input.json",join(root,"linked.json"));
    symlinkSync("lock.json",join(root,"linked-lock"));
    linkSync(join(root,"../devnet.json"),join(root,"hardlink"));
  };
  for(const record of ["/tmp/private-canary","../devnet.json","links/input.json","linked.json",
    "hardlink","files","files//input.json","files/../lock.json","C:\\input.json","//host/root","x\n::warning::private-canary"])
    run(t,{record},{expected:"invalid-record",setup});
  run(t,{lock:"linked-lock"},{expected:"invalid-lock",setup});
});

test("oversized data, invalid text, unsuitable accounts and stale slots stop comparison",t=>{
  for(const record of [
    Buffer.alloc(4*1024*1024+1),Buffer.of(0xff),"private-canary\n::warning::",null,
    {...qavvi,slot:qavvi.slot-1},{...qavvi,genesisHash:authorityDevnet},[],
  ]) {
    const {outputs}=run(t,{}, {record,expected:"invalid-record"});
    assert.deepEqual(Object.keys(outputs),["passed","issues"]);
  }
  run(t,{"min-slot":String(qavvi.slot+1)},{expected:"invalid-record"});
});

test("live opt-in reads only public genesis and one finalized account batch with floor",t=>{
  const slot=qavvi.slot+2;
  const {calls,outputs}=run(t,{...live,"min-slot":String(slot)},{rpc:"match"});
  assert.deepEqual(calls.map(c=>c.method),["getGenesisHash","getMultipleAccounts"]);
  assert.equal(outputs.source,"live");
  assert.equal(outputs.slot,String(qavvi.slot+10));
  for(const request of calls){
    assert.equal(request.url,"https://api.mainnet-beta.solana.com/");
    assert.equal(request.redirect,"error");
    assert.equal(request.credentials,"omit");
  }
  const [keys,options]=calls[1].params;
  assert.equal(keys[0],qavvi.address);
  assert.equal(keys.length,2);
  assert.deepEqual(options,{encoding:"base64",commitment:"finalized",minContextSlot:slot});
});

test("live devnet requires an explicit network and corresponding lock",t=>{
  const record={...qavvi,genesisHash:authorityDevnet};
  const {text,sha256}=reviewed([record]);
  const {calls,outputs}=run(t,{...live,network:"devnet",sha256},{record,baseline:text,rpc:"devnet"});
  assert.equal(outputs.network,"devnet");
  assert.equal(calls[0].url,"https://api.devnet.solana.com/");
});

test("live mismatch, missing account, RPC outage or stale evidence fail without retry",t=>{
  for(const rpc of ["network","outage","missing","changed"]){
    const expected=rpc==="changed"?"authority-drift":"live-unavailable";
    const {calls}=run(t,live,{expected,rpc});
    assert.equal(calls.length,["network","outage"].includes(rpc)?1:2);
  }
  run(t,{...live,"min-slot":String(qavvi.slot+11)},{rpc:"match",expected:"live-unavailable"});
});

const signed = signedFiles(lock);
const trust = JSON.parse(signed.policy);
const envelope = JSON.parse(signed.approval);
const hidden = [
  trust.applicationId, digest(signed.policy), "signatures.json", "policy.json",
  ...trust.publicKeys.map(value => value.slice(0, 32)),
  ...envelope.signatures.flatMap(row => [row.keyId, row.signatureBase64.slice(0, 32)]),
];
function approved(t, inputs = {}, { policy = signed.policy, approval = signed.approval, setup, ...rest } = {}) {
  return run(t, {
    sha256: "", approval: "signatures.json", policy: "policy.json", "policy-sha256": digest(policy), ...inputs,
  }, {
    ...rest, hidden,
    setup(root) {
      writeFileSync(join(root, "signatures.json"), approval);
      writeFileSync(join(root, "policy.json"), policy);
      setup?.(root);
    },
  });
}

test("the signed gate accepts two approvals for the recorded lock and fresh evidence", t => {
  for (const rpc of ["", "match"]) {
    const { outputs, summary, calls } = approved(t, rpc ? live : {}, { rpc });
    assert.equal(outputs["approval-count"], "2");
    assert.equal(outputs["approval-sequence"], "17");
    assert.equal(outputs.source, rpc ? "live" : "record");
    assert.match(summary, /Verified release sequence 17 with 2 distinct ML-DSA-65 keys/);
    assert.equal(calls.length, rpc ? 2 : 0);
  }
  const record = { ...qavvi, genesisHash: authorityDevnet };
  const { text } = reviewed([record]);
  const dev = approved(t, { network: "devnet" }, { record, baseline: text, ...signedFiles(text) });
  assert.equal(dev.outputs.network, "devnet");
});

test("an approved baseline still fails on authority drift or old snapshots", t => {
  const { outputs } = approved(t, live, { rpc: "changed", expected: "authority-drift" });
  assert.equal(outputs["approval-count"], "2");
  assert.equal(outputs["changed-fields"], "1");
  const stale = approved(t, { "min-slot": String(qavvi.slot + 1) }, { expected: "invalid-record" });
  assert.deepEqual(Object.keys(stale.outputs), ["passed", "issues"]);
});

test("mixed modes and partial approval settings fail before any RPC calls", t => {
  for (const flags of [
    { sha256: pin }, { approval: "" }, { policy: "" }, { "policy-sha256": "" },
    { "policy-sha256": digest(signed.policy).toUpperCase() }, { policy: "", approval: "" },
  ]) approved(t, { ...live, ...flags }, { expected: "invalid-policy" });
  for (const extra of [{ approval: "approval" }, { policy: "policy" }, { "policy-sha256": pin }])
    run(t, { ...live, ...extra }, { expected: "invalid-policy" });
});

test("independent policy pin, network, quorum, sequence and trusted time are mandatory", t => {
  const expected = "invalid-approval";
  for (const change of [
    { "policy-sha256": pin }, { network: "devnet" }, { "policy-sha256": "0".repeat(64) },
  ]) approved(t, { ...live, ...change }, { expected });
  for (const policy of [
    pretty({ ...trust, now: envelope.statement.issuedAt }),
    pretty({ ...trust, minSequence: 18 }), pretty({ ...trust, threshold: 3 }),
    pretty({ ...trust, sha256: "0".repeat(64) }), pretty({ ...trust, applicationId: "other-app" }),
    pretty({ ...trust, publicKeys: [trust.publicKeys[0], trust.publicKeys[2]] }),
    pretty({ ...trust, publicKeys: [trust.publicKeys[0], trust.publicKeys[0]] }),
    pretty(Object.fromEntries(Object.entries(trust).reverse())), signed.policy.trim(),
    signed.policy.replace('"threshold": 2', '"threshold": 1, "threshold": 2'),
    Buffer.alloc(32769),
  ]) approved(t, live, { expected, policy });
  for (const delta of [-3600, 3600])
    approved(t, live, { expected, ...signedFiles(lock, Math.floor(Date.now() / 1000) + delta) });
});

test("bad approval bytes, changed locks and duplicate signatures never reach the RPC", t => {
  const expected = "invalid-approval";
  const { statement, signatures } = envelope;
  for (const approval of [
    signed.approval.trimEnd(), "private-canary\n::warning::", Buffer.alloc(65537),
    pretty({ ...envelope, signatures: [signatures[0], signatures[0]] }),
    pretty({ ...envelope, signatures: [...signatures].reverse() }),
    pretty({ ...envelope, statement: { ...statement, sequence: 18 } }),
  ]) approved(t, live, { expected, approval });
  approved(t, live, { expected, baseline: lock + "\n" });
});

test("approval files use the same workspace constraints as the lock", t => {
  for (const input of ["approval", "policy"]) {
    const file = input === "approval" ? "signatures.json" : "policy.json";
    const setup = root => symlinkSync(file, join(root, "linked"));
    for (const name of ["../" + file, "linked", "files/../" + file, "/tmp/" + file])
      approved(t, { ...live, [input]: name }, { setup, expected: "invalid-approval" });
  }
});

test("an approval expiring while the RPC is in flight no longer authorizes the result", t => {
  const { calls, outputs } = approved(t, live, { rpc: "expire", expected: "invalid-approval" });
  assert.equal(calls.length, 2);
  assert.deepEqual(Object.keys(outputs), ["passed", "issues"]);
});
