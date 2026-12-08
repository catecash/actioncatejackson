import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (path) => JSON.parse(readFileSync(resolve(root, path), 'utf8'));
const schema = read('schemas/generation-response.schema.json');
const example = read('examples/arm-docs-generation-responses.json');
const document = read('examples/arm-docs-action-document.json');
const preview = read('examples/arm-docs-correction-preview.json');

function validateShape(value, rule, location) {
  if (rule.$ref) {
    const definition = rule.$ref.split('/').at(-1);
    return validateShape(value, schema.$defs[definition], location);
  }
  if (rule.const !== undefined) assert.deepEqual(value, rule.const, location);
  if (rule.enum) assert.ok(rule.enum.includes(value), `${location}: invalid enum`);
  if (rule.type === 'object') {
    assert.ok(value && typeof value === 'object' && !Array.isArray(value), `${location}: expected object`);
    for (const key of rule.required ?? []) assert.ok(Object.hasOwn(value, key), `${location}: missing ${key}`);
    if (rule.additionalProperties === false) {
      for (const key of Object.keys(value)) assert.ok(Object.hasOwn(rule.properties, key), `${location}: unexpected ${key}`);
    }
    for (const [key, child] of Object.entries(rule.properties ?? {})) {
      if (Object.hasOwn(value, key)) validateShape(value[key], child, `${location}.${key}`);
    }
  } else if (rule.type === 'array') {
    assert.ok(Array.isArray(value), `${location}: expected array`);
    assert.ok(value.length >= (rule.minItems ?? 0), `${location}: too few items`);
    if (rule.uniqueItems) assert.equal(new Set(value.map(JSON.stringify)).size, value.length, `${location}: duplicates`);
    value.forEach((item, index) => validateShape(item, rule.items, `${location}[${index}]`));
  } else if (rule.type === 'string') {
    assert.equal(typeof value, 'string', `${location}: expected string`);
    assert.ok(value.length >= (rule.minLength ?? 0), `${location}: too short`);
    if (rule.pattern) assert.match(value, new RegExp(rule.pattern), location);
  } else if (rule.type === 'integer') {
    assert.ok(Number.isInteger(value), `${location}: expected integer`);
    assert.ok(value >= (rule.minimum ?? -Infinity), `${location}: below minimum`);
  }
}

const seenProposalIds = new Set(['A0']);
for (const [index, response] of example.responses.entries()) {
  validateShape(response, schema, `response ${index + 1}`);
  assert.equal(response.requestKind, index === 0 ? 'trunk' : 'expand');
  assert.ok(seenProposalIds.has(response.targetActionId), `unknown expansion target ${response.targetActionId}`);
  for (const action of response.actions) {
    assert.equal(action.parentId, response.targetActionId);
    assert.ok(!seenProposalIds.has(action.id), `duplicate proposal ID ${action.id}`);
    seenProposalIds.add(action.id);
  }
}
const malformed = structuredClone(example.responses[0]);
delete malformed.actions[0].estimate;
assert.throws(() => validateShape(malformed, schema, 'malformed response'));

const actions = new Map(document.actions.map((action) => [action.id, action]));
assert.equal(actions.size, document.actions.length, 'action IDs must be unique');
assert.equal(actions.get('A0').parentId, null);
assert.equal(document.actions.length, 20);
const generated = example.responses.flatMap((response) => response.actions);
assert.equal(generated.length + 1, document.actions.length);
for (const proposal of generated) {
  const action = actions.get(proposal.id);
  assert.ok(action, `missing generated action ${proposal.id}`);
  assert.equal(action.parentId, proposal.parentId);
  assert.equal(action.text, proposal.text);
  assert.equal(action.modelProposedGrain, proposal.proposedGrain);
  assert.equal(action.estimate.minutes, proposal.estimate.minutes);
  assert.deepEqual(action.dependsOn, proposal.dependsOn);
}

