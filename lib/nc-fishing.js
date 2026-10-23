'use strict';

const fs = require('fs');
const path = require('path');

const DATA_PATH = path.join(__dirname, '..', 'data', 'nc.json');

let cached;

function loadBundle() {
  if (!cached) {
    cached = JSON.parse(fs.readFileSync(DATA_PATH, 'utf8'));
  }
  return cached;
}

function normalizeToken(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[.']/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function disclaimer(asOf) {
  return `As of ${asOf}. Verify with NC Wildlife Resources Commission before fishing.`;
}

function harvestReportingNote(bundle) {
  const m = bundle.mandatory_harvest_reporting;
  if (!m) return null;
  return `${m.requirement} Report at ${m.report_url}`;
}

function bundleAsOf(bundle) {
  return bundle.bundle_as_of || 'unknown';
}

function normalizeSpeciesQuery(species) {
  const q = normalizeToken(species);
  const aliases = {
    bass: 'largemouth_bass',
    largemouth: 'largemouth_bass',
    'largemouth bass': 'largemouth_bass',
    smallmouth: 'smallmouth_bass',
    'smallmouth bass': 'smallmouth_bass',
    crappie: 'crappie',
    'black crappie': 'crappie',
    'white crappie': 'crappie',
    striper: 'striped_bass_inland_impoundment',
    'striped bass': 'striped_bass_inland_impoundment',
    'striped bass hybrid': 'striped_bass_inland_impoundment',
    'bodie bass': 'striped_bass_inland_impoundment',
    walleye: 'walleye',
    musky: 'muskellunge',
    muskellunge: 'muskellunge',
    'red drum': 'red_drum',
    'spotted sea trout': 'spotted_sea_trout',
    'spotted seatrout': 'spotted_sea_trout',
    'speckled trout': 'spotted_sea_trout',
    flounder: 'flounder',
    weakfish: 'weakfish',
    'gray trout': 'weakfish',
    trout: 'mountain_trout',
    'mountain trout': 'mountain_trout',
    catfish: 'bullheads',
    bullhead: 'bullheads',
    mullet: 'mullet',
    shad: 'shad',
    sauger: 'sauger',
    kokanee: 'kokanee_salmon',
    'white perch': 'white_perch',
    'white bass': 'white_bass',
    sunfish: 'sunfish',
    bluegill: 'sunfish',
    'rock bass': 'rock_bass',
    'alabama bass': 'alabama_spotted_bass',
    'spotted bass': 'alabama_spotted_bass',
  };
  if (aliases[q]) return aliases[q];
  const byId = loadBundle().species.find((s) => s.id === q.replace(/\s+/g, '_'));
  if (byId) return byId.id;
  const byName = loadBundle().species.find(
    (s) => normalizeToken(s.common_name) === q || normalizeToken(s.id) === q.replace(/\s+/g, '_')
  );
  return byName ? byName.id : null;
}

function findWaterbody(name) {
  const bundle = loadBundle();
  const q = normalizeToken(name);
  for (const wb of bundle.waterbodies) {
    if (normalizeToken(wb.id) === q.replace(/\s+/g, '_')) return wb;
    for (const alias of wb.names || []) {
      if (normalizeToken(alias) === q || q.includes(normalizeToken(alias)) || normalizeToken(alias).includes(q)) {
        return wb;
      }
    }
  }
  for (const cat of bundle.trout_water_categories) {
    if (normalizeToken(cat.name) === q || normalizeToken(cat.id) === q.replace(/\s+/g, '_')) {
      return { trout_category: cat };
    }
    if (q.includes('hatchery') && cat.id === 'hatchery_supported') return { trout_category: cat };
    if (q.includes('delayed harvest') && cat.id === 'delayed_harvest') return { trout_category: cat };
    if (q.includes('wild trout') && cat.id === 'wild_trout') return { trout_category: cat };
  }
  return null;
}

function speciesRecord(speciesId) {
  const bundle = loadBundle();
  return bundle.species.find((s) => s.id === speciesId) || null;
}

function speciesLimits(species, state = 'NC') {
  const bundle = loadBundle();
  const asOf = bundleAsOf(bundle);
  if (normalizeToken(state) !== 'nc') {
    return {
      state,
      supported: false,
      message: `This plugin only covers North Carolina (NC). ${disclaimer(asOf)}`,
    };
  }

  const speciesId = normalizeSpeciesQuery(species);
  if (!speciesId) {
    return {
      state: 'NC',
      species_query: species,
      found: false,
      message: `No matching species in the NC v0.1 bundle. ${disclaimer(asOf)}`,
    };
  }

  if (speciesId === 'mountain_trout') {
    return {
      state: 'NC',
      species: 'Mountain trout (Public Mountain Trout Waters)',
      found: true,
      categories: bundle.trout_water_categories,
      note: 'Trout rules depend on water classification; use rules_for_water with a stream name or category.',
      disclaimer: disclaimer(asOf),
    };
  }

  const record = speciesRecord(speciesId);
  if (!record) {
    return {
      state: 'NC',
      species_query: species,
      found: false,
      message: `Species not in bundle. ${disclaimer(asOf)}`,
    };
  }

  const out = {
    state: 'NC',
    season: record.season,
    species: record.common_name,
    species_id: record.id,
    scope: record.scope,
    size_limit: record.size_limit,
    creel_limit: record.creel_limit,
    source_url: record.source_url,
    source_section: record.source_section,
    as_of: record.as_of,
    disclaimer: disclaimer(asOf),
  };
  const reportingIds = [
    'red_drum',
    'flounder',
    'spotted_sea_trout',
    'striped_bass_inland_impoundment',
    'weakfish',
  ];
  if (record.harvest_reporting) {
    out.harvest_reporting = record.harvest_reporting;
  } else if (reportingIds.includes(record.id)) {
    const note = harvestReportingNote(bundle);
    if (note) out.harvest_reporting = note;
  }
  if (record.changed_from_prior_season) {
    out.changed_from_prior_season = record.changed_from_prior_season;
  }
  return out;
}

function rulesForWater(name, state = 'NC') {
  const bundle = loadBundle();
  const asOf = bundleAsOf(bundle);
  if (normalizeToken(state) !== 'nc') {
    return {
      state,
      supported: false,
      message: `This plugin only covers North Carolina (NC). ${disclaimer(asOf)}`,
    };
  }

  const hit = findWaterbody(name);
  if (!hit) {
    return {
      state: 'NC',
      water_query: name,
      found: false,
      season: bundle.season,
      message: `Waterbody not in the v0.1 starter set. Try Jordan Lake, Falls Lake, Lake Norman, Shearon Harris, Kerr Lake, or a trout category name. ${disclaimer(asOf)}`,
    };
  }

  if (hit.trout_category) {
    const cat = hit.trout_category;
    return {
      state: 'NC',
      found: true,
      water: cat.name,
      classification: cat.id,
      season: cat.season_label || bundle.season,
      size_limit: cat.size_limit,
      creel_limit: cat.creel_limit,
      gear: cat.gear,
      open_season: cat.season,
      notes: cat.notes || null,
      source_url: cat.source_url,
      source_section: cat.source_section,
      as_of: cat.as_of,
      disclaimer: disclaimer(asOf),
    };
  }

  const wb = hit;
  const statewideNotes = [
    {
      note: 'Unless listed below, statewide warmwater game fish limits from the 2026–27 digest apply (e.g., largemouth/smallmouth bass 14-inch / 5 fish).',
      source_url: 'https://www.eregulations.com/assets/docs/guides/26NCAB_LR2.pdf',
      source_section: 'Warmwater Game Fish statewide defaults, pp. 28–31',
      as_of: wb.as_of,
      season: wb.season,
    },
  ];

  return {
    state: 'NC',
    found: true,
    water: wb.names[0],
    water_id: wb.id,
    type: wb.type,
    counties: wb.counties || null,
    season: wb.season,
    special_rules: wb.rules,
    related_waters: wb.related_waters || null,
    statewide_baseline: statewideNotes,
    mandatory_harvest_reporting: bundle.mandatory_harvest_reporting || null,
    source_url: wb.source_url,
    source_section: wb.source_section,
    as_of: wb.as_of,
    disclaimer: disclaimer(asOf),
  };
}

function listSources() {
  const bundle = loadBundle();
  const asOf = bundleAsOf(bundle);
  return {
    state: 'NC',
    season: bundle.season,
    digest_effective: bundle.digest_effective || null,
    bundle_as_of: asOf,
    sources: bundle.sources,
    mandatory_harvest_reporting: bundle.mandatory_harvest_reporting || null,
    rule_changes_from_2025_26: bundle.rule_changes_from_2025_26 || [],
    data_file: 'data/nc.json',
    gaps_todo: bundle.gaps_todo,
    disclaimer: disclaimer(asOf),
  };
}

function validateBundleRecords(bundle) {
  const errors = [];
  const requireFields = (obj, fields, label) => {
    for (const f of fields) {
      if (obj[f] === undefined || obj[f] === null || obj[f] === '') {
        errors.push(`${label} missing ${f}`);
      }
    }
  };

  for (const s of bundle.sources) {
    requireFields(s, ['id', 'url', 'as_of', 'season'], `source ${s.id || '?'}`);
  }
  for (const s of bundle.species) {
    requireFields(s, ['id', 'source_url', 'as_of', 'season'], `species ${s.id || '?'}`);
  }
  for (const wb of bundle.waterbodies) {
    requireFields(wb, ['id', 'source_url', 'as_of', 'season'], `waterbody ${wb.id || '?'}`);
    for (const r of wb.rules || []) {
      requireFields(r, ['species_id', 'source_url', 'as_of', 'season'], `rule on ${wb.id}`);
    }
  }
  for (const cat of bundle.trout_water_categories) {
    requireFields(cat, ['id', 'source_url', 'as_of'], `trout category ${cat.id || '?'}`);
  }
  return errors;
}

module.exports = {
  loadBundle,
  disclaimer,
  harvestReportingNote,
  bundleAsOf,
  speciesLimits,
  rulesForWater,
  listSources,
  validateBundleRecords,
  normalizeSpeciesQuery,
  findWaterbody,
  DATA_PATH,
};
