/* wasm-bridge: run a WASI preview1 program (shish.wasm) in this process.
 *
 * Only the standard streams exist: args, stdin bytes given up front,
 * stdout and stderr collected. Needs just a WebAssembly API, so it
 * runs on qjsm (`import * as wasm from 'wasm'`) and in a browser.
 *
 * ```js
 * const r = runWasi(wasm, bytes, { args: ['shish', '-c', 'echo hello'] });
 * r.stdout   // 'hello\n'
 * ```
 *
 *   object      wa           { Module, Instance }: the `wasm` module or `WebAssembly`
 *   Uint8Array  bytes        the .wasm file
 *   string[]    opts.args    argv, args[0] is the program name
 *   string      opts.stdin   what fd 0 yields, then EOF
 *   object      opts.env     environment variables
 *
 *   returns  { code, stdout, stderr }, the exit code is proc_exit's (0 if _start returns)
 */
const ERRNO = { SUCCESS: 0, BADF: 8, INVAL: 28, NOSYS: 52, SPIPE: 70 };
const ENC = new TextEncoder();
const DEC = new TextDecoder();

class Exit {
  constructor(code) {
    this.code = code;
  }
}

/* shish's confirm round trip: run 1 shows what is blocked, run 2 executes
 *
 *   await runHarnessWasm(wasm, bytes, 'echo hi; rm -rf /', async info => true)
 *
 *   returns  { output, code, rejected }, like runHarness of shell-ast.js
 */
export async function runHarnessWasm(wa, bytes, script, confirm, parse) {
  const args = ['shish', '--ast-harness', '-c', script];
  const first = runWasi(wa, bytes, { args, stdin: 'n\n' });
  const line = first.stdout.split('\n').find(l => l.startsWith('\x1e'));

  if(!line) return { output: first.stdout + first.stderr, code: first.code, rejected: false };

  const info = parse(line.slice(1));
  if(!(await confirm(info))) return { output: '', code: first.code, rejected: true, info };

  const second = runWasi(wa, bytes, { args, stdin: 'y\n' });
  const out = second.stdout.split('\n').filter(l => !l.startsWith('\x1e')).join('\n');
  return { output: out + second.stderr, code: second.code, rejected: false, info };
}

export function runWasi(wa, bytes, { args = ['prog'], stdin = '', env = {} } = {}) {
  let memory;
  const out = { 1: [], 2: [] };
  const input = ENC.encode(stdin);
  let inAt = 0;
  const view = () => new DataView(memory.buffer);
  const u8 = () => new Uint8Array(memory.buffer);
  const strings = list => list.map(s => ENC.encode(s + '\0'));

  const putStrings = (list, ptrs, buf) => {
    const v = view();
    const m = u8();
    let at = buf;

    list.forEach((b, i) => {
      v.setUint32(ptrs + i * 4, at, true);
      m.set(b, at);
      at += b.length;
    });
  };
  const sizes = (list, pn, pbytes) => {
    const v = view();
    v.setUint32(pn, list.length, true);
    v.setUint32(pbytes, list.reduce((n, b) => n + b.length, 0), true);
    return 0;
  };
  const argv = strings(args);
  const envp = strings(Object.entries(env).map(([k, v]) => `${k}=${v}`));

  /* iovec list: ptr u32, len u32 each */
  const gather = (iov, n, fn) => {
    const v = view();
    let total = 0;

    for(let i = 0; i < n; i++) {
      const ptr = v.getUint32(iov + i * 8, true);
      const len = v.getUint32(iov + i * 8 + 4, true);
      total += fn(ptr, len);
    }
    return total;
  };

  const imports = {
    args_sizes_get: (pn, pb) => sizes(argv, pn, pb),
    args_get: (p, b) => (putStrings(argv, p, b), 0),
    environ_sizes_get: (pn, pb) => sizes(envp, pn, pb),
    environ_get: (p, b) => (putStrings(envp, p, b), 0),
    fd_write(fd, iov, n, pn) {
      if(fd !== 1 && fd !== 2) return ERRNO.BADF;
      const m = u8();
      const total = gather(iov, n, (ptr, len) => (out[fd].push(m.slice(ptr, ptr + len)), len));
      view().setUint32(pn, total, true);
      return 0;
    },
    fd_read(fd, iov, n, pn) {
      if(fd !== 0) return ERRNO.BADF;
      const m = u8();
      const total = gather(iov, n, (ptr, len) => {
        const k = Math.min(len, input.length - inAt);
        m.set(input.subarray(inAt, inAt + k), ptr);
        inAt += k;
        return k;
      });
      view().setUint32(pn, total, true);
      return 0;
    },
    fd_close: fd => (fd <= 2 ? 0 : ERRNO.BADF),
    fd_seek: fd => (fd <= 2 ? ERRNO.SPIPE : ERRNO.BADF),
    fd_fdstat_get(fd, p) {
      if(fd > 2) return ERRNO.BADF;
      const v = view();
      v.setUint8(p, 2); /* character device */
      v.setUint16(p + 2, 0, true);
      v.setBigUint64(p + 8, 0xffffffffffffffffn, true);
      v.setBigUint64(p + 16, 0xffffffffffffffffn, true);
      return 0;
    },
    fd_fdstat_set_flags: () => 0,
    fd_prestat_get: () => ERRNO.BADF,
    fd_prestat_dir_name: () => ERRNO.BADF,
    clock_time_get(id, prec, p) {
      view().setBigUint64(p, BigInt(Date.now()) * 1000000n, true);
      return 0;
    },
    clock_res_get(id, p) {
      view().setBigUint64(p, 1000000n, true);
      return 0;
    },
    random_get(p, len) {
      const m = u8();
      for(let i = 0; i < len; i++) m[p + i] = (Math.random() * 256) | 0;
      return 0;
    },
    sched_yield: () => 0,
    proc_exit(code) {
      throw new Exit(code);
    },
  };

  /* every other preview1 function the module imports answers ENOSYS */
  const mod = new wa.Module(bytes);
  const wanted = (wa.Module.imports ? wa.Module.imports(mod) : []).filter(i => i.module === 'wasi_snapshot_preview1');
  const table = {};

  for(const { name } of wanted) table[name] = imports[name] ?? (() => ERRNO.NOSYS);
  for(const name in imports) table[name] ??= imports[name];

  const instance = new wa.Instance(mod, { wasi_snapshot_preview1: table });
  memory = instance.exports.memory;

  let code = 0;
  try {
    instance.exports._start();
  } catch(e) {
    if(!(e instanceof Exit)) throw e;
    code = e.code;
  }

  const join = parts => DEC.decode(Uint8Array.from(parts.flatMap(p => [...p])));
  return { code, stdout: join(out[1]), stderr: join(out[2]) };
}
