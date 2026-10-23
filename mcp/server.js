#!/usr/bin/env node
'use strict';

const {
  speciesLimits,
  rulesForWater,
  listSources,
  bundleAsOf,
  loadBundle,
} = require('../lib/nc-fishing.js');

const PROTOCOL_VERSION = '2024-11-05';
const SERVER_INFO = { name: 'nc-fishing-rules', version: '0.1.0' };

const TOOLS = [
  {
    name: 'rules_for_water',
    description:
      'North Carolina inland fishing rules for a named waterbody or trout water category. Returns special size/creel limits when encoded.',
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Waterbody or trout category name (e.g. Jordan Lake, Lake Norman, hatchery supported trout)' },
        state: { type: 'string', description: 'US state code; only NC is supported', default: 'NC' },
      },
      required: ['name'],
    },
  },
  {
    name: 'species_limits',
    description: 'North Carolina statewide (or default-scope) size and creel limits for a major inland game species.',
    inputSchema: {
      type: 'object',
      properties: {
        species: { type: 'string', description: 'Species common name or id (e.g. largemouth bass, crappie, walleye)' },
        state: { type: 'string', default: 'NC' },
      },
      required: ['species'],
    },
  },
  {
    name: 'sources',
    description: 'List official NC Wildlife Resources Commission source URLs used in this data bundle, plus known gaps.',
    inputSchema: {
      type: 'object',
      properties: {},
    },
  },
];

function send(msg) {
  process.stdout.write(`${JSON.stringify(msg)}\n`);
}

function toolResult(payload) {
  const text = typeof payload === 'string' ? payload : JSON.stringify(payload, null, 2);
  return { content: [{ type: 'text', text }] };
}

function handleToolCall(name, args) {
  loadBundle();
  const asOf = bundleAsOf(loadBundle());
  if (name === 'rules_for_water') {
    const result = rulesForWater(args.name, args.state || 'NC');
    if (!result.disclaimer) result.disclaimer = `As of ${asOf}. Verify with NC Wildlife Resources Commission before fishing.`;
    return toolResult(result);
  }
  if (name === 'species_limits') {
    const result = speciesLimits(args.species, args.state || 'NC');
    if (!result.disclaimer && !result.message?.includes('Verify with NC Wildlife')) {
      result.disclaimer = `As of ${asOf}. Verify with NC Wildlife Resources Commission before fishing.`;
    }
    return toolResult(result);
  }
  if (name === 'sources') {
    return toolResult(listSources());
  }
  throw new Error(`Unknown tool: ${name}`);
}

function handleMessage(msg) {
  if (msg.method === 'initialize') {
    send({
      jsonrpc: '2.0',
      id: msg.id,
      result: {
        protocolVersion: PROTOCOL_VERSION,
        capabilities: { tools: {} },
        serverInfo: SERVER_INFO,
      },
    });
    return;
  }

  if (msg.method === 'notifications/initialized') {
    return;
  }

  if (msg.method === 'ping') {
    send({ jsonrpc: '2.0', id: msg.id, result: {} });
    return;
  }

  if (msg.method === 'tools/list') {
    send({ jsonrpc: '2.0', id: msg.id, result: { tools: TOOLS } });
    return;
  }

  if (msg.method === 'tools/call') {
    try {
      const result = handleToolCall(msg.params.name, msg.params.arguments || {});
      send({ jsonrpc: '2.0', id: msg.id, result });
    } catch (err) {
      send({
        jsonrpc: '2.0',
        id: msg.id,
        result: {
          content: [{ type: 'text', text: `Error: ${err.message}` }],
          isError: true,
        },
      });
    }
    return;
  }

  if (msg.id !== undefined) {
    send({
      jsonrpc: '2.0',
      id: msg.id,
      error: { code: -32601, message: `Method not found: ${msg.method}` },
    });
  }
}

let buffer = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk) => {
  buffer += chunk;
  let idx;
  while ((idx = buffer.indexOf('\n')) !== -1) {
    const line = buffer.slice(0, idx).trim();
    buffer = buffer.slice(idx + 1);
    if (!line) continue;
    let msg;
    try {
      msg = JSON.parse(line);
    } catch {
      continue;
    }
    handleMessage(msg);
  }
});
