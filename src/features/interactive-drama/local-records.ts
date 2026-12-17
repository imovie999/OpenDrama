import type { Records } from "../../../sdk/snapshot-store";

export async function openLocalRecords(): Promise<Records> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("opendrama-studio", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("records");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error("数据库升级受阻"));
  });
  db.onversionchange = () => db.close();
  function transaction<T>(
    mode: IDBTransactionMode,
    operation: (store: IDBObjectStore) => IDBRequest,
  ) {
    return new Promise<T>((resolve, reject) => {
      const tx = db.transaction("records", mode);
      const request = operation(tx.objectStore("records"));
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = () => reject(tx.error);
    });
  }
  return {
    read: <T>(key: string) =>
      transaction<T | undefined>("readonly", (s) => s.get(key)),
    write: (key, value) =>
      transaction<void>("readwrite", (s) => s.put(value, key)),
  };
}

export async function readProjects(records: Records) {
  return (
    (await records.read<{ id: string; name: string }[]>("catalog")) ?? [
      { id: "default", name: "示例项目" },
    ]
  );
}
