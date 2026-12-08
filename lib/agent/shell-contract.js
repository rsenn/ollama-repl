/* the confirm contract of shish --ast-harness: pure, no qjs-only imports,
 * so it also loads under Bun (tests/test-shish-portable.js). */

/* the strict confirm line of shish: a validated object, or an Error
 *
 *   parseConfirm('{"harness":"confirm","ast":[],"blocked":[{"command":"rm -rf /","reason":"recursive flag on root"}],"script":":"}')
 */
export function parseConfirm(json) {
  let o;
  try {
    o = JSON.parse(json);
  } catch(e) {
    throw new Error('invalid confirm line from shish: not JSON');
  }

  const ok = o && o.harness === 'confirm' && Array.isArray(o.ast) && Array.isArray(o.blocked) && o.blocked.every(b => b && typeof b.command === 'string' && typeof b.reason === 'string') && typeof o.script === 'string';
  if(!ok) throw new Error('invalid confirm line from shish: needs harness "confirm", ast array, blocked {command, reason} objects, script string');
  return o;
}

/* what the three panes show: reasoning, AST with blocked nodes, the script that runs */
export function panePayload(info, left = '') {
  return { left, middle: { ast: info.ast, blocked: info.blocked }, right: { script: info.script } };
}

/* text of the confirmation panel: the blocked nodes, then the AST */
export function astDetail(info) {
  const blocked = Array.isArray(info?.blocked) ? info.blocked : [];
  const lines = blocked.map(b => `blocked: ${b.command} (${b.reason})`);
  const ast = info?.ast === undefined ? info?.raw : JSON.stringify(info.ast, null, 1);

  const run = typeof info?.script === 'string' ? ['', 'will run (blocked commands replaced):', info.script] : [];

  return [...lines, ...run, ...(ast ? ['', ast] : [])].join('\n') || '(no details from shish)';
}
