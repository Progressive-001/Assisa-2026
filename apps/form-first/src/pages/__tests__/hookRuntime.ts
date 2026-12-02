// A tiny stand-in for React's hooks, so the screen (TryPage) can be run as a function in a test with
// no browser and no extra library: state, refs, memos and effects, with each state change re-rendering
// until it settles. It is only as faithful as the screen needs; it does not draw anything.

type Cell = { v?: unknown; current?: unknown; deps?: readonly unknown[]; cleanup?: (() => void) | void; set?: (next: unknown) => void };
type Instance = { cells: Cell[]; idx: number; pending: Array<() => void>; schedule: () => void };

let active: Instance | null = null;
const here = (): Instance => {
  if (!active) throw new Error('A hook was called outside a render');
  return active;
};
const changed = (a: readonly unknown[] | undefined, b: readonly unknown[] | undefined) =>
  !a || !b || a.length !== b.length || a.some((x, i) => !Object.is(x, b[i]));

export function useState<S>(initial: S | (() => S)): [S, (next: S | ((prev: S) => S)) => void] {
  const inst = here();
  const i = inst.idx++;
  if (!inst.cells[i]) {
    const cell: Cell = { v: typeof initial === 'function' ? (initial as () => S)() : initial };
    cell.set = (next) => {
      const value = typeof next === 'function' ? (next as (prev: unknown) => unknown)(cell.v) : next;
      if (Object.is(value, cell.v)) return;
      cell.v = value;
      inst.schedule();
    };
    inst.cells[i] = cell;
  }
  const cell = inst.cells[i];
  return [cell.v as S, cell.set as (next: S | ((prev: S) => S)) => void];
}

export function useRef<T>(initial: T): { current: T } {
  const inst = here();
  const i = inst.idx++;
  if (!inst.cells[i]) inst.cells[i] = { current: initial };
  return inst.cells[i] as unknown as { current: T };
}

export function useMemo<T>(make: () => T, deps?: readonly unknown[]): T {
  const inst = here();
  const i = inst.idx++;
  const cell = inst.cells[i];
  if (!cell || changed(cell.deps, deps)) inst.cells[i] = { v: make(), deps };
  return inst.cells[i].v as T;
}

export function useCallback<T extends (...args: never[]) => unknown>(fn: T, deps?: readonly unknown[]): T {
  const inst = here();
  const i = inst.idx++;
  const cell = inst.cells[i];
  if (!cell || changed(cell.deps, deps)) inst.cells[i] = { v: fn, deps };
  return inst.cells[i].v as T;
}

export function useEffect(effect: () => void | (() => void), deps?: readonly unknown[]): void {
  const inst = here();
  const i = inst.idx++;
  if (!inst.cells[i]) inst.cells[i] = {};
  const cell = inst.cells[i];
  if (!changed(cell.deps, deps)) return;
  cell.deps = deps;
  inst.pending.push(() => {
    if (typeof cell.cleanup === 'function') cell.cleanup();
    cell.cleanup = effect();
  });
}

export interface Mounted<P> {
  /** What the screen last drew (its element tree). */
  readonly output: unknown;
  rerender(props: P): void;
  unmount(): void;
}

export function mount<P>(component: (props: P) => unknown, initial: P): Mounted<P> {
  let props = initial;
  let output: unknown;
  let dirty = true;
  let flushing = false;
  const inst: Instance = { cells: [], idx: 0, pending: [], schedule: () => undefined };
  const render = () => {
    active = inst;
    inst.idx = 0;
    try {
      output = component(props);
    } finally {
      active = null;
    }
    for (const effect of inst.pending.splice(0)) effect();
  };
  const flush = () => {
    if (flushing) return;
    flushing = true;
    try {
      for (let guard = 0; dirty && guard < 200; guard++) {
        dirty = false;
        render();
      }
    } finally {
      flushing = false;
    }
  };
  inst.schedule = () => {
    dirty = true;
    if (!flushing) queueMicrotask(flush);
  };
  flush();
  return {
    get output() {
      return output;
    },
    rerender(next: P) {
      props = next;
      dirty = true;
      flush();
    },
    unmount() {
      for (const cell of inst.cells) if (typeof cell.cleanup === 'function') cell.cleanup();
    },
  };
}

/** Every element of this type in what was drawn (the tree is plain objects: no browser needed). */
export function findAll(node: unknown, type: unknown, found: Array<{ props: Record<string, unknown> }> = []) {
  if (Array.isArray(node)) {
    for (const child of node) findAll(child, type, found);
  } else if (node && typeof node === 'object' && 'props' in node) {
    const element = node as { type: unknown; props: Record<string, unknown> };
    if (element.type === type) found.push(element);
    findAll(element.props?.children, type, found);
  }
  return found;
}

/** Run in the same pass as an effect: this stand-in draws nothing, so there is no earlier moment. */
export const useLayoutEffect = useEffect;
