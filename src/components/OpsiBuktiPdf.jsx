/* eslint-disable react-refresh/only-export-components */

// Kotak centang "Sertakan bukti" untuk tombol Unduh PDF.
export default function OpsiBuktiPdf({
  nilai,
  onUbah,
  disabled,
  className = "",
}) {
  return (
    <label
      className={`flex cursor-pointer select-none items-center gap-1.5 text-xs font-medium text-slate-600 ${className}`}
    >
      <input
        type="checkbox"
        checked={nilai}
        disabled={disabled}
        onChange={(e) => onUbah(e.target.checked)}
        className="h-3.5 w-3.5 rounded border-slate-300 text-primary-700 focus:ring-primary-500"
      />
      Sertakan bukti
    </label>
  );
}

export const teksUnduh = (sedang, kemajuan) =>
  !sedang
    ? "Unduh PDF"
    : kemajuan
      ? `Bukti ${kemajuan[0]}/${kemajuan[1]}`
      : "Menyiapkan...";
