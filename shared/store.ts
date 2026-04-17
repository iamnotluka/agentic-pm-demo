import {
  readFileSync,
  writeFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  unlinkSync,
  statSync,
} from "fs";
import { join } from "path";
import { randomUUID } from "crypto";

const DATA_DIR = "./data";

interface DocSnapshot<T = Record<string, unknown>> {
  id: string;
  exists: boolean;
  data: () => T | undefined;
}

interface QuerySnapshot<T = Record<string, unknown>> {
  docs: DocSnapshot<T>[];
  empty: boolean;
}

function normalizeCollectionPath(path: string): string {
  return path.replace(/^\/+|\/+$/g, "");
}

class DocRef<T = Record<string, unknown>> {
  constructor(
    private readonly collectionPath: string,
    public readonly id: string,
  ) {}

  private get docFilePath(): string {
    return join(DATA_DIR, this.collectionPath, `${this.id}.json`);
  }

  private get collectionDir(): string {
    return join(DATA_DIR, this.collectionPath);
  }

  async get(): Promise<DocSnapshot<T>> {
    if (!existsSync(this.docFilePath)) {
      return { id: this.id, exists: false, data: () => undefined };
    }
    const raw = JSON.parse(readFileSync(this.docFilePath, "utf-8"));
    return { id: this.id, exists: true, data: () => raw as T };
  }

  async set(data: T): Promise<void> {
    mkdirSync(this.collectionDir, { recursive: true });
    writeFileSync(this.docFilePath, JSON.stringify(data, null, 2));
  }

  async update(fields: Partial<T>): Promise<void> {
    const snap = await this.get();
    const existing = snap.data() ?? ({} as T);
    await this.set({ ...existing, ...fields } as T);
  }

  async delete(): Promise<void> {
    if (existsSync(this.docFilePath)) unlinkSync(this.docFilePath);
  }
}

class CollectionRef<T = Record<string, unknown>> {
  constructor(private readonly collectionPath: string) {}

  private get collectionDir(): string {
    return join(DATA_DIR, this.collectionPath);
  }

  doc(id: string): DocRef<T> {
    return new DocRef<T>(this.collectionPath, id);
  }

  async add(data: T): Promise<DocRef<T>> {
    const id = randomUUID().slice(0, 8);
    const ref = this.doc(id);
    await ref.set(data);
    return ref;
  }

  async get(): Promise<QuerySnapshot<T>> {
    if (!existsSync(this.collectionDir)) return { docs: [], empty: true };

    const entries = readdirSync(this.collectionDir);
    const jsonFiles = entries.filter((entry) => {
      if (!entry.endsWith(".json")) return false;
      try {
        return statSync(join(this.collectionDir, entry)).isFile();
      } catch {
        return false;
      }
    });

    const docs = jsonFiles.map((f) => {
      const id = f.replace(/\.json$/, "");
      const raw = JSON.parse(readFileSync(join(this.collectionDir, f), "utf-8"));
      return { id, exists: true, data: () => raw as T } as DocSnapshot<T>;
    });

    return { docs, empty: docs.length === 0 };
  }
}

class DocumentStore {
  collection<T = Record<string, unknown>>(name: string): CollectionRef<T> {
    return new CollectionRef<T>(normalizeCollectionPath(name));
  }
}

export const db = new DocumentStore();