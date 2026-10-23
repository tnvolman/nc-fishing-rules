#!/usr/bin/env node
'use strict';

const { spawn } = require('child_process');
const path = require('path');
const {
  loadBundle,
  validateBundleRecords,
  speciesLimits,
  rulesForWater,
  listSources,
  findWaterbody,
} = require('../lib/nc-fishing.js');

const SERVER = path.join(__dirname, '..', 'mcp', 'server.js');

let passed = 0;
let failed = 0;

function ok(name) {
  passed += 1;
  console.log(`  ok  ${name}`);
}

function fail(name, detail) {
  failed += 1;
  console.log(` FAIL ${name}${detail ? `: ${detail}` : ''}`);
}

function assert(cond, name, detail) {
  if (cond) ok(name);
  else fail(name, detail);
}

function testSchema() {
  console.log('schema validation');
  const bundle = loadBundle();
  const errors = validateBundleRecords(bundle);
  assert(errors.length === 0, 'all records have source and as_of', errors.join('; '));
  assert(bundle.species.length >= 10, 'species bundle non-empty');
  assert(bundle.waterbodies.length >= 4, 'waterbody starter set present');
}

function testLookups() {
  console.log('lookups');
  const crappie = speciesLimits('crappie');
  assert(crappie.found !== false && crappie.size_limit, 'species_limits crappie');
  assert(
    (crappie.disclaimer || '').includes('Verify with NC Wildlife Resources Commission'),
    'species_limits includes disclaimer'
  );

  const norman = rulesForWater('Lake Norman');
  assert(norman.found === true, 'rules_for_water Lake Norman');
  const crappieRule = (norman.special_rules || []).find((r) => r.species_id === 'crappie');
  assert(crappieRule && crappieRule.size_limit.includes('8'), 'Lake Norman crappie 8-inch rule');

  const hatchery = rulesForWater('hatchery supported trout');
  assert(hatchery.found === true && hatchery.creel_limit.includes('7'), 'trout hatchery category');

  const miss = rulesForWater('Lake Waccamaw');
  assert(miss.found === false, 'unknown water returns not found');

  const sources = listSources();
  assert(sources.sources.length >= 2, 'sources() lists ncwildlife URLs');
  assert(sources.disclaimer.includes('Verify with NC Wildlife'), 'sources disclaimer');
  assert(sources.mandatory_harvest_reporting?.report_url?.includes('report-my-fish'), 'mandatory harvest reporting');

  const striper = speciesLimits('striped bass');
  assert(striper.size_limit.includes('20-inch'), 'striped bass inland 20-inch minimum 2026-27');

  const trout = speciesLimits('spotted seatrout');
  assert(trout.creel_limit.includes('3'), 'spotted seatrout 3-fish limit 2026-27');

  assert(findWaterbody('jordan')?.id === 'jordan_lake', 'alias jordan -> jordan_lake');
}

function mcpRoundTrip() {
  return new Promise((resolve, reject) => {
    console.log('mcp round-trip');
    const child = spawn(process.execPath, [SERVER], { stdio: ['pipe', 'pipe', 'inherit'] });
    let out = '';
    child.stdout.on('data', (d) => {
      out += d.toString();
    });

    const pending = new Map();
    let nextId = 1;

    function rpc(method, params) {
      const id = nextId++;
      const line = `${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`;
      child.stdin.write(line);
      return new Promise((res, rej) => {
        pending.set(id, { res, rej, method });
        setTimeout(() => rej(new Error(`timeout waiting for ${method}`)), 8000);
      });
    }

    function tryDrain() {
      const lines = out.split('\n');
      out = lines.pop() || '';
      for (const line of lines) {
        if (!line.trim()) continue;
        let msg;
        try {
          msg = JSON.parse(line);
        } catch {
          continue;
        }
        if (msg.id && pending.has(msg.id)) {
          const { res, rej, method } = pending.get(msg.id);
          pending.delete(msg.id);
          if (msg.error) rej(new Error(`${method}: ${msg.error.message}`));
          else res(msg.result);
        }
      }
    }

    child.stdout.on('data', tryDrain);

    (async () => {
      try {
        const init = await rpc('initialize', {
          protocolVersion: '2024-11-05',
          capabilities: {},
          clientInfo: { name: 'prove', version: '0.1.0' },
        });
        assert(init.protocolVersion, 'mcp initialize');
        child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' })}\n`);

        const tools = await rpc('tools/list', {});
        const names = (tools.tools || []).map((t) => t.name).sort();
        const expected = ['rules_for_water', 'species_limits', 'sources'].sort();
        assert(
          JSON.stringify(names) === JSON.stringify(expected),
          'mcp tools/list',
          names.join(',')
        );

        const call = await rpc('tools/call', {
          name: 'species_limits',
          arguments: { species: 'walleye', state: 'NC' },
        });
        const text = call.content?.[0]?.text || '';
        assert(text.includes('Walleye') && text.includes('Verify with NC Wildlife'), 'mcp tools/call walleye');

        child.stdin.end();
        child.on('close', (code) => {
          if (code !== 0 && code !== null) {
            fail('mcp server exit', `code ${code}`);
          } else {
            ok('mcp server clean exit');
          }
          resolve();
        });
      } catch (e) {
        child.kill();
        fail('mcp round-trip', e.message);
        resolve();
      }
    })();
  });
}

async function main() {
  console.log('nc-fishing-rules prove\n');
  testSchema();
  testLookups();
  await mcpRoundTrip();
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed > 0 ? 1 : 0);
}

main();
