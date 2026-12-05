// Estado da aplicação: o projeto (várias peças, montagens e desenhos), com desfazer/refazer
// por instantâneos e gravação automática no localStorage.

import type { AnyDoc, AssemblyDoc, DrawingDoc, PartDoc, Project } from "./types.ts";
import { uid } from "./math.ts";

type Listener = () => void;

const STORAGE_KEY = "solidcad.project.v1";
const SAVED_AT = "solidcad.savedAt";

// cópia em IndexedDB: sem o limite de ~5 MB do localStorage (modelos STEP de fabricantes são grandes)
function idb(): Promise<IDBDatabase> {
  return new Promise((ok, ko) => {
    const r = indexedDB.open("solidcad-project", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("kv");
    r.onsuccess = () => ok(r.result);
    r.onerror = () => ko(r.error);
  });
}
async function idbPut(value: unknown) {
  const db = await idb();
  await new Promise<void>((ok, ko) => {
    const tx = db.transaction("kv", "readwrite");
    tx.objectStore("kv").put(value, "project");
    tx.oncomplete = () => ok();
    tx.onerror = () => ko(tx.error);
  });
  db.close();
}
async function idbGet<T>(): Promise<T | undefined> {
  const db = await idb();
  const v = await new Promise<T | undefined>((ok, ko) => {
    const r = db.transaction("kv").objectStore("kv").get("project");
    r.onsuccess = () => ok(r.result as T | undefined);
    r.onerror = () => ko(r.error);
  });
  db.close();
  return v;
}

export const MATERIALS = [
  { name: "Aço carbono", density: 7.85, color: "#9aa4ad" },
  { name: "Aço inox AISI 304", density: 8.0, color: "#c7ccd1" },
  { name: "Alumínio 6061", density: 2.7, color: "#d5dbe1" },
  { name: "Latão", density: 8.5, color: "#d4b45a" },
  { name: "Cobre", density: 8.96, color: "#c8794a" },
  { name: "Ferro fundido", density: 7.2, color: "#6e7378" },
  { name: "ABS", density: 1.05, color: "#e8e2d0" },
  { name: "Nylon (PA6)", density: 1.14, color: "#f1efe6" },
  { name: "Madeira (pinho)", density: 0.5, color: "#c9a46a" },
];

export function newPart(name: string): PartDoc {
  return { id: uid("part"), kind: "part", name, features: [], material: { ...MATERIALS[0] } };
}

export function newAssembly(name: string): AssemblyDoc {
  return { id: uid("asm"), kind: "assembly", name, components: [], mates: [] };
}

export function newDrawing(name: string): DrawingDoc {
  return {
    id: uid("drw"),
    kind: "drawing",
    name,
    sheet: "A3",
    views: [],
    dims: [],
    notes: [],
    title: { author: "", company: "", material: "", drawingNo: name, date: new Date().toISOString().slice(0, 10) },
  };
}

export class Store {
  project: Project;
  private undoStack: string[] = [];
  private redoStack: string[] = [];
  private listeners = new Set<Listener>();
  private saveTimer = 0;
  /** transação aberta: só um passo de desfazer para várias alterações */
  private txOpen = false;

  constructor() {
    this.project = this.load() ?? this.fresh();
  }

  private fresh(): Project {
    const p = newPart("Peça1");
    return { version: 1, name: "Projeto", docs: [p], activeId: p.id };
  }

  private load(): Project | null {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const p = JSON.parse(raw) as Project;
      if (p.version !== 1 || !Array.isArray(p.docs) || !p.docs.length) return null;
      if (!p.docs.some((d) => d.id === p.activeId)) p.activeId = p.docs[0].id;
      return p;
    } catch {
      return null;
    }
  }

  subscribe(fn: Listener) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit() {
    for (const l of this.listeners) l();
    clearTimeout(this.saveTimer);
    this.saveTimer = window.setTimeout(() => this.save(), 400);
  }

  /** Grava no localStorage (se couber) e sempre no IndexedDB. */
  save() {
    const at = Date.now();
    const json = JSON.stringify(this.project);
    try {
      localStorage.setItem(STORAGE_KEY, json);
      localStorage.setItem(SAVED_AT, String(at));
    } catch {
      // grande demais para o localStorage: fica só no IndexedDB
      try {
        localStorage.removeItem(STORAGE_KEY);
        localStorage.setItem(SAVED_AT, "0");
      } catch {
        /* ignorar */
      }
    }
    if (typeof indexedDB !== "undefined") idbPut({ at, json }).catch((e) => console.warn("gravação em IndexedDB falhou", e));
  }

  /** No arranque: se a cópia do IndexedDB for mais recente (projeto grande), usa-a. */
  async restore(): Promise<boolean> {
    if (typeof indexedDB === "undefined") return false;
    try {
      const rec = await idbGet<{ at: number; json: string }>();
      const lsAt = Number(localStorage.getItem(SAVED_AT) || 0);
      if (!rec || rec.at <= lsAt) return false;
      const p = JSON.parse(rec.json) as Project;
      if (p.version !== 1 || !Array.isArray(p.docs) || !p.docs.length) return false;
      if (!p.docs.some((d) => d.id === p.activeId)) p.activeId = p.docs[0].id;
      this.project = p;
      this.undoStack = [];
      this.redoStack = [];
      for (const l of this.listeners) l();
      return true;
    } catch {
      return false;
    }
  }

  get active(): AnyDoc {
    return this.project.docs.find((d) => d.id === this.project.activeId) ?? this.project.docs[0];
  }

  doc<T extends AnyDoc = AnyDoc>(id: string): T | undefined {
    return this.project.docs.find((d) => d.id === id) as T | undefined;
  }

  get parts(): PartDoc[] {
    return this.project.docs.filter((d): d is PartDoc => d.kind === "part");
  }

  /** Aplica uma alteração com registo de desfazer. */
  update(fn: (p: Project) => void) {
    if (!this.txOpen) {
      this.undoStack.push(JSON.stringify(this.project));
      if (this.undoStack.length > 150) this.undoStack.shift();
      this.redoStack = [];
    }
    fn(this.project);
    this.emit();
  }

  /** Alteração sem registo (ex.: mudar o documento ativo). */
  silent(fn: (p: Project) => void) {
    fn(this.project);
    this.emit();
  }

  /** Abre uma transação: as alterações seguintes contam como um único passo. */
  begin() {
    if (this.txOpen) return;
    this.undoStack.push(JSON.stringify(this.project));
    this.redoStack = [];
    this.txOpen = true;
  }

  commit() {
    this.txOpen = false;
  }

  /** Cancela a transação, repondo o estado anterior. */
  rollbackTx() {
    if (!this.txOpen) return;
    this.txOpen = false;
    const s = this.undoStack.pop();
    if (s) {
      this.project = JSON.parse(s);
      this.emit();
    }
  }

  get inTransaction() {
    return this.txOpen;
  }

  canUndo() {
    return this.undoStack.length > 0 && !this.txOpen;
  }
  canRedo() {
    return this.redoStack.length > 0 && !this.txOpen;
  }

  undo() {
    if (!this.canUndo()) return;
    this.redoStack.push(JSON.stringify(this.project));
    this.project = JSON.parse(this.undoStack.pop()!);
    this.emit();
  }

  redo() {
    if (!this.canRedo()) return;
    this.undoStack.push(JSON.stringify(this.project));
    this.project = JSON.parse(this.redoStack.pop()!);
    this.emit();
  }

  replace(p: Project) {
    this.undoStack.push(JSON.stringify(this.project));
    this.redoStack = [];
    this.project = p;
    this.emit();
  }

  newProject() {
    this.replace(this.fresh());
  }

  /** Nome único para um novo documento ("Peça2", "Montagem1", ...). */
  nextName(prefix: string) {
    let i = 1;
    while (this.project.docs.some((d) => d.name === `${prefix}${i}`)) i++;
    return `${prefix}${i}`;
  }
}
