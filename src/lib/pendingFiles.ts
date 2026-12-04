/** Hand-off for files dropped on the home page's universal drop zone. Memory only. */
let pending: File[] = [];
export const setPendingFiles = (f: File[]) => { pending = f; };
export const takePendingFiles = () => { const f = pending; pending = []; return f; };
