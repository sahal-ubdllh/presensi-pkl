// Menyamarkan email untuk tampilan: sahalubaidillah@gmail.com -> sahal••••••@gmail.com
// Jumlah titik tetap (6) supaya panjang email asli tidak terbaca.
export function samarkanEmail(email) {
  if (!email || typeof email !== "string") return "";
  const at = email.lastIndexOf("@");
  if (at < 1) return email;
  const lokal = email.slice(0, at);
  const domain = email.slice(at);
  const tampil = lokal.length <= 3 ? 1 : Math.min(5, Math.ceil(lokal.length / 2));
  return `${lokal.slice(0, tampil)}${"•".repeat(6)}${domain}`;
}