const children = new Map(document.actions.map((action) => [action.id, []]));
for (const action of document.actions) {
  if (action.parentId !== null) {
    assert.ok(actions.has(action.parentId), `missing parent of ${action.id}`);
    children.get(action.parentId).push(action.id);
  }
  assert.ok(action.estimate.minutes > 0 && action.estimate.source === 'chatgpt', `missing model estimate ${action.id}`);
  assert.equal(action.effectiveGrain, action.userGrainOverride ?? action.modelProposedGrain);
  assert.ok(['not_started', 'in_progress', 'blocked', 'done', 'not_applicable'].includes(action.progress));
  for (const prerequisite of action.dependsOn) assert.ok(actions.has(prerequisite), `unknown dependency ${prerequisite}`);
}
for (const action of document.actions) {
  assert.equal(children.get(action.id).length === 0, action.effectiveGrain === 'fine', `grain mismatch ${action.id}`);
  const seen = new Set([action.id]);
  for (let parent = action.parentId; parent !== null; parent = actions.get(parent).parentId) {
    assert.ok(!seen.has(parent), `parent cycle at ${action.id}`);
    seen.add(parent);
  }
}

const dependencyState = new Map();
function dependencyPath(id, target) {
  if (id === target) return true;
  const key = `${id}:${target}`;
  if (dependencyState.has(key)) return dependencyState.get(key);
  dependencyState.set(key, false);
  const result = actions.get(id).dependsOn.some((parent) => dependencyPath(parent, target));
  dependencyState.set(key, result);
  return result;
}
for (const action of document.actions) assert.ok(!action.dependsOn.some((parent) => dependencyPath(parent, action.id)), `dependency cycle at ${action.id}`);
const cyclic = new Map([...actions].map(([id, action]) => [id, { ...action, dependsOn: [...action.dependsOn] }]));
cyclic.get('A1.1.1').dependsOn.push('A1.2');
function hasCycle(graph) {
  const active = new Set();
  const finished = new Set();
  function visit(id) {
    if (active.has(id)) return true;
    if (finished.has(id)) return false;
    active.add(id);
    if (graph.get(id).dependsOn.some(visit)) return true;
    active.delete(id);
    finished.add(id);
    return false;
  }
  return [...graph.keys()].some(visit);
}
assert.equal(hasCycle(actions), false);
assert.equal(hasCycle(cyclic), true, 'a conflicting dependency must be rejected');

const decisions = new Map(document.decisions.map((decision) => [decision.id, decision]));
for (const action of document.actions) {
  for (const id of action.waitsForDecisionIds) assert.ok(decisions.has(id), `unknown decision ${id}`);
  if (action.condition) {
    const decision = decisions.get(action.condition.decisionId);
    assert.ok(decision?.options.some((option) => option.id === action.condition.optionId), `invalid condition on ${action.id}`);
  }
}
for (const issue of document.issues) assert.ok(actions.has(issue.actionId), `unknown issue action ${issue.actionId}`);
for (const group of document.parallelCandidates) {
  assert.ok(group.actionIds.length >= 2);
  for (const id of group.actionIds) assert.equal(actions.get(id)?.effectiveGrain, 'fine', `parallel member ${id} is not fine`);
  for (const first of group.actionIds) for (const second of group.actionIds) {
    if (first !== second) assert.ok(!dependencyPath(first, second), `parallel group contains dependency ${first} -> ${second}`);
  }
}

assert.equal(actions.get('A1.2').modelProposedGrain, 'coarse');
assert.equal(actions.get('A1.2').userGrainOverride, 'fine');
assert.ok(document.history.some((event) => event.type === 'grain_overridden' && event.actionId === 'A1.2'));
assert.ok(document.history.some((event) => event.type === 'action_completed' && actions.get(event.actionId)?.progress === 'done'));
assert.equal(preview.state, 'preview_only');
assert.equal(preview.current.text, actions.get(preview.targetActionId).text);
assert.notEqual(preview.proposed.text, preview.current.text);
assert.ok(preview.proposed.children.length >= 2);
for (const child of preview.proposed.children) assert.ok(!actions.has(child.provisionalId));

const ready = document.actions.filter((action) => action.effectiveGrain === 'fine' && action.progress === 'not_started' && !action.condition && action.waitsForDecisionIds.length === 0 && action.dependsOn.every((id) => actions.get(id).progress === 'done')).map((action) => action.id);
assert.deepEqual(ready.sort(), ['A1.1.2', 'A2.1.1']);
assert.ok(!JSON.stringify(document).includes('apiKey'), 'the local JSON must not include an API key field');

console.log(`Validated ${example.responses.length} generation responses, ${document.actions.length} actions, one grain override, two parallel groups, and an unapplied correction preview; malformed JSON shapes and dependency cycles were rejected.`);
