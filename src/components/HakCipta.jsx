import { MEREK } from "../utils/merek";

// Footer hak cipta kecil. Nama pengembang diatur di utils/merek.js
export default function HakCipta({ className = "" }) {
  return (
    <p className={`text-[11px] leading-relaxed text-[#0c2d48]/50 ${className}`}>
      &copy; {new Date().getFullYear()} {MEREK.pengembang}. Hak cipta dilindungi.
      <span className="block">Dikembangkan untuk {MEREK.instansi}.</span>
    </p>
  );
}
