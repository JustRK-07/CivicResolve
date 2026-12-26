export async function health(base: string) {
  try {
    return (await fetch(base + "/health/ready")).ok ? "Online" : "Unavailable";
  } catch {
    return "Offline";
  }
}
