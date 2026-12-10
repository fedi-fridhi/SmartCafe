let tail: Promise<unknown> = Promise.resolve();
let generation = 0;
let switching = false;
export function queueGuestWrite(fn: () => Promise<unknown>) {
  const g = generation;
  tail = tail.catch(() => {}).then(() => (g === generation && !switching ? fn() : undefined));
  return tail;
}
export async function beginAccountChange() {
  switching = true;
  generation++;
  await tail.catch(() => {});
}
export function endAccountChange() {
  switching = false;
}
