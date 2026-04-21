type Notifier = (userId: string, message: string) => void;

const defaultNotifier: Notifier = (userId, message) => {
  console.log(`  [notify → ${userId}] ${message}`);
};

let current: Notifier = defaultNotifier;

export function setNotifier(fn: Notifier): void {
  current = fn;
}

export function notify(userId: string, message: string): void {
  current(userId, message);
}